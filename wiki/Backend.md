# 后端服务（`server/`）

## 技术栈与部署形态

- FastAPI 0.115.6（Starlette 0.41.3 / Uvicorn 0.32.1），以同步 `def` 路由为主，私有 APK 上传采用异步流式读取，前缀 `/api/v1`。
- SQLAlchemy 2.0.36 + PyMySQL 1.1.1 + Alembic 1.14.0，MySQL 8 `utf8mb4_unicode_ci`。
- 鉴权：PyJWT 2.10.1（HS256，限定算法）+ bcrypt 4.2.1（`sha256 → base64 → bcrypt(cost=12)` 预哈希，规避 72 字节截断）。
- 运行：Uvicorn 单 worker 仅监听 `127.0.0.1:8010`，Nginx 反代 `/xiyou/api/`；`docs/openapi/redoc` 关闭。
- 配置（`app/config.py`，环境变量 + `lru_cache`）：`XIYOU_DB_DSN`、`XIYOU_JWT_SECRET`（必填，缺失启动失败）；`XIYOU_ACCESS_TTL=1800`、`XIYOU_REFRESH_TTL=2592000`、`XIYOU_MAX_SAVE_BYTES=262144`。

## 接口清单

| 方法 | 路径 | 鉴权 | 限流 | 请求 | 响应 / 错误 |
|---|---|---|---|---|---|
| GET | `/api/v1/health` | 无 | 无 | — | `{status:"ok", service:"xiyou-api"}` |
| POST | `/api/v1/auth/register` | 无 | 10 次/60s（username+IP） | `{username, password}`（密码 8–72） | token 对 + `user{id,username}`；400/409/422/429 |
| POST | `/api/v1/auth/login` | 无 | 10 次/60s（username+IP） | `{username, password}` | 同上；401/429 |
| POST | `/api/v1/auth/refresh` | 体内 refresh token | 无 | `{refresh_token}` | 新 token 对；401 |
| GET | `/api/v1/save?slot=1..3` | Bearer access | 无 | slot 1–3 | `{slot, revision, payload, updated_at}`；无档 `revision:0, payload:null` |
| PUT | `/api/v1/save` | Bearer access | 无 | `{slot, payload(JSON 对象字符串), revision, device_id}` | `{slot, revision}`；400 非对象 JSON/413 超 256KB/409 冲突（detail 带当前档） |
| POST | `/api/v1/leaderboard/report` | Bearer access | 无 | `{metric, season, value}` | 取历史最大，value 截断到 `[0,1e9]`；400 metric 非法 |
| GET | `/api/v1/leaderboard?metric&season&limit` | 无 | 无 | limit 1–100 | `{items:[{rank,username,value}]}` |
| GET | `/api/v1/notice?limit` | 无 | 无 | limit 截断 1–50 | `{items:[{id,title,body,published_at}]}`（仅 active） |
| GET | `/api/v1/config/manifest` | 无 | 无 | — | `static/manifest.json`，缺省 `{version:0,files:[]}` |
| GET | `/api/v1/config/file/{name}` | 无 | 无 | 正则 `^[a-z0-9_-]{1,32}\.json$` + `normpath` 前缀校验 | JSON 内容或 404 |

**存档并发语义**：版本号 CAS。`revision=0` 依赖唯一约束 `(user_id, slot)` 裁决首写；`revision>0` 用 `UPDATE ... WHERE revision=?` 的 `rowcount` 裁决；冲突返回 409 + 当前完整存档，与前端 `cloud.js` 的冲突解决 UI 契约一致。

**元宝钱包**：`GET /api/v1/save/ingots` 首次领取 10000，用户名精确匹配 `lelezhangzhao` 且永久绑定首次领取的用户 ID；其他账号或禁用账号 403。返回 `{balance,version,items,until,used,now}`，时间均为毫秒。`POST` 同路径提交 `{action:buy/use,id,version,revision?}`，以版本 CAS 防重；经验、银两增益各 30 分钟，同类不可叠加。`ticket/silver5/silver10` 购买必须提供已有 1 号云档的 revision，同事务更新奖励及 `meta.gacha` 的 `meritWeek/marketDay` 共享限购，额外返回 `save:{revision,payload}`。任一版本冲突返回 409，不扣款。日限北京时间 05:00 重置，周限周一 05:00 重置。

## 天工坊

纯链路检查由开发机发送随机字符串并核对 ACP 回执，通过后上报 `checked`；只读规划完成后上报 `planned`。两种终态都只能从 `running` 进入，须先完成问答并取回答复，上报时必须附非空 `text`。服务端保存结果并释放租约，不产生构建或发布申请；用户可通过 `continue` 继续任务。

Worker 复用事件接口写入 `[进展] ` 开头的 assistant 消息，记录实际操作阶段，不转发推理流或原始 ACP 数据；继续任务时从模型上下文排除这些摘要。受控文件白名单含 `demo/index.html`、`demo/js/*.js`、`demo/css/*.css`，其中 `cloud.js`、`tiangong.js`、`voice.js` 仅允许读取、拒绝写入；模型返回无法解析或不在白名单的操作时不立即失败，而是回传可用文件清单与错误提示重新决策，连续 3 次无效才终止任务。

