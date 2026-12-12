# AeroMachiningOS

[![中文](https://img.shields.io/badge/lang-中文-red)](./README.md) [![English](https://img.shields.io/badge/lang-English-blue)](./README.en.md)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-blue.svg)](https://www.typescriptlang.org/)
[![NestJS](https://img.shields.io/badge/NestJS-10-E0234E.svg)](https://nestjs.com/)
[![Vue](https://img.shields.io/badge/Vue-3.4-42b883.svg)](https://vuejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791.svg)](https://www.postgresql.org/)
[![Coverage](https://img.shields.io/badge/coverage-82%25-8cc.svg)](https://github.com/LMSEEK/AeroMachiningOS)
[![Docker](https://img.shields.io/badge/docker-compose-yes-2496ED.svg)](https://www.docker.com/)

**面向航空精密机械加工企业的全流程 ERP / MES / QMS 一体化系统**，覆盖从询价、报价、订单、生产、检验、交付到供应商质量（SCAR、NADCAP）、量具校准、SPC 过程能力的完整业务闭环。

> v1.0.0 已生产就绪 · v1.1.0 开发中（Swagger / SPC / Postgres / MinIO 随货文档均已完成）

---

## ✨ 功能亮点

| 领域 | 核心能力 | 状态 |
|------|---------|:----:|
| **销售链** | RFQ → Quote → SalesOrder → Shipment 全链路；多币种；订单驾驶舱 | ✅ |
| **生产链** | ProductionOrder / WorkOrder 工单拆解；BOM 多级展开；工艺路线；报工与完工 | ✅ |
| **采购链** | PurchaseOrder；供应商准入（ASL / NADCAP）；外协管理；应付账款 | ✅ |
| **质量管理** | IQC / In-Process / Final Inspection；SCAR 8D 闭环；NCR；CoC 自动生成 | ✅ |
| **SPC** | X̄/R 控制图；过程能力（Cp/Cpk/Pp/Ppk）；告警规则；趋势分析 | ✅ |
| **量具校准** | 台账管理；校准周期自动提醒；校准记录；报废流程；逾期统计 | ✅ |
| **库存** | 多批号 / 序列号；DFARS / 假冒件嫌疑标记；出入库事务；安全库存；MRP 基础 | ✅ |
| **合规** | 全链路审计日志；电子签名（Signature / Witness）；JWT + RBAC；数据保留策略 | ✅ |
| **交付物** | 5 种 PDF 自动生成（CoC / FAI / Delivery Note / Packing List / Inspection Report） | ✅ |
| **文档 API** | Swagger / OpenAPI `/api/docs` | ✅ |
| **邮件告警** | SCAR 超期 / 量具校准到期 / 物料过期 定时扫描 + 邮件通知 | ⬜ 暂缓 |
| **FAIR / NADCAP / ECN / MRP-CRP** | 数据模型已预留 | ⬜ 规划中 |

---

## 🏗️ 系统架构

```mermaid
graph LR
    subgraph Frontend
        A1[主布局 + 路由]
        A2[29 业务视图]
        A3[Pinia 状态]
    end
    subgraph Backend
        B1[Auth · JWT · RBAC · 限流]
        B2[32 REST Controllers]
        B3[Common 审计 · 签名 · 编号 · 门禁]
        B4[Prisma ORM · 65 Models]
    end
    subgraph Data
        C[(PostgreSQL aeromachining DB)]
    end
    subgraph Infra
        D[Redis 登录限流]
        E[MinIO 附件 / 证书]
    end
    A1 -->|axios / 3000| B1
    A2 -->|axios / 3000| B2
    B2 --> B3 --> B4 --> C
    B1 -.->|可选| D
    B2 -.->|可选| E
    style Frontend fill:#e3f2fd,stroke:#1976d2
    style Backend  fill:#fce4ec,stroke:#c2185b
    style Data     fill:#fff3e0,stroke:#ef6c00
    style Infra    fill:#e8f5e9,stroke:#388e3c
```

**Docker Compose 生产部署（6 服务）**：`postgres` · `redis` · `minio` · `minio-init` · `backend` · `web(nginx)`

---

## 🧩 技术栈

| 层 | 技术 | 版本 |
|----|------|------|
| 前端 | Vue · Vite · Element Plus · Pinia · TypeScript | 3.4 / 5 / 2.5 / 2.1 / 5.8 |
| 后端 | NestJS · Prisma · Passport-JWT · Class-Validator · PDFKit | 10 / 5.12 / 4 / 0.14 / 0.21 |
| 数据 | PostgreSQL · Redis · MinIO | 16 · 7 · latest |
| 测试 | Jest（后端）· Vitest（前端）· Supertest | 29 · 3 · 6 |
| 质量门禁 | CI GitHub Actions · 分支覆盖率 ≥ 80% · Docs Gate | — |
| 部署 | Docker Compose · Nginx · HTTPS 自签名证书 | — |

---

## 📁 目录结构

```
AeroMachiningOS/
├── backend/                    # NestJS 后端（端口 3000）
│   ├── src/
│   │   ├── auth/               # 登录 / JWT / 限流
│   │   ├── common/             # 审计 · 签名 · 编号 · 门禁 · 告警 Webhook
│   │   ├── master-data/        # 客户 · 供应商 · 物料 · 产品 · 设备 · 工作中心 · 量具
│   │   ├── rfq/ · quote/ · sales-order/ · shipment/   # 销售链
│   │   ├── procurement/ · outsourcing/                 # 采购 / 外协
│   │   ├── production/ · work-orders/                  # 生产
│   │   ├── inventory/ · mrp/                           # 库存 / MRP
│   │   ├── quality/          # IQC · Inspection · SPC · CoC · FAI
│   │   ├── gauges/           # 量具校准
│   │   ├── engineering/ · finance/ · storage/ · traceability/
│   │   ├── prisma/           # Prisma 模块
│   │   └── main.ts · app.module.ts
│   ├── prisma/
│   │   ├── schema.prisma     # 65 模型
│   │   ├── migrations/       # Postgres 迁移
│   │   ├── legacy-sqlite-migrations/   # 历史 SQLite 迁移（已废弃）
│   │   └── seed.ts           # 初始化管理员 + 模拟业务数据
│   └── scripts/
│       ├── backup-db.mjs     # Prisma 事务 JSON 全量备份
│       ├── restore-db.mjs    # 备份恢复 + 逐表行数核对
│       ├── migrate-sqlite-to-postgres.mjs   # 旧 SQLite → Postgres 一次性迁移
│       └── AeroMachiningOS-API-Test.postman_collection.json
├── frontend/                   # Vue 3 前端（端口 5173 dev / 80 prod）
│   └── src/
│       ├── views/            # 29 业务视图
│       ├── router/ · stores/ · api/ · layouts/
│       └── types/
├── docker-compose.yml          # 生产部署
├── .env.example                # 根（docker compose 部署变量）
├── backend/.env.example        # 后端本地运行变量
├── deploy/                     # 生产运维脚本（密钥 / 证书 / crontab）
├── docs/
│   ├── architecture/          # 架构、模块、ER 图
│   ├── deployment/            # Docker / 备份恢复 / 生产检查清单
│   ├── opens/                 # ROADMAP · KNOWN-ISSUES · TECH-DEBT
│   ├── versions/              # v1.0.0 / v1.1.0 版本文档
│   └── CHANGELOG.md
└── .github/workflows/          # CI · Docs Gate
```

---

## 🚀 快速开始

### 方式一：Docker Compose（推荐用于生产）

```bash
# 1. 复制配置
cp .env.production.example .env
cp backend/.env.example backend/.env
# 编辑 .env 填写强密码（至少改 POSTGRES_PASSWORD / JWT_SECRET / MINIO_ROOT_PASSWORD）

# 2. 生成密钥（一次性）
bash deploy/gen-secrets.sh

# 3. 启动
docker compose up -d --build

# 4. 查看各服务健康状态
docker compose ps
```

服务就绪后：

| 服务 | 地址 |
|------|------|
| 前端 | `http://<host>/` 或 HTTPS |
| 后端 API | `http://<host>:3000/` |
| Swagger | `http://<host>:3000/api/docs` |
| MinIO Console | `http://<host>:9001/` |

### 方式二：本地开发（Windows / macOS / Linux）

前置条件：**Node.js ≥ 22** · **PostgreSQL 16** · （可选）Redis / MinIO。

```powershell
# Windows PowerShell
# 1. 克隆后进入 backend
cd backend

# 2. 安装依赖（pnpm 推荐）
pnpm install      # 或 npm install

# 3. 复制 .env 模板
Copy-Item .env.example .env
# 编辑 .env：DATABASE_URL 指向本地 Postgres；JWT_SECRET 改为长随机串；
#           MINIO 未配置时留空或用默认值（会优雅降级跳过随货文件）

# 4. Prisma 迁移 + 生成客户端 + seed
npx prisma migrate deploy
npx prisma generate
npx prisma db seed

# 5. 启动后端（端口 3000）
npm run start:dev

# 6. 新开一个终端，启动前端（端口 5173）
cd ../frontend
pnpm install        # 或 npm install
npm run dev
```

浏览器打开 `http://localhost:5173`，Swagger `http://localhost:3000/api/docs`。

### 默认管理员账户

| 字段 | 值 | 说明 |
|------|-----|------|
| 用户名 | `admin` | seed 脚本创建 |
| 初始密码 | **开发环境**：填写在 `backend/.env` 的 `ADMIN_INITIAL_PASSWORD`（本地首次运行 `prisma db seed` 时生效）。**生产环境**：留空则自动生成随机密码并打印到 backend 日志。 | 首次登录后务必修改 |
| 权限 | 全部权限 | RBAC 中为"系统管理员"角色 |

> ⚠️ **切勿在公开仓库或文档中硬编码真实密码。** 所有敏感值均应通过 `.env` / Docker secrets 注入。

---

## 🛠️ 数据库备份与恢复

Postgres 全量备份 / 恢复脚本已内置，基于 Prisma 事务导出 JSON（崩溃一致快照）：

```bash
cd backend
npm run db:backup    # → backups/postgres-<库名>-<时间戳>.json
npm run db:restore backups/postgres-xxx.json --yes   # 无 --yes 只打印计划退出
```

⚠️ **按团队规则，涉及数据库变更前必须先备份；恢复后逐表核对行数**。详见 [`docs/deployment/BACKUP-RESTORE.md`](./docs/deployment/BACKUP-RESTORE.md)。

---

## 📚 文档索引

| 文档 | 说明 |
|------|------|
| [`docs/opens/ROADMAP.md`](./docs/opens/ROADMAP.md) | 版本路线图 |
| [`docs/CHANGELOG.md`](./docs/CHANGELOG.md) | 变更日志 |
| [`docs/architecture/SYSTEM-OVERVIEW.md`](./docs/architecture/SYSTEM-OVERVIEW.md) | 系统架构 |
| [`docs/architecture/DATABASE-ER.md`](./docs/architecture/DATABASE-ER.md) | 数据库 ER 图 |
| [`docs/architecture/MODULE-MAP.md`](./docs/architecture/MODULE-MAP.md) | 模块依赖图 |
| [`docs/deployment/DOCKER-COMPOSE.md`](./docs/deployment/DOCKER-COMPOSE.md) | Docker 部署指南 |
| [`docs/deployment/BACKUP-RESTORE.md`](./docs/deployment/BACKUP-RESTORE.md) | 备份 / 恢复 |
| [`docs/deployment/PRODUCTION-CHECKLIST.md`](./docs/deployment/PRODUCTION-CHECKLIST.md) | 生产部署清单 |
| [`docs/operations/MONITORING.md`](./docs/operations/MONITORING.md) | 监控 |
| [`docs/operations/TROUBLESHOOTING.md`](./docs/operations/TROUBLESHOOTING.md) | 排障 |
| [`docs/commercial/FEATURE-MATRIX.md`](./docs/commercial/FEATURE-MATRIX.md) | 功能矩阵 |

---

## 🗺️ 路线图

| 版本 | 主题 | 状态 | 版本说明 |
|------|------|:----:|---------|
| v1.0.0 | 核心业务闭环 · 生产就绪 | ✅ | [v1.0.0/README.md](./docs/versions/v1.0.0/README.md) |
| v1.1.0 | Swagger · SPC · Postgres 切换 · MinIO 随货 | 🔧 95% | [v1.1.0/README.md](./docs/versions/v1.1.0/README.md) |
| v1.2.0 | NADCAP · ECN · FAIR Form 1/2/3 · MRP-CRP | ⬜ 规划中 | — |
| v2.0 | 多租户 SaaS · PWA · BI · 合规扩展 | ⬜ 远期 | — |

详见 [`docs/opens/ROADMAP.md`](./docs/opens/ROADMAP.md)。

---

## 🤝 贡献

欢迎 Issue / PR。提交前请：

1. 分支覆盖率 ≥ 80%（CI 门禁强制）
2. 如涉及用户可见行为，同步更新 `docs/CHANGELOG.md`（CI Docs Gate）
3. 数据库变更前先备份，迁移后逐表核对行数（项目团队规则）

---

## 📄 许可证

[MIT](./LICENSE) © AeroMachiningOS Contributors
