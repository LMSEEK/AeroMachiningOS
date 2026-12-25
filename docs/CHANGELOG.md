# 版本变更日志（CHANGELOG）

> 格式：基于 git log 反推，倒序排列
> 仓库根：`c:\Users\limar\Documents\Trae_Workspaces\AeroMachiningOS`

---

## Unreleased / v1.2.0 — 候选待验收（未发布）

> 基线：`v1.1.0`（`1d38de3`）；当前候选：`4c79c05`
>
> 完整改动清单、验收步骤与发布门禁：[versions/v1.2.0/README.md](versions/v1.2.0/README.md)

### 已纳入候选提交（2026-12-13 / 14）

- feat: 发货交付文件包升级为 **7 类航空双语 A4 PDF** — CoC / 检验报告 / FAI 汇总 / 材料证书 / 已关闭 NCR / 送货单 / 装箱单；新增包装件数、净/毛重、尺寸、唛头、承运商及明细箱号，支持按箱分组、跨页表头和页码。— `901972d`
- feat: 新增 `GET /shipment/:id/documents/:docType/download` 鉴权下载接口，按真实质量记录与 `docNo` 选择文件；未放行 CoC、未批准 FAI、未关闭 NCR 及非本发货单记录均被拦截。PDF 实时生成，MinIO 仅作可选归档。— `901972d`
- feat: 发货页支持包装运输信息维护、箱号登记、放行后包装锁定、运单号回填及交付目录逐类下载；修复跨域下载文件名响应头未暴露的问题。— `901972d`
- db: `Shipment` / `ShipmentItem` / `ShipmentDocument` 新增包装与文件存储字段，对应 3 个增量迁移；仅新增可空字段，不清理既有业务数据。— `901972d`
- fix: 修复 PDFKit 页脚额外空白页、长文本溢出及多列签署栏错位；补充七类模板、权限门禁、包装校验和下载审计测试。— `901972d`
- fix: 发货更新改为服务端显式字段白名单，阻止通过额外 `releaseStatus` / `cocNo` / `releasedBy` 字段绕过放行签名、质量门禁和盖章前提；未放行送货单 / 装箱单仅生成 `DRAFT` 副本。— `901972d`
- fix: Dashboard 补齐测试 mock 与图标桩；统计、生产、质量、活动和工单分布改为独立容错，单个接口失败不再清空整页数据。— `901972d`
- refactor: 登录、刷新令牌和登出接口增加 DTO 校验，继续忽略额外字段；移除 Swagger 中的示例密码。— `901972d`
- deps: 移除未使用的 `bcrypt` / `@types/bcrypt`，继续统一使用 `bcryptjs`，既有密码哈希无需迁移；新增 `qrcode` 及类型包。— `901972d`
- feat: 管理员可维护公司中英文名称、地址、电话、邮箱、网站与 LOGO；未配置时使用中性预留位，不虚构企业资料。— `901972d`
- feat: 每次鉴权下载生成独立副本编号、二维码与 SHA-256 签发记录；公开页 `/verify/:verificationNo?` 支持免登录查询及上传 PDF 比对完整性，管理员可吊销单个副本或按业务文件批量吊销。— `901972d`
- feat: 新增受控印章；仅“已上传章样 + 总开关开启 + 本次明确请求 + 文件已放行”时绘制。公司图片存入数据库，不依赖 MinIO；二维码 / 哈希不能识别或阻止原样复印、拍照和扫描复制。— `901972d`
- db: 新增 `CompanyProfile` / `DocumentVerification` 两表及迁移。此前已完成全量备份和 65 表行数核对；v1.2.0 发布前仍须在目标环境重新备份、迁移并逐表核对。— `901972d`
- docs: 中英文 README 补充公司资料、公开验真、吊销、受控盖章及防伪边界；交付物由旧“5 种 PDF”更正为实际七类。— `901972d`
- chore: 新增 team-board / shared-change / conflict-report 三个 GitHub Issue 模板，支持 DEV / PM 并行协作、共享文件预通知和冲突报告。— `4c79c05`

### 发布前待完成

- 固定候选 commit，完成后端全量测试、覆盖率、前端测试和生产构建，并记录实际结果。
- 在目标数据库完成备份、4 个迁移、逐表行数核对和健康检查；禁止用 reset 清库验证。
- 浏览器验收七类 PDF、包装锁定、公司资料、受控盖章、公开验真、副本吊销、Dashboard 容错及核心业务回归。
- 验证 HTTPS / Nginx 下 PDF 上传下载、中文字体、新增环境变量、Docker 构建、备份恢复与回滚方案。
- 明确“按业务文件吊销仅作用于已签发副本，不阻止后续重新下载并签发新副本”的产品语义及发布说明。
- PM 组 `pm-foundation` 分支已有库存盘点事务回滚测试（`fd11e82`）和本地环境文件忽略规则（`560e798`），尚未合入 `master`，不计入当前候选；如合入，必须重新核对范围并补充测试与验收项。

---

## v1.3.0 — 开发中（未发布）

> 主题：性能优化、追溯可视化、可观测性与邮件告警增强

### 本轮增强（2026-12-25）

- perf: Dashboard 7 个接口接入 Redis 缓存（TTL 5 分钟，fail-open 降级），实测 Dashboard 从 4052ms 降至 9ms（约 450 倍）；新增 `WorkOrder.createdAt` / `InspectionRecord.inspectedAt` / `Shipment.shippedAt` 三个索引迁移。
- feat: 序列号单件全链路时间轴 — `GET /traceability/timeline/:serialNo` 聚合原材料入库→IQC放行→工单创建→工序检验→完工→发货→当前状态；前端新增「序列号时间轴」页面（系统管理菜单下）。
- feat: 可观测性面板 — 新增内存环形缓冲 MetricsService（1000 条）+ RequestLoggingInterceptor 自动记录；`GET /metrics/summary?seconds=60` 返回 QPS / 总请求 / 错误率 / 慢请求 / P50/P95/P99 / Top 路径；前端新增「可观测性面板」页面。
- feat: 邮件告警 — MailService（nodemailer 封装，fail-open）接入 AlertNotificationService，告警时 Webhook + 邮件双通道；新增 SMTP_HOST/PORT/USER/PASS/FROM + ALERT_EMAIL_TO 配置项（待 SMTP 配置后实测）。
- fix: 时间轴与可观测性前端页面改用项目封装的 `../../api` 实例（自动带 baseURL + token），修复原先原生 axios 请求发到前端 dev server 导致接口 404 的问题。
- fix: Dashboard 单元测试强制禁用 Redis 缓存，避免用例间缓存污染导致的 passRate / growthRate 断言失败。

---

## v1.1.0 — 2026-12-12

> Git tag：`v1.1.0`（`1d38de3`）；发布说明：[versions/v1.1.0/README.md](versions/v1.1.0/README.md)

### 已交付内容（原 Unreleased 记录）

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
