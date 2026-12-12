# AeroMachiningOS 分支覆盖率冲刺总结

> **任务类型**：后端 services + utils 单元测试分支覆盖率冲线
> **目标**：`branches ≥ 80%`（Jest `coverageThreshold` 硬门禁）
> **时间**：2026-12-11
> **范围**：仅 `**/*.service.ts` + `**/*.util.ts`，不含 controller / module / guard / main 等接线层
> **工作目录**：`backend/`

---

## 一、最终战果

| 维度 | 起始值 | 最终值 | 增量 | 目标 | 状态 |
|------|--------|--------|------|------|------|
| **分支覆盖率** | 72.72% | **80.14%** | **+7.42 pp** | ≥ 80% | ✅ 达标 |
| **语句覆盖率** | — | 88.56% | — | ≥ 80% | ✅ |
| **函数覆盖率** | — | 87.33% | — | ≥ 80% | ✅ |
| **行覆盖率** | — | 89.19% | — | ≥ 80% | ✅ |
| **覆盖分支数** | — | **2095 / 2614** | — | ≥ 2092 | ✅ 超线 3 个 |
| 后端 Jest 用例 | ~707 | **799 绿** | +92 | — | ✅ |
| 后端 Jest 套件 | — | **40 全过** | — | — | ✅ |
| 前端 Vitest 用例 | — | **27 绿 / 8 文件** | — | — | ✅ |

```
Test Suites: 40 passed, 40 total
Tests:       799 passed, 799 total
Snapshots:   0 total
Time:        32.086 s
Ran all test suites.
```

---

## 二、Jest 门禁已建立

`backend/package.json` 的 `jest.coverageThreshold.global.branches` 已从 **70 → 80**，CI 流水线会在低于 80% 时直接红。

```json
"coverageThreshold": {
  "global": {
    "statements": 80,
    "branches": 80,
    "functions": 80,
    "lines": 80
  }
}
```

---

## 三、改动清单

21 个文件，**+1,495 行**，全部是测试补齐 + 一行阈值修改：

| # | 文件 | 改动 | 覆盖的缺失分支 |
|---|------|------|---------------|
| 1 | `backend/package.json` | 2 行 | branches threshold 70 → 80 |
| 2 | `auth/auth.service.spec.ts` | +88 | refresh / getProfile / verifyToken / login lockedUntil |
| 3 | `auth/login-rate-limit.service.spec.ts` | +32 | parsePositiveInt fallback / ttl ≤ 0 / onModuleDestroy |
| 4 | `common/services/alert-notification.service.spec.ts` | +14 | detail 对象分支 |
| 5 | `common/services/audit-evidence.service.spec.ts` | +191 | HTML 渲染 + collect 分支 |
| 6 | `common/services/audit.service.spec.ts` | +72 | getLogs 回调事务路径 |
| 7 | `common/services/numbering.service.spec.ts` | +55 | LotNo / TransactionNo |
| 8 | `common/services/quality-gate.service.spec.ts` | +236 | 30% → 100% |
| 9 | `common/services/retention.service.spec.ts` | +75 | fallback + REQUALIFICATION |
| 10 | `common/services/supplier-approval.service.spec.ts` | +216 | 22% → 80% |
| 11 | `dashboard/dashboard.service.spec.ts` | +12 | 不传 limit |
| 12 | `employees/employees.service.spec.ts` | +7 | 不传过滤参数 |
| 13 | `engineering/ecn.service.spec.ts` | +22 | findAll |
| 14 | `mrp/mrp.service.spec.ts` | +38 | explodePreview |
| 15 | `procurement/procurement.service.spec.ts` | +114 | create / receive 边界 |
| 16 | `quality/coc.service.spec.ts` | +144 | closeSuspiciousReport |
| 17 | `quality/spc.service.spec.ts` | +61 | parseReadings fallback |
| 18 | `rfq/rfq.service.spec.ts` | +24 | requiredDate Date 转换 |
| 19 | `sales-order/sales-order.service.spec.ts` | +55 | requiredDate + productId fallback |
| 20 | `storage/storage.service.spec.ts` | +21 | upload originalName='' / contentType='' → **storage 达 100%** |
| 21 | `work-centers/work-centers.service.spec.ts` | +20 | dailyCapacityHours ≤ 0 + workCenter=null |

---

## 四、从 72.72% 到 80.14% 的冲刺轨迹

