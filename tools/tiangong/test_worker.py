import contextlib
import hashlib
import secrets
import socket
import threading
import time
from datetime import timedelta
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch

import worker as w


class WorkerTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.file = self.root / 'demo/index.html'
        self.file.parent.mkdir()
        self.file.write_text('before')
        self.files = {'demo/index.html': self.file}
        self.api = Mock(pending={})
        self.job = w.Job(self.api, 'task', 'lease')
        self.acp = w.ACP(None, self.job, self.files)
        self.enterContext(patch.object(w, 'HEARTBEAT', 0))

    def test_snapshot_has_no_git_or_local_config(self):
        work = self.root / 'work'
        files = w.snapshot(work)
        self.assertIn('demo/index.html', files)
        self.assertIn('demo/js/cloud.js', files)
        self.assertNotIn('demo/vendor/pixi/pixi.min.js', files)
        self.assertEqual([p.name for p in work.iterdir()], ['demo'])
        self.assertFalse(any(p.name.startswith('.') or p.is_symlink() for p in work.rglob('*')))

    def test_single_use_permission_and_replay(self):
        ids = []

        def post(path, body):
            self.assertEqual(path, 'task/event')
            self.assertEqual(body['lease'], 'lease')
            if 'question' in body:
                ids.append(body['question']['id'])
                return {'status': 'waiting'}
            self.assertEqual(body, {'lease': 'lease'})
            return {'status': 'running', 'answer': {'question_id': ids[0], 'allow': True}}

        self.api.post.side_effect = post
        request = {'toolCall': {'kind': 'read', 'rawInput': {'path': '/work/demo/index.html'}},
                   'options': [{'kind': 'allow_always', 'optionId': 'all'}, {'kind': 'allow_once', 'optionId': 'one'}]}
        self.assertEqual(self.acp.permission(request)['optionId'], 'one')
        with self.assertRaises(w.LostLease):
            self.acp.permission(request)
        self.assertNotEqual(*ids)

    def test_unsafe_requests_never_reach_approval(self):
        for kind, raw in [('execute', {'command': 'id'}), ('edit', {'path': 'demo/index.html'}),
                          ('read', {'path': '../auth.json'}), ('read', {'file_path': 'demo/index.html', 'command': 'id'})]:
            request = {'toolCall': {'kind': kind, 'rawInput': raw},
                       'options': [{'kind': 'allow_once', 'optionId': 'one'}]}
            self.assertEqual(self.acp.permission(request), {'outcome': 'cancelled'})
        for path in ('demo/../server/.env', '/etc/hosts', 'demo/js/new.js', 'demo/vendor/a.js'):
            result = self.acp.file_action({'kind': 'edit', 'path': path})
            self.assertIn('invalid', result)
            self.assertIn('demo/index.html', result['invalid'])
        self.assertIn('invalid', self.acp.file_action({'kind': 'delete', 'path': 'demo/index.html'}))
        cloud = self.root / 'demo/js/cloud.js'
        cloud.parent.mkdir(exist_ok=True)
        cloud.write_text('cloud')
        self.files['demo/js/cloud.js'] = cloud
        self.api.post.return_value = {'status': 'running'}
        self.assertIn('只读', self.acp.file_action({'kind': 'edit', 'path': 'demo/js/cloud.js'})['invalid'])
        self.assertEqual(self.acp.file_action({'kind': 'read', 'path': 'demo/js/cloud.js'})['content'], 'cloud')
        self.api.post.reset_mock()
        self.assertIn('invalid', self.acp.file_action({'kind': 'edit', 'path': None}))
        self.api.post.assert_not_called()

    def test_invalid_actions_retry_then_fail(self):
        self.api.post.return_value = {'status': 'running'}
        turns = [{'kind': 'grep', 'path': 'demo/js/ui.js'}] * 5
        self.acp.rpc = Mock(side_effect=[({}, ''), ({'sessionId': 's'}, '')] + [
            ({'stopReason': 'end_turn'}, json.dumps(turn)) for turn in turns])
        task = {'messages': [{'role': 'user', 'text': '改色'}]}
        with self.assertRaises(w.TaskError):
            self.acp.run(task)
        prompts = [c.args[1]['prompt'][0]['text'] for c in self.acp.rpc.call_args_list[2:]]
        self.assertEqual(len(prompts), 4)
        self.assertIn('不支持的操作或文件', prompts[1])
        self.assertIn('demo/index.html', prompts[1])

    def test_rejected_edit_and_cancel(self):
        action = {'kind': 'edit', 'path': 'demo/index.html', 'old': 'before', 'new': 'after'}
        with patch.object(self.job, 'ask', return_value=False):
            self.acp.file_action(action)
        self.api.post.assert_not_called()
        self.api.post.side_effect = [{'status': 'waiting'}, {'status': 'cancelled'}]
        with self.assertRaises(w.LostLease):
            self.acp.file_action(action)
        self.assertEqual(self.file.read_text(), 'before')

    def test_read_progress_is_bounded_and_deduplicated(self):
        self.api.post.return_value = {'status': 'running'}
        for i in range(8):
            path = f'demo/js/file{i}.js'
            self.files[path] = self.file
            for start in (0, 2):
                result = self.acp.file_action({'kind': 'read', 'path': path, 'start': start})
                self.assertEqual(result['content'], 'before'[start:])
        self.assertEqual([c.args[1]['text'] for c in self.api.post.call_args_list],
                         [f'[进展] 已读取 demo/js/file{i}.js' for i in range(5)])

    def test_multiturn_image_and_history(self):
        turns = [{'kind': k, 'text': '颜色？', 'options': ['红', '蓝']} for k in ('single', 'multi', 'text')]
        turns.extend([{'kind': 'read', 'path': 'demo/index.html'},
                      {'kind': 'edit', 'path': 'demo/index.html', 'old': 'before', 'new': 'after'},
                      {'kind': 'done', 'text': '完成'}])
        self.acp.rpc = Mock(side_effect=[({}, ''), ({'sessionId': 'session'}, '')] + [
            ({'stopReason': 'end_turn'}, json.dumps(turn)) for turn in turns])
        self.job.ask = Mock(side_effect=['红', '红、蓝', '紫', True])
        self.api.post.return_value = {'status': 'running'}
        task = {'messages': [{'role': 'assistant', 'text': '[进展] 旧进度'},
                             {'role': 'assistant', 'text': '上轮总结'},
                             {'role': 'user', 'text': '[进展] 改色'}], 'image': 'data:image/png;base64,YWJj'}
        self.assertEqual(self.acp.run(task), '完成')
        calls = self.acp.rpc.call_args_list[2:]
        self.assertTrue(all(c.args[1]['sessionId'] == 'session' for c in calls))
        prompt = calls[0].args[1]['prompt'][0]['text']
        self.assertNotIn('旧进度', prompt)
        self.assertIn('上轮总结', prompt)
        self.assertIn('[进展] 改色', prompt)
        self.assertEqual(calls[0].args[1]['prompt'][1]['mimeType'], 'image/png')
        self.assertIn('红、蓝', calls[2].args[1]['prompt'][0]['text'])
        self.assertEqual(self.file.read_text(), 'after')

    def test_link_check(self):
        for text in ('验证一遍链路是否正确', '链路自检', '请帮我测试一下链路是否正常？'):
            self.assertTrue(w.link_check(text))
        self.assertFalse(w.link_check('验证一遍链路是否正确，然后改标题'))
        task = {'messages': [{'role': 'user', 'text': '链路自检'}]}
        self.api.post.return_value = {'status': 'running'}
        for reply in ('错误回执', 'good'):
            self.acp.rpc = Mock(side_effect=[({}, ''), ({'sessionId': 's'}, ''),
                ({'stopReason': 'end_turn'}, 'Warning: Code Mode is unavailable because disabled.\n' + reply)])
            with patch.object(w, 'uuid4', return_value=Mock(hex='good')):
                if reply == 'good':
                    self.assertIsNone(self.acp.run(task))
                else:
                    with self.assertRaises(w.TaskError):
                        self.acp.run(task)
        self.assertEqual(self.file.read_text(), 'before')

    def test_trial_stub_keeps_local_storage(self):
        script = w.BUILD.read_text()
        start = script.index("(js / 'cloud.js').write_text('''") + len("(js / 'cloud.js').write_text('''")
        stub = script[start:script.index("''')", start)]
        self.assertIn('XY.Storage', stub)
        for name in ('init', 'open', 'status', 'eligible', 'ingots', 'loadIngots', 'trade', 'boost', 'dev', 'installBuild'):
            self.assertIn(name, stub)
        result = subprocess.run(['node', '--check', '-'], input=stub, text=True, capture_output=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        probe = '''const store = {};
const localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };
XY = { UI: { toast() {} } };
''' + stub + '''
XY.Storage.write({ stage: 2 });
if (!XY.Storage.read() || XY.Storage.read().stage !== 2) process.exit(1);
store.xy_demo_v1 = 'bad';
if (XY.Storage.read() !== null) process.exit(2);
'''
        self.assertEqual(subprocess.run(['node', '-e', probe], text=True, capture_output=True).returncode, 0)

    def test_fixed_build_and_stream_upload(self):
        stages = []

        def post(path, body, lease=None, beat=None):
            if path == 'claim':
                return {'task': {'id': 'task', 'messages': [{'role': 'user', 'text': '按方案改色'}]}, 'lease': 'lease'}
            if path == 'task/apk':
                self.assertEqual((body.read(), lease), (b'PK03', 'lease'))
                stages.append('uploaded')
                return {'id': 'task', 'status': 'ready', 'builds': [{'id': 'sample'}]}
            if 'status' in body:
                stages.append(body['status'])
            return {'status': stages[-1]}

        @contextlib.contextmanager
        def child(args, cwd, env, interactive=False):
            self.assertNotIn('TIANGONG_WORKER_TOKEN', env)
            self.assertNotIn('SSH_AUTH_SOCK', env)
            if interactive:
                self.assertIn('--ro-bind', args)
            else:
                self.assertEqual(args[:2], ['/bin/bash', w.BUILD])
                self.assertTrue(args[2].is_absolute() and args[3].is_absolute())
                args[3].write_bytes(b'PK03')
            yield Mock(returncode=0)

        self.api.post.side_effect = post
        with patch.object(w, 'child', child), patch.object(w, 'snapshot', return_value=self.files), \
                patch.object(w.ACP, 'run', side_effect=lambda task: self.file.write_text('after') and '完成'), \
                patch.dict(os.environ, TIANGONG_WORKER_TOKEN='test', SSH_AUTH_SOCK='test'):
            w.poll(self.api)
        self.assertEqual(stages, ['running', 'testing', 'building', 'uploaded'])

    def test_transport_no_redirect_or_plaintext(self):
        with self.assertRaises(ValueError):
            w.API('http://example.org/api/v1/dev', 'test')
        api = w.API('https://example.org/api/v1/dev', 'test')
        conn = Mock()
        api.connection = Mock(return_value=conn)
        conn.getresponse.return_value.status = 302
        with self.assertRaises(ValueError):
            api.post('claim', {})
        self.assertEqual(conn.request.call_count, 1)
        method, path, body, headers = conn.request.call_args.args
        self.assertEqual((method, path, body), ('POST', '/api/v1/dev/worker/claim', b'{}'))
        self.assertEqual(headers['Authorization'], 'Bearer test')
        conn.request.side_effect = TimeoutError()
        with self.assertRaises(w.LostLease):
            api.post('task/event', {})

    def test_heartbeat_stops_hung_acp(self):
        self.api.post.return_value = {'status': 'cancelled'}
        with self.assertRaises(w.LostLease):
            with w.child([sys.executable, '-c', 'import time; time.sleep(30)'], self.root, {}, True) as proc:
                w.ACP(proc, self.job, self.files).receive(float('inf'))
        self.assertIsNotNone(proc.returncode)


class DevRouteTests(unittest.TestCase):
    def setUp(self):
        import httpx
        import uvicorn
        from fastapi import FastAPI
        from sqlalchemy import create_engine
        from sqlalchemy.orm import Session

        root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.token = secrets.token_urlsafe()
        self.enterContext(patch.dict(os.environ, XIYOU_DB_DSN='sqlite://', XIYOU_JWT_SECRET=secrets.token_urlsafe(),
                                    TIANGONG_OWNER_ID='1', TIANGONG_WORKER_TOKEN=self.token,
                                    TIANGONG_APK_DIR=str(root / 'apk')))
        self.enterContext(patch.object(sys, 'path', [str(w.ROOT / 'server'), *sys.path]))
        from app.config import get_settings
        from app.db import Base, get_db
        from app.models import User
        from app.routers import dev
        from app.security import issue_token

        get_settings.cache_clear()
        self.addCleanup(get_settings.cache_clear)
        self.enterContext(patch.object(dev, '_last_seen', None))
        self.enterContext(patch.object(w, 'HEARTBEAT', 0))
        self.engine = create_engine('sqlite:///' + str(root / 'test.db'))
        self.addCleanup(self.engine.dispose)
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            db.add(User(id=1, username='lelezhangzhao', password_hash='unused'))
            db.commit()

        def database():
            with Session(self.engine, expire_on_commit=False) as db:
                yield db

        app = FastAPI()
        app.include_router(dev.router, prefix='/api/v1')
        app.dependency_overrides[get_db] = database
        sock = self.enterContext(socket.socket())
        sock.bind(('127.0.0.1', 0))
        server = uvicorn.Server(uvicorn.Config(app, log_level='error', ws='none', lifespan='off'))
        thread = threading.Thread(target=server.run, kwargs={'sockets': [sock]}, daemon=True)
        thread.start()
        self.addCleanup(thread.join, 5)
        self.addCleanup(setattr, server, 'should_exit', True)
        for _ in range(100):
            if server.started:
                break
            time.sleep(0.02)
        self.assertTrue(server.started)
        self.base = f'http://127.0.0.1:{sock.getsockname()[1]}/api/v1/dev'
        self.owner = self.enterContext(httpx.Client(base_url=self.base, trust_env=False,
            headers={'Authorization': 'Bearer ' + issue_token(1, 'access')}))
        self.api = w.API(self.base, self.token)
        created = self.owner.post('/tasks', json={'text': '改色'}).raise_for_status().json()
        self.task = created['id']
        self.url = '/tasks/' + self.task

    def test_three_plans_after_check(self):
        self.owner.post(self.url + '/cancel', json={}).raise_for_status()
        request = '天工坊这个页面的历史对话框太简陋了，你用3个agent给我方案'
        self.owner.post(self.url + '/continue', json={'text': request}).raise_for_status()
        sessions = []

        def rpc(method, params):
            if method == 'session/new':
                return {'sessionId': str(len(sessions))}, ''
            if method == 'session/prompt':
                sessions.append(params['sessionId'])
                self.assertIn(request, params['prompt'][0]['text'])
                return {'stopReason': 'end_turn'}, '建议' + sessions[-1]

        with patch.object(w, 'snapshot') as snapshot, patch.object(w, 'child'), patch.object(w.ACP, 'rpc', side_effect=rpc):
            w.poll(self.api)
        snapshot.assert_not_called()
        self.assertEqual(sessions, ['0', '1', '2'])
        task = self.owner.get('/tasks').json()['tasks'][0]
        self.assertEqual(task['status'], 'planned')
        self.assertFalse(task['builds'])
        self.assertEqual(sum(m['text'].startswith('方案 ') for m in task['messages']), 3)

    def test_real_questions_upload_and_review(self):
        sample = b'PK\x03\x04' + bytes(300000)
        turns = iter([{'kind': 'single', 'text': '颜色？', 'options': ['红', '蓝']},
                      {'kind': 'read', 'path': 'demo/index.html', 'reason': 'private-reason'},
                      {'kind': 'edit', 'path': 'demo/index.html', 'old': 'before', 'new': 'after'},
                      {'kind': 'done', 'text': '完成'}])
        prompts = []

        def rpc(method, params):
            if method == 'session/prompt':
                prompts.append(params['prompt'][0]['text'])
                prefix = 'Warning: Code Mode is unavailable because code-mode host is disabled.\n\n' if len(prompts) == 1 else ''
                return {'stopReason': 'end_turn'}, prefix + json.dumps(next(turns))
            return {'sessionId': 'fake'}, ''

        def reply(_):
            question = self.owner.get('/tasks').raise_for_status().json()['tasks'][0]['question']
            body = {'question_id': question['id'], 'text': '蓝'}
            if question['kind'] == 'permission':
                body.update(text='允许', allow=True)
            self.owner.post(self.url + '/reply', json=body).raise_for_status()
            self.assertEqual(self.owner.post(self.url + '/reply', json=body).status_code, 409)

        @contextlib.contextmanager
        def child(args, cwd, env, interactive=False):
            if interactive:
                (cwd / 'demo/index.html').write_text('before')
            else:
                self.assertEqual((args[2] / 'demo/index.html').read_text(), 'after')
                args[3].write_bytes(sample)
            yield Mock(returncode=0)

        with patch.object(w, 'child', child), patch.object(w.ACP, 'rpc', side_effect=rpc), \
                patch.object(w, 'time', Mock(monotonic=time.monotonic, sleep=reply)):
            w.poll(self.api)
        self.assertIn('蓝', prompts[1])
        self.assertIn('已替换', prompts[3])
        messages = self.owner.get('/tasks').json()['tasks'][0]['messages']
        self.assertEqual([m['text'] for m in messages if m['text'].startswith('[进展] ') or m['text'] == '完成'], [
            '[进展] 正在准备临时副本。', '[进展] 初始化完成，正在分析需求。',
            '[进展] 已读取 demo/index.html', '[进展] 已修改 demo/index.html', '完成',
            '[进展] 开始检查并打包试用版。', '[进展] 打包完成，准备上传试用版。'])
        for private in ('private-reason', 'Warning: Code Mode', self.token):
            self.assertNotIn(private, json.dumps(messages))
        lease, build = self.api.pending[self.task]
        with patch.object(self.api, 'connection', side_effect=TimeoutError()):
            self.api.check_reviews()
        self.assertIn(self.task, self.api.pending)
        w.poll(self.api)
        task = self.owner.get('/tasks').json()['tasks'][0]
        self.assertEqual(task['status'], 'ready')
        self.assertEqual(task['builds'], [{'id': build, 'sha256': hashlib.sha256(sample).hexdigest()}])
        self.assertEqual(self.owner.get('/builds/' + build + '/download').content, sample)
        self.owner.post(self.url + '/approve').raise_for_status()
        with patch('builtins.print') as printed:
            w.poll(self.api)
            w.poll(self.api)
            printed.assert_called_once_with('收到正式发布申请（仅人工处理）:', self.task, build, flush=True)
        self.assertFalse(self.api.pending)
        with self.assertRaises(w.LostLease):
            w.Job(self.api, self.task, lease).event()

    def test_restart_after_reply_requires_new_approval(self):
        from app.models import DevTask, utcnow
        from sqlalchemy.orm import Session

        first = self.api.post('claim', {})
        old = w.Job(self.api, self.task, first['lease'])
        old.event(status='waiting', question={'id': 'old', 'kind': 'permission', 'text': '允许本次修改？'})
        answer = {'question_id': 'old', 'text': '允许', 'allow': True}
        self.owner.post(self.url + '/reply', json=answer).raise_for_status()
        restarted = w.API(self.base, self.token)
        self.assertIsNone(restarted.post('claim', {})['task'])
        with Session(self.engine) as db:
            db.get(DevTask, self.task).expires = utcnow() - timedelta(seconds=1)
            db.commit()
        claim = restarted.post('claim', {})
        self.assertEqual(claim['task']['messages'][-1], {'role': 'user', 'text': '允许'})
        self.assertIsNone(claim['task']['question'])
        with self.assertRaises(w.LostLease):
            old.event()
        new = w.Job(restarted, self.task, claim['lease'])
        self.assertIsNone(new.event()['answer'])

        def deny(_):
            question = self.owner.get('/tasks').json()['tasks'][0]['question']
            self.assertEqual(self.owner.post(self.url + '/reply', json=answer).status_code, 409)
            self.owner.post(self.url + '/reply', json={'question_id': question['id'], 'text': '拒绝',
                                                       'allow': False}).raise_for_status()

        with patch.object(w, 'time', Mock(monotonic=time.monotonic, sleep=deny)):
            self.assertFalse(new.ask('permission', '允许本次修改？'))
        self.assertIsNone(new.event()['answer'])
        self.owner.post(self.url + '/cancel').raise_for_status()
        with self.assertRaises(w.LostLease):
            new.event()


if __name__ == '__main__':
    unittest.main()
