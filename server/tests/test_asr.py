import base64
import hmac
import secrets
import time
from urllib.parse import parse_qsl, urlsplit

from app.main import app
from app.routers.dev import require_owner

PATH = '/api/v1/dev/tasks/asr/sign'


def test_private_and_optional(client, auth_headers, monkeypatch):
    monkeypatch.delenv('TIANGONG_OWNER_ID', raising=False)
    monkeypatch.delenv('XIYOU_ASR_SECRET_KEY', raising=False)
    assert client.post(PATH).status_code == 401
    assert client.post(PATH, headers=auth_headers).status_code == 403
    app.dependency_overrides[require_owner] = lambda: 1
    response = client.post(PATH)
    assert response.json() == {'configured': False}
    assert response.headers['cache-control'] == 'no-store'


def test_stream_ticket(client, monkeypatch):
    key = secrets.token_hex()
    monkeypatch.setenv('XIYOU_ASR_APP_ID', '1234')
    monkeypatch.setenv('XIYOU_ASR_SECRET_ID', 'test')
    monkeypatch.setenv('XIYOU_ASR_SECRET_KEY', key)
    app.dependency_overrides[require_owner] = lambda: 1
    response = client.post(PATH)
    assert response.headers['cache-control'] == 'no-store'
    assert key not in response.text
    url = urlsplit(response.json()['url'])
    assert (url.scheme, url.netloc, url.path) == ('wss', 'asr.cloud.tencent.com', '/asr/v2/1234')
    args = dict(parse_qsl(url.query))
    mac = base64.b64decode(args.pop('signature'), validate=True)
    assert 0 < int(args['expired']) - time.time() <= 60
    assert args['voice_format'] == '1' and args['engine_model_type'] == '16k_zh'
    assert '护法圈' in args['hotword_list']
    data = url.netloc + url.path + '?' + '&'.join(k + '=' + args[k] for k in sorted(args))
    assert mac == hmac.digest(key.encode(), data.encode(), 'sha1')
    assert args['voice_id'] not in client.post(PATH).text
    for _ in range(8):
        assert client.post(PATH).status_code == 200
    assert client.post(PATH).status_code == 429
