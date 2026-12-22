---
name: agent-3d-standards
description: 派发子代理生成 3D 模型/渲染/美术资产时的输出防爆硬规矩。当主代理要用 Agent 工具让子代理"做 3D 模型 / 出造型 / 渲染角色 / 生成 GLB 或 PNG"时，必须把本文件「七条硬规矩」全文复制进 agent 的 prompt 并逐条执行；发现子代理回复超过摘要限制时立即中止重派。
---

# agent-3d-standards — 3D 美术子代理输出防爆规矩

背景教训：曾把"4 个角色 × 3 视图 + GLB + 拼版"塞进一个 agent 任务，agent 把几百行建模代码贴进最终回复，叠加主对话已有的大图与长日志，直接触发"输出过长"报错、任务零产出。以下规矩用于杜绝复发。

## 七条硬规矩（派发时全文复制进 agent prompt）

1. **产物只落文件，回复只留摘要**：建模代码一律用 Write 工具写入文件；最终回复 ≤ 30 行 / 600 字，只含：产出文件路径清单、每角色统计（parts / 三角形 / GLB 字节数）、异常与阻塞点。
2. **禁止读大二进制**：禁止 Read 或 cat/base64 任何 GLB/PNG/JPG 产物；验证只调用 `validate_glb()` 并只报返回的数字。
3. **Shell 输出必须截断**：所有生成/验证命令追加 `| tail -n 20`（或 head 等价）；禁止无过滤的 `grep -r` / `cat` 大文件。
4. **一次任务一个角色**：每个 agent 只做 1 个角色的 1 个风格版本（GLB + 主视图 + 三视图 PNG）；多角色多风格由主代理分多次小任务派发，绝不合并。
5. **参考图最多读一张**：只 Read 一张小尺寸参考图（≤1200px，JPEG），其余参考一律只写路径不读入。
6. **不复述共享库**：`docs/character-styles/_shared/xy3d.py` 由主代理维护；agent 只 `sys.path.insert` 引用，回复中不复述其 API 或源码。
7. **失败只报尾部**：渲染/导出失败时，回复只贴 stderr 最后 20 行；不得全量贴日志或重试刷屏。

## 派发模板（主代理复制改用）

```
任务：用 docs/character-styles/_shared/xy3d.py 做出【角色名】的【风格版】3D 原型。
风格参照（只许 Read 这一张）：/tmp/xxx_ref.jpg
产出（全部写到 docs/character-styles/<dir>/ 下）：
  model.py            建模代码（用 Write 写文件，禁止贴在回复里）
  models/<name>.glb   validate_glb 校验通过
  renders/<name>.png + _front/_side/_back.png
运行方式：PYTHONPATH=/tmp/xy3libs python3 model.py
七条硬规矩（逐条执行）：<在此粘贴上文 1–7 条全文>
汇报格式：≤30 行摘要 = 文件路径清单 + 统计数字（parts/三角形/字节数）+ 阻塞点。
```

## 轻量派发模式（2026-12-22 复发教训，优先于上面的模板）

主代理单轮输出同样受平台截断限制：曾在一轮里批量派发 4 个 agent、每个 prompt 复制七条全文，单轮输出近万 token，再次触发「输出过长」且零产出。因此：

1. **每轮只派 1 个 agent**，绝不批量；多任务拆成多轮串行派发。
2. **派发 prompt ≤ 15 行**：七条硬规矩不再复制进 prompt，改为让子代理第一步 Read 本 SKILL.md 全文并逐条执行（意图不变：规矩必须被执行）。
3. 角色/风格细节写入 `docs/character-styles/_shared/briefs.md`，子代理 Read 自己的小节自取，主代理 prompt 只指路。
4. 主代理任何单轮回复保持简短；长内容一律落文件，绝不贴进回复。
5. 单轮硬预算 ≤1.5K token（文本+所有工具调用参数合计；实测平台单轮上限约 4K，2026-12-22 第三次复发确认）。

## 主代理侧配套义务

- 派发前：确认共享库可用（冒烟一遍 `Model/export_glb/render_character`）；把参考图压成小图放 `/tmp`。
- 汇收后：由主代理（而非子代理）Read 渲染 PNG 做视觉检查；子代理不读产物图。
- 质量关：主代理检查三角面数（建议单角色 ≤3 万）、GLB 可被 `validate_glb` 解析、三视图齐全；不合格打回重做，重做任务同样带七条硬规矩。
