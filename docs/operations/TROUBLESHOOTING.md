# 故障排查手册

---

## 通用排查命令

```bash
# 1. 查看全部服务状态（是否 healthy）
docker compose ps

# 2. 查看某服务实时日志
docker compose logs -f --tail=200 backend
docker compose logs -f postgres

# 3. 进入容器交互 shell
docker compose exec backend sh
docker compose exec postgres psql -U aeromachining

# 4. PostgreSQL 实时查询
docker compose exec -T postgres psql -U aeromachining -c "SELECT * FROM pg_stat_activity;"
docker compose exec -T postgres psql -U aeromachining -c "SELECT count(*) FROM AuditLog WHERE action='failedLogin';"

# 5. 健康检查
curl -k https://localhost/health
curl https://localhost:3000/health

# 6. 重启单个服务
docker compose restart backend
```

---

## 数据库连接失败

**现象**：backend 日志报 `PrismaClientUnknownRequestError` 或 `ECONNREFUSED` / `getaddrinfo` 错误

**排查步骤**：

1. 检查 postgres 容器状态：`docker compose ps postgres`（必须 healthy）
2. 检查 database_url secret 内容：`cat secrets/database_url`（确认 host=postgres、port=5432、用户/密码正确）
3. 检查网络连通性：
   ```bash
   docker compose exec backend sh -c "wget -qO- postgres:5432 || echo 'postgres 不可达'"
   ```
4. 检查防火墙：5432 端口**不对外暴露**，只在 Docker 内部网络
5. 查看 postgres 日志：`docker compose logs postgres`
6. 检查 pgdata 卷是否损坏：
   ```bash
   docker compose exec postgres pg_isready -U aeromachining
   # 若返回 reject → 检查数据卷权限 / 磁盘空间
   ```

**常见根因**：`secrets/database_url` 中的密码与 `secrets/postgres_password` 不一致（deploy/gen-secrets.sh 会自动同步，手动修改时易出错）。

---

## JWT 过期 / Token 无效

**现象**：API 返回 `401 Unauthorized`，message `"Token expired"` 或 `"invalid signature"`

**排查步骤**：

1. 检查 secrets/jwt_secret：
   ```bash
   cat secrets/jwt_secret | wc -c  # 长度 ≥ 32
   ```
2. 检查 backend 日志中的 JWT 错误详情
3. 检查 `.env` 中的 `JWT_EXPIRES_IN`（默认 `15m`）和 `JWT_REFRESH_EXPIRES_IN`（默认 `7d`）
4. 确认系统时钟同步（NTP）：Node.js `Date.now()` 与 JWT payload `exp` 对比
5. 检查 Refresh Token 是否已被撤销（Redis 黑名单）：
   ```bash
   docker compose exec redis redis-cli keys "refresh:*"
   ```

**常见根因**：Nginx / Node 容器时间不同步（NTP 漂移）。

---

## 登录限流被锁

**现象**：登录返回 `429 Too Many Requests` 或 `"Account locked until ..."`

**排查步骤**：

1. 检查限流参数（默认 60s 窗口 / 20 次）：
   ```bash
   grep LOGIN_RATE_LIMIT .env
   ```
2. 后台 AuditLog 查询失败登录次数：
   ```sql
   SELECT "userId", count(*) as failCount, MAX("createdAt") as lastFail
   FROM "AuditLog"
   WHERE action = 'failedLogin'
   AND "createdAt" > NOW() - INTERVAL '10 minutes'
   GROUP BY "userId";
   ```
3. 重置用户锁定状态（紧急解锁）：
   ```sql
   UPDATE "User" SET "lockedUntil" = NULL, "failedLoginCount" = 0 WHERE username = 'target_user';
   ```
4. 检查是否有暴力破解（短时间大量不同 userId 失败）

---

## Nginx 502 Bad Gateway

**现象**：浏览器访问 HTTPS 返回 502

**排查步骤**：

1. backend 容器是否 ready？
   ```bash
   docker compose ps backend
   # status 应为 Up (healthy)
   ```
