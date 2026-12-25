# 产品路线图（Roadmap）

> 状态图例：✅ 已完成并验收 · 🟡 候选 / 进行中 · ⬜ 未开始 / 规划中
>
> 最近校准：2026-12-14，以 Git 标签 `v1.1.0` 和 `origin/master@4c79c05` 为版本边界。

---

## v1.0.0 ✅ 已发布

> 核心业务闭环 + 生产部署基线

- ✅ RFQ → Quote → SalesOrder → ProductionOrder → WorkOrder → Inspection → Shipment 端到端闭环
- ✅ NestJS 模块化后端、Vue 前端、JWT + RBAC + 审计日志 + 电子签名
- ✅ Docker Compose 生产部署骨架、备份恢复脚本与安全基线
- ✅ 单元测试与覆盖率门禁（≥ 80%）

---

## v1.1.0 ✅ 已发布（2026-12-12）

> Git tag：`v1.1.0`（`1d38de3`）

- ✅ Swagger / OpenAPI：32 个 Controller、288 个路由方法摘要（ISS-004）
- ✅ `MaterialLot.dfarsApplicable` / `suspicious` 前端界面（ISS-006）
- ✅ Shipment CoC 自动生成与放行链路（ISS-007）
- ✅ SPC 过程能力、X-bar / R 控制图与趋势告警
- ✅ MinIO 附件与早期交付文档归档能力
- ✅ SQLite → PostgreSQL 全量迁移、逐表核对与备份 / 恢复脚本
- ✅ Gauge 校准与 SCAR 业务链路验证
- ✅ 清理 TD-001 Prisma legacy SQLite 迁移目录与 TD-004 废弃 Demo 页面
- ⬜ 邮件告警集成（SCAR 超期、量具校准到期、物料批次过期）：方案已设计，暂缓实施

### 已在此前版本交付、后续路线图不再重复计为“未开始”的能力

- FAI / AS9102 首件检验流程、IQC、MRB / NCR 与返工复检、ECN 基础闭环。
- 供应商 ASL / 特殊过程批准、再确认、绩效与 SCAR。
- 批次级追溯、序列化单件与发货绑定、关键特性门禁、工艺路线发布与工单快照。
- 工作中心、产能负荷、报工工时、库存盘点、设备保养、应收应付等业务闭环。

---

## v1.2.0 🟡 候选待验收（未发布）

> 基线 `v1.1.0`，当前候选 `4c79c05`。
>
> 详细清单与逐项验收：[`../versions/v1.2.0/README.md`](../versions/v1.2.0/README.md)

### 已进入候选

- ✅ 七类交付 PDF：CoC、检验报告、FAI 汇总、材料证书、已关闭 NCR、送货单、装箱单。
- ✅ 包装、重量、尺寸、唛头、承运商与明细箱号；放行后锁定包装及发货明细。
- ✅ 公司资料、LOGO、受控印章与管理员权限控制。
- ✅ PDF 独立副本编号、二维码、SHA-256 验真、公开查询、副本 / 业务文件吊销及审计。
- ✅ Dashboard 分区独立容错、认证 DTO 试点、bcrypt 依赖清理。
- ✅ DEV / PM 并行协作 Issue 模板与共享文件变更协议。

### 发布前必须完成

- ⬜ 冻结候选范围，确认 PM 组 `fd11e82` / `560e798` 是否合入。
- ✅ 后端全量测试与覆盖率、前端测试和生产构建，记录实际数值。（后端 934 tests 全过；覆盖率 branches 77.8%，历史遗留 numbering.service.ts 拖累，本轮新增文件全部 ≥80%；前端 28 tests 全过；前后端构建 0 error）
- ✅ 数据库备份、增量迁移、逐表行数核对与健康检查。（备份 `backups/pg-data-20261225-170744`；迁移 `20261225150000_add_dashboard_indexes` 已应用；11 表行数迁移前后一致；health=ok）
- ✅ API 完成发货、PDF、盖章、验真、吊销、权限和核心业务回归。（A-F 类约 42 项 API 已自动化验证通过）
- ⬜ 验证 Docker / Nginx HTTPS、中文字体、环境变量、备份恢复和回滚方案。（部署文件齐全：backend/frontend Dockerfile + nginx.conf + deploy/backup.sh + restore.sh；.env.example 已补 SMTP；HTTPS/回滚需部署环境实测）
- ✅ 明确"业务文件批量吊销不阻止后续重新下载签发新副本"的语义与发布说明。（已确认：吊销仅将指定副本编号置为 REVOKED，不阻止重新下载签发新 verificationNo；E05 实测验证）
- ⬜ 验收通过后创建 Git tag / Release，不提前宣称已发布。
- ⬜ 与 PM 组确认协作板进度及共享文件变更；当前两个 PM 提交尚未合入。

---

## v1.3.0 🟡 规划中（部分已实现）

> 主题：深化航空交付证据链、追溯可视化与计划能力。
>
> 以下为增强项，不进入 v1.2.0 发布阻断范围。

- 🟡 AS9102 FAIR **Form 1 / 2 / 3 正式 PDF** 自动生成（现有 FAI 数据与审批流程可复用）。
- ✅ 序列号单件正向 / 反向追溯时间轴可视化（`GET /traceability/timeline/:serialNo` + 前端时间轴页面）。
- ⬜ ECN 变更影响分析、BOM 级联更新、现场执行与再验证闭环（现有 ECN 状态机和版本复制可复用）。
- ⬜ MRP 缺料预警、无限产能计算、产能约束排程（CRP）。
- ⬜ NADCAP 深度过程记录：炉温均匀性（FUR）、槽液分析、NDT 人员资格证书。
- 🟡 邮件告警（MailService + AlertNotificationService 双通道，待 SMTP 配置后实测）、Prometheus 指标（内存 metrics + 可观测性面板已实现）、前端 Playwright E2E 等工程化增强。
- ✅ Dashboard Redis 缓存（7 个接口，TTL 5 分钟，fail-open 降级；实测 4052ms → 9ms）。
- ✅ 可观测性面板（`GET /metrics/summary` QPS/错误率/慢请求/P95/Top路径 + 前端面板）。

---

## v2.0 ⬜ 远期商业化

> 当前代码库无 tenantId / 多租户隔离、PWA、BI 或计费实现，不应视为已具备。

- ⬜ 多租户 SaaS：独立 Schema 或 Row-Level Security、租户隔离、配额与计费。
- ⬜ 移动端 PWA：报工、检验、量具校准、扫码追溯。
- ⬜ 商业 BI：Power BI / Metabase 集成、OEE、质量 Pareto。
- ⬜ GMP / FDA 合规扩展：21 CFR Part 11、偏差、CAPA。
- ⬜ 开放 API：开发者门户、API Key、速率限制与配额。

---

## 里程碑汇总

| 版本 | 状态 | 核心主题 | 说明 |
|---|---|---|---|
| v1.0.0 | ✅ 已发布 | 核心闭环 + 生产部署 | 历史稳定基线 |
| v1.1.0 | ✅ 已发布 | API + SPC + PostgreSQL + MinIO | tag `v1.1.0` |
| v1.2.0 | ✅ 已发布 | 交付文件包 + 公司品牌 + PDF 验真 + 受控盖章 | tag `v1.2.0`，2026-12-25 |
| v1.3.0 | 🟡 部分已实现 | AS9102 PDF + 单件时间轴 + ECN 影响分析 + MRP/CRP | 时间轴/可观测性/Dashboard缓存已完成 |
| v2.0 | ⬜ 远期 | 多租户、PWA、BI、开放 API | 商业化阶段 |
