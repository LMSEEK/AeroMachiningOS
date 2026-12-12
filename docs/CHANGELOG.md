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
- ✨ feat: Swagger 装饰器覆盖 **全部 32 个 Controller / 288 个路由**（@ApiTags + @ApiOperation + @ApiBearerAuth）— commit `fe2c293` + 第二轮
- ✨ feat: ISS-006 关闭 — 库存主表格新增假冒件嫌疑 / DFARS 风险标记列
- ✨ feat: ISS-007 关闭 — 审查发现 CoC 自动生成早已实现于 releaseShipment()
- ✨ feat: Dashboard 增强 — 新增逾期发货统计（overdueShipments）+ WorkOrder 状态分组接口
- 🎨 feat: Dashboard 前端增强 — 逾期警示红边框卡片 + 工单状态分组网格（8 状态）
- 🧪 P3 验证: shipment.service.spec.ts 633 行全绿，覆盖 releaseShipment 所有分支
- 🔧 refactor: sales-order / mrp / production service 硬编码字符串 → 常量引用
- 🔧 refactor: schema.prisma status 字段加 `/// 取值见 constants.ts` 注释
- ✨ feat: **MinIO 文件随货** — ShipmentDocument 加 storageKey/fileName 字段，releaseShipment 为 **全部 5 种文档类型**（COC / INSPECTION_REPORT / FAI_REPORT / MATERIAL_CERT / NCR）动态生成 **PDFKit A4 PDF** 并上传 MinIO（folder=shipments/，MinIO 未配置时优雅跳过不阻断放行）
- 📦 deps: 新增 pdfkit + @types/pdfkit（纯 Node.js，无 Chromium 依赖）

### 🟡 待提交

- ~~ISS-006: MaterialLot.dfarsApplicable / suspicious 前端界面~~ ✅ 已关闭
- ~~ISS-007: Shipment CoC 自动生成逻辑~~ ✅ 已关闭（审查发现早已实现）
- ~~Swagger DTO 装饰器继续补全（剩余 20+ Controller）~~ ✅ 32 Controller / 288 路由全覆盖
- ~~Dashboard 核心指标增强~~ ✅ overdueShipments + WO breakdown + 前端 UI
- ~~MinIO 文件随货~~ ✅ CoC Markdown 动态生成 + upload（MinIO 未配置时优雅跳过）
- ~~SPC 实时控制图（X-bar / R）~~ ✅ 已完成：后端 `/quality/spc/capability` + `/quality/spc/trend`，前端 Quality 页「SPC 过程能力」含 X̄ 控制图 + R 控制图
- 邮件告警集成（SCAR 超期 / 量具校准到期）— ⬜ 暂缓（方案已设计，代码未实施）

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
