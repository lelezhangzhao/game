"""进程内滑动窗口限流。

多 worker 部署下各进程独立计数，仅进程内有效，属于 v0 防护方案；
正式环境应改用 Redis 等共享存储做分布式限流。
"""

import time
from threading import Lock

from fastapi import HTTPException, Request

WINDOW_SECONDS = 60
MAX_REQUESTS = 10

_hits: dict[str, list[float]] = {}
_lock = Lock()


def _client_host(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def check(scene: str, request: Request, username: str) -> None:
    """同一场景 + 用户名 + 客户端 IP 在 60 秒内最多 10 次。"""
    key = f"{scene}:{username}:{_client_host(request)}"
    now = time.monotonic()
    with _lock:
        stamps = [t for t in _hits.get(key, []) if now - t < WINDOW_SECONDS]
        if len(stamps) >= MAX_REQUESTS:
            _hits[key] = stamps
            raise HTTPException(status_code=429, detail="请求过于频繁，请稍后再试")
        stamps.append(now)
        _hits[key] = stamps


def reset() -> None:
    """清空全部计数，仅供测试使用。"""
    with _lock:
        _hits.clear()
