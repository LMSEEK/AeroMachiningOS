# 23 个 AppModule 业务模块 + Common 全局模块职责地图

> `app.module.ts` 导入顺序 · Common 模块全局注入（不在 AppModule 显式导入）
> 后端根：`c:\Users\limar\Documents\Trae_Workspaces\AeroMachiningOS\backend\src`

---

## 模块清单

| # | 模块 | 路径 | 职责 | Controller |
|---|------|------|------|------------|
| 1 | PrismaModule | `prisma/` | DB 连接池、事务封装、health check | - |
| 2 | AuthModule | `auth/` | 登录、JWT 签发、Refresh、登录限流、账户锁定 | `auth.controller.ts` |
| 3 | UsersModule | `users/` | 用户 CRUD、密码重置、状态管理 | `users.controller.ts` |
| 4 | MasterDataModule | `master-data/` | 客户/供应商/物料/产品/设备/人员/工作中心（子目录 modules） | 各子目录独立 controller |
| 5 | RfqModule | `rfq/` | 需求询价单 CRUD、评审 | `rfq.controller.ts` |
| 6 | QuoteModule | `quote/` | 报价单 CRUD、RFQ→Quote 转换 | `quote.controller.ts` |
| 7 | SalesOrderModule | `sales-order/` | 销售订单 CRUD、Cockpit 视图 | `sales-order.controller.ts` |
| 8 | EngineeringModule | `engineering/` | Routing / Operation / ECN / 工程文档 | `engineering.controller.ts` + `ecn.controller.ts` |
| 9 | ProcurementModule | `procurement/` | 采购订单 CRUD | `procurement.controller.ts` |
| 10 | InventoryModule | `inventory/` | 库存交易、批次查询、盘点 | `inventory.controller.ts` |
| 11 | ProductionModule | `production/` | 生产订单 / WorkOrder / 报工 | `production.controller.ts` |
| 12 | QualityModule | `quality/` | IQC / FQC / SPC / FAI / NCR / CoC | `quality.controller.ts` + `iqc.controller.ts` + `fai.controller.ts` + `spc.controller.ts` + `coc.controller.ts` |
| 13 | OutsourcingModule | `outsourcing/` | 外协订单 / 发料 / 回厂 / 报废 | `outsourcing.controller.ts` |
| 14 | ShipmentModule | `shipment/` | 发货单 / 放行 / 交付文件 | `shipment.controller.ts` |
| 15 | FinanceModule | `finance/` | 发票 / 应付 / 付款 | `finance.controller.ts` |
| 16 | DashboardModule | `dashboard/` | 仪表盘聚合指标 | `dashboard.controller.ts` |
| 17 | MrpModule | `mrp/` | 物料需求计划计算 | `mrp.controller.ts` |
| 18 | EmployeesModule | `employees/` | 员工信息 CRUD | `employees.controller.ts` |
| 19 | TraceabilityModule | `traceability/` | 批次正向/反向追溯、序列号追溯 | `traceability.controller.ts` |
| 20 | GaugesModule | `gauges/` | 量具信息 / 校准记录 | `gauges.controller.ts` |
| 21 | WorkCentersModule | `work-centers/` | 工作中心 CRUD | `work-centers.controller.ts` |
| 22 | StorageModule | `storage/` | MinIO 文件上传 / 下载 / 删除 | `files.controller.ts` |
| 23 | CompanyModule | `company/` | 公司资料与图片、PDF 副本签发/验真/吊销；公开验真无需 JWT | `company.controller.ts` + `public-verification.controller.ts` |
| (common) | Common 模块 | `common/` | 审计 / 编号生成 / 质量门 / 电子签名 / 密码工具 / 数据保留 / 供应商批准 / 告警通知（全局注入，不在 AppModule 导入） | `audit.controller.ts` + `retention.controller.ts` |

## 模块依赖关系

```mermaid
graph TD
    subgraph 基础设施
        Prisma[PrismaModule]
        Redis[Redis Cache]
        MinIO[(MinIO)]
    end

    subgraph 认证鉴权
        Auth[AuthModule]
        Users[UsersModule]
    end

    subgraph 业务模块（均依赖 Prisma + Auth JWT Guard）
        Master[MasterDataModule]
        Rfq[RfqModule]
        Quote[QuoteModule]
        SO[SalesOrderModule]
        Eng[EngineeringModule]
        Prod[ProductionModule]
        Mrp[MrpModule]
        Inv[InventoryModule]
        Qual[QualityModule]
        Pur[ProcurementModule]
        Out[OutsourcingModule]
        Ship[ShipmentModule]
        Fin[FinanceModule]
        Emp[EmployeesModule]
        Gauge[GaugesModule]
        WC[WorkCentersModule]
        Trace[TraceabilityModule]
        Dash[DashboardModule]
    end

    subgraph 系统
        Storage[StorageModule]
        Company[CompanyModule]
    end

    Auth --> Users
    Auth -.->|JWT Guard 拦截| Master
    Auth -.->|JWT Guard 拦截| Rfq
    Auth -.->|JWT Guard 拦截| Quote
    Auth -.->|JWT Guard 拦截| SO
    Auth -.->|JWT Guard 拦截| Eng
    Auth -.->|JWT Guard 拦截| Prod
    Auth -.->|JWT Guard 拦截| Mrp
    Auth -.->|JWT Guard 拦截| Inv
    Auth -.->|JWT Guard 拦截| Qual
    Auth -.->|JWT Guard 拦截| Pur
    Auth -.->|JWT Guard 拦截| Out
    Auth -.->|JWT Guard 拦截| Ship
    Auth -.->|JWT Guard 拦截| Fin
    Auth -.->|JWT Guard 拦截| Emp
    Auth -.->|JWT Guard 拦截| Gauge
    Auth -.->|JWT Guard 拦截| WC
    Auth -.->|JWT Guard 拦截| Trace
    Auth -.->|JWT Guard 拦截| Dash
    Auth -.->|JWT Guard 拦截| Storage

    Master --> Prisma
    Rfq --> Prisma
    Quote --> Prisma
    SO --> Prisma
    Eng --> Prisma
    Prod --> Prisma
    Mrp --> Prisma
    Inv --> Prisma
    Qual --> Prisma
    Pur --> Prisma
    Out --> Prisma
    Ship --> Prisma
    Fin --> Prisma
    Emp --> Prisma
    Gauge --> Prisma
    WC --> Prisma
    Trace --> Prisma
    Dash --> Prisma

    Auth --> Redis
    Storage --> MinIO

    Quote --> Rfq
    SO --> Quote
    Prod --> SO
    Inv --> Master
    Qual --> Prod
    Ship --> Prod
    Ship --> Company
    Trace --> Master
```

## 依赖要点说明

- **PrismaModule**：所有业务模块的核心依赖，提供 DB 连接与事务
- **AuthModule**：通过 `@UseGuards(JwtAuthGuard)` 全局守卫保护业务端点
- **Redis**：Auth 用（限流计数、Refresh Token 黑名单）+ 通用热点缓存
- **MinIO**：仅 StorageModule 直接使用，其余模块通过 Storage 间接存取
- **Common 模块**：全局注入，提供跨模块通用 service（audit / signature / sequence / retention）
- **CompanyModule**：公司资料与验真记录存 PostgreSQL；ShipmentModule 复用品牌读取和副本签发服务，公开验真 Controller 不挂 JWT/Roles 守卫