2. backend 启动时间（start_period = 30s）：首次构建后首次启动可能需要 60s+
3. 查看 backend 启动日志：
   ```bash
   docker compose logs --tail=100 backend
   # 查找 "Nest application successfully started" 或错误
   ```
4. 手动测试 backend：
   ```bash
   curl http://localhost:3000/health
   ```
5. 查看 Nginx error log：
   ```bash
   docker compose exec web cat /var/log/nginx/error.log | tail -20
   ```

**常见根因**：backend 正在启动（首次构建 + Prisma migrate），healthcheck 还未通过。等一等或重启 backend。

---

## MinIO 文件上传失败

**现象**：Storage service 报 `S3Error` / `NoSuchBucket` / `AccessDenied`

**排查步骤**：

1. minio-init 是否已执行完成（一次性 Job）：
   ```bash
   docker compose ps minio-init
   # 应为 Exited (0)
   docker compose logs minio-init
   # 期望看到 "Successfully created bucket"
   ```
2. bucket 是否存在：
   ```bash
   docker compose exec minio mc alias set myminio http://localhost:9000 minioadmin $MINIO_ROOT_PASSWORD
   docker compose exec minio mc ls myminio/
   ```
3. backend 中 minio 凭据是否与容器一致：
   ```bash
   cat secrets/minio_root_password
   docker compose exec minio env | grep MINIO_ROOT_PASSWORD
   # 两者必须一致
   ```
4. 检查 MINIO_BUCKET 环境变量是否已配置
5. 直接测试上传：
   ```bash
   docker compose exec minio mc cp /etc/hostname myminio/test-bucket/
   ```

---

## 批次追溯查不到数据

**现象**：`GET /api/traceability/:lotNo` 返回空或链路中断

**排查步骤**：

1. 确认 MaterialLot 存在：
   ```sql
   SELECT * FROM "MaterialLot" WHERE "lotNo" = 'TARGET_LOT_NO';
   ```
2. 检查正向链路（Lot → 去向）：
   ```sql
   -- 被哪个 WorkOrder 消耗
   SELECT * FROM "WorkOrderLotConsumption" WHERE "materialLotId" = '<lot_id>';
   -- 流到哪个 InventoryTransaction
   SELECT * FROM "InventoryTransaction" WHERE "materialLotId" = '<lot_id>';
   ```
3. 检查反向链路（产品 → 来源）：
   ```sql
   -- 从 ShipmentItem 追溯
   SELECT pi.* FROM "ProductUnit" pi
   JOIN "ShipmentItem" si ON si."id" = pi."shipmentItemId"
   JOIN "WorkOrderLotConsumption" wolc ON wolc."workOrderId" = pi."workOrderId"
   WHERE pi."serialNumber" = 'TARGET_SN';
   ```
4. 确认 WorkOrder 是否有完整报工记录（`ProductionReport` 表）
5. 确认 Shipment 是否已经放行（status = 'RELEASED'）

**常见根因**：工单报工未完成，批次消耗记录未写入 `WorkOrderLotConsumption`。

---

## PostgreSQL 磁盘满

**现象**：postgres 日志报 `no space left on device`

**排查与处理**：

```bash
# 1. 检查磁盘用量
df -h

# 2. 检查 pgdata 卷内占用
docker compose exec postgres du -sh /var/lib/postgresql/data/*

# 3. 检查大表
docker compose exec -T postgres psql -U aeromachining -c "
SELECT schemaname, tablename, pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) as size
FROM pg_tables WHERE schemaname='public'
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC LIMIT 10;"

# 4. AuditLog 清理（超期数据保留策略）
# 先备份再删除
docker compose exec -T postgres psql -U aeromachining -c "
DELETE FROM \"AuditLog\" WHERE \"createdAt\" < NOW() - INTERVAL '90 days';"

# 5. VACUUM
docker compose exec -T postgres psql -U aeromachining -c "VACUUM ANALYZE;"
```
