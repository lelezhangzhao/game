import hashlib
import secrets
from datetime import timedelta

import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models import DevTask, User, utcnow
from app.routers import dev
from app.security import issue_token

ROOT = "/api/v1/dev"
APK = b"PK\x03\x04test"


@pytest.fixture
def owner(db_session, monkeypatch, tmp_path):
    user = User(username="lelezhangzhao", password_hash="unused")
    db_session.add(user)
    db_session.commit()
    monkeypatch.setenv("TIANGONG_OWNER_ID", str(user.id))
    monkeypatch.setenv("TIANGONG_APK_DIR", str(tmp_path))
    monkeypatch.setattr(dev, "_last_seen", None)
    return {"Authorization": "Bearer " + issue_token(user.id, "access")}


@pytest.fixture
def worker(monkeypatch):
    token = secrets.token_urlsafe()
    monkeypatch.setenv("TIANGONG_WORKER_TOKEN", token)
    return {"Authorization": "Bearer " + token}


@pytest.fixture
def job(client, owner, worker):
    assert client.get(ROOT + "/tasks", headers=owner).json() == {"online": False, "tasks": []}
    image = "data:image/png;base64,iVBORw0KGgo="
    task = client.post(ROOT + "/tasks", headers=owner, json={"text": "新任务", "image": image}).json()
    assert task["status"] == "queued" and "image" not in task
    data = client.post(ROOT + "/worker/claim", headers=worker, json={}).json()
    assert data["task"] == {**task, "image": image, "status": "running"}
    assert client.post(ROOT + "/worker/claim", headers=worker, json={}).json()["task"] is None
    assert client.get(ROOT + "/tasks", headers=owner).json()["online"]
    return task["id"], data["lease"]


def test_fail_closed(client, db_session, owner, worker, monkeypatch):
    url = ROOT + "/tasks"
    assert client.get(url).status_code == 401
    assert client.get(url, headers=worker).status_code == 401
    assert client.post(ROOT + "/worker/claim", headers=owner).status_code == 401
    monkeypatch.delenv("TIANGONG_WORKER_TOKEN")
    assert client.post(ROOT + "/worker/claim", headers=worker).status_code == 401
    for value in ("", "2", "invalid"):
        monkeypatch.setenv("TIANGONG_OWNER_ID", value)
        assert client.get(url, headers=owner).status_code == 403
    monkeypatch.setenv("TIANGONG_OWNER_ID", "1")
    user = db_session.get(User, 1)
    user.disabled = True
    db_session.commit()
    assert client.get(url, headers=owner).status_code == 403
    user.disabled, user.username = False, user.username.upper()
    db_session.commit()
    assert client.get(url, headers=owner).status_code == 403


@pytest.mark.parametrize("kind", ["single", "multi", "text", "permission"])
def test_reply_once(client, owner, worker, job, kind):
    tid, lease = job
    event = ROOT + f"/worker/{tid}/event"
    reply = ROOT + f"/tasks/{tid}/reply"
    q = {"id": "q", "kind": kind, "text": "选择", "options": ["A", "B"]}
    ask = {"lease": lease, "status": "waiting", "question": q}
    assert client.post(event, headers=worker, json=ask).json()["status"] == "waiting"
    answer = {"question_id": "q", "text": "A", "allow": False if kind == "permission" else None}
    assert client.post(reply, headers=owner, json={**answer, "question_id": "old"}).status_code == 409
    assert client.post(reply, headers=owner, json={**answer, "allow": "false"}).status_code == 422
    assert client.post(reply, headers=owner, json=answer).json()["status"] == "running"
    assert client.post(reply, headers=owner, json=answer).status_code == 409
    for expected in (answer, None):
        assert client.post(event, headers=worker, json={"lease": lease}).json() == {
            "status": "running", "answer": expected}
    assert client.post(event, headers=worker, json=ask).status_code == 409


@pytest.mark.parametrize("terminal", ["checked", "planned"])
def test_read_only_result(client, db_session, owner, worker, job, terminal):
    tid, lease = job
    event = ROOT + f"/worker/{tid}/event"
    url = ROOT + f"/tasks/{tid}"
    body = {"lease": lease, "status": terminal}
    for invalid in (body, {**body, "text": "  "}):
        assert client.post(event, headers=worker, json=invalid).status_code == 422
    body["text"] = "链路正常" if terminal == "checked" else "方案：先修改接口，再更新客户端"
    assert client.post(event, headers=worker, json=body).json() == {"status": terminal, "answer": None}
    task = db_session.get(DevTask, tid)
    assert task.lease_hash is None and task.expires is None
    result, = client.get(ROOT + "/tasks", headers=owner).json()["tasks"]
    assert result["status"] == terminal and result["builds"] == []
    assert result["messages"][-1] == {"role": "assistant", "text": body["text"]}
    assert client.post(event, headers=worker, json=body).status_code == 409
    assert client.post(url + "/approve", headers=owner).status_code == 409
    assert client.post(ROOT + "/worker/claim", headers=worker).json()["task"] is None
    resumed = client.post(url + "/continue", headers=owner, json={"text": "继续"}).json()
    assert resumed["status"] == "queued" and resumed["builds"] == []


