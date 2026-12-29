"""与 server/ 路由契约一致的内存 Mock API（/xiyou/api/v1/**）。"""
import copy
import json

import re
import threading
from urllib.parse import parse_qs, urlparse

from .fixtures import DAY, WEEK

PREFIX = "/xiyou/api/v1"
USERNAME_RE = re.compile(r"^[A-Za-z0-9_]{3,32}$")
MAX_PAYLOAD = 64 * 1024


def _json_default(value):
    return str(value)


class MockAPI:
    def __init__(self):
        self.lock = threading.RLock()
        self.reset()

    def reset(self):
        self.users = {}
        self.next_uid = 1
        self.saves = {}
        self.dev_tasks = []
        self.wallet = None
        self.wallet_error = None
        self.boards = {}
        self.notices = [
            {"id": 1, "title": "西行公告", "body": "一路向西，携手同行。", "published_at": "2026-01-10T00:00:00Z"}
        ]
        self.manifest = {"version": 0, "files": []}
        self.log = []

    # ---------- 测试种子 ----------
    def add_user(self, username, password="password123", uid=None):
        uid = uid if uid is not None else self.next_uid
        self.next_uid = max(self.next_uid, uid + 1)
        user = {
            "id": uid, "username": username, "password": password,
            "access_token": "tok_access_" + username,
            "refresh_token": "tok_refresh_" + username,
        }
        self.users[username] = user
        return user

    def set_save(self, username, slot=1, revision=0, payload=None, updated_at="2026-01-15T00:00:00Z"):
        self.saves.setdefault(username, {})[slot] = {
            "revision": revision, "payload": payload, "updated_at": updated_at,
        }

    def save_of(self, username, slot=1):
        return self.saves.get(username, {}).get(slot)

    def set_leaderboard(self, metric, season, entries):
        """entries: [(username, value), ...]"""
        self.boards[(metric, season)] = {u: v for u, v in entries}

    def requests(self, method=None, contains=None):
        out = []
        for r in self.log:
            if method and r["method"] != method:
                continue
            if contains and contains not in r["path"]:
                continue
            out.append(r)
        return out

    # ---------- 路由 ----------
    def handle(self, method, raw_path, headers):
        parsed = urlparse(raw_path)
        path = parsed.path
        query = parse_qs(parsed.query)
        headers = {str(k).lower(): v for k, v in (headers or {}).items()}
        sub = path[len(PREFIX):] if path.startswith(PREFIX) else path
        if not sub:
            sub = '/'
        body = None
        raw_body = headers.get('_raw_body')
        if raw_body:
            try:
                body = json.loads(raw_body.decode('utf-8') if isinstance(raw_body, bytes) else raw_body)
            except Exception:
                body = None
        auth_header = headers.get('authorization', '')
        token = auth_header[7:].strip() if auth_header.lower().startswith('bearer ') else ''
        user = self._user_by_token(token) if token else None
        with self.lock:
            status, data = self._route(method, sub, query, body, user)
            self.log.append({
                'method': method,
                'path': raw_path,
                'status': status,
                'auth': user['username'] if user else None,
                'body': body,
            })
            if status == 200 and method != 'GET':
                self.log[-1]['response'] = data
        return status, data

    def _user_by_token(self, token):
        for user in self.users.values():
            if user['access_token'] == token or user['refresh_token'] == token:
                return user
        return None

    @staticmethod
    def _pair(user):
        return {
            'access_token': user['access_token'],
            'refresh_token': user['refresh_token'],
            'token_type': 'bearer',
            'user': {'id': user['id'], 'username': user['username']},
        }

    def _require_auth(self, user):
        if not user:
            return None, (401, {'detail': '未登录或登录已过期'})
        return user, None

    def _trade(self, username, body):
        prices = {'peach': 50, 'revive': 200, 'attack': 150, 'guard': 150, 'xp': 300,
                  'silver': 300, 'ticket': 300, 'silver5': 150, 'silver10': 300}
        item, action = body.get('id'), body.get('action')
        w = copy.deepcopy(self.wallet)
        count = w['items'].get(item, 0)
        save = None
        if body.get('version') != w['version']:
            return 409, {'detail': '版本冲突'}
        if action == 'buy' and item in prices and prices[item] <= w['balance']:
            w['balance'] -= prices[item]
            used = w['used'].get(item, 0)
            if item in ('ticket', 'silver5', 'silver10'):
                rec = self.save_of(username)
                if body.get('revision') != rec['revision']:
                    return 409, {'detail': '进度冲突'}
                state = json.loads(rec['payload'])
                ticket = item == 'ticket'
                period, key = ('meritWeek', WEEK) if ticket else ('marketDay', DAY)
                g = state['meta']['gacha']
                if g.get(period, {}).get('id') != key:
                    g[period] = {'id': key}
                used = max(used, g[period].get(item, 0))
                g[period][item] = used + 1
                if ticket:
                    state['meta']['tickets'] += 1
                else:
                    state['charms'][item[6:]] += 1
                self.set_save(username, revision=rec['revision'] + 1, payload=json.dumps(state))
                save = self.save_of(username)
            else:
                w['items'][item] = count + 1
            w['used'][item] = used + 1
        elif action == 'use' and count:
            w['items'][item] -= 1
            if item in ('xp', 'silver'):
                w['until'][item] = w['now'] + 1800000
        else:
            return 400, {'detail': '交易无效'}
        w['version'] += 1
        self.wallet = w
        return 200, dict(w, save=save)

    def _route(self, method, sub, query, body, user):
        body = body if isinstance(body, dict) else {}

        if method == 'POST' and sub == '/auth/register':
            username = str(body.get('username') or '')
            password = str(body.get('password') or '')
            if not USERNAME_RE.match(username):
                return 400, {'detail': '用户名需 3–32 位字母数字下划线'}
            if not (8 <= len(password) <= 72):
                return 400, {'detail': '密码需 8–72 位'}
            if username in self.users:
                return 409, {'detail': '用户名已存在'}
            created = self.add_user(username, password)
            return 200, self._pair(created)

        if method == 'POST' and sub == '/auth/login':
            username = str(body.get('username') or '')
            password = str(body.get('password') or '')
            found = self.users.get(username)
            if not found or found['password'] != password:
                return 401, {'detail': '用户名或密码不正确'}
            return 200, self._pair(found)

        if method == 'POST' and sub == '/auth/refresh':
            token = str(body.get('refresh_token') or '')
            found = self._user_by_token(token) if token else None
            if not found or found['refresh_token'] != token:
                return 401, {'detail': '账号不可用'}
            return 200, self._pair(found)

        if sub.startswith('/dev/tasks'):
            if not user or user['username'] != 'lelezhangzhao':
                return 403, {'detail': '无权限'}
            if sub == '/dev/tasks/asr/sign' and method == 'POST':
                return 200, {'configured': False}
            if method == 'GET':
                return 200, {'online': True, 'tasks': self.dev_tasks}
            if sub == '/dev/tasks':
                task = dict(id='new', status='queued', messages=[], question=None, builds=[])
                self.dev_tasks.insert(0, task)
            else:
                task_id, op = sub.split('/')[-2:]
                task = next(t for t in self.dev_tasks if t['id'] == task_id)
                task['status'] = {'reply': 'running', 'cancel': 'cancelled', 'continue': 'queued',
                                  'approve': 'approved'}[op]
                task['question'] = None
            if 'text' in body:
                task['messages'].append(dict(role='user', text=body['text']))
            return 200, task

        if sub == '/save/ingots' and method in ('GET', 'POST'):
            if not user or user['username'] != 'lelezhangzhao' or not self.wallet:
                return 403, {'detail': '无元宝权限'}
            if self.wallet_error:
                return 503, {'detail': self.wallet_error}
            if method == 'GET':
                return 200, copy.deepcopy(self.wallet)
            return self._trade(user['username'], body)

        if sub == '/save' and method == 'GET':
            user, err = self._require_auth(user)
            if err:
                return err
            try:
                slot = int((query.get('slot') or ['1'])[0])
            except Exception:
                slot = 1
            if slot not in (1, 2, 3):
                return 400, {'detail': '槽位无效'}
            rec = self.save_of(user['username'], slot)
            if not rec:
                return 200, {'slot': slot, 'revision': 0, 'payload': None, 'updated_at': None}
            return 200, {
                'slot': slot, 'revision': rec['revision'],
                'payload': rec['payload'], 'updated_at': rec['updated_at'],
            }

        if sub == '/save' and method == 'PUT':
            user, err = self._require_auth(user)
            if err:
                return err
            slot = body.get('slot', 1)
            if not isinstance(slot, int) or slot not in (1, 2, 3):
                return 400, {'detail': '槽位无效'}
            revision = body.get('revision')
            if not isinstance(revision, int) or revision < 0:
                return 400, {'detail': '版本无效'}
            payload = body.get('payload')
            if not isinstance(payload, str):
                return 400, {'detail': '存档格式无效'}
            if len(payload.encode('utf-8')) > MAX_PAYLOAD:
                return 413, {'detail': '存档过大'}
            try:
                parsed = json.loads(payload)
            except Exception:
                parsed = None
            if not isinstance(parsed, dict) or not isinstance(parsed.get('stage'), int) or parsed.get('stage', 0) <= 0:
                return 400, {'detail': '存档格式无效'}
            existing = self.save_of(user['username'], slot)
            current = existing['revision'] if existing else 0
            if revision != current:
                if existing:
                    detail = {
                        'message': '存档版本冲突', 'slot': slot, 'revision': existing['revision'],
                        'payload': existing['payload'], 'updated_at': existing['updated_at'],
                    }
                else:
                    detail = {'message': '存档版本冲突', 'slot': slot, 'revision': 0, 'payload': None, 'updated_at': None}
                return 409, {'detail': detail}
            next_rev = current + 1
            self.set_save(
                user['username'], slot, revision=next_rev, payload=payload,
                updated_at='2026-01-15T12:00:00Z',
            )
            return 200, {'slot': slot, 'revision': next_rev}

        if method == 'POST' and sub == '/leaderboard/report':
            user, err = self._require_auth(user)
            if err:
                return err
            metric = str(body.get('metric') or 'power')
            season = str(body.get('season') or 's1')
            value = body.get('value')
            if not isinstance(value, (int, float)) or isinstance(value, bool):
                return 400, {'detail': '数值无效'}
            board = self.boards.setdefault((metric, season), {})
            board[user['username']] = max(board.get(user['username'], value), value)
            return 200, {'ok': True}

        if method == 'GET' and sub == '/leaderboard':
            metric = (query.get('metric') or ['power'])[0]
            season = (query.get('season') or ['s1'])[0]
            try:
                limit = max(1, min(100, int((query.get('limit') or ['10'])[0])))
            except Exception:
                limit = 10
            board = self.boards.get((metric, season), {})
            ranked = sorted(board.items(), key=lambda kv: (-kv[1], kv[0]))[:limit]
            items = [{'rank': i + 1, 'username': u, 'value': v} for i, (u, v) in enumerate(ranked)]
            return 200, {'items': items}

        if method == 'GET' and sub == '/notice':
            return 200, {'items': list(self.notices)}

        if method == 'GET' and sub == '/config/manifest':
            return 200, dict(self.manifest)

        return 404, {'detail': 'Not Found'}
