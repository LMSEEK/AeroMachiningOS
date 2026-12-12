# v1.0.0 生产部署步骤

> 部署文件根：`c:\Users\limar\Documents\Trae_Workspaces\AeroMachiningOS`
> 核心文件：`docker-compose.yml`、`.env.production.example`、`deploy/gen-secrets.sh`、`deploy/init-cert.sh`

---

## 前置条件

- Ubuntu 22.04+ / CentOS 8+，2C4G+
- Docker 24+ / Docker Compose v2+
- 域名或内网 IP
- 开放端口 80（HTTP）、443（HTTPS）

## 部署步骤

### 1. 准备环境变量

```bash
cp .env.production.example .env
# 按需修改 CORS_ORIGINS、JWT_EXPIRES_IN 等非敏感项
```

### 2. 生成 secrets（敏感凭据）

```bash
bash deploy/gen-secrets.sh
# 在仓库根生成 secrets/ 目录，包含：
#   secrets/database_url
#   secrets/jwt_secret
#   secrets/admin_initial_password
#   secrets/postgres_password
#   secrets/minio_root_password
```

> ⚠️ **禁止**将 secrets/ 纳入版本控制（.gitignore 已配置）。

### 3. 生成 HTTPS 证书

```bash
bash deploy/init-cert.sh <内网IP>
# 在 deploy/certs/ 生成自签证书：
#   deploy/certs/server.crt
#   deploy/certs/server.key
```

### 4. 启动所有服务

```bash
docker compose up -d --build
```

### 5. 健康检查（按依赖顺序）

```bash
# 等待 postgres 就绪
docker compose exec postgres pg_isready -U aeromachining

# 等待 redis 就绪
docker compose exec redis redis-cli ping

# 等待 minio 就绪
curl http://localhost:9000/minio/health/live

# minio-init 一次性 Job（自动创建 bucket）
docker compose logs minio-init

# 等待 backend 就绪
curl http://localhost:3000/health
# 期望返回 {"status":"ok"}

# 等待 web 就绪（Nginx）
curl -k https://localhost/
```

### 6. 访问系统

- **Web UI**: `https://<host>/`
- **Backend API**: `https://<host>/api/`
- **健康检查**: `https://<host>/health`

### 7. 默认管理员凭据

来自 `backend/prisma/seed.ts`：

| 字段 | 值 |
|------|-----|
| 用户名 | `admin` |
| 密码 | `secrets/admin_initial_password` 文件内容（由 gen-secrets.sh 随机生成） |

> 🚨 **首次登录后必须立即修改密码**。

## 6 个服务列表

| 服务 | 镜像 | 作用 | 数据卷 |
|------|------|------|--------|
| `postgres` | `postgres:16-alpine` | 主数据库 | `pgdata` |
| `redis` | `redis:7-alpine` | 缓存 / 会话 | `redisdata` |
| `minio` | `minio/minio` | 对象存储 | `miniodata` |
| `minio-init` | `minio/mc`（一次性） | 创建 MinIO bucket | - |
| `backend` | 自构建 NestJS | API 服务 | - |
| `web` | 自构建 Nginx + Vue3 | 前端 + 反代 | - |

## 端口映射

| 端口 | 服务 | 网络 | 说明 |
|------|------|------|------|
| 80 | web（Nginx） | 对外 | HTTP，301 → 443 |
| 443 | web（Nginx） | 对外 | HTTPS |
| 3000 | backend（NestJS） | 内部 | 仅 Docker 网络内可访问 |
| 5432 | postgres | 内部 | 仅 Docker 网络内可访问 |
| 6379 | redis | 内部 | 仅 Docker 网络内可访问 |
| 9000/9001 | minio | 内部 | 仅 Docker 网络内可访问 |

## 数据卷挂载

| Named Volume | 挂载路径 | 说明 |
|-------------|---------|------|
| `pgdata` | `/var/lib/postgresql/data` | PostgreSQL 数据持久化 |
| `redisdata` | `/data` | Redis RDB/AOF 持久化 |
| `miniodata` | `/data` | MinIO 对象存储持久化 |

## 环境变量关键值

| 变量 | 位置 | 说明 |
|------|------|------|
| `DATABASE_URL` | `secrets/database_url` | PostgreSQL 连接串 |
| `JWT_SECRET` | `secrets/jwt_secret` | JWT 签名密钥 |
| `ADMIN_INITIAL_PASSWORD` | `secrets/admin_initial_password` | 首次 seed 密码 |
| `POSTGRES_PASSWORD` | `secrets/postgres_password` | postgres 数据库密码 |
| `MINIO_ROOT_PASSWORD` | `secrets/minio_root_password` | MinIO root 密码 |
| `JWT_EXPIRES_IN` | `.env` | 默认 `15m` |
| `JWT_REFRESH_EXPIRES_IN` | `.env` | 默认 `7d` |
| `CORS_ORIGINS` | `.env` | 前端域名白名单 |
| `NODE_ENV` | `.env` | `production` |

## 常见运维命令

```bash
# 查看全部服务状态
docker compose ps

# 查看 backend 日志
docker compose logs -f --tail=200 backend

# 进入 postgres 交互 shell
docker compose exec postgres psql -U aeromachining

# 重启单个服务
docker compose restart backend

# 全量停止并删除容器（保留数据卷）
docker compose down

# 全量停止并清除数据（⚠️ 慎用）
docker compose down -v
```
