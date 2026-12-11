import json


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
