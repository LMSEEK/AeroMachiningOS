# AeroMachiningOS 开发文档中心

> 航空高精密机加工行业专用 ERP/MES 一体化系统 · AS9100 / NADCAP 合规

---

## 📚 文档索引

### 🕐 版本历史 [`versions/`](./versions/)

| 文件 | 说明 |
|------|------|
| [`CHANGELOG.md`](./CHANGELOG.md) | 版本变更日志（反序，含 Unreleased） |
| [`versions/v1.0.0/README.md`](./versions/v1.0.0/README.md) | v1.0.0 稳定版本基本信息 |
| [`versions/v1.0.0/FEATURES.md`](./versions/v1.0.0/FEATURES.md) | v1.0.0 功能清单（按业务域） |
| [`versions/v1.0.0/API.md`](./versions/v1.0.0/API.md) | v1.0.0 RESTful API 端点清单 |
| [`versions/v1.0.0/PRISMA-SCHEMA.md`](./versions/v1.0.0/PRISMA-SCHEMA.md) | v1.0.0 Prisma 67 模型分组清单 |
| [`versions/v1.0.0/DEPLOYMENT.md`](./versions/v1.0.0/DEPLOYMENT.md) | v1.0.0 生产部署步骤 |
| [`versions/v1.1.0/README.md`](./versions/v1.1.0/README.md) | v1.1.0 已发布说明（Swagger / SPC / PostgreSQL / MinIO） |
| [`versions/v1.2.0/README.md`](./versions/v1.2.0/README.md) | v1.2.0 候选改动清单、验收步骤与发布门禁 |

### 🏗️ 架构 [`architecture/`](./architecture/)

| 文件 | 说明 |
|------|------|
| [`SYSTEM-OVERVIEW.md`](./architecture/SYSTEM-OVERVIEW.md) | 系统总览（定位、技术栈、合规特性） |
| [`MODULE-MAP.md`](./architecture/MODULE-MAP.md) | 24 NestJS 模块职责地图 |
| [`DATABASE-ER.md`](./architecture/DATABASE-ER.md) | 67 模型 ER 总图（Mermaid） |

### 🚀 部署 [`deployment/`](./deployment/)

| 文件 | 说明 |
|------|------|
| [`DOCKER-COMPOSE.md`](./deployment/DOCKER-COMPOSE.md) | docker-compose.yml 完整解析 |
| [`PRODUCTION-CHECKLIST.md`](./deployment/PRODUCTION-CHECKLIST.md) | 生产部署前必过清单 |
| [`BACKUP-RESTORE.md`](./deployment/BACKUP-RESTORE.md) | 备份恢复指南 |

### ⚙️ 运维 [`operations/`](./operations/)

| 文件 | 说明 |
|------|------|
| [`MONITORING.md`](./operations/MONITORING.md) | 监控方案与关键指标 |
| [`TROUBLESHOOTING.md`](./operations/TROUBLESHOOTING.md) | 故障排查手册 |

### ❓ 开放问题 [`opens/`](./opens/)

| 文件 | 说明 |
|------|------|
| [`KNOWN-ISSUES.md`](./opens/KNOWN-ISSUES.md) | 已知问题追踪表 |
| [`ROADMAP.md`](./opens/ROADMAP.md) | 产品路线图（按季度） |
| [`TECH-DEBT.md`](./opens/TECH-DEBT.md) | 技术债登记表 |

### 💼 商业化 [`commercial/`](./commercial/)

| 文件 | 说明 |
|------|------|
| [`SANDBOX-VS-ENTERPRISE.md`](./commercial/SANDBOX-VS-ENTERPRISE.md) | Sandbox vs Enterprise 详细对比 |
| [`FEATURE-MATRIX.md`](./commercial/FEATURE-MATRIX.md) | 功能矩阵对照 |

### 🗄️ 历史归档 [`legacy/`](./legacy/)

> 存放废弃功能说明、旧版本兼容策略等历史文档。

---

## 📌 版本更新规则

每次发布新版本 **必须** 完成以下两项更新：

1. **更新根目录 [`CHANGELOG.md`](./CHANGELOG.md)** — 添加新版本条目（日期、commit、变更说明）
2. **新建对应版本目录** `docs/versions/vX.Y.Z/` — 包含该版本的 `README.md`、`FEATURES.md`、`API.md`、`PRISMA-SCHEMA.md`、`DEPLOYMENT.md`

PR 模板（[`../.github/pull_request_template.md`](../.github/pull_request_template.md)）中已内置对应的 Checklist。
