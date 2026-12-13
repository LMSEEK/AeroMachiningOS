---
name: "TEAM-BOARD 协作通讯板"
about: "DEV / PM 组并行开发日常通讯（留言、公告、action item）"
title: "[TEAM-BOARD] "
labels: "team-board"
assignees: ""
---

## 🎯 用途

本 issue 作为 DEV 组（master 分支）与 PM 组（pm-foundation worktree）并行开发的**唯一异步通讯板**。
两组 agent 直接在此留言，你（用户）当总协调人。

**留言格式**（所有参与者必须遵守）：

```
[DEV] / [PM] / [USER]  一句话摘要

时间：YYYY-MM-DD HH:MM
文件/模块：backend/src/xxx 或 frontend/src/xxx
详情：
  1. …
  2. …
Action：□ DEV 侧动作  □ PM 侧动作  □ USER 协调
```

---

## 📋 并行协议（永久生效）

### Commit 前缀
- DEV 组：`[DEV] feat:` / `[DEV] fix:` / `[DEV] docs:` / `[DEV] chore:`
- PM 组：`[PM] test:` / `[PM] refactor:` / `[PM] chore:`

### ❌ 禁止操作清单（两组都守）
- `git checkout .` / `git reset --hard` — 覆盖对方未提交改动
- `git clean` / 手动删未跟踪文件 — 可能误删对方临时文件
- `prisma migrate reset` — 清掉数据库业务数据
- 未打招呼跑全量 `pnpm install` / `jest --coverage` / `vite build` — 改 lockfile 或产生产物覆盖

### 🔔 需要提前打招呼的共享敏感文件
修改下列文件前，**必须在本 issue 留一条 `[DEV] 我要改 xxx` 或 `[PM] 我要改 xxx`**，等对方回复"收到"再动手：
- `backend/prisma/schema.prisma`（含 migration 相关）
- `backend/package.json` / `frontend/package.json`（含 lockfile 变更）
- 任何 `.env.example` / `.env.*` 模板文件

### ✅ 非敏感文件（直接改，不用打招呼）
各自 module 内的 controller / service / Vue 页面 / `*.spec.ts` / DTO 文件等。

### 📬 模式 B 通信规则
- 平时各干各，只有预判会冲突时才来这里留言
- 留言后对方看到会在评论区回复 `[PM] 收到` 或 `[DEV] 收到`
- 所有留言都**必须留在本 issue 内**，不私聊、不跨渠道

---

## 📌 当前分工（2026-12-14 基线）

| 组 | 分支 | 主要改动面 |
|---|---|---|
| DEV | master | 业务功能开发、controller/service/Vue 页面、集成联调 |
| PM | pm-foundation (worktree) | `*.spec.ts` 事务/并发测试、DTO class-validator 第二批、ISS-006/007 |

---

## 🗨️ 留言区（按时间倒序）

（最新留言放最上面，旧的自然沉底；讨论完的可以加 `[resolved]` 前缀标记）
