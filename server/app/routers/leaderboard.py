"""排行榜接口。

注意：value 由客户端上报，客户端上报值不可信，正式防作弊需服务端校验
（如战斗回放校验、分数增长速率风控等），当前仅做范围截断与格式约束。
"""

import re

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Score, User, utcnow
from ..security import current_user_id

router = APIRouter(prefix="/leaderboard", tags=["leaderboard"])
METRIC_RE = re.compile(r"^[A-Za-z0-9_-]{1,32}$")
VALUE_MAX = 1_000_000_000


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
    if not METRIC_RE.match(body.metric):
        raise HTTPException(status_code=400, detail="metric 格式非法")
    metric = body.metric[:32]
    season = body.season[:16]
    value = min(max(body.value, 0), VALUE_MAX)
    row = db.scalar(
        select(Score).where(
            Score.user_id == user_id,
            Score.metric == metric,
            Score.season == season,
        )
    )
    if row is None:
        row = Score(user_id=user_id, metric=metric, season=season, value=value)
        db.add(row)
    elif value > row.value:
        row.value = value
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
