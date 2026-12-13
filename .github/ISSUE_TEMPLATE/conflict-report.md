---
name: "⚠️ 并行冲突报告"
about: "git merge / rebase 冲突、运行时互相污染、lockfile 意外变更等紧急情况"
title: "[CONFLICT] 发生冲突 —— xxx 情况"
labels: "conflict"
assignees: ""
---

## 🔥 冲突概要

- **报告人**：[DEV] / [PM] / [USER]
- **冲突类型**：
  - [ ] git merge 冲突（列出冲突文件）
  - [ ] git rebase 冲突
  - [ ] lockfile 意外变更（谁跑了 install 没打招呼）
  - [ ] 测试数据互相污染（双方共用数据库）
  - [ ] 生成物覆盖（dist/coverage 被对方清空）
  - [ ] 其他
- **发生时间**：YYYY-MM-DD HH:MM
- **紧急程度**：🔴 阻塞  /  🟡 可暂存  /  🟢 轻微

## 📂 受影响文件

```
backend/src/xxx/xxx.controller.ts   ← 冲突位置
frontend/package.json               ← lockfile 被改
```

## 🔎 根因分析

（为什么会撞？是忘了打招呼？还是预判失误？）

## 🛠️ 提议的修复方案

1. …
2. …

## 📢 对方确认（评论区）

- [ ] 收到，我这边可以配合
- [ ] 有不同看法，讨论
- [ ] 按这个来，我马上去处理
