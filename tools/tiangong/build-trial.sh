#!/bin/bash
# worker.py: bash build-trial.sh <snapshot-root> <new-apk>
set -euo pipefail
umask 077
[[ $# == 2 && -d $1 && ! -L $1 && ! -e $2 && ! -L $2 ]] || exit 2
root=$(cd "$(dirname "$0")/../.." && pwd -P)
work=$(realpath -e -- "$1")
out=$(realpath -m -- "$2")
build=$(mktemp -d /tmp/tiangong-build.XXXXXXXX)
trap 'rm -rf -- "$build"' EXIT
clean=(env -i "PATH=$PATH" "HOME=$HOME" LANG=C.UTF-8 CI=1 "JAVA_HOME=${JAVA_HOME:-}" "ANDROID_HOME=${ANDROID_HOME:-${ANDROID_SDK_ROOT:?}}")
"${clean[@]}" git -C "$root" archive HEAD demo app/package.json app/package-lock.json \
    app/capacitor.config.json app/scripts/gen-icons.py app/assets/logo.png | tar -xC "$build"
cd "$build"

# 输入只作为数据。既不执行 demo，也不在快照中运行任何构建工具。
"${clean[@]}" python3 -I - "$work" <<'PY'
import json, re, stat, subprocess, sys
from pathlib import Path

work = Path(sys.argv[1])
editable = re.compile(r'demo/(?:index\.html|js/[\w-]+\.js|css/[\w-]+\.css)')
changed = False
for dst in [Path('demo'), *Path('demo').rglob('*')]:
    src = work / dst
    info = src.lstat()
    if dst.is_symlink():
        sys.exit('非法基线文件')
    if dst.is_dir():
        if not stat.S_ISDIR(info.st_mode) or {p.name for p in src.iterdir()} != {p.name for p in dst.iterdir()}:
            sys.exit('快照目录与 HEAD 不一致')
        continue
    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or info.st_size > dst.stat().st_size + 2**20:
        sys.exit('非法快照文件')
    data = src.read_bytes()
    if data == dst.read_bytes():
        continue
    if not editable.fullmatch(str(dst)) or b'\0' in data:
        sys.exit('超出允许的变更范围')
    data.decode('utf-8')
    if dst.suffix == '.js':
        # 只解析语法，不加载脚本；不把源代码或解析错误回传到日志。
        if subprocess.run(['node', '--check', '-'], input=data, stderr=subprocess.DEVNULL).returncode:
            sys.exit('JS 语法错误')
    if dst.name in ('cloud.js', 'tiangong.js', 'voice.js'):
        sys.exit('测试版不支持改动在线服务')
    dst.write_bytes(data)
    changed = True
if not changed:
    sys.exit('无测试版变更')

index = Path('demo/index.html').read_text()
if not all(tag in index for tag in ('id="screen"', 'src="js/cloud.js"', 'src="js/main.js"')):
    sys.exit('缺少游戏启动入口')
js = Path('demo/js')
data = js / 'data.js'
data.write_text(data.read_text().replace('https://makefuturable.xyz/xiyou/api/v1', '/offline'))
(js / 'cloud.js').write_text('''XY.apiBase = () => '/offline';
XY.Storage = (() => {
  const KEY = 'xy_demo_v1';
  return {
    read() {
      try {
        const raw = localStorage.getItem(KEY);
        if (!raw) return null;
        const state = JSON.parse(raw);
        return state && typeof state === 'object' && !Array.isArray(state) ? state : null;
      } catch (_) { return null; }
    },
    write(state) {
      try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (_) { return false; }
    }
  };
})();
XY.Cloud = {
  init() {}, status: () => '测试版 · 仅本机存档', eligible: () => false,
  boost: () => false, ingots: () => null, loadIngots: async () => null,
  trade: async () => null, dev: async () => { throw new Error('测试版不支持联网功能'); },
  installBuild: async () => { throw new Error('测试版不支持安装测试包'); },
  open(back) { back(); XY.UI.toast(this.status()); }
};
''')
for name in ('voice.js', 'tiangong.js'):
    if (js / name).exists():
        (js / name).write_text('')
config = Path('app/capacitor.config.json')
app = json.loads(config.read_text())
app.update(appId='xyz.makefuturable.xiyou.trial', appName='一路向西')
config.write_text(json.dumps(app, ensure_ascii=False))
PY

cd app
# 仅从锁定的离线依赖生成独立壳，不复用正式工程、原生安装桥或工作区 node_modules。
"${clean[@]}" npm ci --offline --ignore-scripts --no-audit --no-fund --loglevel=error
mkdir www
touch www/index.html
"${clean[@]}" node_modules/.bin/cap add android
"${clean[@]}" python3 scripts/gen-icons.py
cd android
"${clean[@]}" python3 -I - <<'PY'
from pathlib import Path
import re, time

main = Path('app/src/main')
manifest = main / 'AndroidManifest.xml'
text = manifest.read_text().replace('android:allowBackup="true"', 'android:allowBackup="false"')
text = text.replace('android:name=".MainActivity"', 'android:name=".MainActivity" android:screenOrientation="portrait"')
text = text.replace('<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission xmlns:tools="http://schemas.android.com/tools" android:name="android.permission.INTERNET" tools:node="remove" />')
manifest.write_text(text)
# 禁止 Capacitor 把外部链接转交给浏览器等有网络权限的应用。
activity = main / 'java/xyz/makefuturable/xiyou/trial/MainActivity.java'
activity.write_text('''package xyz.makefuturable.xiyou.trial;
import android.webkit.*;
import com.getcapacitor.*;
public class MainActivity extends BridgeActivity {
  @Override public void onCreate(android.os.Bundle state) {
    super.onCreate(state);
    getBridge().setWebViewClient(new BridgeWebViewClient(getBridge()) {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
      @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { return true; }
    });
  }
}
''')
# 秒级版本号（从 2025 年起算），同一 worker 复用本机稳定的 Android debug 签名。
version = int(time.time()) - 1735689600
release = re.search(r"XY\.VERSION\s*=\s*'([^']+)'", Path('../../demo/js/data.js').read_text()).group(1)
gradle = Path('app/build.gradle')
text = gradle.read_text().replace('versionCode 1', f'versionCode {version}')
gradle.write_text(text.replace('versionName "1.0"', f'versionName "{release}"'))
PY
cp -R ../../demo/. app/src/main/assets/public/
# 测试版沿用正式应用名与下载命名，仅以独立包名安装共存；使用专用的持久调试签名。
clean+=("ANDROID_USER_HOME=$HOME/.android-tiangong")
"${clean[@]}" ./gradlew --offline --no-daemon --max-workers=3 --quiet assembleDebug
apk=app/build/outputs/apk/debug/app-debug.apk
tools=$(printf '%s\n' "${ANDROID_HOME:-$ANDROID_SDK_ROOT}"/build-tools/* | sort -V | tail -1)
"${clean[@]}" "$tools/apksigner" verify "$apk" >/dev/null
badging=$("${clean[@]}" "$tools/aapt" dump badging "$apk")
[[ $badging == "package: name='xyz.makefuturable.xiyou.trial' versionCode='"* && $badging != *android.permission.INTERNET* ]]
"${clean[@]}" python3 -I - "$apk" "$out" <<'PY'
import shutil, sys
with open(sys.argv[1], 'rb') as src, open(sys.argv[2], 'xb') as dst:
    shutil.copyfileobj(src, dst)
PY
