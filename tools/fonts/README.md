# tools/fonts — 图字字体来源与授权说明

本目录记录 `demo/js/glyphs.js` 图字轮廓数据的字体来源、授权与生成方式。
仓库**只分发轮廓派生数据**（`demo/js/glyphs.js` 内的 256 单位相对路径与 advance），
**不随仓分发字体文件（TTC/OTF/TTF）**；字体文件仅在开发机上通过 `--font` 显式传入。

## 字体

| 项 | 值 |
|---|---|
| 字体文件（开发机系统包） | `/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc` |
| 字体名（name ID 4） | `Noto Serif CJK SC Bold` |
| TTC 子字体索引（SC） | `2`（`fc-scan` 实测：0 = Noto Serif CJK JP Bold，1 = KR Bold，**2 = SC Bold**，3 = TC Bold） |
| unitsPerEm | `1000` |
| 垂直度量（OS/2 sTypoAscender / sTypoDescender） | `880 / -120` → 256 单位下 `asc = 225`、`desc = 31`（`asc + desc = 256`；`desc/256 = 0.12109375`） |
| 上游 | `noto-cjk`（`https://github.com/googlei18n/noto-cjk`，取自 `/usr/share/doc/fonts-noto-cjk/copyright`） |
| 版权 | `Copyright: 2010-2015, Google Corporation`（`fc-scan` 与 `/usr/share/doc/fonts-noto-cjk/copyright` 第 73 行） |
| 授权 | `License: SIL OFL 1.1`（SIL Open Font License 1.1） |

完整许可正文见 `tools/fonts/OFL-1.1.txt`（从系统包 `/usr/share/doc/fonts-noto-cjk/copyright`
第 83–172 行 `License: SIL-1.1` 段逐行拷贝整理，仅去前导缩进与 Debian 段落标记 `.`）。

## 生成（仅本地 / 开发机）

```bash
python3 -m pip install fonttools      # 仅本地开发机需要；不改 server/requirements-dev.txt
python3 tools/glyphs-build.py --font /usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc
```

- `--index` 默认 `2`（SC）；`--out` 默认 `demo/js/glyphs.js`；`--chars` 默认 `tools/glyphs-chars.txt`。
- `fontTools` 在脚本内**延迟 import**：仅 build 或 `--check --font` 时需要；缺失时退出码 2 并提示
  `pip install fonttools`。
- 脚本扫描 `demo/index.html` 与 `demo/js/*.js`（排除 `glyphs.js`）的字符串/模板字面量提取字符集，
  写入 `tools/glyphs-chars.txt` 与 `demo/js/glyphs.js` 的 `/* @glyph-data:begin */` …
  `/* @glyph-data:end */` 标记区（只替换标记区，保留手写运行时）。
- 输出确定性：字符按码点排序、无时间戳、LF 与尾换行；重复生成逐字节一致。

## 校验（零第三方依赖；已纳入 CI 门禁）

```bash
python3 tools/glyphs-build.py --check
```

- `--check` 无字体时零第三方依赖（不依赖字体与 fontTools）；`tools/glyph-test.js` 第 2 条会执行
  `python3 tools/glyphs-build.py --check`（matrix `node:glyph`，CI 经 `bash tools/verify.sh --full --profile ci` 执行），
  已纳入 CI 门禁。
- 校验字符清单、数据块 JSON 结构、路径字符合法性、禁用片段（`<text` / `fillText|strokeText` /
  `<use` / `http`）、体积预算（raw ≤ 640×1024B 且 gzip(mtime=0) ≤ 260×1024B）与 `field.js` 4 个调用点；
  成功打印 `[glyph-check] OK chars=<N> digits=10 sym=5 field=4 raw=<B> gzip=<B>`。
- gzip 口径：`--check`/本 README 的 gzip 数值为 Python `gzip.compress(mtime=0)` 口径（205,005B）；
  `tools/glyph-test.js` 体积断言为 Node `zlib.gzipSync(level 9)` 口径（203,591B）；两者均 ≤260KB 预算。
- 本地逐字节幂等复验（需要字体 + fontTools）：

```bash
python3 tools/glyphs-build.py --check --font /usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc --index 2
```

## 更换字体

换字体只需 `--font` / `--index` 重新生成（零代码改动），前提是新字体覆盖
`tools/glyphs-chars.txt` 中的全部字符（缺字会列出并失败）；`asc/desc` 随字体更新，
CSS `.gx-svg` 的 `vertical-align` 需按新的 `-(desc/256) em` 回填。
