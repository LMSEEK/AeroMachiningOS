# v1.0.0 功能清单

> 按业务域分类，✅ 已实现 / 🟡 部分实现

---

## 🔐 认证与权限

| 功能 | 状态 | 说明 |
|------|------|------|
| JWT Access Token + Refresh Token | ✅ | 双 Token 机制，Refresh Token 支持撤销 |
| RBAC 角色权限 | ✅ | Role / Permission / UserRole / RolePermission 四表联动 |
| 登录限流 | ✅ | 60s 窗口内 20 次上限 |
| 账户锁定 | ✅ | 超限自动锁定，后台可解锁 |

## 📦 主数据

| 功能 | 状态 | 说明 |
|------|------|------|
| 客户（Customer） | ✅ | - |
| 供应商（Supplier） | ✅ | 含批准（SupplierApproval） |
| 供应商再确认（ProcessRequalification） | ✅ | 周期性再批准 |
| 物料（Material） | ✅ | 含批次管理 |
| 物料批次（MaterialLot） | ✅ | 含 DFARS 字段 |
| 物料合格证（MaterialCertificate） | ✅ | - |
| 产品（Product） | ✅ | - |
| 产品 Revision（ProductRevision） | ✅ | 工程变更基础 |
| 产品 BOM（ProductBOM） | ✅ | - |
| 设备（Equipment） | ✅ | - |
| 人员（Employee） | ✅ | - |
| 工作中心（WorkCenter） | ✅ | - |
| 量具（Gauge） | ✅ | - |
| 量具校准（CalibrationRecord） | ✅ | - |

## 💰 经营

| 功能 | 状态 | 说明 |
|------|------|------|
| 需求询价（RFQ） | ✅ | - |
| 报价单（Quote） | ✅ | RFQ → Quote 转换 |
| 销售订单（SalesOrder） | ✅ | 含 Cockpit 视图 |

## 🛠️ 工程

| 功能 | 状态 | 说明 |
|------|------|------|
| Routing + Operation | ✅ | 工艺路线与工序 |
| 工程变更（ECN） | 🟡 | 结构完整，闭环流程待完善 |
| 工程文档（EngineeringDocument） | ✅ | - |
| 特殊过程（NADCAP） | 🟡 | 供应商批准链路已建，细化流程待补 |

## 📋 计划

| 功能 | 状态 | 说明 |
|------|------|------|
| MRP 物料需求计划 | ✅ | - |
| 生产订单（ProductionOrder） | ✅ | - |
| WorkOrder 工单 | ✅ | - |
| 工单报工（ProductionReport） | ✅ | - |

## 🛒 采购

| 功能 | 状态 | 说明 |
|------|------|------|
| 采购订单（PurchaseOrder） | ✅ | - |
| 应付账款（Payable） | ✅ | - |
| 付款（Payment） | ✅ | - |

## 🔄 外协

| 功能 | 状态 | 说明 |
|------|------|------|
| 外协订单（OutsourcingOrder） | ✅ | - |
| 发料 / 回厂 / 报废追溯 | ✅ | 批次链路完整 |
| 外协回厂检验 | ✅ | - |

## ✅ 质量

| 功能 | 状态 | 说明 |
|------|------|------|
| IQC 来料检验 | ✅ | 含方案 / 抽样 / 检查项 |
| IPQC 过程检验 | ✅ | - |
| FQC 成品检验 | ✅ | - |
| SPC 统计过程控制 | 🟡 | 数据结构已建，实时图表待补 |
| FAI 首件检验（AS9102 Form 2/3） | ✅ | - |
| NCR 不合格品报告 | ✅ | - |
| MRB 物料评审委员会 | ✅ | - |
| SCAR 供应商纠正措施报告 | ✅ | - |
| 假冒件嫌疑报告（SuspiciousPartReport） | ✅ | - |

## 📥 库存

| 功能 | 状态 | 说明 |
|------|------|------|
| 物料批次库存 | ✅ | - |
| 库存交易（InventoryTransaction） | ✅ | - |
| 盘点（Stocktake） | ✅ | - |
| 库存预警 | 🟡 | 预警计算逻辑待完善 |
| 安全库存 | ✅ | 字段已建 |

## 🚚 交付

| 功能 | 状态 | 说明 |
|------|------|------|
| 发货单（Shipment） | ✅ | 含放行 |
| 交付文件包（ShipmentDocument） | ✅ | - |
| 序列化单件 SN（ProductUnit） | ✅ | 单件追溯基础 |
| CoC 自动生成 | 🟡 | unique 约束有，自动生成逻辑待补 |

## 💵 财务

| 功能 | 状态 | 说明 |
|------|------|------|
| 发票（Invoice） | ✅ | - |
| 应付账款（Payable） | ✅ | - |
| 付款（Payment） | ✅ | - |

## 🔍 追溯

| 功能 | 状态 | 说明 |
|------|------|------|
| 批次正向追溯（Lot → 去向） | ✅ | - |
| 批次反向追溯（产品 → 来源批次） | ✅ | - |
| 序列号追溯（ProductUnit） | ✅ | 基础链路 |

## 🖥️ 系统

| 功能 | 状态 | 说明 |
|------|------|------|
| 仪表盘（Dashboard） | ✅ | - |
| 审计日志（AuditLog） | ✅ | 全量操作记录 |
| 电子签名 | ✅ | 关键操作签名 |
| 数据保留策略 | ✅ | retention.controller.ts |
| MinIO 文件存储 | ✅ | 上传 / 下载 |
