# 产品路线图（Roadmap）

> 按季度规划，已完成项标记 ✅
> 状态图例：✅ 已完成并验收 · 🟡 进行中 · ⬜ 未开始 / 规划中
> 仓库根：`c:\Users\limar\Documents\Trae_Workspaces\AeroMachiningOS`

---

## Q4 2026 — v1.0.0 ✅ 已完成

> 核心业务闭环 + 生产就绪

- ✅ RFQ → Quote → SalesOrder → ProductionOrder → WorkOrder → Inspection → Shipment 端到端闭环
- ✅ 67 Prisma 模型、24 NestJS 模块、18 Vue 视图
- ✅ JWT + RBAC + 审计日志 + 电子签名
- ✅ Docker Compose 6 服务生产部署
- ✅ 分支覆盖率 **82.28%**
- ✅ CI 覆盖率门禁（≥ 80%）

## Q1 2027 — v1.1.0 增强

> 目标：API 自描述 + 合规细节补全 + SPC 实装

- ✅ Swagger / OpenAPI 启用（**ISS-004**）
- ✅ `MaterialLot.dfarsApplicable` / `suspicious` 前端界面（**ISS-006**）
- ✅ Shipment CoC 自动生成逻辑（**ISS-007**）
- ✅ SPC 实时控制图（X-bar/R 图）
- ✅ MinIO + 文件随货（EngineeringDocument 下载）
- ⬜ 邮件告警集成（SCAR 超期、量具校准到期、物料批次过期）— **暂缓**，方案已设计、代码未实施
- ✅ 清理 TD-001 Prisma legacy-sqlite-migrations
- ✅ 删除 TD-004 前端 demo/Demo.vue

## Q2 2027 — v1.2.0 高级功能

> 目标：NADCAP / ECN / FAIR 深度合规 + MRP 增强
> 状态：均为规划项，尚未交付验收（部分数据模型已在 schema 中预留）

- ⬜ NADCAP 过程批准全流程
  - 炉温均匀性（FUR）记录
  - 槽液分析记录
  - NDT 人员资格证书管理
- ⬜ 序列号单件正向/反向追溯时间轴（ProductUnit 全链路可视化）
- ⬜ ECN 完整闭环
  - 设计评审 → 工艺变更 → 现场执行 → 再验证
  - 变更影响范围分析（BOM 级联更新）
- ⬜ MRP 增强
  - 无限产能计算
  - 产能约束排程（CRP）
  - 缺料预警
- ⬜ AS9102 FAIR Form 1/2/3 PDF 自动生成

## Q3+ 2027 — v2.0 商业化

> 目标：多租户 + 移动端 + BI + 合规扩展
> 状态：均为远期规划，尚未启动（代码库中无 tenantId / PWA / BI 相关实现）

- ⬜ 多租户 SaaS 架构
  - 独立 Schema 或 Row-Level Security
  - 租户级数据隔离
  - 配额 / 计费集成
- ⬜ 移动端 PWA
  - 工单报工
  - 检验记录
  - 量具校准
  - 扫码追溯
- ⬜ 商业 BI 报表
  - Power BI 集成
  - Metabase 集成
  - 生产 OEE 看板
  - 质量 Pareto 分析
- ⬜ GMP / FDA 合规扩展
  - 电子记录 / 电子签名（21 CFR Part 11）
  - 变更控制
  - 偏差处理
  - CAPA
- ⬜ API 市场开放
  - 开发者门户
  - API Key 管理
  - 速率限制与配额

---

## 里程碑汇总

| 版本 | 预计发布 | 核心主题 | 关联 ISS/TD |
|------|----------|----------|-------------|
| v1.0.0 | 2026-12 ✅ | 核心闭环 + 生产就绪 | - |
| v1.1.0 | 2027-Q1 | API + 合规细节 + SPC | ISS-004, ISS-006, ISS-007, TD-001, TD-004 |
| v1.2.0 | 2027-Q2 | NADCAP + ECN + FAIR | - |
| v2.0 | 2027-Q3+ | 多租户 SaaS | TD-005, TD-006, TD-007 |
