import json
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.db import Base
from app.routers.save import SaveBody, get_save, put_save


def test_put_save_requires_auth(client):
    response = client.put("/api/v1/save", json={"slot": 1, "payload": "{}", "revision": 0})
    assert response.status_code == 401


def test_first_put_creates_revision_one(client, auth_headers):
    response = client.put(
        "/api/v1/save",
        json={"slot": 1, "payload": json.dumps({"hp": 1}), "revision": 0},
        headers=auth_headers,
    )
    assert response.status_code == 200, response.text
    assert response.json() == {"slot": 1, "revision": 1}


def test_stale_revision_conflict_returns_current_payload(client, auth_headers):
    first = json.dumps({"hp": 1})
    assert (
        client.put(
            "/api/v1/save",
            json={"slot": 1, "payload": first, "revision": 0},
            headers=auth_headers,
        ).status_code
        == 200
    )

    response = client.put(
        "/api/v1/save",
        json={"slot": 1, "payload": json.dumps({"hp": 2}), "revision": 0},
        headers=auth_headers,
    )
    assert response.status_code == 409
    detail = response.json()["detail"]
    assert detail["revision"] == 1
    assert detail["payload"] == first


def test_payload_must_be_json(client, auth_headers):
    response = client.put(
        "/api/v1/save",
        json={"slot": 1, "payload": "not-json", "revision": 0},
        headers=auth_headers,
    )
    assert response.status_code == 400


def test_slot_out_of_range_400(client, auth_headers):
    response = client.put(
        "/api/v1/save",
        json={"slot": 9, "payload": "{}", "revision": 0},
        headers=auth_headers,
    )
    assert response.status_code == 400


def test_payload_too_large_413(client, auth_headers):
    oversized = json.dumps("a" * 262145)
    response = client.put(
        "/api/v1/save",
        json={"slot": 1, "payload": oversized, "revision": 0},
        headers=auth_headers,
    )
    assert response.status_code == 413


def test_parallel_writers_only_one_wins(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'saves.db'}")
    Base.metadata.create_all(engine)
    gate = Barrier(2)

    def write(body):
        with Session(engine) as db:
            gate.wait(timeout=5)
            try:
                return put_save(body, 1, db)
            except HTTPException as exc:
                assert exc.status_code == 409
                return exc.detail

    with ThreadPoolExecutor(max_workers=2) as pool, Session(engine) as db:
        for revision in (0, 1):
            bodies = [SaveBody(payload=json.dumps({"stage": i}), revision=revision) for i in (1, 2)]
            results = list(pool.map(write, bodies))
            winners = [i for i, result in enumerate(results) if "message" not in result]
            assert len(winners) == 1
            winner = winners[0]
            current = get_save(1, 1, db)
            assert current["payload"] == bodies[winner].payload
            assert current["revision"] == revision + 1
            assert results[1 - winner]["payload"] == current["payload"]
            assert results[1 - winner]["revision"] == current["revision"]
            assert get_save(1, 2, db)["revision"] == 0
            assert get_save(2, 1, db)["revision"] == 0
            db.rollback()
    engine.dispose()


def test_non_object_cannot_replace_progress(client, auth_headers):
    response = client.put("/api/v1/save", json={"payload": "null"}, headers=auth_headers)
    assert response.status_code == 400
