# docker-compose.yml 完整解析

> Compose 文件位置：`c:\Users\limar\Documents\Trae_Workspaces\AeroMachiningOS\docker-compose.yml`
> 配置版本：Docker Compose v2

---

## 6 个服务总览

| # | 服务名 | 镜像 | 作用 | 重启策略 | 健康检查 |
|---|--------|------|------|----------|----------|
| 1 | `postgres` | `postgres:16-alpine` | 主数据库 | always | pg_isready |
| 2 | `redis` | `redis:7-alpine` | 缓存 / 限流 | always | redis-cli ping |
| 3 | `minio` | `minio/minio` | 对象存储 | always | /minio/health/live |
| 4 | `minio-init` | `minio/mc` | 一次性初始化：创建 bucket | 退出即停 | - |
| 5 | `backend` | 自构建 NestJS API | API 服务 | always | /health |
| 6 | `web` | 自构建 Nginx + Vue3 | 前端 + 反代 | always | / |

## secrets 管理

所有敏感值通过 `secrets/` 目录挂载注入，**不进入 `.env`**：

| 容器内路径 | 来源文件 | 用途 |
|-----------|---------|------|
| `/run/secrets/database_url` | `secrets/database_url` | PostgreSQL 连接串 |
| `/run/secrets/jwt_secret` | `secrets/jwt_secret` | JWT 签名密钥 |
| `/run/secrets/admin_initial_password` | `secrets/admin_initial_password` | seed 初始管理员密码 |
| `/run/secrets/postgres_password` | `secrets/postgres_password` | postgres 数据库超级用户密码 |
| `/run/secrets/minio_root_password` | `secrets/minio_root_password` | MinIO root 密码 |

生成命令：

```bash
bash deploy/gen-secrets.sh
```

## 健康检查依赖链

```mermaid
graph LR
    A[postgres<br/>pg_isready] --> B[redis<br/>redis-cli ping]
    B --> C[minio<br/>/minio/health/live]
    C --> D[minio-init<br/>mc mb --ignore-existing]
    D --> E[backend<br/>/health]
    E --> F[web<br/>/]
```

`depends_on` 使用 `condition: service_healthy` 确保每个服务仅在依赖健康后启动。

## 数据卷

| Named Volume | 挂载路径 | 说明 |
|-------------|---------|------|
| `pgdata` | postgres `/var/lib/postgresql/data` | PostgreSQL 数据文件 |
| `redisdata` | redis `/data` | Redis RDB/AOF |
| `miniodata` | minio `/data` | MinIO 对象存储 |

## 端口暴露

| 端口 | 服务 | 暴露 | 说明 |
|------|------|------|------|
| 80 | web | ✅ 对外 | HTTP → 301 跳转 443 |
| 443 | web | ✅ 对外 | HTTPS |
| 3000 | backend | ❌ 内部 | 仅 Docker 网络 |
| 5432 | postgres | ❌ 内部 | 仅 Docker 网络 |
| 6379 | redis | ❌ 内部 | 仅 Docker 网络 |
| 9000/9001 | minio | ❌ 内部 | 仅 Docker 网络 |

> 数据库/缓存/存储端口**不对外暴露**，仅 backend 容器可访问。

## 常见操作命令

```bash
# 启动 / 停止
docker compose up -d --build
docker compose down

# 日志追踪
docker compose logs -f --tail=200 backend
docker compose logs -f postgres

# 进入容器交互
docker compose exec postgres psql -U aeromachining
docker compose exec backend sh

# 查看服务状态
docker compose ps
docker compose top

# 重新构建单个服务
docker compose up -d --build backend

# 清理数据卷（⚠️ 破坏性）
docker compose down -v
docker volume rm aeromachiningos_pgdata
```

---

## Sandbox vs Enterprise Compose 差异

| 维度 | Sandbox | Enterprise（主仓库） |
|------|---------|----------------------|
| 服务数 | 3 | 6 |
| 服务列表 | postgres + backend + web | postgres + redis + minio + minio-init + backend + web |
| HTTPS | ❌ HTTP（80） | ✅ HTTPS（443）+ 自签证书 |
| secrets | ❌ | ✅ secrets/ 文件注入 |
| 数据库迁移 | `prisma db push`（在 entrypoint） | `prisma migrate deploy` |
| Redis / MinIO | ❌ | ✅ |
| 端口对外 | 3000 可暴露（开发用） | 仅 80/443 |
| 仓库可见性 | Public | Private |

详细对比见 [`../../commercial/SANDBOX-VS-ENTERPRISE.md`](../../commercial/SANDBOX-VS-ENTERPRISE.md)。
