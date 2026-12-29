import base64
import hashlib
import os
import secrets
import tempfile
import time
from datetime import timedelta
from pathlib import Path
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.routing import APIRoute
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field, StrictBool, StringConstraints
from sqlalchemy import or_, select
from sqlalchemy.orm import Session
from sqlalchemy.orm.exc import StaleDataError
from starlette.concurrency import run_in_threadpool

from ..db import get_db
from ..models import DevBuild, DevTask, User, utcnow
from ..security import current_user_id

LEASE = timedelta(seconds=120)
APK_LIMIT = 160 * 1024 * 1024
IMAGE_LIMIT = 1024 * 1024
ACTIVE = ("running", "waiting", "testing", "building")
READ_ONLY_RESULTS = ("checked", "planned")
_last_seen = None


class PrivateRoute(APIRoute):
    def get_route_handler(self):
        handle = super().get_route_handler()

        async def limited(request: Request):
            if request.method == "POST" and not self.path.endswith("/apk"):
                limit = 2 * 1024 * 1024 if self.path.endswith("/tasks") else 128 * 1024
                body = bytearray()
                async for chunk in request.stream():
                    if len(body) + len(chunk) > limit:
                        raise HTTPException(413, "请求过大")
                    body.extend(chunk)
                request._body = bytes(body)
            response = await handle(request)
            response.headers["Cache-Control"] = "private, no-store"
            return response

        return limited


router = APIRouter(prefix="/dev", route_class=PrivateRoute)


def _owner(db, uid=None):
    value = os.getenv("TIANGONG_OWNER_ID", "")
    if not value.isascii() or not value.isdigit() or len(value) > 10 or not 0 < int(value) <= 2147483647:
        raise HTTPException(403, "未开放")
    user = db.get(User, int(value))
    if not user or user.disabled or user.username != "lelezhangzhao" or (uid is not None and uid != user.id):
        raise HTTPException(403, "禁止访问")
    return user.id


def require_owner(uid: int = Depends(current_user_id), db: Session = Depends(get_db)) -> int:
    return _owner(db, uid)


def require_worker(cred: HTTPAuthorizationCredentials | None = Depends(HTTPBearer(auto_error=False)),
                   db: Session = Depends(get_db)) -> int:
    token = os.getenv("TIANGONG_WORKER_TOKEN", "").strip()
    if not token or not cred or not secrets.compare_digest(token.encode(), cred.credentials.encode()):
        raise HTTPException(401, "工作凭证无效")
    return _owner(db)


Owner = Annotated[int, Depends(require_owner)]
Worker = Annotated[int, Depends(require_worker)]
DB = Annotated[Session, Depends(get_db)]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=8192)]
QuestionId = Annotated[str, StringConstraints(min_length=1, max_length=128)]


class Message(BaseModel):
    text: Text


class Create(Message):
    image: str | None = None


class Reply(BaseModel):
    question_id: QuestionId
    text: str = Field(max_length=8192)
    allow: StrictBool | None = None


class Question(Message):
    id: QuestionId = Field(default_factory=lambda: uuid4().hex)
    kind: Literal["single", "multi", "text", "permission"]
    options: list[Annotated[str, Field(min_length=1, max_length=256)]] = Field(default_factory=list, max_length=32)


class Event(BaseModel):
    lease: str = Field(min_length=1, max_length=128)
    status: Literal["running", "waiting", "testing", "building", "failed", "checked", "planned"] | None = None
    text: Text | None = None
    question: Question | None = None


def _commit(db):
    try:
        db.commit()
    except StaleDataError:
        db.rollback()
        raise HTTPException(409, "任务已更新，请刷新")


def _get(db, uid, task_id):
    task = db.get(DevTask, task_id, populate_existing=True)
    if not task or task.user_id != uid or task.id != task_id:
        raise HTTPException(404, "任务不存在")
    return task


def _view(task, builds):
    expired = task.status in ACTIVE and task.expires <= utcnow()
    return {"id": task.id, "status": "queued" if expired else task.status,
            "messages": task.messages, "question": None if expired else task.question,
            "builds": [{"id": b.id, "sha256": b.sha256} for b in builds]}


def _result(db, task):
    builds = db.scalars(select(DevBuild).where(DevBuild.task_id == task.id).order_by(DevBuild.created_at)).all()
    return _view(task, builds)


def _append(task, role, text):
    if sum(len(m["text"]) for m in task.messages) + len(text) > 131072 or len(task.messages) >= 512:
        raise HTTPException(413, "任务对话过长")
    task.messages = [*task.messages, {"role": role, "text": text}]


