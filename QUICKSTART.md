# 🚀 5 分钟快速体验（Quick Start）

目标：clone 下来、跑起来、看到完整的航空合规界面。不需要 Docker、不需要 Redis/MinIO。

---

## 前置要求

| 依赖 | 版本 | 说明 |
|------|------|------|
| Node.js | ≥ 22 | 自带 npm |
| PostgreSQL | 16 | 本机或 Docker 起一个均可 |
| 数据库 | `aeromachining` | 见下面建库命令 |

> Redis / MinIO 是可选的。没装也能跑——后端对它们做了 fail-open 降级（日志会提示"未配置，已禁用"，不影响核心流程）。

---

## 第 1 步：建库 + 配置（1 分钟）

```bash
# 用 psql 建一个空数据库（PostgreSQL 装好后自带）
psql -U postgres -c "CREATE DATABASE aeromachining;"
```

```bash
cd backend
cp .env.example .env        # Windows: Copy-Item .env.example .env
```

编辑 `backend/.env`，把这几项改成你本机的真实值：

```env
DATABASE_URL="postgresql://postgres:你的密码@localhost:5432/aeromachining?schema=public"
JWT_SECRET="一段至少32位的随机字符串"
ADMIN_INITIAL_PASSWORD="admin123"      # ← 设成固定密码，登录不用翻日志
```

> 💡 `ADMIN_INITIAL_PASSWORD` 必须设。不设的话 seed 会随机生成一个密码并打印到控制台，登录前要翻日志找。

---

## 第 2 步：装依赖 + 初始化数据库（2 分钟）

```bash
cd backend
npm install
npx prisma migrate deploy      # 建表（67 张模型）
npx prisma generate            # 生成 Prisma Client
npx prisma db seed            # 灌入 admin 账号 + 演示数据
```

---

## 第 3 步：起两个服务（各开一个终端）

**终端 A —— 后端（:3000）**
```bash
cd backend
npm run start:dev
```

**终端 B —— 前端（:5173）**
```bash
cd frontend
npm install
npm run dev
```

---

## 第 4 步：登录看效果

浏览器打开 **http://localhost:5173**

```
账号: admin
密码: admin123      # （就是你在 .env 里设的 ADMIN_INITIAL_PASSWORD）
```

---

## 🎯 登录后按这个顺序看，最能体现航空合规特点

| 页面 | 菜单路径 | 看什么 |
|------|---------|--------|
| **Dashboard** | 首页 | NADCAP 合规到期预警表——槽液分析 FAILED、NDT 人员证书到期，系统自动盯住特殊过程复审项 |
| **生产排程甘特图** | 生产 → 排程甘特图 | 拖拽排期、设备行 hover 出 ⋯ 可"标记故障/修复复产"、冲突检测 |
| **序列号追溯时间轴** | 系统管理 → 序列号时间轴 | 输入一个 SN（seed 里有 `SN-PROD-AERO-001-...`），立刻反查工单创建→首件检验→外协回厂检验的全链路 |
| **Swagger API 文档** | http://localhost:3000/api/docs | 34 个 REST Controller 的全部接口 |

---

## 常见问题

**Q: 后端起不来，报 Redis 连接错误？**
A: 正常。没装 Redis 会降级放行，不影响登录和核心流程。想消除提示可本地起一个 Redis。

**Q: 登录后是空数据？**
A: 检查 `npx prisma db seed` 是否成功执行（终端有没有打印"已创建 admin"）。

**Q: 端口被占用？**
A: 后端改 `backend/.env` 的 `PORT=3000`；前端 `vite.config.ts` 里没有硬编码端口，默认 5173。

---

跑起来后如果想深入看某个模块的合规逻辑，回到 [README.md](./README.md) 的「核心：AS9100 合规逻辑是怎么落地的」章节。