@pytest.mark.parametrize("terminal", ["checked", "planned"])
def test_read_only_result_requires_running_without_pending_reply(client, owner, worker, job, terminal):
    tid, lease = job
    event = ROOT + f"/worker/{tid}/event"
    finish = {"lease": lease, "status": terminal, "text": "检查完成"}
    for status in ("testing", "building", "waiting"):
        body = {"lease": lease, "status": status}
        if status == "waiting":
            body["question"] = {"id": "q", "kind": "text", "text": "检查什么？"}
        assert client.post(event, headers=worker, json=body).json()["status"] == status
        assert client.post(event, headers=worker, json=finish).status_code == 409
    answer = {"question_id": "q", "text": "链路"}
    assert client.post(ROOT + f"/tasks/{tid}/reply", headers=owner, json=answer).json()["status"] == "running"
    assert client.post(event, headers=worker, json=finish).status_code == 409
    assert client.post(event, headers=worker, json={"lease": lease}).json()["answer"]["text"] == "链路"
    assert client.post(event, headers=worker, json=finish).json()["status"] == terminal


def test_expiry_cancel(client, db_session, owner, worker, job):
    tid, lease = job
    event = ROOT + f"/worker/{tid}/event"
    url = ROOT + f"/tasks/{tid}"
    ask = {"lease": lease, "status": "waiting", "question": {"kind": "permission", "id": "q", "text": "允许?"}}
    assert client.post(event, headers=worker, json=ask).status_code == 200
    db_session.get(DevTask, tid).expires = utcnow() - timedelta(seconds=1)
    db_session.commit()
    reply = {"question_id": "q", "text": "yes", "allow": True}
    assert client.post(url + "/reply", headers=owner, json=reply).status_code == 409
    assert client.post(event, headers=worker, json={"lease": lease}).status_code == 409
    new = client.post(ROOT + "/worker/claim", headers=worker).json()
    assert new["task"]["question"] is None and new["lease"] != lease
    assert client.post(event, headers=worker, json={"lease": lease}).status_code == 409
    assert client.post(event, headers=worker, json={**ask, "lease": new["lease"]}).status_code == 409
    assert client.post(url + "/cancel", headers=owner).json()["status"] == "cancelled"
    assert client.post(event, headers=worker, json={"lease": new["lease"]}).json()["status"] == "cancelled"
    headers = {**worker, "X-Lease": new["lease"]}
    assert client.post(ROOT + f"/worker/{tid}/apk", headers=headers, content=APK).status_code == 409


def test_build(client, owner, worker, job, tmp_path, monkeypatch, auth_headers):
    tid, lease = job
    upload = ROOT + f"/worker/{tid}/apk"
    url = ROOT + f"/tasks/{tid}"
    for status in ("testing", "building"):
        assert client.post(ROOT + f"/worker/{tid}/event", headers=worker,
                           json={"lease": lease, "status": status, "text": status}).json()["status"] == status
    headers = {**worker, "X-Lease": lease}
    assert client.post(upload, headers=headers, content=b"invalid").status_code == 422
    monkeypatch.setattr(dev, "APK_LIMIT", len(APK))
    assert client.post(upload, headers=headers, content=APK + b"x").status_code == 413
    assert not list(tmp_path.iterdir())
    task = client.post(upload, headers=headers, content=APK).json()
    assert task["status"] == "ready"
    assert client.post(upload, headers=headers, content=APK).status_code == 409
    build, = task["builds"]
    assert build["sha256"] == hashlib.sha256(APK).hexdigest()
    path = ROOT + f"/builds/{build['id']}/download"
    assert client.get(path, headers=auth_headers).status_code == 403
    response = client.get(path, headers=owner)
    assert response.content == APK and "no-store" in response.headers["cache-control"]
    assert client.post(url + "/approve", headers=owner).json()["status"] == "approved"
    assert client.post(url + "/approve", headers=owner).status_code == 409
    event = ROOT + f"/worker/{tid}/event"
    assert client.post(event, headers=worker, json={"lease": lease}).json()["status"] == "approved"
    assert client.post(event, headers=worker, json={"lease": lease}).status_code == 409
    resumed = client.post(url + "/continue", headers=owner, json={"text": "再改"}).json()
    assert resumed["status"] == "queued" and resumed["builds"] == [build]
    assert client.post(upload, headers=headers, content=APK).status_code == 409


def test_limits(client, owner):
    url = ROOT + "/tasks"
    for body in ({"text": " "}, {"text": "x" * 8193}, {"text": "x", "image": "data:image/svg+xml;base64,QQ=="}):
        assert client.post(url, headers=owner, json=body).status_code == 422
    assert client.post(url, headers=owner, json={"text": "a" * 2097152}).status_code == 413


def test_concurrent_write(db_session, job):
    tid, _ = job
    with Session(db_session.get_bind()) as other:
        stale = other.get(DevTask, tid)
        db_session.get(DevTask, tid).status = "cancelled"
        db_session.commit()
        stale.status = "building"
        with pytest.raises(HTTPException) as exc:
            dev._commit(other)
        assert exc.value.status_code == 409
        assert other.get(DevTask, tid).status == "cancelled"
