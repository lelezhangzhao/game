"""云存档用例：登录注册校验、游客导入、同步/恢复、冲突双向选择与排行上报。"""
import json

from .cases import (
    case, inner_text, row_text, label_of, clear_toast, has_key,
    wait_text, wait_title, fill, btn_disabled,
)


def _open_cloud(h):
    h.click("do:tab:profile", settle=0.08)
    h.wait_title("我的 · 行者")
    h.click("do:cloud", settle=0.12)
    h.wait_js("() => !!document.querySelector('#cloud-tabs')", label="云存档页打开")


def _wait_sync_idle(h, timeout=6000):
    h.wait_js(
        "() => !!window.XY && XY.Cloud && XY.Cloud.status() !== '同步中'",
        timeout=timeout,
        label="云端同步完成",
    )


def _rank_rows(h):
    return h.js(
        "() => Array.from(document.querySelectorAll('#cloud-body .row')).map(r => {"
        " const s = r.querySelector('span'), b = r.querySelector('b');"
        " return { label: s ? s.textContent.trim() : '', value: b ? b.textContent.trim() : '' }; })"
    )


@case("cloud_login_existing", "cloud_login_existing", "云端登录校验、已有账号登录、游客导入入口、排行上报与退出注册")
def cloud_login_existing(h):
    h.wait_title("一路向西")
    h.allow_console(r"status of 401")
    _open_cloud(h)
    h.wait_sel("#cloud-user")
    h.click("cloud:tab:save", settle=0.08)
    wait_text(h, "#cloud-save", "登录后可同步进度")
    h.expect(has_key(h, "cloud:account"), "游客存档页应有前往登录")
    h.click("cloud:account", settle=0.08)
    h.wait_sel("#cloud-user")

    h.fill("#cloud-user", "tester")
    h.fill("#cloud-pass", "short")
    h.click("cloud:login", settle=0.1)
    wait_text(h, "#cloud-msg", "请输入用户名和至少 8 位密码", contains=False)
    h.click("cloud:register", settle=0.1)
    wait_text(h, "#cloud-msg", "请输入用户名和至少 8 位密码", contains=False)

    h.fill("#cloud-pass", "wrongpass")
    h.click("cloud:login", settle=0.15)
    wait_text(h, "#cloud-msg", "用户名或密码不正确", contains=False)
    last_login = h.mock.requests("POST", "/auth/login")[-1]
    h.expect_eq(last_login["status"], 401, "错误密码登录状态")

    h.fill("#cloud-user", "tester")
    h.fill("#cloud-pass", "password123")
    h.click("cloud:login", settle=0.1)
    h.wait_js(
        "() => JSON.parse(localStorage.getItem('xy_auth_v1') || 'null')?.username === 'tester'",
        label="登录写入授权",
    )
    _wait_sync_idle(h)
    h.wait_sel("#cloud-save")
    h.wait_js("() => !!document.getElementById('cloud-import')", label="游客进度可导入")
    h.expect_eq(inner_text(h, "#cloud-save h2"), "云存档", "新账号存档状态")
    save_text = h.text("#cloud-save")
    for needle in ["本机 · tester", "版本 0", "云端", "暂无进度", "游客 · 第 1 难 · 银两 320"]:
        h.expect_in(needle, save_text, "新账号存档页")
    h.expect(has_key(h, "cloud:import"), "游客导入按钮")

    h.click("cloud:tab:rank", settle=0.08)
    wait_text(h, "#cloud-body", "暂无排行")
    h.expect_in("第一季 · 战力榜", h.text("#cloud-body"), "排行标题")
    power = h.js("() => XY.State.teamPower()")
    h.expect_eq(label_of(h, "cloud:report"), "上报战力 · %d" % power, "上报按钮文案")
    h.click("cloud:report", settle=0.1)
    wait_text(h, "#cloud-body", "1 · tester")
    reports = h.mock.requests("POST", "/leaderboard/report")
    h.expect(bool(reports), "应发出排行上报")
    h.expect_eq(reports[-1]["body"]["value"], power, "上报战力值")
    rows = _rank_rows(h)
    h.expect_eq(rows, [{"label": "1 · tester", "value": str(power)}], "排行行")

    h.click("cloud:tab:save", settle=0.08)
    _wait_sync_idle(h)
    wait_text(h, "#cloud-save h2", "云存档", contains=False)
    h.click("cloud:tab:account", settle=0.08)
    h.wait_sel("#cloud-logout")
    h.click("cloud:logout", settle=0.1)
    h.wait_js("() => localStorage.getItem('xy_auth_v1') === null", label="退出清除授权")
    h.wait_js("() => XY.State.get().silver === 320", label="退出恢复游客进度")
    h.wait_sel("#cloud-user")

    fill(h, "#cloud-user", "newbie")
    fill(h, "#cloud-pass", "newpass1")
    h.click("cloud:register", settle=0.1)
    h.wait_js(
        "() => JSON.parse(localStorage.getItem('xy_auth_v1') || 'null')?.username === 'newbie'",
        label="注册后登录新账号",
    )
    _wait_sync_idle(h)
    regs = h.mock.requests("POST", "/auth/register")
    h.expect(bool(regs), "应发出注册请求")
    h.expect_eq(regs[-1]["body"]["username"], "newbie", "注册用户名")
    h.expect_eq(regs[-1]["status"], 200, "注册状态")
    h.click("cloud:back", settle=0.1)
    h.wait_title("我的 · 行者")


