# AeroMachiningOS P0-1 ~ P0-3 部署验收清单

> 用途：在目标服务器（内网，装有 Docker + Docker Compose v2）现场逐项勾选。
> 下文 `<IP>` 一律替换为服务器实际内网 IP，例如 `192.168.1.100`。

## 前置条件（全部满足才能开始）

- [ ] 服务器已安装 Docker Engine + Docker Compose v2（`docker compose version` 可用）
- [ ] 已执行 `cp .env.production.example .env`，并填写真实 `POSTGRES_PASSWORD` / `JWT_SECRET` / `MINIO_ROOT_PASSWORD`
- [ ] `.env` 中 `CORS_ORIGINS=https://<IP>` 已改为实际内网 IP
- [ ] 首次部署已设 `SEED_ON_START=true` 并填写 `ADMIN_INITIAL_PASSWORD`（用于初始化管理员）

---

## P0-1 生产部署骨架

| 序号 | 验收项 | 操作 / 命令 | 通过标准 |
|---|---|---|---|
| 1 | 六服务正常启动 | `docker compose up -d --build` | 无构建报错，命令正常返回 |
| 2 | 服务健康状态 | `docker compose ps` | postgres / redis / minio / backend / web 均为 `running`（或 healthy），minio-init 退出码 0 |
| 3 | 数据库迁移成功 | `docker compose logs backend` | 日志含 `Applying migration` 且无 `ERROR`，最终打印后端启动日志 |
| 4 | 数据表完整创建 | `docker compose exec postgres psql -U aeromachining -d aeromachining -c "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';"` | 计数 ≈ 63（业务表） |
| 5 | 后端健康检查 | `curl -sk https://<IP>/health` | 返回 `{"status":"ok","database":"up",...}` |
| 6 | 管理员可登录 | 浏览器打开 `https://<IP>`，用 seed 的 admin 账号登录 | 登录成功进入系统主页 |
| 7 | seed 已关闭 | 登录成功后改 `.env` 中 `SEED_ON_START=false` | 避免每次重启重复初始化管理员 |

---

## P0-2 Redis / MinIO 接线

### 2.1 Redis —— 登录限流

| 序号 | 验收项 | 操作 / 命令 | 通过标准 |
|---|---|---|---|
| 1 | 限流触发 | 连续 20+ 次错误密码登录（命令见下） | 最后几次返回 HTTP `429` |
| 2 | 限流响应体 | 观察 429 响应 JSON | 含 `message` 与 `retryAfterSec`（秒数 > 0） |
| 3 | 正确登录清零 | 限流后等待或用正确密码登录 | 正确登录成功，不再 429 |

限流测试命令（推荐先把 `.env` 里 `LOGIN_RATE_LIMIT_MAX_ATTEMPTS=3` 调小便于验证，验完改回）：

```bash
for i in $(seq 1 21); do
  curl -sk -o /dev/null -w "%{http_code}\n" \
    -X POST "https://<IP>/api/auth/login" \
    -H 'Content-Type: application/json' \
    -d '{"username":"wrong","password":"wrong"}'
done
```

预期：末尾出现 `429`。

### 2.2 MinIO —— 附件上传 / 下载

| 序号 | 验收项 | 操作 / 命令 | 通过标准 |
|---|---|---|---|
| 1 | 存储桶自动创建 | `docker compose logs backend` | 日志含 `已创建 MinIO 存储桶: aeromachining`（首次） |
| 2 | 文件上传 | 前端「附件上传」功能，或 curl（见下） | 返回 `{key, bucket, size, contentType, url}` |
| 3 | 临时下载链接 | 用返回的 `key` 调 `/files/url`，浏览器打开 url | 能下载到原文件内容 |

上传测试命令：

```bash
TOKEN=$(curl -sk -X POST "https://<IP>/api/auth/login" \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"<你的管理员密码>"}' | jq -r .access_token)

echo "hello" > /tmp/t.txt
curl -sk -X POST "https://<IP>/api/files/upload?folder=documents" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@/tmp/t.txt"
```

预期：返回 JSON 含 `key` 和 `url`。

---

## P0-3 内网 HTTPS

