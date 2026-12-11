def _report(client, headers, metric="power", season="s1", value=0):
    return client.post(
        "/api/v1/leaderboard/report",
        json={"metric": metric, "season": season, "value": value},
        headers=headers,
    )


def test_report_then_leaderboard(client, auth_headers):
    assert _report(client, auth_headers, value=120).status_code == 200
    response = client.get("/api/v1/leaderboard")
    assert response.status_code == 200
    items = response.json()["items"]
    assert any(item["username"] == "tester" and item["value"] == 120 for item in items)


def test_duplicate_report_keeps_max_value(client, auth_headers):
    assert _report(client, auth_headers, value=120).status_code == 200
    assert _report(client, auth_headers, value=50).status_code == 200
    items = client.get("/api/v1/leaderboard").json()["items"]
    assert [item["value"] for item in items if item["username"] == "tester"] == [120]

    assert _report(client, auth_headers, value=300).status_code == 200
    items = client.get("/api/v1/leaderboard").json()["items"]
    assert [item["value"] for item in items if item["username"] == "tester"] == [300]


def test_limit_out_of_range_422(client):
    assert client.get("/api/v1/leaderboard", params={"limit": 0}).status_code == 422
    assert client.get("/api/v1/leaderboard", params={"limit": 101}).status_code == 422


def test_invalid_metric_400(client, auth_headers):
    response = _report(client, auth_headers, metric="bad metric!")
    assert response.status_code == 400
