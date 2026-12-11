/* 把仓库内 demo/ 同步为 app/www（Capacitor webDir），保持 App 与 H5 同源同一份代码 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.resolve(ROOT, '..', 'demo');
const DEST = path.resolve(ROOT, 'www');

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else if (entry.isFile()) fs.copyFileSync(s, d);
  }
}

if (!fs.existsSync(SRC)) {
  console.error('[copy-web] demo/ 不存在：', SRC);
  process.exit(1);
}
if (fs.existsSync(DEST)) fs.rmSync(DEST, { recursive: true, force: true });
copyDir(SRC, DEST);
console.log('[copy-web] synced:', SRC, '->', DEST);