@case("cloud_import", "cloud_import", "注册新账号后复制游客进度并上传云端")
def cloud_import(h):
    h.wait_title("一路向西")
    _open_cloud(h)
    h.wait_sel("#cloud-user")
    fill(h, "#cloud-user", "importer")
    fill(h, "#cloud-pass", "password123")
    h.click("cloud:register", settle=0.1)
    h.wait_js(
        "() => JSON.parse(localStorage.getItem('xy_auth_v1') || 'null')?.username === 'importer'",
        label="注册写入授权",
    )
    _wait_sync_idle(h)
    h.wait_js("() => !!document.getElementById('cloud-import')", label="出现游客导入按钮")
    save_text = h.text("#cloud-save")
    for needle in ["本机 · importer", "游客 · 第 28 难 · 银两 50000", "复制游客进度到此账号"]:
        h.expect_in(needle, save_text, "导入前存档页")

    h.click("cloud:import", settle=0.1)
    h.wait_js("() => XY.Cloud.status() === '已同步'", timeout=6000, label="导入并同步")
    rec = h.mock.save_of("importer")
    h.expect(bool(rec), "云端应存在存档")
    h.expect_eq(rec["revision"], 1, "导入上传版本")
    payload = json.loads(rec["payload"])
    h.expect_eq(payload["stage"], 28, "云端存档关卡")
    h.expect_eq(payload["silver"], 50000, "云端存档银两")
    h.expect_eq(len(payload["cleared"]), 27, "云端存档已渡难数")
    s = h.state()
    h.expect_eq(s["silver"], 50000, "本机银两")
    h.expect_eq(s["stage"], 28, "本机关卡")
    h.expect_eq(len(s["cleared"]), 27, "本机已渡难数")
    local = h.js("() => JSON.parse(localStorage.getItem('xy_demo_v2:user:importer'))")
    h.expect_eq(local["revision"], 1, "本机版本")
    h.expect_eq(local["dirty"], False, "本机待同步标记")
    device = h.js("() => localStorage.getItem('xy_device_v1')")
    h.expect(bool(device), "上传后应记录设备号")

    h.click("cloud:back", settle=0.1)
    h.wait_title("我的 · 行者")
    card = inner_text(h, "#screen .card")
    h.expect_in("已渡 27 难", card, "手记已渡")
    h.expect_in("银两 50000", card, "手记银两")


@case("cloud_synced_pull_rank", "cloud_synced", "启动自动同步、存档页恢复云端、排行上报刷新")
def cloud_synced_pull_rank(h):
    h.wait_title("一路向西")
    h.wait_js("() => XY.Cloud.status() === '已同步'", timeout=6000, label="启动自动同步")
    h.wait_js(
        "() => { const r = JSON.parse(localStorage.getItem('xy_demo_v2:user:tester') || 'null');"
        " return !!r && r.revision === 1 && r.dirty === false; }",
        label="本机记录已同步",
    )
    rec = h.mock.save_of("tester")
    h.expect_eq(rec["revision"], 1, "云端版本")
    h.expect_eq(json.loads(rec["payload"])["silver"], 50000, "云端银两")

    _open_cloud(h)
    _wait_sync_idle(h)
    wait_text(h, "#cloud-save h2", "已同步", contains=False)
    text = h.text("#cloud-save")
    for needle in ["本机 · tester", "版本 1", "云端", "第 28 难 · 银两 50000"]:
        h.expect_in(needle, text, "已同步存档页")

    h.click("cloud:pull", settle=0.12)
    h.expect(h.dialogs, "恢复云端应弹出确认框")
    h.expect_in("将备份本机进度并恢复云端，确定吗？", h.dialogs[-1]["message"], "确认框文案")
    h.expect_eq(h.dialogs[-1]["accepted"], True, "确认框已确认")
    _wait_sync_idle(h)
    wait_text(h, "#cloud-save h2", "已同步", contains=False)

    h.click("cloud:tab:save", settle=0.08)
    _wait_sync_idle(h)
    h.click("cloud:sync", settle=0.08)
    _wait_sync_idle(h)
    wait_text(h, "#cloud-save h2", "已同步", contains=False)

    h.click("cloud:tab:rank", settle=0.08)
    wait_text(h, "#cloud-body", "1 · wukong")
    rows = _rank_rows(h)
    h.expect_eq(
        rows,
        [{"label": "1 · wukong", "value": "999999"}, {"label": "2 · tester", "value": "1"}],
        "初始排行",
    )
    power = h.js("() => XY.State.teamPower()")
    h.expect_eq(label_of(h, "cloud:report"), "上报战力 · %d" % power, "上报按钮文案")
    h.click("cloud:report", settle=0.1)
    h.wait_js(
        "() => { const rows = Array.from(document.querySelectorAll('#cloud-body .row'));"
        " const row = rows.find(r => (r.querySelector('span')?.textContent || '').includes('tester'));"
        " return !!row && row.querySelector('b')?.textContent === '%d'; }" % power,
        timeout=4000,
        label="上报后排行刷新",
    )
    reports = h.mock.requests("POST", "/leaderboard/report")
    h.expect(bool(reports), "应发出排行上报")
    h.expect_eq(reports[-1]["body"]["value"], power, "上报战力值")
    rows = _rank_rows(h)
    h.expect_eq(rows[0], {"label": "1 · wukong", "value": "999999"}, "榜首保持")
    h.expect_eq(rows[1], {"label": "2 · tester", "value": str(power)}, "上报后排名")

    h.click("cloud:tab:account", settle=0.08)
    h.wait_sel("#cloud-logout")
    h.expect_in("已同步 · 退出后返回游客进度", h.text("#cloud-body"), "账号页状态")
    h.click("cloud:back", settle=0.1)
    h.wait_title("我的 · 行者")
    h.expect_in("银两 50000", inner_text(h, "#screen .card"), "返回我的手记")


