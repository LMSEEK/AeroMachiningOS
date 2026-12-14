# AeroMachiningOS

[![中文](https://img.shields.io/badge/lang-中文-red)](./README.md) [![English](https://img.shields.io/badge/lang-English-blue)](./README.en.md)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-blue.svg)](https://www.typescriptlang.org/)
[![NestJS](https://img.shields.io/badge/NestJS-10-E0234E.svg)](https://nestjs.com/)
[![Vue](https://img.shields.io/badge/Vue-3.4-42b883.svg)](https://vuejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791.svg)](https://www.postgresql.org/)
[![Coverage](https://img.shields.io/badge/statements-89.87%25_-branches-82.23%25-8cc.svg)](https://github.com/LMSEEK/AeroMachiningOS)
[![Docker](https://img.shields.io/badge/docker-compose-yes-2496ED.svg)](https://www.docker.com/)

**面向航空精密机械加工企业的全流程 ERP / MES / QMS 一体化系统**，覆盖从询价、报价、订单、生产、检验、交付到供应商质量（SCAR、NADCAP）、量具校准、SPC 过程能力的完整业务闭环。

> v1.1.0 已发布 · v1.2.0 候选待验收（七类交付 PDF / 公司资料 / 公开验真 / 受控盖章）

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
| **交付物** | 7 类航空双语 PDF：CoC、检验报告、FAI、材料证书、NCR、送货单、装箱单；可配置公司品牌/LOGO、副本二维码与 SHA-256 验真、吊销和受控盖章；按权限实时下载，MinIO 不可用也可生成 | ✅ |
| **文档 API** | Swagger / OpenAPI `/api/docs` | ✅ |
| **邮件告警** | SCAR 超期 / 量具校准到期 / 物料过期 定时扫描 + 邮件通知 | ⬜ 暂缓 |
| **FAIR / NADCAP / ECN / MRP-CRP** | 数据模型已预留 | ⬜ 规划中 |

---

## 🏗️ 系统架构

```mermaid
graph LR
    subgraph Frontend
        A1[主布局 + 路由]
        A2[31 业务视图]
        A3[Pinia 状态]
    end
    subgraph Backend
        B1[Auth · JWT · RBAC · 限流]
        B2[34 REST Controllers]
        B3[Common 审计 · 签名 · 编号 · 门禁]
        B4[Prisma ORM · 67 Models]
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
│   │   ├── company/          # 公司资料 · 公开验真 · 副本吊销
│   │   ├── prisma/           # Prisma 模块
│   │   └── main.ts · app.module.ts
│   ├── prisma/
│   │   ├── schema.prisma     # 67 模型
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
│       ├── views/            # 31 业务视图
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
│   ├── versions/              # v1.0.0 / v1.1.0 / v1.2.0 版本文档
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

## 🏢 公司品牌、PDF 验真与受控盖章

### 配置公司资料

管理员进入 **系统管理 → 公司资料与印章**，维护本公司中英文名称、中英文地址、电话、邮箱、网站、LOGO 和章样。系统不会虚构这些信息；未配置时 PDF 只显示中性预留位。LOGO/印章仅接受真实内容匹配的 PNG/JPEG，原图不超过 2 MB，以数据库二进制保存，不依赖 MinIO。普通登录用户可读取文本资料并在下载时由后端内部使用图片，但不能通过资料接口读取 LOGO/印章 data URL。

生产环境应将 **验真页面基础 URL** 设置为公网 HTTPS 地址，例如 `https://your-domain.com/verify`；也兼容站点根地址或完整副本链接。未配置公司验真地址时使用 `FRONTEND_BASE_URL`；两者都未配置会拒绝签发并提示补齐，不会采用任意请求来源。非生产环境才允许根据下载请求 `Origin` 推导，最后回退到 `http://localhost:5173`，该地址不能用于正式交付。

### 副本验真与吊销

- 每次通过鉴权接口下载七类交付 PDF，都会生成独立的 `DV-日期-随机量` 副本编号、二维码和 SHA-256 签发记录；重复下载同一文件也会得到不同副本。未放行的送货单/装箱单标记为 `DRAFT`，只能核对草稿完整性，不表示正式放行；正式放行文件的有效状态为 `VALID`。
- 收货方可直接访问 `https://<前端域名>/verify/<副本编号>`，无需登录，查询签发/吊销状态并上传**原始电子 PDF** 比对哈希。公开响应不包含客户、产品、数量、价格、内部签发人或数据库哈希。
- 管理员可在发货单的 **文件/放行** 抽屉中查看副本、吊销单个副本，或按“发货单 + 文件类型 + 业务文件编号”吊销全部未吊销副本（含草稿）。吊销必须填写 2–300 字原因并写审计；重复吊销不会重复写入状态变更审计。
- 下载响应通过 `X-Verification-No`、`X-PDF-SHA256`、`X-Verification-Url` 返回副本信息；验真记录保存失败时不会返回无法验真的 PDF。

### 盖章条件与边界

只有同时满足 **已上传章样 + 管理员开启总开关 + 本次下载明确勾选/传 `stamp=true` + 发货单已放行**，才会在 PDF 模板约定的签署区绘制一次印章。草稿即使请求盖章也不会绘制；系统不做智能印章定位，也不验证章样授权或真伪。

> ⚠️ 二维码、副本编号和 SHA-256 可用于核对系统签发记录、发现电子文件签发后的改动以及追踪吊销状态，**不能识别或阻止原样彩色复印、拍照、扫描后复制，也不等同于 CA 数字签名或可信时间戳**。重要纸质文件仍应结合授权签字、实体印章、骑缝章、受控打印和交付记录管理。

相关接口：`GET/PATCH /company/profile`、`GET /company/verifications/shipment/:shipmentId`、`POST /company/verifications/:verificationNo/revoke`、`POST /company/verifications/revoke-document`、`GET /public/verify/:verificationNo`、`POST /public/verify/:verificationNo/pdf`。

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
| v1.1.0 | Swagger · SPC · Postgres 切换 · MinIO 随货 | ✅ 已发布 | [v1.1.0/README.md](./docs/versions/v1.1.0/README.md) |
| v1.2.0 | 七类交付 PDF · 包装运输 · 公司资料 · 公开验真 · 受控盖章 | 🟡 候选待验收 | [v1.2.0/README.md](./docs/versions/v1.2.0/README.md) |
| v1.3.0 | AS9102 FAIR PDF · 序列号时间轴 · ECN 影响分析 · MRP/CRP | ⬜ 规划中 | — |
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
