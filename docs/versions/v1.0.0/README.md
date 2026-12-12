# v1.0.0 版本说明

> 稳定版 · 2026-12-11 · Commit `a257c24`

---

## 基本信息

| 项目 | 值 |
|------|-----|
| 版本号 | `v1.0.2`（文档基于 commit `a257c24`，含 v1.0.0 基础功能 + v1.0.1/1.0.2 测试补充） |
| 发布日期 | 2026-12-11 |
| Git Commit | `a257c24` |
| 分支覆盖率 | **82.28%**（6 文件达 100%） |
| 最低兼容版本 | 无前置依赖，首次正式发布 |
| 升级来源 | `v0.3.0` → `v1.0.0`（功能级跳跃） |
| 兼容 Sandbox | `v1.1.0-Sandbox`（独立仓库 `LMSEEK/AeroMachiningOS-Sandbox`，9 模型/7 模块） |

## 技术栈

| 层级 | 技术 | 版本 |
|------|------|------|
| 后端框架 | **NestJS** | 10 |
| ORM | **Prisma** | 5 |
| 主数据库 | **PostgreSQL** | 16 |
| 缓存 | **Redis** | 7 |
| 对象存储 | **MinIO** | latest |
| 前端框架 | **Vue 3** | 3 |
| 前端语言 | **TypeScript** | 5 |
| 构建工具 | **Vite** | 5 |
| 状态管理 | **Pinia** | 2 |
| 测试（后端） | **Jest** | 29 |
| 测试（前端） | **Vitest** | 1 |
| 容器化 | **Docker Compose** | v2 |
| CI | **GitHub Actions** | - |

## 规模统计

| 指标 | 数量 |
|------|------|
| Prisma 模型 | **67** |
| NestJS 后端模块 | **24**（不含 Common） |
| Vue 前端视图 | **18** |
| RESTful API 端点 | 100+ |
| Docker Compose 服务 | 6 |
| Jest 测试套件 | 7 |

## 版本特性

- ✅ 完整业务闭环：RFQ → Quote → SalesOrder → ProductionOrder → WorkOrder → Inspection → Shipment → Traceability
- ✅ AS9100 / NADCAP 合规：批次追溯、序列号追溯、电子签名、审计日志、SCAR、假冒件报告
- ✅ Docker Compose 一键部署（PostgreSQL + Redis + MinIO + Backend + Web + MinIO-Init）
- ✅ 覆盖率门禁（GitHub Actions CI，分支覆盖率 ≥ 80%）

## 相关文件

- [功能清单 · FEATURES.md](./FEATURES.md)
- [API 端点清单 · API.md](./API.md)
- [Prisma Schema · PRISMA-SCHEMA.md](./PRISMA-SCHEMA.md)
- [部署步骤 · DEPLOYMENT.md](./DEPLOYMENT.md)
- [CHANGELOG](../../CHANGELOG.md)
