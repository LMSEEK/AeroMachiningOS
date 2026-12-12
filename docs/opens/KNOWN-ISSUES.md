# 已知问题（开放项追踪）

> 本表追踪已识别但尚未关闭的问题 / 增强项
> 仓库：`c:\Users\limar\Documents\Trae_Workspaces\AeroMachiningOS`

---

## 问题清单

| # | 标题 | 状态 | 影响范围 | 负责人 | 发现日期 | 关闭日期 |
|---|------|------|----------|--------|----------|----------|
| ISS-001 | SSH 22 端口握手卡住，需 HTTP/1.1 配置或 PAT token 推送 | 🟡 规避中 | GitHub 推送不稳定 | - | 2026-12-11 | - |
| ISS-002 | Sandbox 仓库公开，但主仓库 Private | ✅ 已设计 | README 可见性差异 | - | 2026-12-11 | - |
| ISS-003 | 本机 PostgreSQL / Redis 未运行，CI 依赖容器环境 | ✅ 已隔离 | 本地开发体验 | - | 2026-12-11 | - |
| ISS-004 | Swagger (`/api/docs`) 未启用 | ✅ 已关闭 | API 自描述缺失 | - | 2026-12-11 | 2026-12-12 (commit 454806e) |
| ISS-005 | Mermaid ER 图尚未在 docs 中渲染（Markdown 里写源码） | ✅ 已标注 | 文档阅读体验 | - | 2026-12-11 | - |
| ISS-006 | `MaterialLot.dfarsApplicable` / `suspicious` 字段无前端界面 | ✅ 已关闭 | 假冒件管控入口 | - | 2026-12-11 | 2026-12-12 (commit 待推) |
| ISS-007 | `Shipment.cocNo` CoC 自动生成逻辑 | ✅ 已关闭 | 放行校验 | - | 2026-12-11 | 2026-12-12 (已实现于 releaseShipment()，补 Swagger 暴露) |

### ISS-007 关闭说明

> **审查发现 CoC 自动生成早已实现**：`backend/src/shipment/shipment.service.ts` 的 `releaseShipment()` (L389-510) 完整实现了：
> - `numberingService.generateShipmentCocNo()` → `COC-YYYYMMDD-###`
> - 自动汇总交付文件包（CoC + InspectionReport + FAI + MaterialCertificate + 已关闭 NCR）
> - 事务中更新 Shipment + 批量创建 ShipmentDocument
> - 电子签名门禁（密码二次确认）+ AuditLog 记录
>
> ISS 标签的真实原因：Swagger 未启用前，这套能力对外不可见。本轮补全 `@ApiTags/@ApiOperation` 装饰器后完整暴露于 `/api/docs`。

---

## 状态定义

| 状态 | 符号 | 含义 |
|------|------|------|
| 已关闭 | ✅ | 问题已修复或设计已确认，不再阻塞 |
| 开放中 | 🟡 | 修复方案已知，待安排迭代 |
| 阻塞 | 🔴 | 阻塞后续工作，需优先处理 |

## 关闭流程

1. 在对应 PR 的 commit message 或描述中引用 ISS 编号：`Fix ISS-004: 启用 Swagger` 或 `Closes ISS-004`
2. 合并到 `main` 分支后，更新本文件对应条目标记为 ✅
3. 同时在 [`ROADMAP.md`](./ROADMAP.md) 中移除该 ISS 的待办项
4. 若修复涉及数据模型变更，需同步更新 [`../versions/v1.0.0/PRISMA-SCHEMA.md`](../versions/v1.0.0/PRISMA-SCHEMA.md)
