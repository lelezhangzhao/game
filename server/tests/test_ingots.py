import json

import pytest
from sqlalchemy import text

from app.models import IngotWallet, User
from app.security import issue_token

SAVE = "/api/v1/save"
URL = SAVE + "/ingots"
OWNER = "lelezhangzhao"


def login(client, db, name):
    user = User(username=name, password_hash="unused")
    db.add(user)
    db.commit()
    client.headers["Authorization"] = "Bearer " + issue_token(user.id, "access")
    return user


@pytest.fixture()
def shop(client, db_session, monkeypatch):
    monkeypatch.setattr("app.routers.ingots.time.time_ns", lambda: 0)
    login(client, db_session, OWNER)
    wallet = client.get(URL).json()
    assert wallet["balance"] == 10000 and wallet["version"] == 1
    return client


def post(shop, item, version, action="buy", revision=None):
    return shop.post(URL, json=dict(action=action, id=item, version=version, revision=revision))


def test_binding(client, db_session):
    assert client.get(URL).status_code == 401
    login(client, db_session, OWNER.upper())
    assert client.get(URL).status_code == post(client, "xp", 1).status_code == 403
    assert db_session.get(IngotWallet, 1) is None
    owner = login(client, db_session, OWNER)
    assert client.get(URL).status_code == 200
    owner.username = "former"
    db_session.commit()
    login(client, db_session, OWNER)
    assert client.get(URL).status_code == post(client, "xp", 1).status_code == 403


@pytest.mark.parametrize("item,price,limit", [("peach", 50, 10), ("revive", 200, 3),
                                             ("attack", 150, 5), ("guard", 150, 5)])
def test_inventory(shop, item, price, limit):
    for version in range(1, limit + 1):
        assert post(shop, item, version, revision=99).status_code == 200
    assert post(shop, item, 1).status_code == 409
    assert post(shop, item, limit + 1).status_code == 400
    wallet = post(shop, item, limit + 1, "use").json()
    assert wallet["items"][item] == limit - 1 and wallet["used"][item] == limit
    assert wallet["balance"] == 10000 - price * limit
    assert shop.get(URL).json() == wallet
    assert shop.get(SAVE).json()["payload"] is None


@pytest.mark.parametrize("item", ["xp", "silver"])
def test_buff(shop, item, monkeypatch):
    assert post(shop, item, 1, "use").status_code == 400
    post(shop, item, 1)
    post(shop, item, 2)
    wallet = post(shop, item, 3, "use").json()
    assert wallet["until"][item] == 1800000 and wallet["balance"] == 9400
    assert post(shop, item, 4, "use").status_code == 400
    monkeypatch.setattr("app.routers.ingots.time.time_ns", lambda: 1800 * 10**9)
    assert post(shop, item, 4, "use").json()["until"][item] == 3600000


def test_shared(shop, monkeypatch):
    assert post(shop, "ticket", 1, revision=0).status_code == 409
    payload = {"meta": {"tickets": 5, "gacha": {"meritWeek": {"id": "W0", "ticket": 2},
               "marketDay": {"id": "0", "silver5": 1}}}, "charms": {"5": 2}}
    shop.put(SAVE, json={"payload": json.dumps(payload)})
    assert post(shop, "ticket", 1, revision=2).status_code == 409
    for version, item in enumerate(["ticket", "silver5", "silver10"], 1):
        result = post(shop, item, version, revision=version).json()
        assert result["save"]["revision"] == version + 1
        assert post(shop, item, version + 1, revision=version + 1).status_code == 400
    assert result["balance"] == 9250
    assert result["save"]["payload"] == shop.get(SAVE).json()["payload"]
    data = json.loads(result["save"]["payload"])
    assert data["charms"] == {"5": 3, "10": 1} and data["meta"]["tickets"] == 6
    assert data["meta"]["gacha"] == {"meritWeek": {"id": "W0", "ticket": 3},
                                     "marketDay": {"id": "0", "silver5": 2, "silver10": 1}}
    monkeypatch.setattr("app.routers.ingots.time.time_ns", lambda: 21 * 3600 * 10**9)
    assert post(shop, "ticket", 4, revision=4).status_code == 400
    assert post(shop, "silver10", 4, revision=4).json()["used"]["ticket"] == 3
    monkeypatch.setattr("app.routers.ingots.time.time_ns", lambda: 93 * 3600 * 10**9)
    assert post(shop, "ticket", 5, revision=5).json()["used"]["ticket"] == 1


def test_lost_wallet_cas_rolls_back_save(shop, db_session):
    shop.put(SAVE, json={"payload": "{}"})
    db_session.execute(text("CREATE TEMP TRIGGER lose_cas BEFORE UPDATE ON ingot_wallets "
                            "BEGIN SELECT RAISE(IGNORE); END"))
    assert post(shop, "ticket", 1, revision=1).status_code == 409
    assert shop.get(SAVE).json()["revision"] == 1
    assert shop.get(URL).json()["balance"] == 10000
