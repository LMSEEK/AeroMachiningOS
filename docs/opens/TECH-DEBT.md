# 技术债登记表

> 技术债（Technical Debt）是实现上的快捷或不完整之处，不影响核心功能但增加长期维护成本。
> 每条在对应版本迭代前做 **ROI 评估**，修复 PR 必须附覆盖测试。
> 仓库根：`c:\Users\limar\Documents\Trae_Workspaces\AeroMachiningOS`

---

## 技术债清单

| # | 债务 | 类别 | 影响 | 修复成本 | 建议修复版本 | 备注 |
|---|------|------|------|----------|-------------|------|
| TD-001 | Prisma `legacy-sqlite-migrations` 目录保留未清理 | 迁移遗留 | 仓库体积 + 维护困惑 | 🟢 低 | v1.1.0 | 仅开发早期 SQLite 残留，Enterprise 用 PostgreSQL |
| TD-002 | E2E 测试依赖本地 PostgreSQL（Sandbox 用 postgres），无 SQLite fallback | 测试基础设施 | 本地开发门槛高（需 Docker 起 DB） | 🟡 中 | v1.2.0 | 增加内存 SQLite E2E 或 TestContainers |
| TD-003 | Common 模块 service 多为全局注入，未在 AppModule 显式导入 | 架构规范 | 新人理解成本高 | 🟢 低 | v1.1.0 | 统一整理 + 模块依赖文档（即本文档） |
| TD-004 | 前端 `views/demo/Demo.vue` 未纳入路由 | 前端遗留 | 代码体积 + 困惑 | 🟢 低 | v1.1.0 | 直接删除 |
| TD-005 | 无前端 E2E（Cypress / Playwright） | 测试覆盖 | UI 回归风险高 | 🔴 高 | v1.2.0 | 引入 Cypress，覆盖登录 + 核心业务闭环 |
| TD-006 | Docker Compose 生产部署无 rolling update 机制 | 运维 | 零停机发布不可能；更新期间服务短暂不可用 | 🟡 中 | v2.0 | 引入 watchtower 或迁移到 K8s |
| TD-007 | 无 Prometheus metrics endpoint | 可观测性 | 监控盲区（见 MONITORING.md TD 标注） | 🟡 中 | v1.2.0 | `@nestjs/prometheus` + Grafana |

---

## 债务类别说明

| 类别 | 含义 | 示例 |
|------|------|------|
| 迁移遗留 | 早期开发留下、后续切换技术栈后未清理的代码 | TD-001 SQLite 迁移目录 |
| 测试基础设施 | 测试运行依赖过重或覆盖缺口 | TD-002 / TD-005 |
| 架构规范 | 可用但不符合最佳实践的实现方式 | TD-003 全局注入 |
| 前端遗留 | Demo / 废弃组件未清理 | TD-004 |
| 运维 | 部署 / 监控 / 升级方面的简化 | TD-006 / TD-007 |

## 修复优先级建议

| 优先级 | 债务 | 理由 |
|--------|------|------|
| **立即** | TD-001 / TD-004 | 成本极低，顺手清理 |
| **v1.1.0** | TD-003 | 配合 ISS 修复做文档整理 |
| **v1.2.0** | TD-002 / TD-005 / TD-007 | 提升开发体验 + 可观测性 |
| **v2.0** | TD-006 | 与多租户 / K8s 迁移同步规划 |

## 修复要求

每条技术债的修复 PR **必须**：

1. 标题引用 TD 编号：`Fix TD-007: 添加 Prometheus metrics endpoint`
2. 包含修复方案说明（为什么这样修、有什么替代方案）
3. 附覆盖测试（单元测试 + 必要的集成测试）
4. 更新对应文档（如本文档、相关模块文档）
5. 通过 CI 全部检查（lint + test + 覆盖率）
