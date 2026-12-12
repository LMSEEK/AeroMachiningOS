# v1.0.0 RESTful API 端点清单

> 后端根：`http://localhost:3000` · 统一前缀 `/api`
> 所有业务端点需 JWT Bearer Token（`Authorization: Bearer <token>`）

---

## 认证 Auth

| Method | Path | 描述 | Auth | Controller |
|--------|------|------|------|------------|
| POST | `/api/auth/login` | 用户名密码登录，返回 JWT + Refresh Token | ❌ | `auth.controller.ts` |
| POST | `/api/auth/refresh` | 用 Refresh Token 换新 Access Token | ❌ | `auth.controller.ts` |
| POST | `/api/auth/logout` | 撤销 Refresh Token | ✅ | `auth.controller.ts` |

## 用户与权限

| Method | Path | 描述 | Auth | Controller |
|--------|------|------|------|------------|
| GET/POST | `/api/users` | 用户列表 / 创建 | ✅ | `users.controller.ts` |
| GET/PATCH/DELETE | `/api/users/:id` | 用户详情 / 更新 / 删除 | ✅ | `users.controller.ts` |
| GET/POST | `/api/roles` | 角色列表 / 创建 | ✅ | - |
| GET/PATCH/DELETE | `/api/roles/:id` | 角色详情 / 更新 / 删除 | ✅ | - |
| GET/POST | `/api/permissions` | 权限列表 / 创建 | ✅ | - |

## 主数据 Master Data

| Method | Path | 描述 | Auth | Controller |
|--------|------|------|------|------------|
| GET/POST | `/api/customers` | 客户 | ✅ | `customers.controller.ts` |
| GET/POST | `/api/suppliers` | 供应商 | ✅ | `suppliers.controller.ts` |
| GET/POST | `/api/materials` | 物料 | ✅ | `materials.controller.ts` |
| GET/POST | `/api/products` | 产品 | ✅ | `products.controller.ts` |
| GET/POST | `/api/equipment` | 设备 | ✅ | `equipment.controller.ts` |
| GET/POST | `/api/employees` | 人员 | ✅ | `employees.controller.ts` |
| GET/POST | `/api/work-centers` | 工作中心 | ✅ | `work-centers.controller.ts` |
| GET/POST | `/api/gauges` | 量具 | ✅ | `gauges.controller.ts` |

## 经营 Sales

| Method | Path | 描述 | Auth | Controller |
|--------|------|------|------|------------|
| GET/POST | `/api/rfqs` | 需求询价 | ✅ | `rfq.controller.ts` |
| GET/POST | `/api/quotes` | 报价单 | ✅ | `quote.controller.ts` |
| GET/POST | `/api/sales-orders` | 销售订单 | ✅ | `sales-order.controller.ts` |

## 工程 Engineering

| Method | Path | 描述 | Auth | Controller |
|--------|------|------|------|------------|
| GET/POST | `/api/routings` | 工艺路线 | ✅ | `engineering.controller.ts` |
| GET/POST | `/api/operations` | 工序 | ✅ | `engineering.controller.ts` |
| GET/POST | `/api/ecns` | 工程变更 | ✅ | `ecn.controller.ts` |
| GET/POST | `/api/engineering-documents` | 工程文档 | ✅ | `engineering.controller.ts` |

## 采购 Procurement

| Method | Path | 描述 | Auth | Controller |
|--------|------|------|------|------------|
| GET/POST | `/api/procurement` | 采购总览 | ✅ | `procurement.controller.ts` |
| GET/POST | `/api/purchase-orders` | 采购订单 | ✅ | `procurement.controller.ts` |

## 生产 Production

| Method | Path | 描述 | Auth | Controller |
|--------|------|------|------|------------|
| GET/POST | `/api/work-orders` | 工单 | ✅ | `production.controller.ts` |
| GET/POST | `/api/production-orders` | 生产订单 | ✅ | `production.controller.ts` |
| GET/POST | `/api/mrp` | 物料需求计划 | ✅ | `mrp.controller.ts` |

## 外协 Outsourcing

| Method | Path | 描述 | Auth | Controller |
|--------|------|------|------|------------|
| GET/POST | `/api/outsource` | 外协总览 | ✅ | `outsourcing.controller.ts` |
| GET/POST | `/api/outsource-orders` | 外协订单 | ✅ | `outsourcing.controller.ts` |

## 质量 Quality

| Method | Path | 描述 | Auth | Controller |
|--------|------|------|------|------------|
| GET/POST | `/api/quality` | 质量总览 | ✅ | `quality.controller.ts` |
| GET/POST | `/api/iqc` | 来料检验 | ✅ | `iqc.controller.ts` |
| GET/POST | `/api/fai` | 首件检验 | ✅ | `fai.controller.ts` |
| GET/POST | `/api/spc` | SPC 控制图 | ✅ | `spc.controller.ts` |
| GET/POST | `/api/ncrs` | 不合格品报告 | ✅ | `quality.controller.ts` |
| GET/POST | `/api/coc` | CoC 交付文件 | ✅ | `coc.controller.ts` |

## 库存 Inventory

| Method | Path | 描述 | Auth | Controller |
|--------|------|------|------|------------|
| GET/POST | `/api/inventory` | 库存总览 | ✅ | `inventory.controller.ts` |
| GET/POST | `/api/stocktake` | 盘点 | ✅ | `inventory.controller.ts` |

## 交付 Shipment

| Method | Path | 描述 | Auth | Controller |
|--------|------|------|------|------------|
| GET/POST | `/api/shipments` | 发货单 | ✅ | `shipment.controller.ts` |

## 财务 Finance

| Method | Path | 描述 | Auth | Controller |
|--------|------|------|------|------------|
| GET/POST | `/api/finance` | 财务总览 | ✅ | `finance.controller.ts` |
| GET/POST | `/api/invoices` | 发票 | ✅ | `finance.controller.ts` |
| GET/POST | `/api/payables` | 应付账款 | ✅ | `finance.controller.ts` |

## 仪表盘 Dashboard

| Method | Path | 描述 | Auth | Controller |
|--------|------|------|------|------------|
| GET | `/api/dashboard` | 仪表盘聚合数据 | ✅ | `dashboard.controller.ts` |

## 存储 Storage

| Method | Path | 描述 | Auth | Controller |
|--------|------|------|------|------------|
| POST | `/api/storage/upload` | 上传文件到 MinIO | ✅ | `files.controller.ts` |
| GET | `/api/storage/:id` | 下载文件 | ✅ | `files.controller.ts` |

## 追溯 Traceability

| Method | Path | 描述 | Auth | Controller |
|--------|------|------|------|------------|
| GET | `/api/traceability/:lotNo` | 批次追溯（正向+反向） | ✅ | `traceability.controller.ts` |

## 审计与保留

| Method | Path | 描述 | Auth | Controller |
|--------|------|------|------|------------|
| GET | `/api/audit` | 审计日志查询 | ✅ | `audit.controller.ts` |
| GET | `/api/retention` | 数据保留策略 | ✅ | `retention.controller.ts` |

## 健康检查

| Method | Path | 描述 | Auth |
|--------|------|------|------|
| GET | `/health` | 返回 `{ status: "ok" }` | ❌ |

---

## Swagger

> 预留实现位：启用后访问 `GET /api/docs` 查看 OpenAPI 规范与交互式文档（ISS-004）。
