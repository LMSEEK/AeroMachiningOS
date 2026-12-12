# 版本变更日志（CHANGELOG）

> 格式：基于 git log 反推，倒序排列
> 仓库根：`c:\Users\limar\Documents\Trae_Workspaces\AeroMachiningOS`

---

## Unreleased（→ v1.1.0）

> 下一个版本：v1.1.0 — 2026-12-31，详见 [versions/v1.1.0/README.md](versions/v1.1.0/README.md)

### ✅ 已提交（2026-12-12）

- 📝 docs: 建立版本化文档体系（21 份新文档 + 9 份归档 + PR 模板）— commit `fb2d72b`
- ✨ feat: 启用 Swagger / OpenAPI 端点 `/api/docs`（关闭 ISS-004）— commit `454806e`
- 🛡️ ci: 新增 Docs Gate workflow（业务代码变更强制同步 CHANGELOG）— commit `454806e`
- ✨ feat: Swagger 装饰器补全（auth + shipment + inventory 三模块），ISS-007 CoC 自动生成逻辑完整暴露
- ✨ feat: ISS-006 关闭 — 库存主表格新增假冒件嫌疑 / DFARS 风险标记列，后端 findLots 增 suspicious / dfarsApplicable query 筛选参数
- 🔧 refactor: sales-order service status 硬编码字符串 → 常量引用（PRODUCTION_ORDER_STATUS / WORK_ORDER_STATUS）

### 🟡 待提交

- ~~ISS-006: MaterialLot.dfarsApplicable / suspicious 前端界面~~ ✅ 已关闭
- ~~ISS-007: Shipment CoC 自动生成逻辑~~ ✅ 已关闭（审查发现早已实现）
- SPC 实时控制图（X-bar / R）
- MinIO 文件随货
- 邮件告警集成（SCAR 超期 / 量具校准到期）
- Swagger DTO 装饰器继续补全（剩余 20+ Controller）

---

## v1.0.2 — 2026-12-11

**Commit:** `a257c24`

- 🧪 测试：补齐 7 个 service 共 57 个分支缺口
- 📊 全局分支覆盖率 **82.28%**，6 个文件达到 100%

## v1.0.1 — 2026-12-11

**Commit:** `d0a3910`

- 🧪 测试：`shipment.service` 覆盖补齐（语句 100%、分支 54.7% → 88.88%）

## v1.0.0 — 2026-12-11 — 🏁 当前稳定版

**Commit:** `4de579d`

- ✨ feat: 提交应用本体源码与部署配置
- 🔧 支撑 CI 覆盖率门禁在干净环境运行
- ✅ 7 个 Jest 测试套件全部通过

## v0.3.0 — 2026-12-11

**Commit:** `1bcad3e`

- 🧪 补齐 storage 上传/下载/初始化用例
- 🧪 新增销售订单视图测试

## v0.2.0 — 2026-12-11

**Commit:** `7fd0116`

- 🧪 补齐核心逻辑单元测试
- 🏗️ 建立覆盖率与 CI 门禁

## v0.1.0 — 2026-05-24

**Commit:** `e7ba9b9`

- 🎉 Initial commit — 航空高精密机加工管理系统
