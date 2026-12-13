# 数据库 ER 总图

> 共 **67** 个模型 · 主键 UUID v4 · 级联删除：`UserRole` / `RolePermission` 为 Cascade
> `CompanyProfile` 使用固定主键 `default`；`DocumentVerification` 不建立发货单外键，以便业务单据清理后仍保留验真审计。

---

## 核心关联 ER 图（Mermaid）

```mermaid
erDiagram
    Customer ||--o{ Rfq : submits
    Rfq ||--o{ RfqReview : has
    Rfq ||--o{ Quote : becomes
    Quote ||--o| SalesOrder : converts_to
    SalesOrder ||--o{ ProductionOrder : generates
    ProductionOrder ||--o{ WorkOrder : contains
    WorkOrder }o--|| ProductRevision : builds_on
    WorkOrder ||--o{ WorkOrderLotConsumption : consumes
    WorkOrderLotConsumption }o--|| WorkOrder : on
    WorkOrderLotConsumption }o--|| MaterialLot : consumes
    ProductRevision ||--o{ Operation : has
    Operation }o--|| Routing : belongs_to
    ProductRevision ||--o{ ProductBOM : has
    ProductRevision ||--o{ ProductCharacteristic : defines
    Material ||--o{ MaterialLot : has
    MaterialLot ||--o{ InventoryTransaction : flows
    InventoryTransaction }o--|| MaterialLot : on
    Shipment ||--o{ ShipmentItem : has
    ShipmentItem ||--o{ ProductUnit : serializes
    ProductUnit }o--|| WorkOrder : produced_by
    Supplier ||--o{ SupplierApproval : approved
    SupplierApproval ||--o{ ProcessRequalification : requalified
    WorkOrder ||--o{ InspectionRecord : inspected
    InspectionRecord ||--o{ Defect : has
    InspectionRecord ||--o{ InspectionCharacteristicResult : has
    InspectionCharacteristicResult }o--|| ProductCharacteristic : measured
    User ||--o{ RefreshToken : owns
    User ||--o{ AuditLog : writes
    User ||--o{ UserRole : has
    UserRole }o--|| User : on
    UserRole }o--|| Role : role
    Role ||--o{ RolePermission : has
    RolePermission }o--|| Permission : permission
    RolePermission }o--|| Role : on
```

## 关键说明

### 主键与索引

- 所有表主键为 `@id @default(uuid())` — UUID v4
- `UserRole` / `RolePermission` 复合主键 + `onDelete: Cascade`（删除用户或角色时自动清理关联）
- 高频查询字段带 `@unique` 或 `@index`：

| 模型 | 字段 | 类型 | 说明 |
|------|------|------|------|
| `MaterialLot` | `lotNo` | `@unique` | 批次号唯一 |
| `WorkOrder` | `workOrderNo` | `@unique` | 工单号唯一 |
| `ProductionOrder` | `productionOrderNo` | `@unique` | 生产单号唯一 |
| `Shipment` | `shipmentNo` | `@unique` | 发货单号唯一 |
| `Shipment` | `cocNo` | `@unique` | CoC 编号唯一 |
| `Invoice` | `invoiceNo` | `@unique` | 发票号唯一 |
| `Customer` | `code` | `@unique` | 客户编码 |
| `Supplier` | `code` | `@unique` | 供应商编码 |
| `Product` | `code` | `@unique` | 产品编码 |
| `Material` | `code` | `@unique` | 物料编码 |
| `AuditLog` | `userId` + `createdAt` | `@index` | 用户审计查询 |
| `InventoryTransaction` | `materialLotId` + `createdAt` | `@index` | 批次流水查询 |

### 级联删除策略

| 关联 | onDelete | 原因 |
|------|----------|------|
| `User.role` → `UserRole.userId` | Cascade | 删除用户级清理 |
| `Role.userRoles` → `UserRole.roleId` | Cascade | 删除角色级清理 |
| `Role.permissions` → `RolePermission.roleId` | Cascade | 删除角色级清理 |
| `Permission.rolePermissions` → `RolePermission.permissionId` | Cascade | 删除权限级清理 |
| 其余业务关联 | Restrict（默认） | 防止误删业务主数据 |

### 未在 ER 图中展开的模型

- `EngineeringChange` / `EngineeringChangeItem` / `EngineeringDocument` — 工程域
- `MaintenancePlan` / `MaintenanceRecord` — 维护域
- `OutsourcingOrder` / `OutsourcingDocument` — 外协域
- `PurchaseOrder` / `PurchaseOrderItem` — 采购域
- `Invoice` / `Payable` / `Payment` — 财务域
- `FaiReport` / `FaiCharacteristic` / `FaiProcess` / `Scar` / `Nonconformance` — 质量域
- `Stocktake` / `StocktakeItem` — 库存域
- `MaterialCertificate` / `SuspiciousPartReport` / `CalibrationRecord` — 主数据附属域

完整 67 模型清单见 [`../versions/v1.0.0/PRISMA-SCHEMA.md`](../versions/v1.0.0/PRISMA-SCHEMA.md)。
