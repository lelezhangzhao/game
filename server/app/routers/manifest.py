import json
import os
import re

from fastapi import APIRouter, HTTPException

router = APIRouter(prefix="/config", tags=["config"])
_STATIC_DIR = os.path.join(os.path.dirname(__file__), "..", "static")
_MANIFEST_PATH = os.path.join(_STATIC_DIR, "manifest.json")
_CONFIG_DIR = os.path.join(_STATIC_DIR, "config")
_NAME_RE = re.compile(r"^[a-z0-9_-]{1,32}\.json$")


@router.get("/manifest")
def manifest() -> dict:
    try:
        with open(_MANIFEST_PATH, encoding="utf-8") as handle:
            return json.load(handle)
    except FileNotFoundError:
        return {"version": 0, "files": []}


@router.get("/file/{name}")
def config_file(name: str) -> dict:
    """白名单读取静态数值配置（仅 static/config/*.json）。"""
    if not _NAME_RE.match(name):
        raise HTTPException(status_code=404, detail="config not found")
    path = os.path.normpath(os.path.join(_CONFIG_DIR, name))
    if not path.startswith(os.path.normpath(_CONFIG_DIR) + os.sep):
        raise HTTPException(status_code=404, detail="config not found")
    try:
        with open(path, encoding="utf-8") as handle:
            return json.load(handle)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="config not found")
