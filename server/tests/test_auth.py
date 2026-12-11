def test_register_returns_tokens_and_user(client):
    response = client.post(
        "/api/v1/auth/register",
        json={"username": "alice", "password": "password123"},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["access_token"]
    assert body["refresh_token"]
    assert body["token_type"] == "bearer"
    assert body["user"]["username"] == "alice"


def test_register_duplicate_username_409(client):
    payload = {"username": "alice", "password": "password123"}
    assert client.post("/api/v1/auth/register", json=payload).status_code == 200
    response = client.post("/api/v1/auth/register", json=payload)
    assert response.status_code == 409
    assert response.json()["detail"] == "用户名已存在"


def test_register_short_password_422(client):
    response = client.post(
        "/api/v1/auth/register",
        json={"username": "bobby", "password": "short"},
    )
    assert response.status_code == 422


def test_login_wrong_password_401(client):
    client.post(
        "/api/v1/auth/register",
        json={"username": "alice", "password": "password123"},
    )
    response = client.post(
        "/api/v1/auth/login",
        json={"username": "alice", "password": "wrongpass123"},
    )
    assert response.status_code == 401


def test_refresh_issues_new_token(client):
    registered = client.post(
        "/api/v1/auth/register",
        json={"username": "alice", "password": "password123"},
    ).json()
    response = client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": registered["refresh_token"]},
    )
    assert response.status_code == 200, response.text
    refreshed = response.json()
    assert refreshed["access_token"] != registered["access_token"]
    assert refreshed["refresh_token"] != registered["refresh_token"]


def test_save_with_and_without_token(client):
    registered = client.post(
        "/api/v1/auth/register",
        json={"username": "alice", "password": "password123"},
    ).json()
    headers = {"Authorization": f"Bearer {registered['access_token']}"}

    assert client.get("/api/v1/save").status_code == 401

    response = client.get("/api/v1/save", headers=headers)
    assert response.status_code == 200
    assert response.json()["revision"] == 0


def test_login_rate_limit_blocks_11th_attempt(client):
    payload = {"username": "nobody", "password": "wrongpass123"}
    for _ in range(10):
        assert client.post("/api/v1/auth/login", json=payload).status_code == 401
    response = client.post("/api/v1/auth/login", json=payload)
    assert response.status_code == 429
    assert response.json()["detail"] == "请求过于频繁，请稍后再试"