@router.get("/tasks")
def tasks(uid: Owner, db: DB):
    rows = db.scalars(select(DevTask).where(DevTask.user_id == uid).order_by(DevTask.queued_at.desc())).all()
    builds = {t.id: [] for t in rows}
    for build in db.scalars(select(DevBuild).where(DevBuild.task_id.in_(builds.keys())).order_by(DevBuild.created_at)):
        builds[build.task_id].append(build)
    return {"online": _last_seen is not None and time.monotonic() - _last_seen < LEASE.total_seconds(),
            "tasks": [_view(t, builds[t.id]) for t in rows]}


def _check_image(image):
    mime, _, data = image.partition(";base64,")
    if len(data) > 4 * ((IMAGE_LIMIT + 2) // 3):
        raise HTTPException(413, "图片过大")
    try:
        raw = base64.b64decode(data, validate=True)
    except ValueError:
        raise HTTPException(422, "图片编码错误")
    if len(raw) > IMAGE_LIMIT:
        raise HTTPException(413, "图片过大")
    if not ((mime == "data:image/png" and raw.startswith(b"\x89PNG\r\n\x1a\n")) or
            (mime == "data:image/jpeg" and raw.startswith(b"\xff\xd8\xff")) or
            (mime == "data:image/webp" and raw.startswith(b"RIFF") and raw[8:12] == b"WEBP")):
        raise HTTPException(422, "图片格式错误")


@router.post("/tasks")
def create(body: Create, uid: Owner, db: DB):
    if body.image is not None:
        _check_image(body.image)
    task = DevTask(id=uuid4().hex, user_id=uid, messages=[{"role": "user", "text": body.text}], image=body.image)
    db.add(task)
    _commit(db)
    return _view(task, [])


@router.post("/tasks/{task_id}/reply")
def reply(task_id: str, body: Reply, uid: Owner, db: DB):
    task = _get(db, uid, task_id)
    if task.status != "waiting" or task.expires <= utcnow() or task.question["id"] != body.question_id:
        raise HTTPException(409, "问题已失效")
    permission = task.question["kind"] == "permission"
    if permission != (body.allow is not None) or (not permission and not body.text.strip()):
        raise HTTPException(422, "答复类型错误")
    _append(task, "user", body.text or ("允许" if body.allow else "拒绝"))
    task.answer, task.question, task.status = body.model_dump(), None, "running"
    _commit(db)
    return _result(db, task)


@router.post("/tasks/{task_id}/cancel")
def cancel(task_id: str, uid: Owner, db: DB):
    task = _get(db, uid, task_id)
    if task.status not in (*ACTIVE, "queued", "ready"):
        raise HTTPException(409, "不可取消")
    task.status, task.question, task.answer = "cancelled", None, None
    _commit(db)
    return _result(db, task)


@router.post("/tasks/{task_id}/approve")
def approve(task_id: str, uid: Owner, db: DB):
    task = _get(db, uid, task_id)
    if task.status != "ready":
        raise HTTPException(409, "没有待审批的构建")
    task.status = "approved"
    _commit(db)
    return _result(db, task)


@router.post("/tasks/{task_id}/continue")
def resume(task_id: str, body: Message, uid: Owner, db: DB):
    task = _get(db, uid, task_id)
    if task.status not in ("ready", "approved", "failed", "cancelled", *READ_ONLY_RESULTS):
        raise HTTPException(409, "任务尚未结束")
    _append(task, "user", body.text)
    task.status, task.queued_at = "queued", utcnow()
    task.lease_hash = task.expires = None
    _commit(db)
    return _result(db, task)


def _digest(lease):
    return hashlib.sha256(lease.encode()).hexdigest()


@router.post("/worker/claim")
def claim(uid: Worker, db: DB):
    global _last_seen
    _last_seen = time.monotonic()
    task = db.scalar(select(DevTask).where(DevTask.user_id == uid, or_(
        DevTask.status == "queued", (DevTask.status.in_(ACTIVE)) & (DevTask.expires <= utcnow())
    )).order_by(DevTask.queued_at).limit(1).with_for_update(skip_locked=True))
    if not task:
        db.commit()
        return {"task": None, "lease": ""}
    lease = secrets.token_urlsafe(32)
    task.status, task.lease_hash, task.expires = "running", _digest(lease), utcnow() + LEASE
    task.question = task.answer = None
    _commit(db)
    return {"task": {**_result(db, task), "image": task.image}, "lease": lease}


def _leased(db, uid, task_id, lease):
    task = _get(db, uid, task_id)
    if not task.lease_hash or not secrets.compare_digest(task.lease_hash, _digest(lease)) or task.expires <= utcnow():
        raise HTTPException(409, "租约无效或过期")
    return task


@router.post("/worker/{task_id}/event")
def event(task_id: str, body: Event, uid: Worker, db: DB):
    global _last_seen
    task = _leased(db, uid, task_id, body.lease)
    _last_seen = time.monotonic()
    if task.status not in ACTIVE:
        if task.status == "ready":
            task.expires = utcnow() + LEASE
        elif task.status == "approved":
            # 验收结果只交付给原构建租约一次，不能被重放。
            task.lease_hash = task.expires = None
        _commit(db)
        return {"status": task.status, "answer": None}
    if (body.status == "waiting") != (body.question is not None):
        raise HTTPException(422, "等待状态必须附问题")
    if body.status and (task.status == "waiting" or task.answer) and body.status != "failed":
        raise HTTPException(409, "请先完成问答")
    if body.status in READ_ONLY_RESULTS:
        if task.status != "running" or task.question is not None:
            raise HTTPException(409, "当前不能结束只读任务")
        if not body.text:
            raise HTTPException(422, "缺少只读任务结果")
    if body.question:
        q = body.question
        if q.id in task.question_ids:
            raise HTTPException(409, "问题编号重复")
        if q.kind in ("single", "multi") and not q.options:
            raise HTTPException(422, "缺少选项")
        task.question_ids = [*task.question_ids, q.id]
        task.question = q.model_dump()
        _append(task, "assistant", q.text)
    if body.text and (not body.question or body.text != body.question.text):
        _append(task, "assistant", body.text)
    if body.status:
        task.status = body.status
    if task.status == "failed":
        task.question = task.answer = None
    answer, task.answer = task.answer, None
    if task.status in READ_ONLY_RESULTS:
        task.lease_hash = task.expires = None
    else:
        task.expires = utcnow() + LEASE
    _commit(db)
    return {"status": task.status, "answer": answer}


def _directory():
    return Path(os.getenv("TIANGONG_APK_DIR") or "~/tiangong-apks").expanduser()


def _upload_task(db, uid, task_id, lease):
    task = _leased(db, uid, task_id, lease)
    if task.status not in ("running", "testing", "building") or task.answer:
        raise HTTPException(409, "当前不能上传")
    return task


def _publish(db, uid, task_id, lease, build):
    task = _upload_task(db, uid, task_id, lease)
    task.status, task.expires = "ready", utcnow() + LEASE
    db.add(build)
    _commit(db)
    return task


@router.post("/worker/{task_id}/apk")
async def apk(task_id: str, request: Request, uid: Worker, db: DB, x_lease: str = Header(max_length=128)):
    await run_in_threadpool(_upload_task, db, uid, task_id, x_lease)
    # 不在网络传输期间持有数据库快照，发布前重新校验租约及取消状态。
    await run_in_threadpool(db.rollback)
    directory = _directory()
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    digest = hashlib.sha256()
    size = 0
    signature = b""
    with tempfile.NamedTemporaryFile(dir=directory) as stream:
        async for chunk in request.stream():
            size += len(chunk)
            if size > APK_LIMIT:
                raise HTTPException(413, "安装包过大")
            signature += chunk[:4 - len(signature)]
            digest.update(chunk)
            await run_in_threadpool(stream.write, chunk)
        if signature != b"PK\x03\x04":
            raise HTTPException(422, "安装包格式错误")
        await run_in_threadpool(stream.flush)
        build = DevBuild(id=uuid4().hex, task_id=task_id, sha256=digest.hexdigest())
        path = directory / (build.id + ".apk")
        os.link(stream.name, path)
        try:
            task = await run_in_threadpool(_publish, db, uid, task_id, x_lease, build)
        except Exception:
            path.unlink(missing_ok=True)
            raise
    return await run_in_threadpool(_result, db, task)


@router.get("/builds/{build_id}/download")
def download(build_id: str, uid: Owner, db: DB):
    build = db.get(DevBuild, build_id)
    if not build or build.id != build_id:
        raise HTTPException(404, "构建不存在")
    _get(db, uid, build.task_id)
    path = _directory() / (build.id + ".apk")
    if not path.is_file():
        raise HTTPException(404, "安装包不存在")
    return FileResponse(path, filename=path.name, media_type="application/vnd.android.package-archive")