| 批次 | 区间 | 分支覆盖率 | 主要补齐 |
|------|------|-----------|---------|
| 起始 | — | **72.72%** | — |
| 1 | 首轮质量门 | 72.72 → 74.94 | quality-gate 30→100%、audit 52→100%、supplier-approval 22→80% |
| 2 | 边界与编号 | 74.94 → 75.32 | retention fallback、numbering 50→100% |
| 3 | 审计证据 | 75.32 → 77.46 | audit-evidence 18.91→69.36%（+56 分支） |
| 4 | 质量与变更 | 77.46 → 78.04 | coc.closeSuspiciousReport、ecn.findAll |
| 5 | 生产计划 | 78.04 → 78.61 | procurement 收货验证、mrp explodeBom、spc parseReadings |
| 6 | 通知与认证 | 78.61 → 79.72 | alert-notification、dashboard、auth 多条路径、login-rate-limit |
| **最终** | **storage + work-centers** | **79.72 → 80.14** | storage upload 空值分支（4 个）、work-centers update 边界（4 个） |

---

## 五、关键技术沉淀（避坑清单）

| # | 问题 | 解决方案 |
|---|------|---------|
| 1 | **Jest 缓存致覆盖率数字不变** | 每次全量跑前：`Remove-Item -Recurse -Force coverage, node_modules/.cache` |
| 2 | **audit.getLogs 回调式 `$transaction`** | 源码是数组形式 `this.prisma.$transaction([findMany, count])`，mock 须返回 `[[items], total]` |
| 3 | **login-rate-limit 的 mockRedis 只读** | `jest.mock` 里的 `const` 不可重赋值，用 `jest.spyOn(mockRedis, 'ttl').mockResolvedValue(x)` |
| 4 | **storage 空字符串分支** | `originalName` 传 `''` 才能触发 `|| ''` 的 false 分支；同理 `contentType=''` 触发默认值 |
| 5 | **work-centers getCapacityLoad 未指定中心** | `workCenter: null` 而非空字符串，触发 `(workCenter \|\| '').trim() \|\| '未指定'` 的右分支 |
| 6 | **COC 收货 SOURCE_TYPES 常量** | 必须是 `'ORIGINAL_MANUFACTURER'` / `'AUTHORIZED_DISTRIBUTOR'` 等，不是 `'OEM'` |
| 7 | **audit-evidence collect 分支依赖** | 仅当 reworkIds / reinspectionIds 都为 null 时跳过 workOrder.findMany，但 inspectionRecord.findMany 独立 |
| 8 | **Prisma Decimal mock** | `{ toNumber: () => n }`，**不是直接传数字** |
| 9 | **单文件跑 threshold 会红** | 必须全量 `pnpm test:cov` 才过 global threshold |

---

## 六、工作区状态

```
Git: 工作树干净的 4 个本地提交（无远程推送）
      d0a3910 test: shipment.service 覆盖补齐
      4de579d feat: 提交应用本体源码与部署配置
      1bcad3e test: 补齐 storage 上传/下载/初始化用例并新增销售订单视图测试
      7fd0116 test: 补齐核心逻辑单元测试并建立覆盖率与 CI 门禁

本轮未提交的改动: 21 files, +1495 / -4
```

---

## 七、遗留短板（非阻塞，可继续打磨）

当前全量 80.14% 已过门禁，以下文件仍有覆盖缺口但不影响 CI：

| 文件 | 分支覆盖率 | 缺口 |
|------|-----------|------|
| traceability.service.ts | 76% | 11 |
| inventory.service.ts | ~81% | 10 |
| gauges.service.ts | ~81% | 9 |
| supplier-approval | ~80% | 9 |
| quote.service.ts | ~93% | 7 |
| coc.service.ts | ~89% | 6 |
| equipment.service.ts | ~88% | 5 |

---

## 八、最终验证命令（Windows）

```powershell
# 环境
$env:PATH = 'C:\Users\limar\.local\nodejs;' + $env:PATH

# 全量带缓存清理的覆盖率跑（会在 threshold<80 时直接 fail）
cd c:\Users\limar\Documents\Trae_Workspaces\AeroMachiningOS\backend
Remove-Item -Recurse -Force coverage -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force node_modules/.cache -ErrorAction SilentlyContinue
pnpm test:cov

# 查看未覆盖分支明细
node -e "const fs=require('fs');const c=fs.readFileSync('./coverage/lcov.info','utf8');const recs=c.split('end_of_record');for(const r of recs){const name=r.split('\n').find(l=>l.startsWith('SF:')).split('/').pop();const bad=r.split('\n').filter(l=>l.startsWith('BRDA:')&&l.split(',')[3]==='0');if(bad.length)console.log(name,'uncovered lines:',bad.map(l=>l.split(':')[1].split(',')[0]).join(','))}"
```

---

**报告生成时间**：2026-12-11  
**冲刺结论**：任务完成，建议 `git add -A && git commit -m "test: 分支覆盖率冲线至 80.14%，建立 80% 硬门禁"` 后 push 远程。
