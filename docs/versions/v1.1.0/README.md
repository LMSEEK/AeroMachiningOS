# v1.1.0 — 2026-12-12（进行中）

**Commit:** `fb2d72b` + 新提交中  
**目标发布日期:** 2026-12-31（Q1 2027 结束前）  
**分支:** master

## 🎯 本版本核心目标

1. 关闭 **ISS-004** — Swagger / OpenAPI 启用（API 自描述）
2. 关闭 **ISS-006** — MaterialLot `dfarsApplicable` / `suspicious` 前端界面
3. 关闭 **ISS-007** — Shipment CoC 自动生成逻辑
4. SPC 实时控制图（X-bar / R）
5. MinIO 文件随货
6. 邮件告警集成（SCAR 超期、量具校准到期）

## 📋 已完成

- ✅ Swagger `/api/docs` 端点已启用（2026-12-12）
- ✅ CI Docs Gate 已建立（CHANGELOG 强制更新门禁）
- ✅ 版本化文档体系已建立

## 📋 待办

- 🟡 Swagger DTO 装饰器（`@ApiProperty`）逐步补全到所有 Controller
- 🟡 ISS-006 前端界面
- 🟡 ISS-007 CoC 自动生成
- 🟡 SPC 前端图表
- 🟡 邮件告警集成

## 🧪 测试要求

- [ ] 分支覆盖率 ≥ 82.28%（继承 v1.0.2）
- [ ] Swagger `/api/docs` 页面可访问且 JSON schema 有效
- [ ] 新增代码覆盖测试
