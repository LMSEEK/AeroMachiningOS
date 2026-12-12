# 生产部署前必过清单

> 在执行 `docker compose up -d --build` 之前，逐项确认。
> 任何一项未通过 → 禁止上线。

---

## 基础设施

- [ ] 操作系统：**Ubuntu 22.04+** / **CentOS 8+**，2C4G+
- [ ] Docker 版本 ≥ **24**（`docker --version`）
- [ ] Docker Compose 版本 ≥ **v2**（`docker compose version`）
- [ ] 域名 / 内网 IP 已解析到目标服务器
- [ ] 防火墙开放端口 **80**（HTTP）和 **443**（HTTPS）
- [ ] 服务器有足够磁盘空间（建议 ≥ 20G，含 pgdata + miniodata）

## 敏感凭据

- [ ] `bash deploy/gen-secrets.sh` 已执行
- [ ] `secrets/database_url` 中的 `POSTGRES_PASSWORD` **不是** 示例值
- [ ] `secrets/jwt_secret` 已随机生成（长度 ≥ 32 字节）
- [ ] `secrets/admin_initial_password` 已随机生成（长度 ≥ 16 字符）
- [ ] `secrets/postgres_password` 与 `database_url` 中密码一致
- [ ] `secrets/minio_root_password` 已随机生成
- [ ] `secrets/` 目录**未**纳入 git 版本控制（检查 `.gitignore`）

## 环境与网络

- [ ] `.env` 文件已复制自 `.env.production.example`
- [ ] `.env` 中 `CORS_ORIGINS` 设置为**实际前端域名**（不是 `*`）
- [ ] `.env` 中 `NODE_ENV=production`
- [ ] HTTPS 证书就绪（`bash deploy/init-cert.sh <ip>` 已执行）
- [ ] 自签证书有效期 ≥ 1 年；或 CA 证书链完整
- [ ] `POSTGRES_USER` / `POSTGRES_DB` 与 `database_url` 中一致

## 数据备份

- [ ] `pgdata` 卷**定期备份**已配置（crontab + `deploy/backup.sh`）
- [ ] MinIO 数据定期同步（`mc mirror` 到外部 S3 / 本地目录）
- [ ] 备份保留策略已设定（建议 ≥ 14 天）
- [ ] 至少一次**恢复演练**已完成（用备份文件成功恢复）

## 日志与监控

- [ ] 日志保留策略：30 天（logrotate 或 `docker logs --tail` 限制）
- [ ] `/health` 端点可从外部访问（`curl https://<host>/health`）
- [ ] docker-compose 健康检查配置正确（每个服务都有 `healthcheck`）
- [ ] 如需接入 Prometheus/Grafana：endpoint 已规划（见 [`../operations/MONITORING.md`](../operations/MONITORING.md)）

## 安全与合规

- [ ] 管理员初始密码（`secrets/admin_initial_password`）已记录在安全位置
- [ ] **首次部署后必须立即**用 admin 登录并修改默认密码
- [ ] JWT 过期时间已确认（Access: 15m / Refresh: 7d）
- [ ] 登录限流参数已确认（60s / 20 次）
- [ ] CORS 白名单不包含 `localhost`（生产环境）

## 构建与质量

- [ ] CI 流水线（GitHub Actions）**最后一次构建全绿**
- [ ] 后端单元测试全部通过（`npm run test`）
- [ ] 分支覆盖率 ≥ **80%**（当前 82.28%）
- [ ] `npm run build` 在干净环境无 warning
- [ ] Prisma `migrate deploy` 在目标 DB 可正常执行

## 上线前最终验证

- [ ] `docker compose config` 无报错
- [ ] 启动后 6 个服务全部 healthy
- [ ] 浏览器打开 `https://<host>/` 无证书警告（或已导入 CA 证书）
- [ ] admin 登录成功
- [ ] 创建一个测试 WorkOrder 并完成报工 + 检验 + 发货（最小闭环验证）
- [ ] 全链路批次追溯查询返回正确结果
