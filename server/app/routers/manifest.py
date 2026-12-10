import json
import os

from fastapi import APIRouter

router = APIRouter(prefix="/config", tags=["config"])
_MANIFEST_PATH = os.path.join(os.path.dirname(__file__), "..", "static", "manifest.json")


@router.get("/manifest")
def manifest() -> dict:
    try:
        with open(_MANIFEST_PATH, encoding="utf-8") as handle:
            return json.load(handle)
    except FileNotFoundError:
        return {"version": 0, "files": []}
