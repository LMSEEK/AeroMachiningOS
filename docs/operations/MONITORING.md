# 监控方案

---

## 健康检查端点

系统提供统一健康检查接口：

```
GET /health
```

**响应**：

```json
{ "status": "ok" }
```

docker-compose 中每个服务都配置了 `healthcheck`：

| 服务 | healthcheck 命令 | interval | timeout | retries | start_period |
|------|-----------------|----------|---------|---------|--------------|
| postgres | `pg_isready -U aeromachining` | 10s | 5s | 5 | 10s |
| redis | `redis-cli ping` | 10s | 5s | 5 | 5s |
| minio | `curl -f http://localhost:9000/minio/health/live` | 30s | 10s | 3 | 30s |
| backend | `curl -f http://localhost:3000/health` | 15s | 5s | 5 | 30s |
| web | `curl -fk https://localhost/` | 30s | 5s | 3 | 15s |

检查状态：

```bash
docker compose ps
docker inspect --format='{{json .State.Health}}' aeromachiningos-backend-1 | jq
```

## 关键技术指标（建议接入 Prometheus + Grafana）

> 技术债 TD-007：当前无 Prometheus endpoint，需在 v1.2.0 引入 `@nestjs/prometheus`。

### PostgreSQL

| 指标 | 查询 / 命令 | 告警阈值建议 |
|------|------------|-------------|
| 活跃连接数 | `SELECT count(*) FROM pg_stat_activity;` | > 80% max_connections |
| 死锁数 | `SELECT count(*) FROM pg_stat_database;`（deadlocks 字段） | > 0（立即告警） |
| WAL 增长率 | `pg_current_wal_lsn()` 增量 | 单日 > 10G 需检查 |
| 表膨胀率 | `pgstattuple` 扩展查询 | > 20% |
| 慢查询 | `pg_stat_statements` | > 5s 频率超 1 次/分钟 |
| 复制延迟（如有只读副本） | `pg_last_wal_replay_lsn()` | > 60s |

### Redis

| 指标 | 查询 / 命令 | 告警阈值建议 |
|------|------------|-------------|
| 内存占用 | `INFO memory` → `used_memory_human` | > 80% maxmemory |
| Key 总数 | `INFO keyspace` → `db0.keys` | 持续增长 + 无清理策略 |
| 命中率 | `INFO stats` → `keyspace_hits / (hits + misses)` | < 90% |
| 连接数 | `INFO clients` → `connected_clients` | > 500 |

### Backend（NestJS）

| 指标 | 采集方式 | 告警阈值建议 |
|------|----------|-------------|
| JWT 过期数 | AuthModule log | 每分钟 > 100 次（可能有 Clock 漂移） |
| 登录限流触发次数 | AuthModule log（rateLimitExceeded） | 每分钟 > 50 次（可能有暴力破解） |
| Prisma 查询延迟 | Prisma Middleware | P95 > 500ms |
| AuditLog 写入量 | AuditLog 表 `createdAt` 计数 | 每分钟 > 1000（检查是否有异常操作） |
| API 响应时间 | NestJS Interceptor | P99 > 2s |
| NestJS 进程内存 | Node.js `process.memoryUsage()` | RSS > 1GB |

### MinIO

| 指标 | 采集方式 | 告警阈值建议 |
|------|----------|-------------|
| 存储总量 | `mc du local` | > 80% 磁盘容量 |
| Bucket 对象数 | `mc find local/<bucket> | wc -l` | 单 bucket > 100 万 |
| 上传失败率 | MinIO server log | > 1% |

## 业务级关键指标

| 指标 | 查询方式 | 告警阈值建议 |
|------|----------|-------------|
| WorkOrder 状态分布 | `SELECT status, count(*) FROM WorkOrder GROUP BY status;` | `OVERDUE` 工单 > 10 个 |
| SalesOrder 超期数 | `SELECT count(*) FROM SalesOrder WHERE deliveryDate < NOW() AND status != 'DELIVERED';` | > 5 个 |
| InspectionRecord 不合格率 | `SELECT result, count(*) FROM InspectionRecord GROUP BY result;` | FAIL 率 > 5%（SPC 预警） |
| MaterialLot 过期预警 | `SELECT count(*) FROM MaterialLot WHERE expiryDate < NOW() + INTERVAL 30 DAY;` | > 20 批次 |
| SupplierApproval 即将失效 | `SELECT count(*) FROM SupplierApproval WHERE expireDate < NOW() + INTERVAL 60 DAY;` | > 5 个 |
| Gauge 校准到期 | `SELECT count(*) FROM CalibrationRecord WHERE nextCalibrationDate < NOW() + INTERVAL 15 DAY;` | > 10 个 |
| Shipment 待放行 | `SELECT count(*) FROM Shipment WHERE status = 'PENDING';` | > 30 单 |

## 告警阈值建议汇总表

| 类别 | 指标 | 阈值 | 级别 |
|------|------|------|------|
| 系统 | 服务 unhealthy | 任何 1 个服务 | 🔴 Critical |
| 系统 | 磁盘剩余 | < 10% | 🔴 Critical |
| 安全 | 登录限流触发 | 每分钟 > 50 次 | 🔴 Critical |
| 安全 | 死锁 | 出现即告警 | 🔴 Critical |
| 性能 | Prisma P95 延迟 | > 500ms | 🟡 Warning |
| 性能 | API P99 延迟 | > 2s | 🟡 Warning |
| 业务 | WorkOrder OVERDUE | > 10 个 | 🟡 Warning |
| 业务 | 量具校准到期 | > 10 个 / 15 天内 | 🟡 Warning |
| 业务 | SPC 不合格率 | > 5% | 🟡 Warning |
| 业务 | 批次 30 天内过期 | > 20 批次 | 🟢 Info |
