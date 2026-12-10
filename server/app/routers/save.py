import json

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..models import Save, utcnow
from ..security import current_user_id

router = APIRouter(prefix="/save", tags=["save"])


class SaveBody(BaseModel):
    slot: int = 1
    payload: str
    revision: int = 0
    device_id: str = ""


def _check_slot(slot: int) -> None:
    if not 1 <= slot <= 3:
        raise HTTPException(status_code=400, detail="slot 只能是 1–3")


@router.get("")
def get_save(
    slot: int = 1,
    user_id: int = Depends(current_user_id),
    db: Session = Depends(get_db),
) -> dict:
    _check_slot(slot)
    row = db.scalar(select(Save).where(Save.user_id == user_id, Save.slot == slot))
    if row is None:
        return {"slot": slot, "revision": 0, "payload": None, "updated_at": None}
    return {
        "slot": slot,
        "revision": row.revision,
        "payload": row.payload,
        "updated_at": row.updated_at.isoformat(),
    }


@router.put("")
def put_save(
    body: SaveBody,
    user_id: int = Depends(current_user_id),
    db: Session = Depends(get_db),
) -> dict:
    _check_slot(body.slot)
    if len(body.payload.encode("utf-8")) > get_settings().max_save_bytes:
        raise HTTPException(status_code=413, detail="存档超过大小上限")
    try:
        json.loads(body.payload)
    except json.JSONDecodeError:
        raise HTTPException(status_code=400, detail="payload 必须是 JSON 字符串")

    row = db.scalar(select(Save).where(Save.user_id == user_id, Save.slot == body.slot))
    if row is None:
        if body.revision != 0:
            raise HTTPException(status_code=409, detail={"message": "存档版本冲突", "revision": 0, "payload": None})
        row = Save(
            user_id=user_id,
            slot=body.slot,
            payload=body.payload,
            revision=1,
            device_id=body.device_id[:64],
        )
        db.add(row)
    else:
        if body.revision != row.revision:
            raise HTTPException(
                status_code=409,
                detail={"message": "存档版本冲突", "revision": row.revision, "payload": row.payload},
            )
        row.payload = body.payload
        row.revision += 1
        row.device_id = body.device_id[:64]
        row.updated_at = utcnow()
    db.commit()
    return {"slot": row.slot, "revision": row.revision}
