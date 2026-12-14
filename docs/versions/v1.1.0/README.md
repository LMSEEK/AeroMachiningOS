# v1.1.0 — 已发布 · 2026-12-12

**Commit:** `1d38de3`（Git tag `v1.1.0`）

**发布日期:** 2026-12-12

**分支:** master

**状态:** ✅ Released（2026-12-12 完成最终验证并打 tag）

---

## 🎯 本版本核心目标

1. ✅ 关闭 **ISS-004** — Swagger / OpenAPI 启用（API 自描述）
2. ✅ 关闭 **ISS-006** — MaterialLot `dfarsApplicable` / `suspicious` 前端界面
3. ✅ 关闭 **ISS-007** — Shipment CoC 自动生成逻辑
4. ✅ SPC 实时控制图（X̄/R）
5. ✅ MinIO 文件随货
6. ✅ SQLite → PostgreSQL 全量迁移（63 表 / 1639 行逐表平移 + 备份恢复脚本）
7. ~~邮件告警集成~~ ⬜ 暂缓，移至后续版本（业务链路先联动再启动）

## 📋 交付清单（全量完成）

### Swagger / API 自描述
- ✅ `/api/docs` 端点（Swagger UI）+ `/api/docs-json`（OpenAPI 3.0 schema）
- ✅ 32 个 Controller 全部带 `@ApiTags`（模块分组）
- ✅ **288 个 HTTP 方法全部带 `@ApiOperation`（方法摘要）** — 覆盖率 100%
- ✅ Auth 等关键路由带 `@ApiBody`（手写 JSON Schema 含 example、description、required）
- ✅ DTO 均为 `interface`（非 `class`），NestJS Swagger 从 Prisma 类型推断自动生成响应 schema，实测渲染完整
- ✅ Swagger 补全不需要 `@ApiProperty`（interface 无法加 class 装饰器）

### ISS-006 — 假冒件嫌疑 / DFARS 标记
- ✅ `MaterialLot.dfarsApplicable Boolean @default(false)` 字段
- ✅ `MaterialLot.suspicious Boolean @default(false)` 字段
- ✅ 前端 Inventory.vue 增加标记列 + 筛选

### ISS-007 — 随货文档自动化
- ✅ `ShipmentService.releaseShipment()` 调用时自动生成 **5 种 PDF 文档**：CoC / 检验报告 / FAI / 合格证 / NCR
- ✅ MinIO 可用时自动上传并关联到 Shipment，未配置时优雅降级跳过

### SPC 统计过程控制
- ✅ 后端：`/quality/spc/capability`、`/quality/spc/trend`
- ✅ 前端 Quality 页「SPC 过程能力」tab：汇总卡、X̄ 控制图、R 控制图、子组明细、趋势告警
- ✅ 实测数据：9 特性 / 398 样本 / 1 能力不足 / 10 告警

### 数据库：SQLite → PostgreSQL 全量迁移
- ✅ Prisma schema 从 SQLite 方言切换到 Postgres（`provider = "postgresql"`）
- ✅ 迁移脚本 `migrate-sqlite-to-postgres.mjs`：63 表 / 1639 行逐表平移
- ✅ **逐表核对行数**，零差异
- ✅ 全量备份 / 恢复脚本：`backup-db.mjs`（Prisma 事务 JSON 导出）、`restore-db.mjs`（类型转换占位符 `$n::timestamp`）
- ✅ `npm run db:backup` / `npm run db:restore` 命令入口
- ✅ legacy SQLite 迁移归档为 `legacy-sqlite-migrations/`

### CI / 质量门禁
- ✅ CI Docs Gate：CHANGELOG 强制更新门禁
- ✅ 分支覆盖率 ≥ 80% 强制门禁（4 指标：statements / branches / functions / lines）

### 版本化文档
- ✅ `docs/versions/v1.0.0/README.md`（冻结快照，commit `a257c24`）
- ✅ `docs/versions/v1.1.0/README.md`（当前发布说明）
- ✅ `docs/opens/ROADMAP.md`（版本路线图）
- ✅ 仓库根 README.md / README.en.md（中英双语项目总览）

## 📌 移出本版本

- ⬜ **邮件告警集成**（SCAR 超期、量具校准到期、物料过期）— 方案已设计（手动触发 + `MAIL_ENABLED` 开关 + 去重表），代码未实施，待 SCAR / 量具校准 / 物料放行等业务链路真正跑通后再启动

## 🧪 最终验证（2026-12-12）

| 项目 | 结果 | 数值 |
|---|---|---|
| 全量测试 | ✅ 40/40 suites 通过 | 838/838 tests |
| 覆盖率 Statements | ✅ ≥ 80% | **86.91%** |
| 覆盖率 Branches | ✅ ≥ 80% | **81.19%** |
| 覆盖率 Functions | ✅ ≥ 80% | **85.98%** |
| 覆盖率 Lines | ✅ ≥ 80% | **88.27%** |
| Swagger `/api/docs` | ✅ 可访问 | OpenAPI schema 完整 |
| Swagger tag 分组 | ✅ 32 模块 | 32/32 @ApiTags |
| Swagger 方法摘要 | ✅ 288/288 | 覆盖率 100% |
| 后端启动 | ✅ 端口 3000 | health 200 |
| 前端启动 | ✅ 端口 5173 | Dashboard 正常 |
| Gauge 业务链路 | ✅ 端到端跑通 | 新建→校准→报废 7 接口 |
| SCAR 业务链路 | ✅ 端到端跑通 | 8D 完整状态流转 4 接口 |
| Postgres 备份 | ✅ 闭环验证 | 恢复后逐表行数零差异 |

### 额外修复（v1.1.0 收尾）
- 修复 `pdfkit@0.21.0`（纯 ESM）在 Jest 29 下无法 require 的问题：新增 `jest-mocks/pdfkit.js` + `moduleNameMapper` 映射，**40/40 suites 全过**（之前 1 个 suite 编译失败）

## 🏷️ Git Tag

```bash
git tag -a v1.1.0 -m "v1.1.0: Swagger, SPC, Postgres migration, MinIO delivery docs"
git push origin v1.1.0
```
