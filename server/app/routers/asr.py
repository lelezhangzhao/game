import base64
import hmac
import os
import secrets
import time
import uuid
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, Request, Response

from app import ratelimit
from app.routers.dev import require_owner

router = APIRouter()

HOTWORDS = "天工坊|8,护法圈|8,战技|6,法宝|6,集火|6,银两|6,悟空|6,八戒|6,沙僧|6,唐僧|6,卷末试炼|8,妖王|6,一路向西|6"


@router.post("/api/v1/dev/tasks/asr/sign", dependencies=[Depends(require_owner)])
def sign(request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    app_id = os.getenv("XIYOU_ASR_APP_ID", "").strip()
    secret_id = os.getenv("XIYOU_ASR_SECRET_ID", "").strip()
    secret_key = os.getenv("XIYOU_ASR_SECRET_KEY", "").strip()
    if not (app_id.isascii() and app_id.isdigit() and secret_id and secret_key):
        return {"configured": False}

    ratelimit.check("asr", request, "owner")
    now = int(time.time())
    endpoint = f"asr.cloud.tencent.com/asr/v2/{app_id}"
    params = {
        "engine_model_type": "16k_zh",
        "expired": now + 60,
        "hotword_list": HOTWORDS,
        "needvad": 1,
        "nonce": secrets.randbelow(2**31),
        "secretid": secret_id,
        "timestamp": now,
        "voice_format": 1,
        "voice_id": uuid.uuid4().hex,
    }
    # Tencent signs the unescaped sorted parameters, not the URL-encoded wire form.
    query = "&".join(f"{k}={v}" for k, v in sorted(params.items()))
    mac = hmac.digest(secret_key.encode(), f"{endpoint}?{query}".encode(), "sha1")
    params["signature"] = base64.b64encode(mac).decode("ascii")
    return {"configured": True, "url": f"wss://{endpoint}?{urlencode(params)}"}
