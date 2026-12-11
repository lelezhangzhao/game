import re

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import ratelimit
from ..db import get_db
from ..models import User, utcnow
from ..security import decode_token, hash_password, issue_token, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])
USERNAME_RE = re.compile(r"^[A-Za-z0-9_]{3,32}$")


class Credentials(BaseModel):
    username: str
    password: str

    @field_validator("password")
    @classmethod
    def _password_length(cls, value: str) -> str:
        if not 8 <= len(value) <= 72:
            raise ValueError("密码需 8–72 位")
        return value


class RefreshBody(BaseModel):
    refresh_token: str


def _token_pair(user: User) -> dict:
    return {
        "access_token": issue_token(user.id, "access"),
        "refresh_token": issue_token(user.id, "refresh"),
        "token_type": "bearer",
        "user": {"id": user.id, "username": user.username},
    }


@router.post("/register")
def register(body: Credentials, request: Request, db: Session = Depends(get_db)) -> dict:
    ratelimit.check("register", request, body.username)
    if not USERNAME_RE.match(body.username):
        raise HTTPException(status_code=400, detail="用户名需 3–32 位字母数字下划线")
    if db.scalar(select(User).where(User.username == body.username)) is not None:
        raise HTTPException(status_code=409, detail="用户名已存在")
    user = User(username=body.username, password_hash=hash_password(body.password))
    db.add(user)
    db.commit()
    db.refresh(user)
    return _token_pair(user)


@router.post("/login")
def login(body: Credentials, request: Request, db: Session = Depends(get_db)) -> dict:
    ratelimit.check("login", request, body.username)
    user = db.scalar(select(User).where(User.username == body.username))
    if user is None or user.disabled or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="用户名或密码不正确")
    user.last_login_at = utcnow()
    db.commit()
    return _token_pair(user)


@router.post("/refresh")
def refresh(body: RefreshBody, db: Session = Depends(get_db)) -> dict:
    user_id = decode_token(body.refresh_token, "refresh")
    user = db.get(User, user_id)
    if user is None or user.disabled:
        raise HTTPException(status_code=401, detail="账号不可用")
    return _token_pair(user)
