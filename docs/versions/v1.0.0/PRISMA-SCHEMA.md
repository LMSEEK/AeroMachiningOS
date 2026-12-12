# v1.0.0 Prisma Schema 分组清单

> Prisma Schema 文件：`c:\Users\limar\Documents\Trae_Workspaces\AeroMachiningOS\backend\prisma\schema.prisma`
> 共 **67** 个模型，按业务域分组

---

## 模型分组

### 🔐 用户权限域（6）

| 模型 | 说明 |
|------|------|
| `User` | 系统用户 |
| `RefreshToken` | JWT 刷新令牌 |
| `Role` | 角色 |
| `Permission` | 权限 |
| `UserRole` | 用户-角色关联 |
| `RolePermission` | 角色-权限关联 |

### 📦 主数据域（18）

| 模型 | 说明 |
|------|------|
| `Customer` | 客户 |
| `Supplier` | 供应商 |
| `SupplierApproval` | 供应商批准记录 |
| `ProcessRequalification` | 供应商再确认 |
| `Material` | 物料 |
| `MaterialLot` | 物料批次 |
| `MaterialCertificate` | 物料合格证 |
| `SuspiciousPartReport` | 假冒件嫌疑报告 |
| `Equipment` | 设备 |
| `WorkCenter` | 工作中心 |
| `Employee` | 人员 |
| `Product` | 产品 |
| `ProductRevision` | 产品 Revision |
| `ProductBOM` | 产品 BOM |
| `Routing` | 工艺路线 |
| `Operation` | 工序 |
| `Gauge` | 量具 |
| `CalibrationRecord` | 校准记录 |

### 💰 经营域（4）

| 模型 | 说明 |
|------|------|
| `Rfq` | 需求询价 |
| `RfqReview` | RFQ 评审 |
| `Quote` | 报价单 |
| `SalesOrder` | 销售订单 |

### 🛠️ 工程域（4）

| 模型 | 说明 |
|------|------|
| `EngineeringDocument` | 工程文档 |
| `EngineeringChange` | 工程变更 |
| `EngineeringChangeItem` | 变更明细项 |
| `ProductCharacteristic` | 产品特性 |

### 📋 计划生产域（5）

| 模型 | 说明 |
|------|------|
| `ProductionOrder` | 生产订单 |
| `WorkOrder` | 工单 |
| `WorkOrderLotConsumption` | 工单批次消耗 |
| `ProductionReport` | 生产报工 |
| `SequenceCounter` | 序号计数器（编号生成） |

### 🛒 采购域（2）

| 模型 | 说明 |
|------|------|
| `PurchaseOrder` | 采购订单 |
| `PurchaseOrderItem` | 采购订单明细 |

### 🔄 外协域（2）

| 模型 | 说明 |
|------|------|
| `OutsourcingOrder` | 外协订单 |
| `OutsourcingDocument` | 外协文档 |

### ✅ 质量域（11）

| 模型 | 说明 |
|------|------|
| `QualityRecord` | 质量记录总表 |
| `InspectionRecord` | 检验记录 |
| `InspectionItemResult` | 检验项结果 |
| `InspectionCharacteristicResult` | 检验特性结果 |
| `Defect` | 缺陷记录 |
| `MaterialInspectionPlan` | 来料检验方案 |
| `Nonconformance` | 不合格品（NCR） |
| `FaiReport` | 首件检验报告（FAI） |
| `FaiCharacteristic` | FAI 特性 |
| `FaiProcess` | FAI 过程 |
| `Scar` | SCAR 供应商纠正措施 |

### 📥 库存域（3）

| 模型 | 说明 |
|------|------|
| `InventoryTransaction` | 库存交易 |
| `Stocktake` | 盘点单 |
| `StocktakeItem` | 盘点明细 |

### 🔧 维护域（2）

| 模型 | 说明 |
|------|------|
| `MaintenancePlan` | 维护计划 |
| `MaintenanceRecord` | 维护记录 |

### 🚚 交付域（4）

| 模型 | 说明 |
|------|------|
| `Shipment` | 发货单 |
| `ShipmentItem` | 发货明细 |
| `ShipmentDocument` | 交付文件 |
| `ProductUnit` | 序列化单件 SN |

### 💵 财务域（3）

| 模型 | 说明 |
|------|------|
| `Invoice` | 发票 |
| `Payable` | 应付账款 |
| `Payment` | 付款 |

### 🖥️ 系统域（1）

| 模型 | 说明 |
|------|------|
| `AuditLog` | 审计日志 |

---

## 关键索引统计

- 主键全部使用 `@id @default(uuid())`（UUID v4）
- 高频查询字段（如 `MaterialLot.lotNo`、`WorkOrder.workOrderNo`、`Shipment.shipmentNo`）带 `@unique` 或 `@index`
- 典型外键级联：`UserRole` / `RolePermission` 为 `onDelete: Cascade`
- `Shipment.cocNo` 为 `@unique`（CoC 自动生成逻辑待补，ISS-007）

## ER 核心关联（Mermaid）

```mermaid
erDiagram
    Customer ||--o{ Rfq : submits
    Rfq ||--o{ Quote : becomes
    Quote ||--o| SalesOrder : converts_to
    SalesOrder ||--o{ ProductionOrder : generates
    ProductionOrder ||--o{ WorkOrder : contains
    WorkOrder }o--|| ProductRevision : builds
    ProductRevision ||--o{ Operation : has
    Operation }o--|| Routing : belongs_to
    ProductRevision ||--o{ ProductBOM : has
    Material ||--o{ MaterialLot : has
    MaterialLot ||--o{ InventoryTransaction : flows
    MaterialLot ||--o{ WorkOrderLotConsumption : consumed_by
    WorkOrderLotConsumption }o--|| WorkOrder : on
    WorkOrder ||--o{ InspectionRecord : inspected
    InspectionRecord ||--o{ Defect : has
    InspectionRecord ||--o{ InspectionCharacteristicResult : has
    InspectionCharacteristicResult }o--|| ProductCharacteristic : measured
    Supplier ||--o{ SupplierApproval : approved
    SupplierApproval ||--o{ ProcessRequalification : requalified
    Shipment ||--o{ ShipmentItem : has
    ShipmentItem ||--o{ ProductUnit : serializes
    ProductUnit }o--|| WorkOrder : produced_by
    User ||--o{ AuditLog : writes
```

## 迁移 vs db push 使用规范

| 场景 | 命令 | 说明 |
|------|------|------|
| **开发环境**（本地快速验证） | `npx prisma db push` | 直接同步 schema 到 DB，不生成迁移文件 |
| **生产部署** | `npx prisma migrate deploy` | 执行已生成的迁移脚本，幂等 |
| **新迁移生成** | `npx prisma migrate dev --name <name>` | 开发环境生成迁移脚本并 apply |
| **迁移回退** | 手动 `git revert` 迁移文件 + `prisma migrate resolve` | 谨慎操作，生产环境禁止随意回退 |

> Sandbox 仓库使用 `db push`，Enterprise 使用 `migrate deploy`，见 [`../../commercial/SANDBOX-VS-ENTERPRISE.md`](../../commercial/SANDBOX-VS-ENTERPRISE.md)。