以下路径相对 `/api/v1/dev`。未配置 `TIANGONG_OWNER_ID` 时关闭；必须绑定未禁用且用户名精确为 `lelezhangzhao` 的账号。用户端还须持该 ID 的 access JWT，worker 使用独立 Bearer `TIANGONG_WORKER_TOKEN`，两者不可互换。

- `GET /tasks` 返回在线状态、历史、问题及构建摘要；`POST /tasks` 创建，文字 1–8192 字符，可附一张 PNG/JPEG/WebP（解码 ≤1 MiB，整个 JSON ≤2 MiB）。`POST /tasks/{id}/reply|cancel|continue|approve` 分别答复、取消、继续和申请发布。失效问题或状态冲突返回 409；`approved` 不表示已部署。
- `POST /tasks/asr/sign` 单独注册，缺配置返回 `configured:false`，否则签发腾讯云实时识别 WSS 地址（60 秒有效，16k_zh），不向客户端下发 SecretKey。`GET /builds/{id}/download` 校验归属后读取私有 APK。
- `POST /worker/claim` 领取排队或活动租约过期任务，`POST /worker/{id}/event` 携租约续期、上报进度或问题并取回答。租约 120 秒，库中只存摘要。`POST /worker/{id}/apk` 以 `X-Lease` 和原始二进制流上传（≤160 MiB），发布前复核租约，记录 SHA-256 后进入 `ready`。除创建和上传外，`dev.py` 中 POST 请求体 ≤128 KiB。

## 数据模型

```
users(id PK, username varchar(32) UNIQUE, password_hash varchar(128),
      disabled bool, created_at, last_login_at?)
saves(id PK, user_id idx, slot int, payload text, revision int,
      device_id varchar(64), updated_at, UNIQUE(user_id, slot))
ingot_wallets(id PK 固定 1, user_id UNIQUE, version int, balance int, state text)
notices(id PK, title varchar(120), body text, active bool, published_at)
scores(id PK, user_id idx, metric varchar(32), season varchar(16),
       value int, updated_at, UNIQUE(user_id, metric, season))
```

- 无外键（`saves.user_id`/`scores.user_id` 仅索引）；时间统一 naive UTC（前端 `stamp()` 补 `Z`）。
- 一个 User ↔ 最多 3 条 Save；每 `(metric, season)` 一条 Score；排行榜查询为 `Score ⨝ User`。

## 鉴权与限流

- JWT payload `{sub, typ(access|refresh), iat, exp, jti}`，access 30min / refresh 30d；校验限定 `HS256` 且 `typ` 匹配。
- 限流：进程内滑动窗口 60s/10 次，key = `scene:username:client_ip`，`threading.Lock` 保护；覆盖 register/login 及已配置的 ASR 签名，单 worker 有效。客户端 IP 取 Uvicorn 默认信任链最右侧非信任地址，Nginx 追加 XFF，攻击者伪造左侧 XFF 不能绕过。
- 数据库账号分离：`xiyou_app` 仅 DML，`xiyou_migrator` 拥有 DDL；发布先 `alembic upgrade head` 再重启。

## 迁移

`alembic/versions/0001_init.py` → `0002_ingot_wallets.py`（新增独立元宝钱包表）→ `0003_dev_tasks.py`（`dev_tasks` 存对话、截图、问答与租约，`dev_builds` 存构建元数据）；`env.py` 优先 `XIYOU_DB_MIGRATE_DSN` 否则回落 `XIYOU_DB_DSN`；`app.db` 懒加载引擎使 Alembic 导入 `Base` 不触发配置校验。

## 安全基线（已做好）

- 全部 ORM 参数化，无 SQL 注入；`config_file` 双校验无路径穿越。
- CORS 显式 origin 白名单（含 Capacitor `capacitor://localhost`、`https://localhost`），未开 credentials。
- 所有写操作以 `current_user_id` 派生 `user_id`，无水平越权；无管理员接口。
- 日志不打印请求体/密码/DSN；`.env` 不入库且 0600；旧 token 无登出/撤销。

## 主要风险（评审结论）

- **P1-1 登录限流可绕过**：key 用原始 username，而 MySQL `utf8mb4_unicode_ci` 大小写不敏感 + PAD SPACE，`login` 无格式校验，大小写/尾空格变体无限换桶。
- **P1-2 内存 DoS**：`ratelimit._hits` 过期 key 永不删除；`Credentials.username` 无 `max_length`，可用 1MB 随机用户名永久占内存；register 先限流后校验格式且可无限触发 bcrypt。
- **P1-3 refresh 无撤销**：无状态 JWT 30 天内可无限重放，`jti` 未落库，无 logout，`/refresh` 无限流。
- **P2**：注册/排行榜首报并发 `IntegrityError` → 500；`current_user_id` 不校验用户存在/禁用；深层嵌套 JSON 触发 `RecursionError` → 500；登录时序枚举；用户名正则 `$` 允许尾换行；发布备份把 `.env` 打进 644 tar；JWT secret 未校验强度/占位符。
- **P3**：`decode_token` 未 `require exp/sub`；引擎懒加载非线程安全；缺 FK 与 `(metric,season,value)` 索引；写接口无限流且 `season` 可无限膨胀；无锁文件/依赖漂移；422 回显明文密码；manifest 损坏 JSON 500。
