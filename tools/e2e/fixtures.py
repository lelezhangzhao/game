"""确定性存档 fixture：与 demo/js 的 fresh/ensure 形状保持一致。"""
import copy
import json

FIXED_MS = 1768449600000  # 2026-01-15T12:00:00+08:00
_TZ = 8 * 3600 * 1000
_RESET = 5 * 3600 * 1000
_DAY_MS = 86400 * 1000
_DAY_KEY = (FIXED_MS + _TZ - _RESET) // _DAY_MS
DAY = str(_DAY_KEY)
WEEK = "W" + str((_DAY_KEY + 3) // 7)  # W2924

SLOT_IDS = ["head", "body", "shoe", "weapon", "neck", "ring", "ring2", "relic", "mount", "pet"]
EXCLUSIVE_SLOTS = ["head", "body", "shoe", "weapon", "relic", "mount", "pet"]
SHARED_SLOTS = ["neck", "ring", "ring2"]
HERO_IDS = ["tang", "wukong", "bajie", "sha"]

DEFAULT_SETTINGS = {
    "masterVolume": 100, "musicVolume": 100, "battleVolume": 100, "ambientVolume": 100, "uiVolume": 100,
    "dynamicMusic": True, "bossIntro": True, "lowPerf": False,
    "v": 3, "sound": True, "music": True, "vibrate": True, "auto": True,
    "formation": "锋矢", "speed": 2,
}


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def record(state, revision=0, dirty=False, conflict=None):
    rec = {"payload": compact(state), "revision": revision, "dirty": dirty, "time": FIXED_MS}
    if conflict is not None:
        rec["conflict"] = conflict
    return rec


def record_json(state, revision=0, dirty=False, conflict=None):
    return compact(record(state, revision, dirty, conflict))


def fresh_meta():
    return {
        "v": 2, "merit": 0, "jade": 0, "essence": 0, "tickets": 0, "limitedTickets": 0,
        "sign": {"day": 1, "last": ""},
        "activity": {"date": "", "pts": 0, "claimed": [], "counts": {}},
        "week": {"id": "", "pts": 0, "tasks": {}, "claimed": []},
        "offline": {"at": 0},
        "dungeon": {
            "dailyDate": "", "left": 0, "cleared": {}, "tierV": 2, "weekId": "", "weekCleared": {},
            "ladderBest": 0, "ladderClaimed": [], "ngRound": 1, "ngCleared": {},
        },
        "gacha": {
            "normalPity": 0, "limitedPity": 0, "limitedSeason": "", "guaranteed": "",
            "history": [], "normalPulls": 0, "newbieGot": False,
            "meritWeek": {"id": "", "ticket": 0},
        },
        "wardrobe": {
            "owned": [],
            "equipped": {"tang": "", "wukong": "", "bajie": "", "sha": "", "mount": "", "pet": "", "trail": "", "frame": "", "title": ""},
            "titles": [], "frames": [], "trial": None,
        },
        "codex": {"boss": [], "seen": [], "achievements": [], "claimed": []},
        "membership": {"monthlyUntil": 0, "lifetime": False, "pass": {"season": "", "level": 0, "exp": 0, "paid": False}},
    }


def empty_slots():
    return {sid: {"lv": 0, "items": [], "equipped": 0} for sid in EXCLUSIVE_SLOTS}


def fresh_worn():
    return {"neck": None, "ring": None, "ring2": None}


def fresh_hero_gear():
    return {hid: {"slots": empty_slots(), "worn": fresh_worn(), "presets": [None, None, None]} for hid in HERO_IDS}


def fresh_shared_gear():
    return {"neck": {"items": []}, "ring": {"items": []}}


def fresh_state():
    return {
        "stage": 1, "maxStage": 1, "level": 1, "exp": 0, "keys": [],
        "incense": 3, "run": None,
        "heroes": ["tang"],
        "silver": 320,
        "charms": {"5": 2, "10": 0, "20": 0, "30": 0, "50": 0},
        "heroGear": fresh_hero_gear(),
        "sharedGear": fresh_shared_gear(),
        "speed": 2,
        "uid": 1,
        "cleared": {},
        "meta": fresh_meta(),
    }


def rich_meta():
    m = fresh_meta()
    m.update({"merit": 500, "essence": 400, "tickets": 15, "limitedTickets": 2})
    m["activity"] = {"date": DAY, "pts": 65, "claimed": [], "counts": {"login": 1}}
    m["week"] = {
        "id": WEEK, "pts": 0,
        "tasks": {"clear15": 15, "dungeon6": 6, "gacha10": 2, "enhance20": 20, "offline3": 0},
        "claimed": [],
    }
    m["offline"] = {"at": FIXED_MS - 9 * 3600 * 1000}
    m["dungeon"] = {
        "dailyDate": DAY, "left": 2,
        "cleared": {"daily:0": True}, "tierV": 2,
        "weekId": WEEK, "weekCleared": {}, "ladderBest": 0, "ladderClaimed": [],
        "ngRound": 1, "ngCleared": {},
    }
    m["wardrobe"] = {
        "owned": ["tang_changan", "wukong_dasheng", "bajie_gaolaozhuang", "sha_liusha"],
        "equipped": {"tang": "tang_changan", "wukong": "", "bajie": "", "sha": "", "mount": "", "pet": "", "trail": "", "frame": "", "title": ""},
        "titles": [], "frames": [], "trial": None,
    }
    m["codex"] = {"boss": list(range(1, 28)), "seen": [], "achievements": [], "claimed": []}
    return m


def rich_state():
    s = fresh_state()
    s.update({
        "stage": 28, "maxStage": 35, "level": 15, "exp": 0,
        "silver": 50000, "incense": 5,
        "cleared": {str(i): True for i in range(1, 28)},
        "meta": rich_meta(),
    })
    return s


GEAR_ITEMS = {
    "head": [
        {"uid": 901, "q": 1, "school": "guard", "affixes": {"hp": 12}, "name": "毗卢帽", "set": "qujing", "from": 1},
        {"uid": 902, "q": 2, "school": "phys", "affixes": {"atk": 8, "crit": 2}, "name": "锦襕帽", "set": "huoyun", "from": 10},
    ],
    "body": [{"uid": 903, "q": 1, "school": "guard", "affixes": {"def": 5}, "name": "锦襕袈裟", "set": "qujing", "from": 1}],
    "shoe": [{"uid": 904, "q": 1, "school": "guard", "affixes": {"spd": 1}, "name": "藕丝步云履", "set": "qujing", "from": 1}],
    "weapon": [{"uid": 905, "q": 1, "school": "phys", "affixes": {"atk": 10}, "name": "九环锡杖", "set": "qujing", "from": 1}],
}

SHARED_ITEMS = {
    "neck": [{"uid": 906, "q": 1, "school": "magic", "affixes": {"magic": 6}, "name": "骷髅念珠", "set": "qujing", "from": 1}],
    "ring": [{"uid": 907, "q": 1, "school": "burst", "affixes": {"crit": 2}, "name": "定风环", "set": "qujing", "from": 1}],
    "ring2": [{"uid": 908, "q": 1, "school": "burst", "affixes": {"crit": 2}, "name": "凤鸣戒", "set": "qujing", "from": 1}],
}


def gear_slots(levels=None, equipped=None, offset=0, owner=None):
    levels = levels or {}
    equipped = equipped or {}
    out = {}
    for sid in EXCLUSIVE_SLOTS:
        items = copy.deepcopy(GEAR_ITEMS.get(sid, []))
        for it in items:
            it["slot"] = sid
            it["uid"] = it["uid"] + offset
            if owner:
                it["owner"] = owner
        out[sid] = {
            "lv": int(levels.get(sid, 0)),
            "items": items,
            "equipped": int(equipped.get(sid, 0)),
        }
    return out


def shared_pool(offsets=(0,), lv=0):
    out = {"neck": {"items": []}, "ring": {"items": []}}
    for offset in offsets:
        for sid in SHARED_SLOTS:
            group = "neck" if sid == "neck" else "ring"
            for base in SHARED_ITEMS[sid]:
                it = copy.deepcopy(base)
                it["slot"] = group
                it["uid"] = base["uid"] + offset
                it["lv"] = lv
                out[group]["items"].append(it)
    return out


def geared_state():
    s = rich_state()
    s["silver"] = 50000
    s["charms"] = {"5": 1, "10": 1, "20": 1, "30": 1, "50": 1}
    s["heroGear"] = {}
    for i, hid in enumerate(HERO_IDS):
        off = i * 10
        s["heroGear"][hid] = {
            "slots": gear_slots({"head": 2, "shoe": 1}, offset=off, owner=hid),
            "worn": {"neck": 906 + off, "ring": 907 + off, "ring2": 908 + off},
            "presets": [None, None, None],
        }
    s["sharedGear"] = shared_pool([i * 10 for i in range(len(HERO_IDS))])
    s["uid"] = 1000
    return s


def _slots_all_zero(base=None, silver=None):
    s = copy.deepcopy(base or geared_state())
    for hid in HERO_IDS:
        for sid in EXCLUSIVE_SLOTS:
            s["heroGear"][hid]["slots"][sid]["lv"] = 0
    for group in ("neck", "ring"):
        for it in s["sharedGear"][group]["items"]:
            it["lv"] = 0
    if silver is not None:
        s["silver"] = silver
    return s


def unlocked3_state():
    s = fresh_state()
    s.update({
        "stage": 4, "maxStage": 4,
        "cleared": {"1": True, "2": True, "3": True},
        "heroes": ["tang", "wukong"],
    })
    return s


def rich_week_state():
    s = rich_state()
    m = s["meta"]
    m["activity"] = {"date": DAY, "pts": 100, "claimed": [], "counts": {"login": 1}}
    m["week"] = {
        "id": WEEK, "pts": 300,
        "tasks": {"clear15": 15, "dungeon6": 6, "gacha10": 10, "enhance20": 20, "offline3": 3},
        "claimed": [],
    }
    return s


def sweep_all_state():
    """rich 的满级全首通变体：Lv.120、12 档均已首通（扫荡均可用），今日次数重置为 2。"""
    s = rich_state()
    s["level"] = 120
    s["exp"] = 0
    m = s["meta"]["dungeon"]
    m["cleared"] = {("daily:%d" % i): True for i in range(12)}
    m["left"] = 2
    m["tierV"] = 2
    return s


def codex81_state():
    s = rich_state()
    s["meta"]["codex"] = {
        "boss": list(range(1, 82)), "seen": [], "achievements": [], "claimed": [10, 25, 50, 75],
    }
    return s


def gacha_poor_state():
    s = rich_state()
    s["silver"] = 0
    m = s["meta"]
    m["tickets"] = 0
    m["merit"] = 0
    m["essence"] = 0
    return s


def _with_run(base, run, **overrides):
    s = copy.deepcopy(base)
    s["run"] = run
    s.update(overrides)
    return s


def main_run(stage_id, formation="锋矢", failed=False, free_used=False, earned=500):
    return {
        "kind": "main", "id": stage_id, "formation": formation, "failed": failed,
        "freeUsed": free_used, "earned": earned,
        "point": {"stageId": stage_id, "wave": 1, "team": {}, "earned": earned, "formation": formation, "stats": {}},
    }


def dungeon_run(dungeon="daily", diff=0, formation="锋矢", failed=False, free_used=False):
    return {
        "kind": "dungeon", "dungeon": dungeon, "diff": diff, "formation": formation,
        "failed": failed, "freeUsed": free_used,
        "point": {"stageId": 0, "wave": 1, "team": {}, "earned": 0, "formation": formation, "stats": {}},
    }


def run_stage28_state():
    s = rich_state()
    s["run"] = main_run(28)
    return s


def fresh_run1_state():
    """新档第一难行程（本场已获 80 两）。"""
    s = fresh_state()
    s["run"] = main_run(1, earned=80)
    return s


def stage28_replay_state():
    """已渡 1..28，当前停在第二十九难，无行程：取经图选 28 重游走 farm 模式。"""
    s = rich_state()
    s["cleared"] = {str(i): True for i in range(1, 29)}
    s["stage"] = 29
    s["maxStage"] = 29
    s["run"] = None
    return s


def run_next_locked_state():
    """第十七难行程、已渡 1..17 缺 14：通关后下一难 18 为卷末试炼且未渡前八难，不可挑战。"""
    s = rich_state()
    s["cleared"] = {str(i): True for i in range(1, 18) if i != 14}
    s["stage"] = 18
    s["run"] = main_run(17, earned=300)
    return s


def almost_cleared_state():
    s = rich_state()
    s["stage"] = 81
    s["cleared"] = {str(i): True for i in range(1, 81)}
    s["run"] = main_run(81)
    return s


def run_failed_free_state():
    s = fresh_state()
    s["cleared"] = {"1": True}
    s["stage"] = 2
    s["run"] = main_run(2, failed=True, earned=120)
    return s


def run_failed_rich_state(incense=4):
    s = rich_state()
    s["incense"] = incense
    s["run"] = main_run(28, failed=True, earned=120)
    return s


def run_continue_state():
    s = rich_state()
    s["run"] = main_run(28)
    return s


def dungeon_win_state():
    s = rich_state()
    s["meta"]["dungeon"]["cleared"] = {}
    s["meta"]["dungeon"]["left"] = 2
    s["meta"]["dungeon"]["tierV"] = 2
    s["run"] = dungeon_run("daily", 0, failed=False)
    return s


def dungeon_last_state():
    s = rich_state()
    s["meta"]["dungeon"]["left"] = 1
    s["meta"]["dungeon"]["cleared"] = {"daily:0": True}
    s["run"] = dungeon_run("daily", 0, failed=False)
    return s


def dungeon_continue_state():
    s = rich_state()
    s["run"] = dungeon_run("daily", 0, failed=False)
    return s


def dungeon_failed_state():
    s = rich_state()
    s["run"] = dungeon_run("daily", 0, failed=True)
    return s


def dungeon_high_state():
    """Lv.120 全 12 档已首通、今日 2 次：24 个挑战/扫荡键全部可用，默认段 2（第9至12档）。"""
    s = rich_state()
    s["level"] = 120
    s["exp"] = 0
    m = s["meta"]["dungeon"]
    m.update({
        "dailyDate": DAY, "left": 2, "tierV": 2,
        "cleared": {("daily:%d" % i): True for i in range(12)},
    })
    return s


def dungeon_max_zero_state():
    """Lv.120 全 12 档已首通但今日次数为 0：24 个挑战/扫荡键全部禁用。"""
    s = dungeon_high_state()
    s["meta"]["dungeon"]["left"] = 0
    return s


def dungeon_legacy_state():
    """旧档（无 tierV）：left 对象 garden:1/forge:4、旧 6 键首通 + 非法 x:9，Lv.50、已渡 9/27。
    迁移后 left=max(1,4)=4、cleared=daily:0..4（garden:2 与 forge:0 同键 OR、x:9 丢弃）。
    dailyDate 保持 DAY，避免 tick 把迁移后的 left 当成跨日重置为 2。"""
    s = rich_state()
    s["level"] = 50
    s["exp"] = 0
    s["cleared"] = {"9": True, "27": True}
    s["meta"]["dungeon"] = {
        "dailyDate": DAY,
        "left": {"garden": 1, "forge": 4},
        "cleared": {
            "garden:0": True, "garden:1": True, "garden:2": True,
            "forge:0": True, "forge:1": True, "forge:2": True,
            "x:9": True,
        },
        "weekId": WEEK, "weekCleared": {}, "ladderBest": 0, "ladderClaimed": [],
        "ngRound": 1, "ngCleared": {},
    }
    return s


def dungeon_legacy_forge27_state():
    """旧档（无 tierV）：仅渡第 27 难（unlockAlt 解锁）、旧 garden:0+forge:0 首通 → daily:0/2，Lv.30。
    补入 forge:0 以便同时验证 forge:0→daily:2 迁移与第 3 档（Lv.30）tierLocked=false（sweep-2 可用）。"""
    s = rich_state()
    s["level"] = 30
    s["exp"] = 0
    s["cleared"] = {"27": True}
    s["meta"]["dungeon"] = {
        "dailyDate": DAY,
        "left": {"garden": 0, "forge": 2},
        "cleared": {"garden:0": True, "forge:0": True},
        "weekId": WEEK, "weekCleared": {}, "ladderBest": 0, "ladderClaimed": [],
        "ngRound": 1, "ngCleared": {},
    }
    return s


def _settings(overrides=None):
    st = dict(DEFAULT_SETTINGS)
    if overrides:
        st.update(overrides)
    return compact(st)


def _state_storage(state, settings=None):
    out = {"xy_demo_v2:guest": record_json(state, revision=0, dirty=False)}
    if settings is not None:
        out["xy_settings_v1"] = settings
    return out


def _auth_storage(state, username="tester", revision=0, dirty=True):
    return {
        "xy_auth_v1": compact({
            "username": username,
            "access_token": "tok_access_" + username,
            "refresh_token": "tok_refresh_" + username,
        }),
        "xy_demo_v2:user:" + username: record_json(state, revision=revision, dirty=dirty),
    }


def _remote_variant(state, silver=77777):
    s = copy.deepcopy(state)
    s["silver"] = silver
    return s


FIXTURES = {}


def fixture(name):
    def deco(fn):
        FIXTURES[name] = fn
        return fn
    return deco


@fixture("fresh")
def _fresh():
    return {"storage": {}, "mock": None}


@fixture("rich")
def _rich():
    return {"storage": _state_storage(rich_state()), "mock": None}


@fixture("geared")
def _geared():
    return {"storage": _state_storage(geared_state()), "mock": None}


@fixture("low_silver")
def _low_silver():
    return {"storage": _state_storage(_slots_all_zero(silver=100)), "mock": None}


@fixture("slot_mid")
def _slot_mid():
    return {"storage": _state_storage(_slots_all_zero(silver=600)), "mock": None}


@fixture("broke")
def _broke():
    return {"storage": _state_storage(_slots_all_zero(silver=0)), "mock": None}


@fixture("maxed")
def _maxed():
    s = geared_state()
    for hid in HERO_IDS:
        for sid in EXCLUSIVE_SLOTS:
            s["heroGear"][hid]["slots"][sid]["lv"] = 120
    for group in ("neck", "ring"):
        for it in s["sharedGear"][group]["items"]:
            it["lv"] = 120
    return {"storage": _state_storage(s), "mock": None}


@fixture("enhance_test")
def _enhance_test():
    s = geared_state()
    for hid in HERO_IDS:
        s["heroGear"][hid]["slots"]["head"]["lv"] = 40
    return {"storage": _state_storage(s), "mock": None}


@fixture("preset_saved")
def _preset_saved():
    s = geared_state()
    s["heroGear"]["tang"]["slots"]["head"]["equipped"] = 1
    s["heroGear"]["tang"]["presets"] = [{"head": 901}, None, None]
    return {"storage": _state_storage(s), "mock": None}


@fixture("slot_sets")
def _slot_sets():
    s = geared_state()
    for hid in ["wukong", "bajie", "sha"]:
        s["heroGear"][hid]["slots"]["body"]["items"] = []
        s["heroGear"][hid]["worn"] = fresh_worn()
    g = s["heroGear"]["tang"]["slots"]
    g["body"]["items"][0].update({"q": 3, "slotSet": "sb01"})
    g["body"]["items"].append({
        "uid": 950, "slot": "body", "q": 0, "school": "guard", "owner": "tang",
        "affixes": {"hp": 8}, "name": "玄甲袍", "set": "qujing", "from": 2, "slotSet": "sb02",
    })
    tang_pool = shared_pool([0])
    neck = tang_pool["neck"]["items"][0]
    neck.update({"q": 1, "slotSet": "sn01"})
    ring1, ring2 = tang_pool["ring"]["items"]
    ring1.update({"q": 3, "slotSet": "sr01"})
    ring2.update({"q": 3, "slotSet": "sr01"})
    s["sharedGear"] = tang_pool
    s["heroGear"]["tang"]["worn"] = {"neck": 906, "ring": 907, "ring2": 908}
    s["uid"] = 1000
    return {"storage": _state_storage(s), "mock": None}


@fixture("pool_ready")
def _pool_ready():
    s = geared_state()
    for key in ("4", "5"):
        s["cleared"].pop(key, None)
    s["heroes"] = ["tang", "wukong"]
    s["sharedGear"] = {
        "neck": {"items": [
            {"uid": 906, "q": 1, "school": "magic", "affixes": {"magic": 30}, "name": "骷髅念珠", "set": "qujing", "from": 1, "slot": "neck", "lv": 2, "slotSet": "sn01"},
            {"uid": 916, "q": 2, "school": "magic", "affixes": {"magic": 60}, "name": "定风珠", "set": "huoyun", "from": 10, "slot": "neck", "lv": 0, "slotSet": "sn03"},
            {"uid": 926, "q": 1, "school": "magic", "affixes": {"magic": 30}, "name": "观音璎珞", "set": "qujing", "from": 4, "slot": "neck", "lv": 0, "slotSet": "sn01"},
        ]},
        "ring": {"items": [
            {"uid": 907, "q": 1, "school": "burst", "affixes": {"crit": 4}, "name": "定风环", "set": "qujing", "from": 1, "slot": "ring", "lv": 3, "slotSet": "sr01"},
            {"uid": 908, "q": 1, "school": "burst", "affixes": {"crit": 4}, "name": "凤鸣戒", "set": "qujing", "from": 1, "slot": "ring", "lv": 1, "slotSet": "sr01"},
            {"uid": 917, "q": 2, "school": "burst", "affixes": {"crit": 6, "atk": 8}, "name": "金刚镯", "set": "huoyun", "from": 10, "slot": "ring", "lv": 0, "slotSet": "sr01"},
            {"uid": 927, "q": 3, "school": "burst", "affixes": {"crit": 8, "atk": 12, "spd": 2}, "name": "避火罩环", "set": "huoyun", "from": 20, "slot": "ring", "lv": 0, "slotSet": "sr01"},
        ]},
    }
    s["heroGear"]["tang"]["worn"] = {"neck": 906, "ring": 907, "ring2": 908}
    s["heroGear"]["wukong"]["worn"] = {"neck": 926, "ring": None, "ring2": None}
    s["heroGear"]["bajie"]["worn"] = fresh_worn()
    s["heroGear"]["sha"]["worn"] = fresh_worn()
    return {"storage": _state_storage(s), "mock": None}


@fixture("unlocked3")
def _unlocked3():
    return {"storage": _state_storage(unlocked3_state()), "mock": None}


@fixture("rich_week")
def _rich_week():
    return {"storage": _state_storage(rich_week_state()), "mock": None}


@fixture("sweep_all")
def _sweep_all():
    return {"storage": _state_storage(sweep_all_state()), "mock": None}


@fixture("codex81")
def _codex81():
    return {"storage": _state_storage(codex81_state()), "mock": None}


@fixture("gacha_poor")
def _gacha_poor():
    return {"storage": _state_storage(gacha_poor_state()), "mock": None}


@fixture("unlocked3_battle")
def _unlocked3_battle():
    return {
        "storage": _state_storage(unlocked3_state(), _settings({"auto": False, "vibrate": False, "sound": False, "music": False})),
        "mock": None,
    }


@fixture("battle_ready")
def _battle_ready():
    return {
        "storage": _state_storage(rich_state(), _settings({"auto": False, "vibrate": False, "sound": False, "music": False})),
        "mock": None,
    }


@fixture("battle_full")
def _battle_full():
    s = rich_state()
    s["heroes"] = ["tang", "wukong", "bajie", "sha"]
    return {
        "storage": _state_storage(s, _settings({"auto": False, "vibrate": False, "sound": False, "music": False})),
        "mock": None,
    }


@fixture("legacy_muted")
def _legacy_muted():
    # 旧版本存档没有 music 字段：sound=false 时迁移为音乐默认关闭。
    legacy = compact({"sound": False, "vibrate": True, "auto": True, "formation": "锋矢", "speed": 1})
    return {"storage": {"xy_settings_v1": legacy}, "mock": None}


@fixture("run_continue")
def _run_continue():
    return {"storage": _state_storage(run_continue_state()), "mock": None}


@fixture("run_failed_free")
def _run_failed_free():
    return {"storage": _state_storage(run_failed_free_state()), "mock": None}


@fixture("run_failed_rich")
def _run_failed_rich():
    return {"storage": _state_storage(run_failed_rich_state(4)), "mock": None}


@fixture("run_failed_nocus")
def _run_failed_nocus():
    return {"storage": _state_storage(run_failed_rich_state(0)), "mock": None}


@fixture("fresh_run1")
def _fresh_run1():
    return {"storage": _state_storage(fresh_run1_state()), "mock": None}


@fixture("stage28_replay")
def _stage28_replay():
    return {"storage": _state_storage(stage28_replay_state()), "mock": None}


@fixture("run_next_locked")
def _run_next_locked():
    return {"storage": _state_storage(run_next_locked_state()), "mock": None}


@fixture("run_stage28")
def _run_stage28():
    # 双模式：主线无 autoNext 开关，第二十八难通关后自动前往可挑战的第二十九难。
    return {"storage": _state_storage(run_stage28_state()), "mock": None}


@fixture("run_stage28_auto_next_off")
def _run_stage28_auto_next_off():
    # 旧 v2 设置残留 autoNext:false：应被忽略，不进入设置对象，通关仍按双模式自动续关。
    legacy = compact({
        "v": 2, "sound": True, "music": True, "vibrate": True, "auto": True,
        "autoNext": False, "formation": "锋矢", "speed": 1,
    })
    storage = _state_storage(run_stage28_state())
    storage["xy_settings_v1"] = legacy
    return {"storage": storage, "mock": None}


@fixture("legacy_auto_off")
def _legacy_auto_off():
    # 旧版本点选头像误把自动托管持久化关闭（无 v 字段）：启动时一次性恢复自动施法。
    legacy = compact({"sound": False, "music": False, "vibrate": False, "auto": False, "formation": "锋矢", "speed": 1})
    return {"storage": {"xy_settings_v1": legacy}, "mock": None}


@fixture("almost_cleared")
def _almost_cleared():
    return {"storage": _state_storage(almost_cleared_state()), "mock": None}


@fixture("dungeon_win")
def _dungeon_win():
    return {"storage": _state_storage(dungeon_win_state()), "mock": None}


@fixture("dungeon_last")
def _dungeon_last():
    return {"storage": _state_storage(dungeon_last_state()), "mock": None}


@fixture("dungeon_continue")
def _dungeon_continue():
    return {"storage": _state_storage(dungeon_continue_state()), "mock": None}


@fixture("dungeon_failed")
def _dungeon_failed():
    return {"storage": _state_storage(dungeon_failed_state()), "mock": None}


@fixture("dungeon_high")
def _dungeon_high():
    return {"storage": _state_storage(dungeon_high_state()), "mock": None}


@fixture("dungeon_max_zero")
def _dungeon_max_zero():
    return {"storage": _state_storage(dungeon_max_zero_state()), "mock": None}


@fixture("dungeon_legacy")
def _dungeon_legacy():
    return {"storage": _state_storage(dungeon_legacy_state()), "mock": None}


@fixture("dungeon_legacy_forge27")
def _dungeon_legacy_forge27():
    return {"storage": _state_storage(dungeon_legacy_forge27_state()), "mock": None}


@fixture("cloud_import")
def _cloud_import():
    return {
        "storage": {"xy_demo_v2:guest": record_json(rich_state(), revision=0, dirty=True)},
        "mock": None,
    }


@fixture("cloud_login_existing")
def _cloud_login_existing():
    def setup(mock):
        mock.add_user("tester", "password123")
    return {"storage": {}, "mock": setup}


@fixture('tiangong')
def _tiangong():
    username = 'lelezhangzhao'

    def setup(mock):
        mock.add_user(username)
        mock.wallet = {'balance': 0, 'version': 1, 'now': FIXED_MS, 'items': {}, 'until': {}, 'used': {}}
        for key in ('permission', 'deny', 'single', 'multi', 'text', 'ready'):
            kind = 'permission' if key == 'deny' else key
            question = dict(id='q-' + key, kind=kind, text='<img src=x onerror=alert(1)>', options=['甲', '乙'])
            mock.dev_tasks.append(dict(id=key, status='ready' if key == 'ready' else 'waiting',
                                       messages=[dict(role='assistant', text='<button>注入</button>')],
                                       question=None if key == 'ready' else question,
                                       builds=[dict(id='apk', sha256='a' * 64)] if key == 'ready' else []))
        mock.dev_tasks.append(dict(id='checked', status='checked', question=None,
                                   builds=[dict(id='old-apk', sha256='b' * 64)],
                                   messages=[dict(role='user', text='运行自检')]))
        mock.dev_tasks.append(dict(id='planned', status='planned', question=None,
                                   builds=[dict(id='old-apk', sha256='b' * 64)], messages=[
            dict(role='user', text='先给出方案'),
            dict(role='assistant', text='方案：调整按钮间距'),
        ]))
        mock.dev_tasks.append(dict(id='failed', status='failed', question=None, builds=[], messages=[
            dict(role='user', text='调整按钮'),
            dict(role='user', text='增大间距\n  保留颜色'),
            dict(role='user', text='允许'),
            dict(role='user', text='拒绝'),
            dict(role='assistant', text='任务执行失败'),
        ]))
        mock.dev_tasks.append(dict(id='running', status='running', question=None, builds=[], messages=[
            dict(role='user', text='查看界面代码'),
            dict(role='assistant', text='[进展] 正在查看 demo/js/ui.js'),
        ]))
    return {'storage': _auth_storage(rich_state(), username), 'mock': setup}


@fixture("market_mixed")
def _market_mixed():
    # 银两、功德不足；灵蕴 400 只够兑换未拥有的弼马温。
    state = rich_state()
    state['silver'] = state['meta']['merit'] = 0
    return {"storage": _state_storage(state), "mock": None}


@fixture("ingots")
def _ingots():
    username = "lelezhangzhao"

    def setup(mock):
        mock.add_user(username)
        mock.wallet_error = "钱包暂不可用"
        mock.wallet = {"balance": 1900, "version": 1, "now": FIXED_MS,
                       "items": {"xp": 1}, "until": {}, "used": {"ticket": 2}}

    return {"storage": _auth_storage(rich_state(), username), "mock": setup}


@fixture("battle_ingots")
def _battle_ingots():
    username = 'lelezhangzhao'
    state = run_stage28_state()
    state['run']['point']['team'] = {'tang': {'hp': 1}, 'wukong': {'hp': 0}}

    def setup(mock):
        mock.add_user(username)
        mock.wallet = {'balance': 0, 'version': 1, 'now': FIXED_MS, 'until': {}, 'used': {},
                       'items': {'peach': 1, 'revive': 2, 'attack': 2, 'guard': 2}}

    return {'storage': _auth_storage(state, username), 'mock': setup}


@fixture("cloud_synced")
def _cloud_synced():
    def setup(mock):
        mock.add_user("tester", "password123")
        mock.set_leaderboard("power", "s1", [("wukong", 999999), ("tester", 1)])
    return {"storage": _auth_storage(rich_state(), revision=0, dirty=True), "mock": setup}


@fixture("cloud_conflict")
def _cloud_conflict():
    def setup(mock):
        mock.add_user("tester", "password123")
        remote = _remote_variant(rich_state(), 77777)
        mock.set_save("tester", 1, revision=3, payload=compact(remote), updated_at="2026-01-14T00:00:00Z")
    return {"storage": _auth_storage(rich_state(), revision=2, dirty=True), "mock": setup}


def build(name):
    if name not in FIXTURES:
        raise KeyError("unknown fixture: %s" % name)
    fx = FIXTURES[name]()
    fx.setdefault("storage", {})
    fx.setdefault("mock", None)
    return fx


def add_exp(level, exp, amount):
    """与 XY.State.addExp 一致的纯 Python 复算。"""
    gain = max(0, int(amount or 0))
    level = max(1, min(120, int(level or 1)))
    exp = max(0, int(exp or 0))

    def need(lv):
        k = max(0, min(119, lv - 1))
        return int(round(50 + 15 * k + 0.35 * k * k))

    before = level
    while gain > 0 and level < 120:
        n = need(level)
        room = max(1, n - exp)
        if gain < room:
            exp += gain
            gain = 0
            break
        exp = 0
        gain -= room
        level += 1
    if level >= 120:
        level = 120
        exp = 0
    return level, exp, level > before
