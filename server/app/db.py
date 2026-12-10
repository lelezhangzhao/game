from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import get_settings


class Base(DeclarativeBase):
    pass


_engine = None
_session_factory = None


def _ensure() -> None:
    """懒加载引擎：alembic 场景不需要先导入应用环境。"""
    global _engine, _session_factory
    if _engine is None:
        _engine = create_engine(
            get_settings().db_dsn,
            pool_pre_ping=True,
            pool_size=5,
            max_overflow=2,
            pool_recycle=1800,
        )
        _session_factory = sessionmaker(bind=_engine, autoflush=False, expire_on_commit=False)


def get_db():
    _ensure()
    db = _session_factory()
    try:
        yield db
    finally:
        db.close()
