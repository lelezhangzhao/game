#!/usr/bin/env bash
# 前端冒烟测试：静态起服务 + headless Chrome 渲染 + 基础断言
# 零额外依赖：bash / python3 / google-chrome(或 chromium) / curl / grep
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT="${PORT:-8790}"
BASE="http://127.0.0.1:${PORT}"

TMP_DIR="$(mktemp -d)"
SERVER_PID=""
SERVER_LOG="${TMP_DIR}/http.log"
DOM_FILE="${TMP_DIR}/dom.html"
ERR_FILE="${TMP_DIR}/chrome.err"

cleanup() {
  if [ -n "$SERVER_PID" ] && kill -0 "$SERVER_PID" 2>/dev/null; then
    kill "$SERVER_PID" 2>/dev/null || true
    wait "$SERVER_PID" 2>/dev/null || true
  fi
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

cd "$ROOT"

# 1. 启动临时静态服务
python3 -m http.server "$PORT" --bind 127.0.0.1 >"$SERVER_LOG" 2>&1 &
SERVER_PID=$!

READY=0
for _ in $(seq 1 50); do
  if curl -fsS "$BASE/demo/index.html" >/dev/null 2>&1; then
    READY=1
    break
  fi
  sleep 0.1
done
[ "$READY" -eq 1 ] || fail "静态服务未能在 127.0.0.1:${PORT} 启动"

# 2. 用 headless Chrome 渲染页面
CHROME="$(command -v google-chrome || command -v chromium || command -v chromium-browser || true)"
[ -n "$CHROME" ] || fail "找不到 google-chrome / chromium"

"$CHROME" \
  --headless=new \
  --no-sandbox \
  --disable-gpu \
  --disable-dev-shm-usage \
  --virtual-time-budget=8000 \
  --enable-logging=stderr \
  --dump-dom \
  "$BASE/demo/index.html" >"$DOM_FILE" 2>"$ERR_FILE"
CHROME_RC=$?
[ "$CHROME_RC" -eq 0 ] || fail "无头 Chrome 退出码 ${CHROME_RC}"
[ -s "$DOM_FILE" ] || fail "无头 Chrome 未输出 DOM"

# 3. 断言
if ! grep -q '一路向西' "$DOM_FILE"; then
  fail "页面 title/内容未包含「一路向西」"
fi

UNIT_COUNT="$(grep -o 'class="unit[^"]*"' "$DOM_FILE" | wc -l | tr -d ' ')"
[ "$UNIT_COUNT" -eq 4 ] || fail "class=\"unit\" 元素数量为 ${UNIT_COUNT}（期望 4）"

grep -q 'assets/icons/west.webp' "$DOM_FILE" || fail "底栏未渲染 3D 图标"

if grep -Eq 'Uncaught|ReferenceError' "$ERR_FILE"; then
  echo "浏览器错误日志片段：" >&2
  grep -E 'Uncaught|ReferenceError' "$ERR_FILE" | head -5 >&2
  fail "浏览器控制台出现 Uncaught / ReferenceError"
fi

JS_COUNT=0
for js in demo/js/*.js; do
  CODE="$(curl -s -o /dev/null -w '%{http_code}' "$BASE/${js}")"
  [ "$CODE" = "200" ] || fail "${js} 返回 HTTP ${CODE}"
  JS_COUNT=$((JS_COUNT + 1))
done
[ "$JS_COUNT" -gt 0 ] || fail "未找到 demo/js/*.js"

ICON_COUNT=0
for ic in demo/assets/icons/*.webp; do
  [ -f "$ic" ] || fail "未找到 3D 图标资源"
  CODE="$(curl -s -o /dev/null -w '%{http_code}' "$BASE/${ic}")"
  [ "$CODE" = "200" ] || fail "${ic} 返回 HTTP ${CODE}"
  ICON_COUNT=$((ICON_COUNT + 1))
done
[ "$ICON_COUNT" -ge 50 ] || fail "3D 图标数量不足（${ICON_COUNT}）"
grep -q 'hub-plaque' "$DOM_FILE" || fail "首页营地按钮未渲染为图文牌匾"
grep -q 'data-text="装备"' "$DOM_FILE" || fail "首页营地按钮未改为「装备」"
grep -q 'btn-ico' "$DOM_FILE" || fail "按钮未渲染 3D 图标圆徽"
grep -q 'assets/icons/march.webp' "$DOM_FILE" || fail "首页整备出发未渲染 march 图标"
grep -q 'data-text="整备出发"' "$DOM_FILE" || fail "首页整备出发未保留文字"
grep -q 'assets/brand/logo.webp' "$DOM_FILE" || fail "首页 mast 未使用品牌 LOGO 资源"
grep -q 'mast-logo' "$DOM_FILE" || fail "首页 mast 未渲染 LOGO 按钮"

echo "PASS: title 含「一路向西」，class=\"unit\" 元素 ${UNIT_COUNT} 个，"
echo "PASS: 无 Uncaught/ReferenceError，demo/js/*.js 全部 ${JS_COUNT} 个返回 200，"
echo "PASS: 3D 图标 ${ICON_COUNT} 个返回 200，底栏、营地牌匾与文字按钮已渲染图标。"
