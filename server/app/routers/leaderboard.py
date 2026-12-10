from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Score, User, utcnow
from ..security import current_user_id

router = APIRouter(prefix="/leaderboard", tags=["leaderboard"])


class ReportBody(BaseModel):
    metric: str = "power"
    season: str = "s1"
    value: int


@router.post("/report")
def report(
    body: ReportBody,
    user_id: int = Depends(current_user_id),
    db: Session = Depends(get_db),
) -> dict:
    metric = body.metric[:32]
    season = body.season[:16]
    row = db.scalar(
        select(Score).where(
            Score.user_id == user_id,
            Score.metric == metric,
            Score.season == season,
        )
    )
    if row is None:
        row = Score(user_id=user_id, metric=metric, season=season, value=max(0, body.value))
        db.add(row)
    elif body.value > row.value:
        row.value = body.value
        row.updated_at = utcnow()
    db.commit()
    return {"metric": metric, "season": season, "value": row.value}


@router.get("")
def top(
    metric: str = "power",
    season: str = "s1",
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> dict:
    rows = db.execute(
        select(Score.value, User.username)
        .join(User, User.id == Score.user_id)
        .where(Score.metric == metric[:32], Score.season == season[:16])
        .order_by(desc(Score.value))
        .limit(limit)
    ).all()
    return {
        "items": [
            {"rank": index + 1, "username": username, "value": value}
            for index, (value, username) in enumerate(rows)
        ]
    }
