---
name: "🔔 共享敏感文件变更预通知"
about: "准备修改 schema.prisma / package.json / .env 模板等共享敏感文件前，必须先开本 issue 打招呼"
title: "[SHARED] 准备修改 xxx —— 请对方 review 再动手"
labels: "shared-change"
assignees: ""
---

## 📝 变更预告

- **发起人**：[DEV] / [PM] / [USER]
- **计划修改文件**（列出完整路径）：
  - `backend/prisma/schema.prisma`
  - `backend/package.json`
  - `frontend/package.json`
  - `backend/.env.example`
  - （按实际删改）
- **改动性质**：
  - [ ] schema.prisma 新增/删除/改字段 → 会触发新 migration
  - [ ] package.json 新增依赖 → 会改 lockfile
  - [ ] package.json 升级版本 → 风险最大
  - [ ] .env 模板新增变量 → 需要对方同步更新本地 .env
- **预计提交时间**：YYYY-MM-DD HH:MM
- **是否需要对方同时改**：□ 是  □ 否（仅单向）

## 🔍 变更细节（让对方一眼看懂）

```diff
# schema.prisma 示例
model CompanyProfile {
  ...
+   verifyBaseUrl   String?   @db.VarChar(512)
+   stampEnabled    Boolean   @default(false)
}

# package.json 示例
+   "qrcode": "^1.5.4"
+   "@types/qrcode": "^1.5.5"
-   "bcrypt": "^5.1.1"
```

## ✅ 对方确认（评论区回复）

- [ ] DEV 组：「收到，看完 diff 再动手」 / 「有问题，讨论后再改」
- [ ] PM 组：「收到，worktree 里同步 pull 后再测试」 / 「有问题」

**⚠️ 未等到双方「收到」前，绝对不要 commit 也不要 push。**
