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

- ✨ feat: 发货交付文件包升级为 **7 类航空双语 A4 PDF** — CoC / 检验报告 / FAI（AS9102 风格汇总）/ 材料证书 / 已关闭 NCR / 送货单 / 装箱单；新增包装件数、净/毛重、尺寸、唛头、承运商及明细箱号，支持按箱分组、跨页表头和页码。
- ✨ feat: 新增 `GET /shipment/:id/documents/:docType/download` 鉴权下载接口，按真实质量记录与 `docNo` 选择文件；未放行 CoC、未批准 FAI、未关闭 NCR 及非本发货单记录均被拦截。PDF 实时生成，MinIO 仅作可选归档，未启动对象存储不影响下载。
- 🎨 feat: 发货页支持包装运输信息维护、箱号登记、放行后包装锁定及运单号回填、交付目录逐类下载；修复跨域下载文件名响应头未暴露的问题。
- 🗄️ db: `Shipment` / `ShipmentItem` / `ShipmentDocument` 新增包装与文件存储字段；迁移前完成全量 JSON 备份，迁移后逐表核对行数，未清空业务数据。
- 🐛 fix: 修复 PDFKit 页脚写入触发额外空白页、长文本溢出及多列签署栏错位；补充七类模板、权限门禁、包装校验和下载审计测试。
- 🛡️ fix: 发货更新改为服务端显式字段白名单，阻止通过额外 `releaseStatus` / `cocNo` / `releasedBy` 字段绕过放行签名、质量门禁和盖章前提；草稿下载副本以 `DRAFT` 状态展示，不再误称正式有效放行文件。
- 🐛 fix: Dashboard 测试补齐 `workOrderBreakdown` mock 与图标桩；统计、生产、质量、活动和工单分布改为独立容错，单个接口失败不再导致整页数据停止赋值。
- 📦 deps: 移除未使用的 `bcrypt` 与 `@types/bcrypt`，密码哈希及电子签名统一使用实际已在用的 `bcryptjs`，无需迁移既有密码哈希。
- 🛡️ refactor: 登录、刷新令牌和登出接口增加 DTO 类型、非空及长度校验，继续忽略额外字段；认证模块作为全项目请求校验分批迁移的首个试点，并移除 Swagger 中的示例密码。
- ✨ feat: 交付 PDF 支持管理员配置本公司中英文名称、中英文地址、电话、邮箱、网站与 LOGO；未配置时仅显示中性预留位，不写入虚构公司资料。
- 🛡️ feat: 每次鉴权下载生成高熵独立副本编号、二维码与 SHA-256 签发记录；公开页 `/verify/:verificationNo?` 支持免登录查询、上传 PDF 比对完整性，管理员可单副本或按业务文件批量吊销并追溯原因。
- ✍️ feat: 新增受控印章配置；仅“已上传章样 + 总开关开启 + 本次明确请求 + 文件已放行”时在模板签署区绘制一次。公司图片存入数据库，不依赖 MinIO；同时明确二维码/哈希不能识别或阻止原样复印、拍照和扫描复制。
- 🗄️ db: 新增 `CompanyProfile` / `DocumentVerification` 两表；迁移前完成全量备份，既有 65 表行数核对无未解释差异。
- 📝 docs: 中英文 README 补充公司资料、公开验真、吊销、受控盖章及防伪边界说明；交付物由旧的“5 种 PDF”更正为实际七类。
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