| 序号 | 验收项 | 操作 / 命令 | 通过标准 |
|---|---|---|---|
| 1 | 证书生成 | `bash deploy/init-cert.sh <IP>` | 生成 `certs/ca.crt`、`server.crt`、`server.key`、`fullchain.crt`，无报错 |
| 2 | nginx 启动无证书错误 | `docker compose up -d --build` + `docker compose logs web` | 无 `cannot load certificate` / `No such file` 错误 |
| 3 | HTTPS 可访问 | `curl -sk https://<IP>/` | 返回前端 HTML |
| 4 | HTTP 自动跳转 | `curl -sI http://<IP>/` | 返回 `301`，`Location: https://...` |
| 5 | 安全响应头 | `curl -skI https://<IP>/` | 含 `Strict-Transport-Security`、`X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy` |
| 6 | 禁用旧 TLS | `openssl s_client -connect <IP>:443 -tls1 2>/dev/null \| head -1` | 连接失败（协议被拒）；`-tls1_2` / `-tls1_3` 成功 |
| 7 | 证书无告警 | 客户端导入 `certs/ca.crt` 到「受信任的根证书颁发机构」后浏览器访问 `https://<IP>` | 地址栏为正常锁图标，无「不安全」告警 |
| 8 | HTTPS 下业务可用 | 浏览器登录 + 上传附件 | 登录、刷新令牌、附件上传下载均正常 |
| 9 | CORS 无告警 | `docker compose logs backend` | 无 `CORS_ORIGINS 未配置` 警告 |

---

## P0-4 密钥管理

| 序号 | 验收项 | 操作 / 命令 | 通过标准 |
|---|---|---|---|
| 1 | 密钥生成 | `bash deploy/gen-secrets.sh` | 生成 5 个文件到 `./secrets`，末尾打印管理员初始密码 |
| 2 | 密钥文件权限 | `ls -l secrets/` | 均为 `-rw-------`（600），仅属主可读写 |
| 3 | .env 无明文密钥 | 检查 `.env` | 无 `POSTGRES_PASSWORD` / `JWT_SECRET` / `MINIO_ROOT_PASSWORD` 明文 |
| 4 | secrets 不入库 | `git status` | `secrets/` 不出现在未跟踪列表（已 gitignore） |
| 5 | 服务用密钥启动 | `docker compose up -d --build` + `docker compose logs backend` | 各服务正常，backend 无 `JWT_SECRET 未配置` 报错 |

---

## P0-5 备份 / 恢复演练

| 序号 | 验收项 | 操作 / 命令 | 通过标准 |
|---|---|---|---|
| 1 | 执行全量备份 | `./deploy/backup.sh` | 生成 `backups/db_*.dump` 与 `backups/minio_*` 目录 |
| 2 | 备份文件有效 | `ls -lh backups/` | `db_*.dump` 大小 > 0，`minio_*` 内有对象文件 |
| 3 | 定时备份已配置 | `crontab -l` | 含 `deploy/backup.sh` 条目 |
| 4 | 恢复演练 | `./deploy/restore.sh backups/db_<时间戳>.dump` | 输入 `yes` 后恢复成功，无 `ERROR` 输出 |
| 5 | 恢复后数据一致 | 浏览器登录系统核对关键业务数据 | 数据与备份时点一致 |

**恢复演练步骤**（建议在演练环境执行，勿直接在正式生产验证）：

1. 记录一条关键业务数据（如某客户/订单），或新建一条测试数据。
2. `./deploy/backup.sh` 生成最新备份。
3. 修改或删除该条数据，确认数据已变化。
4. `./deploy/restore.sh backups/db_<时间戳>.dump`，输入 `yes` 恢复。
5. 重新登录系统核对，被改/删的数据已还原。

> MinIO 附件恢复：在 mc 容器内反向 mirror，即
> `mc mirror --overwrite backups/minio_<时间戳> local/aeromachining`（方向与备份相反）。

---

## P1-1 告警通知（可选）

| 序号 | 验收项 | 操作 / 命令 | 通过标准 |
|---|---|---|---|
| 1 | 配置 Webhook | 在 `.env` 填写 `ALERT_WEBHOOK_URL`（飞书/钉钉机器人地址） | 后端启动无「告警推送失败」报错 |
| 2 | 慢请求告警触发 | 构造一次耗时 >1s 的请求（如压测或临时调大 `ALERT_SLOW_MS`） | Webhook 收到 `SLOW_REQUEST` 告警 |
| 3 | 未配置降级 | 将 `ALERT_WEBHOOK_URL` 留空并重启 | 后端正常启动，无告警相关报错，业务不受影响 |
| 4 | 告警节流 | 短时间内连续触发同类型告警 | 仅收到第一条，后续在 `ALERT_MIN_INTERVAL_SEC` 间隔内被节流 |

> 告警通知为可选增强：不配置 `ALERT_WEBHOOK_URL` 时静默降级，不影响核心业务。

---

## 总体通过判定

- P0-1 全部勾选 → 部署骨架可用，可稳定运行。
- P0-2 全部勾选 → Redis 限流、MinIO 对象存储已实际生效。
- P0-3 全部勾选 → HTTPS 加密 + 安全头 + CORS 收紧完成，满足内网商业化交付基线。
- P0-4 全部勾选 → 敏感密钥已从明文迁移到 secrets 文件，不落地版本库。
- P0-5 全部勾选 → 备份/恢复链路可用，具备灾难恢复能力，P0 阶段全部完成。

> 未通过项请记录具体报错与日志（`docker compose logs <服务名>`），回传后继续修复。
