import json
import time
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, StrictInt
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..models import IngotWallet, Save, User, utcnow
from ..security import current_user_id

router = APIRouter(prefix="/save", tags=["save"])
GOODS = {
    "peach": (50, 10), "revive": (200, 3), "attack": (150, 5), "guard": (150, 5),
    "xp": (300, 2), "silver": (300, 2),
    "ticket": (300, 3), "silver5": (150, 2), "silver10": (300, 1),
}
SHARED = {"ticket", "silver5", "silver10"}


class Trade(BaseModel):
    action: Literal["buy", "use"]
    id: str
    version: StrictInt
    revision: StrictInt | None = None


def _owner(user_id: int = Depends(current_user_id), db: Session = Depends(get_db)) -> int:
    user = db.get(User, user_id)
    if not user or user.disabled or user.username != "lelezhangzhao":
        raise HTTPException(403, "无元宝钱包权限")
    return user_id


def _snapshot(wallet: IngotWallet) -> dict:
    now = time.time_ns() // 1_000_000
    day = (now + 3 * 3600_000) // 86400_000
    week = f"W{(day + 3) // 7}"
    state = json.loads(wallet.state)
    used = dict.fromkeys(GOODS, 0)
    if state.get("day") == str(day):
        used.update(state["used"])
    if state.get("week") == week:
        used["ticket"] = state["used"]["ticket"]
    return {
        "balance": wallet.balance, "version": wallet.version, "now": now,
        "items": {k: state.get("items", {}).get(k, 0) for k in GOODS if k not in SHARED},
        "until": state.get("until", {"xp": 0, "silver": 0}),
        "used": used,
        "day": str(day), "week": week,
    }


@router.get("/ingots")
def get_ingots(user_id: int = Depends(_owner), db: Session = Depends(get_db)) -> dict:
    # 固定主键令并发首领及同名重建账号都不能重复发放。
    wallet = db.get(IngotWallet, 1)
    if wallet is None:
        wallet = IngotWallet(id=1, user_id=user_id)
        db.add(wallet)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            wallet = db.get(IngotWallet, 1)
            if wallet is None:
                raise
    if wallet.user_id != user_id:
        raise HTTPException(403, "钱包已绑定其他账号")
    result = _snapshot(wallet)
    del result["day"], result["week"]
    return result


def _grant(db: Session, user_id: int, body: Trade, result: dict) -> dict:
    row = db.scalar(select(Save).where(Save.user_id == user_id, Save.slot == 1))
    if not row or row.revision != body.revision:
        raise HTTPException(409, "请先同步云存档")
    item = body.id
    ticket = item == "ticket"
    period = "meritWeek" if ticket else "marketDay"
    key = result["week" if ticket else "day"]
    try:
        data = json.loads(row.payload)
        meta = data.setdefault("meta", {})
        gacha = meta.setdefault("gacha", {})
        if gacha.get(period, {}).get("id") != key:
            gacha[period] = {"id": key}
        bucket = gacha[period]
        target, field = (meta, "tickets") if ticket else (data.setdefault("charms", {}), item[6:])
        count, stock = bucket.get(item, 0), target.get(field, 0)
        if any(type(n) is not int or n < 0 for n in (count, stock)):
            raise ValueError
        count = max(count, result["used"][item])
        if count >= GOODS[item][1]:
            raise HTTPException(400, "已达共享限购上限")
        result["used"][item] = count
        bucket[item] = count + 1
        target[field] = stock + 1
        payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        if len(payload.encode()) > get_settings().max_save_bytes:
            raise HTTPException(413, "存档超过大小上限")
    except (ValueError, AttributeError, RecursionError):
        raise HTTPException(400, "云存档格式错误")
    changed = db.execute(update(Save).where(Save.id == row.id, Save.revision == body.revision)
                         .values(payload=payload, revision=body.revision + 1, updated_at=utcnow()))
    if changed.rowcount != 1:
        db.rollback()
        raise HTTPException(409, "存档版本冲突")
    return {"revision": body.revision + 1, "payload": payload}


@router.post("/ingots")
def trade(body: Trade, user_id: int = Depends(_owner), db: Session = Depends(get_db)) -> dict:
    wallet = db.get(IngotWallet, 1)
    if wallet and wallet.user_id != user_id:
        raise HTTPException(403, "钱包已绑定其他账号")
    if not wallet or wallet.version != body.version:
        raise HTTPException(409, "请刷新钱包")
    item = body.id
    if item not in GOODS:
        raise HTTPException(400, "商品不存在")
    result = _snapshot(wallet)
    items, until, used = result["items"], result["until"], result["used"]
    if body.action == "buy":
        price, limit = GOODS[item]
        if used[item] >= limit or result["balance"] < price:
            raise HTTPException(400, "已达限购上限或元宝不足")
        if item in SHARED:
            result["save"] = _grant(db, user_id, body, result)
        else:
            items[item] += 1
        used[item] += 1
        result["balance"] -= price
    else:
        if not items.get(item):
            raise HTTPException(400, "道具不足")
        if item in until:
            if until[item] > result["now"]:
                raise HTTPException(400, "增益尚未结束")
            until[item] = result["now"] + 1800_000
        items[item] -= 1

    state = {"items": items, "until": until, "used": used,
             "day": result.pop("day"), "week": result.pop("week")}
    result["version"] += 1
    changed = db.execute(
        update(IngotWallet)
        .where(IngotWallet.id == 1, IngotWallet.user_id == user_id, IngotWallet.version == body.version)
        .values(version=result["version"], balance=result["balance"], state=json.dumps(state))
    )
    if changed.rowcount != 1:
        db.rollback()
        raise HTTPException(409, "钱包版本冲突")
    db.commit()
    return result
