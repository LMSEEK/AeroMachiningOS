# Sandbox vs Enterprise 详细对比

> **Sandbox**：`LMSEEK/AeroMachiningOS-Sandbox` — 开源 PoC / 评估用
> **Enterprise（主仓库）**：`LMSEEK/AeroMachiningOS` — 商业闭源 / 生产部署

---

## 全维度对比表

| 维度 | Sandbox | Enterprise |
|------|---------|------------|
| GitHub URL | `LMSEEK/AeroMachiningOS-Sandbox` | `LMSEEK/AeroMachiningOS` |
| 可见性 | **Public** | **Private** |
| Prisma 模型 | **9**（基础 User/Role/Material/WorkCenter/AuditLog 等） | **67**（完整业务域） |
| backend 模块 | **7**（auth / users / work-centers / materials / common / prisma / config） | **24**（完整业务） |
| frontend views | **4**（Login / Dashboard / WorkCenters / Materials） | **18**（完整业务） |
| Docker 服务 | **3**（postgres + backend + web） | **6**（postgres + redis + minio + minio-init + backend + web） |
| HTTPS | ❌ HTTP（80） + /api 反代 | ✅ HTTPS（443）+ 自签证书 |
| secrets 管理 | ❌ 无（全部走 .env） | ✅ secrets/ 文件注入 |
| 数据库迁移 | `prisma db push`（entrypoint 内） | `prisma migrate deploy` |
| Redis 缓存 | ❌ | ✅（限流 + 会话 + 热点缓存） |
| MinIO 对象存储 | ❌ | ✅（文件上传 / 下载） |
| CI 流水线 | 基础 lint + build | **覆盖率门禁 ≥ 80%** |
| 许可证 | **MIT（开源）** | **商业闭源** |
| 目标用户 | 评估 / PoC / 开发脚手架 | 生产部署 |
| 代码提交历史 | 独立 git history | 独立 git history |
| 版本号 | v1.1.0-Sandbox | v1.0.0（独立演进） |

---

## Sandbox 裁剪策略说明

### 1. `schema.prisma` 精简

Enterprise 的 67 个模型裁剪到 Sandbox 的 9 个，**保留**：

- `User`（含 Role/Permission/UserRole/RolePermission 精简）
- `Material`（仅基础字段）
- `WorkCenter`（仅基础字段）
- `AuditLog`（基础审计）
- 其余全部**移除**：Customer / Supplier / Product / RFQ / Quote / SalesOrder / ProductionOrder / WorkOrder / Quality / Shipment / Inventory / Finance 等。

### 2. `seed.ts` 精简

Enterprise seed 生成的完整演示数据，Sandbox 仅生成：

- 1 个 admin 管理员用户
- 2 个 WorkCenter
- 3 个 Material

### 3. `docker-compose.yml` 精简

Enterprise 的 6 服务 → Sandbox 的 3 服务：

- 移除：redis、minio、minio-init
- 端口直接暴露：backend 3000、web 80（开发方便）
- 移除：secrets 挂载、depends_on condition: service_healthy

### 4. `nginx.conf` 精简

Enterprise 的 HTTPS 强制跳转 + 证书路径 → Sandbox 仅保留 HTTP + `/api/` 反代规则。

### 5. `docker-entrypoint.sh` 精简

```bash
# Enterprise
npx prisma migrate deploy
npm run start:prod

# Sandbox
npx prisma db push    # 注意：db push 而非 migrate deploy
npm run start:prod
```

---

## 发布与同步策略

- Sandbox 与 Enterprise **独立演进**，无自动同步
- Sandbox 功能增量由 Enterprise 团队手工挑选裁剪后合入
- Enterprise 新功能不会自动出现在 Sandbox
- 购买 Enterprise 许可的客户可获得完整私有仓库访问 + 技术支持
