from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Notice

router = APIRouter(prefix="/notice", tags=["notice"])


@router.get("")
def list_notices(limit: int = 20, db: Session = Depends(get_db)) -> dict:
    limit = max(1, min(limit, 50))
    rows = db.scalars(
        select(Notice)
        .where(Notice.active.is_(True))
        .order_by(Notice.published_at.desc())
        .limit(limit)
    ).all()
    return {
        "items": [
            {
                "id": row.id,
                "title": row.title,
                "body": row.body,
                "published_at": row.published_at.isoformat(),
            }
            for row in rows
        ]
    }
