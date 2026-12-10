import os
from functools import lru_cache


class Settings:
    """进程级配置，全部来自 systemd EnvironmentFile（服务器 server/.env）。"""

    def __init__(self) -> None:
        dsn = os.environ.get("XIYOU_DB_DSN")
        secret = os.environ.get("XIYOU_JWT_SECRET")
        if not dsn or not secret:
            raise RuntimeError("缺少 XIYOU_DB_DSN / XIYOU_JWT_SECRET 环境变量")
        self.db_dsn = dsn
        self.jwt_secret = secret
        self.access_ttl = int(os.environ.get("XIYOU_ACCESS_TTL", "1800"))
        self.refresh_ttl = int(os.environ.get("XIYOU_REFRESH_TTL", "2592000"))
        self.max_save_bytes = int(os.environ.get("XIYOU_MAX_SAVE_BYTES", "262144"))


@lru_cache
def get_settings() -> Settings:
    return Settings()
