# AeroMachiningOS

[![中文](https://img.shields.io/badge/lang-中文-red)](./README.md) [![English](https://img.shields.io/badge/lang-English-blue)](./README.en.md)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-blue.svg)](https://www.typescriptlang.org/)
[![NestJS](https://img.shields.io/badge/NestJS-10-E0234E.svg)](https://nestjs.com/)
[![Vue](https://img.shields.io/badge/Vue-3.4-42b883.svg)](https://vuejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791.svg)](https://www.postgresql.org/)
[![Coverage](https://img.shields.io/badge/statements-89.52%25_-branches-82.28%25-8cc.svg)](https://github.com/LMSEEK/AeroMachiningOS)

**面向航空精密机械加工企业的全流程 ERP / MES / QMS 一体化系统。**

它不只是一个排产软件——它把 **AS9100 航空质量管理体系** 的合规要求（首件检验、不合格品控制、序列号追溯、交付证书、审计证据链）做成了开箱即用的业务闭环。

---

## 为什么造这个东西

航空精密机加工和普通机械加工最大的区别，从来不是"把零件做出来"，而是**"能证明你是怎么做出来的"**。

- 客户审厂时，要求你在 30 分钟内调出某一批零件的：首件检验报告（FAI/AS9102）、材料证书、批次追溯记录、NCR 处置单、CoC 符合性证书。
- NADCAP 特殊过程认证（热处理、表面处理、无损检测）要求槽液分析、炉温均匀性（TUS）、NDT 人员资格**可追溯、可预警**。
- 出了质量问题，要能从一个序列号反向追到：用了哪批料、哪台设备、哪个操作工、哪份检验记录、哪张发货单。

现实是：**大量航空配套厂用「ERP 记账 + Excel 做检验 + 纸质追溯卡」的组合**，审计前突击补记录，既累又容易出错。

AeroMachiningOS 要解决的就是这个缝——把航空合规证据链做成软件原生能力，让中小机加厂也能用得起、跑得通。

---

## 界面预览

**Dashboard · NADCAP 合规到期预警**（槽液分析 FAILED 剩 2 天、NDT 人员证书剩 3 天，系统自动盯住特殊过程复审项）

![Dashboard 首页与 NADCAP 合规到期预警](./screenshots/01-dashboard.jpg)

**生产排程甘特图**（拖拽排期、设备故障标记、冲突检测、延期顺延）

![生产排程甘特图](./screenshots/02-gantt.jpg)

**序列号全链路追溯时间轴**（输入一个 SN，立刻反查工单创建 → 首件检验 → 外协回厂检验的完整证据链）

![序列号全链路追溯时间轴](./screenshots/03-traceability.jpg)

---

## 核心：AS9100 合规逻辑是怎么落地的

### 1. 不合格品控制（NCR / MRB 闭环）

```
检验判不合格 → 自动生成 NCR（OPEN）
            → MRB 评审选处置方式（返工 REWORK / 返修 REPAIR / 让步 USE_AS_IS / 报废 SCRAP）
            → 返工：必须关联返工工单 + 复检合格（或让步放行）才能关闭
            → 关闭：电子签名 + 审计留痕
```

**关键设计**：NCR 不是"记一下就完"，而是有状态机门控——没做 MRB 处置、没关联返工工单、复检没合格，系统**拒绝关闭**。这正是 AS9100 §8.7 不合格输出控制的要求。

### 2. 序列号全生命周期追溯（ProductUnit）

每个序列化产品一个唯一 SN，贯穿：

```
在制（IN_PROCESS）→ 完工（COMPLETED）→ 发货（SHIPPED）→ 或报废（SCRAPPED）
```

**正向追溯**：从生产订单 → 工单 → 序列号 → 发货单，一路查到发给了哪个客户。
**反向追溯**：客户退回一个 SN，立刻反查——用了哪批料（MaterialLot）、哪台设备、哪份检验记录、谁发的货。审计时输入一个序列号，时间轴页面直接出全链路。

### 3. 交付证书与文件证据链（CoC + PDF 验真）

随货交付的 7 类航空双语 PDF（CoC 符合性证书、检验报告、FAI、材料证书、已关闭 NCR、送货单、装箱单）：

- 每次下载生成**独立副本编号 + 二维码 + SHA-256 签发记录**
- 收货方访问公开验真页 `https://<域名>/verify/<副本号>`，无需登录即可核验真伪、发现文件被篡改
- 管理员可吊销副本（填原因、写审计），但**不阻止重新签发新副本**——符合受控文件管理逻辑

### 4. NADCAP 特殊过程监控

- 槽液分析（化学处理）、炉温均匀性（TUS）、NDT 人员资格证书
- 到期自动预警上 Dashboard（30 天内到期的槽液 / 证书 / 校准）
- 不用人工记日历，系统替你盯着 NADCAP 复审的关键项

### 5. 质量门禁（Quality Gate）

报工数量、关键特性检验、必需检验工序——这些不是可选提醒，而是**完工放行的硬门禁**：

- 累计报工数量（合格 + 不良）没达到计划数量 → 拒绝完工
- 必需检验工序没有合格 / 让步放行记录 → 拒绝完工
- 关键特性未全部检验合格 → 拒绝完工

同一套门禁逻辑被报工自动完工、检验审批、发货放行共用，**避免各入口判定口径不一致**。

### 6. 合规底座：审计日志 + 电子签名 + RBAC

- **全链路审计**：谁、什么时候、把哪条数据从什么改成什么，全部留痕
- **电子签名**：关键动作（关闭 NCR、放行发货）需输入密码二次签名，满足 AS9100 对"可追溯责任"的要求
- **RBAC 权限**：admin / quality / planner / purchaser / viewer 多角色，不同角色看到不同菜单和按钮

---

## ✨ 功能全景

| 领域 | 核心能力 | 对应合规 |
|------|---------|---------|
| **销售链** | RFQ → Quote → SalesOrder → Shipment；多币种 | 订单可追溯 |
| **生产链** | 工单拆解、工艺路线、报工、完工、**排程甘特图**（拖拽 / 冲突检测 / 延期顺延 / 设备故障） | 在制可控 |
| **质量管理** | IQC / 过程检验 / 完工检验；SPC（X̄/R 图、Cp/Cpk）；**NCR/MRB 闭环**；CoC 自动生成 | §8.7 不合格控制 |
| **首件检验** | AS9102 FAI 报告（Form 1/2/3 数据模型） | §8.5.1 首件检验 |
| **追溯** | 批次 + 序列号双向追溯时间轴 | §8.5.2 标识与可追溯性 |
| **交付物** | 7 类航空双语 PDF + 副本二维码 + SHA-256 验真 + 受控盖章 | 交付证据链 |
| **NADCAP** | 槽液分析 / TUS / NDT 人员资格到期预警 | 特殊过程认可 |
| **量具校准** | 校准周期自动提醒、逾期统计 | 测量资源控制 |
| **采购** | 按金额分级审批（<5k 免审 / 5k-50k 主管 / ≥50k 总经理） | 内控合规 |
| **供应商** | ASL 准入、NADCAP 状态、SCAR 8D 闭环 | §8.4 外部提供控制 |
| **合规底座** | 审计日志 / 电子签名 / JWT+RBAC / 数据保留策略 | 体系通用要求 |

---

## 🏗️ 系统架构

```mermaid
graph LR
    subgraph Frontend
        A1[Vue 3 + Element Plus]
    end
    subgraph Backend
        B1[NestJS · JWT · RBAC · 限流]
        B2[34 REST Controllers · Swagger]
        B3[Common 审计 · 签名 · 质量门禁 · 编号]
        B4[Prisma ORM · 67 Models]
    end
    subgraph Data
        C[(PostgreSQL)]
    end
    subgraph Infra
        D[(Redis 限流)] -.-> B1
        E[(MinIO 附件)] -.-> B2
    end
    A1 -->|axios / 3000| B1
    B2 --> B3 --> B4 --> C
    style Frontend fill:#e3f2fd,stroke:#1976d2
    style Backend  fill:#fce4ec,stroke:#c2185b
    style Data     fill:#fff3e0,stroke:#ef6c00
```

**Docker Compose 生产部署（6 服务）**：`postgres` · `redis` · `minio` · `minio-init` · `backend` · `web(nginx)`

---

## 🚀 快速开始

> 👉 **想 5 分钟跑起来看效果？看 [QUICKSTART.md](./QUICKSTART.md)**（clone 友好、命令精确、零 Docker）。

下面是两种完整部署方式。

### 方式一：Docker Compose（推荐生产）

```bash
cp .env.production.example .env
cp backend/.env.example backend/.env
# 编辑 .env 改强密码：POSTGRES_PASSWORD / JWT_SECRET / MINIO_ROOT_PASSWORD

bash deploy/gen-secrets.sh      # 生成密钥（一次性）
docker compose up -d --build
docker compose ps                # 看健康状态
```

| 服务 | 地址 |
|------|------|
| 前端 | `http://<host>/` |
| 后端 API | `http://<host>:3000/` |
| Swagger | `http://<host>:3000/api/docs` |

### 方式二：本地开发（Windows / macOS / Linux）

前置：**Node.js ≥ 22** · **PostgreSQL 16** ·（可选）Redis / MinIO。

```powershell
cd backend
pnpm install                       # 或 npm install
Copy-Item .env.example .env        # 编辑 DATABASE_URL / JWT_SECRET
npx prisma migrate deploy
npx prisma generate
npx prisma db seed                 # 初始化管理员 + 演示数据

npm run start:dev                  # 后端 :3000

cd ../frontend
pnpm install
npm run dev                        # 前端 :5173
```

浏览器打开 `http://localhost:5173`，Swagger `http://localhost:3000/api/docs`。

### 默认账户

| 角色 | 用途 |
|------|------|
| `admin` | 全部权限（密码在 `backend/.env` 的 `ADMIN_INITIAL_PASSWORD`，生产环境自动生成随机密码并打印日志） |
| `quality` / `planner` / `purchaser` / `viewer` | RBAC 演示账号，分别看质量 / 计划 / 采购 / 只读菜单 |

> ⚠️ 生产环境务必修改默认密码、配置强 JWT_SECRET，验真页 URL 设为公网 HTTPS 地址。

---

## 🛠️ 技术栈

| 层 | 技术 |
|----|------|
| 前端 | Vue 3 · Vite · Element Plus · Pinia · TypeScript |
| 后端 | NestJS · Prisma · Passport-JWT · Class-Validator · PDFKit |
| 数据 | PostgreSQL 16 · Redis · MinIO |
| 测试 | Jest（后端 ~930 tests）· Vitest（前端 ~40 tests）· Supertest |
| 质量门禁 | CI 分支覆盖率 ≥ 80% · Docs Gate |

---

## 🗺️ 路线图

| 版本 | 主题 | 状态 |
|------|------|:----:|
| v1.2.0 | 七类交付 PDF · 公司品牌 · 公开验真 · 受控盖章 | ✅ 已发布 |
| v1.4.0 | 排程甘特图全套（拖拽/冲突/顺延/设备故障）· 采购分级审批 · 序列号追溯时间轴 | ✅ |
| v1.5.0 | **P1 图纸变更气泡对比** · **P2 移动端（手机报工/工序流转/老板看板/iOS）** · **P3 多机联网并发实测** | ⬜ 规划中 |
| v2.0 | 多租户 SaaS · 移动端 PWA · 商业 BI · 开放 API | ⬜ 远期 |

详见 [`docs/opens/ROADMAP.md`](./docs/opens/ROADMAP.md)。

---

## 🤝 贡献

欢迎 Issue / PR。这个项目特别需要**有航空质量管理（AS9100/NADCAP）实战经验的人**——代码好写，车间里的合规细节最难。

提交前请：
1. 分支覆盖率 ≥ 80%（CI 门禁强制）
2. 涉及用户可见行为，同步更新 `docs/CHANGELOG.md`（CI Docs Gate）
3. 数据库变更前先备份，迁移后逐表核对行数

---

## 💼 商业版与支持

本仓库是 **AeroMachiningOS 的开源核心**（MIT），已能跑通完整的航空合规业务闭环。

如果你的车间还需要以下**生产级能力**，我们提供商业版与实施服务：

| 能力 | 说明 |
|------|------|
| 📱 **移动端 PWA** | 手机报工、工序间转序、点检录入、老板实时看板（含 iOS 接入） |
| 📐 **图纸变更气泡对比** | 新旧图纸变化点标注、关键特性/尺寸在图纸上标识 |
| 🏭 **多机联网 / 多车间部署** | 并发压测、高可用、与 ERP（金蝶/用友）对接 |
| 🛠️ **实施与定制** | 部署上线、人员培训、按你的工艺路线定制、开发验证 |

> 开源版永久免费。商业能力用于支撑项目持续维护——你的支持会直接反哺开源核心的迭代。

需求或合作：请提 Issue 或联系维护者。

---

## 📄 许可证

[MIT](./LICENSE) © AeroMachiningOS Contributors

> 这个项目诞生的初衷，是让那些靠纸质追溯卡应付客户审厂的航空配套厂，也能拥有一套"审计时拿得出证据"的系统。如果你也在这个行业，欢迎一起来把它做扎实。