@case("cloud_conflict_remote", "cloud_conflict", "存档冲突：提示备份并选择恢复云端")
def cloud_conflict_remote(h):
    h.wait_title("一路向西")
    h.wait_js("() => XY.Cloud.status() === '存档冲突'", timeout=6000, label="启动检测冲突")
    h.expect_toast("两份进度不一致，请到存档页选择")
    backup = h.js("() => localStorage.getItem('xy_demo_v2:user:tester:conflict')")
    h.expect(bool(backup), "冲突应写入备份")

    _open_cloud(h)
    wait_text(h, "#cloud-save h2", "两份进度不一致", contains=False)
    h.expect(has_key(h, "cloud:local"), "冲突页保留本机")
    h.expect(has_key(h, "cloud:remote"), "冲突页恢复云端")
    save_text = h.text("#cloud-save")
    for needle in ["本机 · tester", "版本 2", "云端", "版本 3"]:
        h.expect_in(needle, save_text, "冲突页版本")

    h.click("cloud:remote", settle=0.1)
    h.expect_toast("已恢复云端进度")
    wait_text(h, "#cloud-save h2", "已同步", contains=False)
    h.wait_js("() => XY.State.get().silver === 77777", label="恢复云端银两")
    rec = h.js("() => JSON.parse(localStorage.getItem('xy_demo_v2:user:tester'))")
    h.expect_eq(rec["revision"], 3, "恢复后版本")
    h.expect_eq(rec["dirty"], False, "恢复后待同步")
    h.expect(not rec.get("conflict"), "恢复后清除冲突")

    h.click("cloud:sync", settle=0.08)
    _wait_sync_idle(h)
    wait_text(h, "#cloud-save h2", "已同步", contains=False)
    h.click("cloud:back", settle=0.1)
    h.wait_title("我的 · 行者")
    h.expect_in("银两 77777", inner_text(h, "#screen .card"), "云端进度已入档")


@case("cloud_conflict_local", "cloud_conflict", "存档冲突：保留本机并上传覆盖云端")
def cloud_conflict_local(h):
    h.wait_title("一路向西")
    h.wait_js("() => XY.Cloud.status() === '存档冲突'", timeout=6000, label="启动检测冲突")
    _open_cloud(h)
    wait_text(h, "#cloud-save h2", "两份进度不一致", contains=False)
    h.click("cloud:local", settle=0.1)
    h.wait_js("() => XY.Cloud.status() === '已同步'", timeout=6000, label="保留本机后同步")
    wait_text(h, "#cloud-save h2", "已同步", contains=False)
    h.wait_js("() => XY.State.get().silver === 50000", label="保留本机银两")
    rec = h.js("() => JSON.parse(localStorage.getItem('xy_demo_v2:user:tester'))")
    h.expect_eq(rec["revision"], 4, "上传后版本")
    h.expect_eq(rec["dirty"], False, "上传后待同步")
    h.expect(not rec.get("conflict"), "上传后清除冲突")
    remote = h.mock.save_of("tester")
    h.expect_eq(remote["revision"], 4, "云端版本")
    payload = json.loads(remote["payload"])
    h.expect_eq(payload["silver"], 50000, "云端被本机覆盖")
    h.expect(bool(h.js("() => localStorage.getItem('xy_demo_v2:user:tester:conflict')")), "冲突备份仍保留")
    h.click("cloud:back", settle=0.1)
    h.wait_title("我的 · 行者")
    h.expect_in("银两 50000", inner_text(h, "#screen .card"), "本机进度已入档")
