# 功能矩阵

> **Sandbox ✅ / Enterprise ✅** 对照，Enterprise 功能清单详见 [`../versions/v1.0.0/FEATURES.md`](../versions/v1.0.0/FEATURES.md)
> 详细对比见 [`SANDBOX-VS-ENTERPRISE.md`](./SANDBOX-VS-ENTERPRISE.md)

---

## 完整功能矩阵

| 功能 | Sandbox | Enterprise |
|------|---------|------------|
| **认证与权限** | | |
| 用户登录 / JWT | ✅ | ✅ |
| RBAC 权限 | ✅（基础 Role/Permission） | ✅（完整） |
| 登录限流 | ✅ | ✅ |
| 账户锁定 | ❌ | ✅ |
| **仪表盘** | | |
| 仪表盘 | ✅ | ✅ |
| **主数据** | | |
| 工作中心 CRUD | ✅ | ✅ |
| 物料 CRUD | ✅ | ✅ |
| 客户 / 供应商 | ❌ | ✅ |
| 产品 / BOM / Revision | ❌ | ✅ |
| Routing / Operation / ECN | ❌ | ✅ |
| 量具 / 校准 | ❌ | ✅ |
| 设备维护 | ❌ | ✅ |
| **经营** | | |
| RFQ / 报价 / 销售订单 | ❌ | ✅ |
| **计划与生产** | | |
| MRP 物料需求计划 | ❌ | ✅ |
| 生产订单 / WorkOrder | ❌ | ✅ |
| 工单报工 | ❌ | ✅ |
| **采购与外协** | | |
| 采购 / PO / 应付 | ❌ | ✅ |
| 外协订单 | ❌ | ✅ |
| **质量** | | |
| IQC / IPQC / FQC | ❌ | ✅ |
| SPC / FAI / NCR | ❌ | ✅ |
| SCAR / 假冒件报告 | ❌ | ✅ |
| MRB 物料评审 | ❌ | ✅ |
| **库存** | | |
| 物料批次 | ❌ | ✅ |
| 库存交易 / 盘点 | ❌ | ✅ |
| **交付** | | |
| 发货 / 放行 / CoC | ❌ | ✅ |
| 序列化单件 SN | ❌ | ✅ |
| **追溯** | | |
| 批次 / 序列号追溯 | ❌ | ✅ |
| **财务** | | |
| 发票 / 应付 / 付款 | ❌ | ✅ |
| **系统** | | |
| 审计日志 | ✅ | ✅ |
| 电子签名 | ❌ | ✅ |
| MinIO 文件存储 | ❌ | ✅ |
| Redis 缓存 / 限流 | ❌ | ✅ |
| **部署** | | |
| Docker Compose 一键部署 | ✅（3 服务） | ✅（6 服务） |
| HTTPS + secrets 管理 | ❌ | ✅ |
| **CI** | | |
| Lint + Build | ✅ | ✅ |
| 覆盖率门禁 | ❌ | ✅（≥ 80%） |

---

## 标注说明

| 符号 | 含义 |
|------|------|
| ✅ | 已实现 |
| ❌ | 未实现（不在该版本范围内） |

## 更新规则

- 完整功能矩阵随 Enterprise 版本发布**同步更新**
- Enterprise 独有的功能在 [`../versions/v1.0.0/FEATURES.md`](../versions/v1.0.0/FEATURES.md) 也有详细链接
- Sandbox 裁剪策略变更时，同步更新 [`SANDBOX-VS-ENTERPRISE.md`](./SANDBOX-VS-ENTERPRISE.md)
