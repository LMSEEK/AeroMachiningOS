# 系统总览

---

## 一句话定位

> **航空高精密机加工行业专用 ERP/MES 一体化系统，满足 AS9100 / NADCAP 合规要求。**

## 技术栈

| 层级 | 技术 | 版本 | 说明 |
|------|------|------|------|
| 后端框架 | **NestJS** | 10 | 模块化企业级 Node.js |
| ORM | **Prisma** | 5 | 类型安全 + 自动迁移 |
| 主数据库 | **PostgreSQL** | 16 | ACID、JSONB、UUID 原生支持 |
| 缓存 | **Redis** | 7 | 会话 / 限流 / 热点缓存 |
| 对象存储 | **MinIO** | latest | S3 兼容文件存储 |
| 前端框架 | **Vue 3** | 3 | Composition API |
| 前端语言 | **TypeScript** | 5 | 类型安全 |
| 构建工具 | **Vite** | 5 | 极速 HMR |
| 状态管理 | **Pinia** | 2 | Vue 官方推荐 |
| 后端测试 | **Jest** | 29 | 覆盖率门禁 |
| 前端测试 | **Vitest** | 1 | Vite 原生 |
| 容器化 | **Docker Compose** | v2 | 一键部署 |
| CI | **GitHub Actions** | - | Lint + 覆盖率 + 构建 |

## 三层架构

```mermaid
graph LR
    subgraph Client[客户端]
        Browser[浏览器]
    end

    subgraph Frontend[前端层 - Nginx]
        Nginx[Nginx<br/>Vue3 SPA<br/>静态资源 + 反代]
    end

    subgraph Backend[后端层 - NestJS 10]
        NestJS[NestJS<br/>24 Modules<br/>JWT Guard · RBAC]
        Prisma[Prisma 5<br/>ORM + Migration]
    end

    subgraph Data[数据层]
        PG[(PostgreSQL 16<br/>67 Models)]
        Redis[(Redis 7<br/>Cache / Rate Limit)]
        MinIO[(MinIO<br/>Object Storage)]
    end

    Browser --> Nginx
    Nginx -- API /api/* --> NestJS
    Nginx -- 静态资源 --> Browser
    NestJS --> Prisma
    NestJS --> Redis
    NestJS --> MinIO
    Prisma --> PG
```

## 业务数据流（核心闭环）

```mermaid
graph LR
    A[RFQ 需求询价] --> B[Quote 报价单]
    B --> C[SalesOrder 销售订单]
    C --> D[ProductionOrder 生产订单]
    D --> E[WorkOrder 工单]
    E --> F[IPQC 过程检验]
    F --> G[FQC 成品检验]
    G --> H[Shipment 发货放行]
    H --> I[批次/序列号追溯闭环]
```

## 合规特性清单（AS9100 / NADCAP）

| 特性 | 实现方式 | 关联模型 |
|------|----------|----------|
| ✅ 批次追溯 | 正向（Lot → 去向）+ 反向（产品 → 来源） | `MaterialLot` → `WorkOrderLotConsumption` → `ShipmentItem` → `ProductUnit` |
| ✅ 序列号单件追溯 | `ProductUnit` 全链路 SN | `ProductUnit` → `ShipmentItem` → `WorkOrder` |
| ✅ 工程变更闭环 | ECN 主表 + 明细项 + ProductRevision | `EngineeringChange` / `EngineeringChangeItem` |
| ✅ 特殊过程批准 | 供应商批准 + 再确认 | `SupplierApproval` / `ProcessRequalification` |
| ✅ SCAR | 供应商纠正措施报告 | `Scar` |
| ✅ 假冒件报告 | `SuspiciousPartReport` + `MaterialLot.suspicious` | `SuspiciousPartReport` |
| ✅ 电子签名 | 关键操作强制签名 | Common `signature.service.ts` |
| ✅ 审计日志 | 全量操作写入 | `AuditLog` |

## 安全设计

| 机制 | 实现 |
|------|------|
| 认证 | JWT Access Token（15m） + Refresh Token（7d） |
| 密码存储 | bcrypt hash |
| 登录限流 | 60s 窗口 / 20 次上限（可配置） |
| 账户锁定 | 超限自动锁定，后台解锁 |
| 传输加密 | HTTPS（自签证书或 CA 证书） |
| 敏感配置 | Docker secrets 文件注入，不进 `.env` |
| CORS | 白名单可配置 |
