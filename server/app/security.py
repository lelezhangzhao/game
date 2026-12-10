import base64
import hashlib
import time
import uuid

import bcrypt
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .config import get_settings

_bearer = HTTPBearer(auto_error=False)


def _prehash(password: str) -> bytes:
    # bcrypt 只取前 72 字节；先做 sha256 再 base64，长密码也不会被截断
    return base64.b64encode(hashlib.sha256(password.encode("utf-8")).digest())


def hash_password(password: str) -> str:
    return bcrypt.hashpw(_prehash(password), bcrypt.gensalt(rounds=12)).decode()


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(_prehash(password), hashed.encode())
    except ValueError:
        return False


def issue_token(user_id: int, kind: str, ttl: int | None = None) -> str:
    settings = get_settings()
    if ttl is None:
        ttl = settings.access_ttl if kind == "access" else settings.refresh_ttl
    now = int(time.time())
    payload = {
        "sub": str(user_id),
        "typ": kind,
        "iat": now,
        "exp": now + ttl,
        "jti": uuid.uuid4().hex,
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def decode_token(token: str, kind: str) -> int:
    try:
        payload = jwt.decode(token, get_settings().jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="凭证无效或已过期")
    if payload.get("typ") != kind:
        raise HTTPException(status_code=401, detail="凭证类型不符")
    return int(payload["sub"])


def current_user_id(cred: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> int:
    if cred is None or cred.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="需要登录")
    return decode_token(cred.credentials, "access")
