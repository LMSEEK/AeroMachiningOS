# 备份恢复指南

> 核心脚本：`deploy/backup.sh`、`deploy/restore.sh`
> 目标：PostgreSQL 全量 + MinIO 对象 + Redis 快照

---

## 🗃️ 备份策略

### PostgreSQL 自动备份（主）

**脚本**：`deploy/backup.sh`

```bash
#!/bin/bash
# 备份 PostgreSQL 到 /opt/backups/pg-YYYYMMDD.sql.gz
# 保留 14 天

BACKUP_DIR=/opt/backups
mkdir -p $BACKUP_DIR

FILENAME=pg-$(date +%Y%m%d-%H%M%S).sql.gz
docker compose exec -T postgres pg_dump -U aeromachining aeromachining | gzip > $BACKUP_DIR/$FILENAME

# 保留最近 14 天
find $BACKUP_DIR -name "pg-*.sql.gz" -mtime +14 -delete

echo "✅ 备份完成：$FILENAME ($(du -h $BACKUP_DIR/$FILENAME | cut -f1))"
```

**crontab 配置（每日 02:00 自动执行）**：

```cron
# 每日凌晨 02:00 备份 PostgreSQL
0 2 * * * cd /opt/AeroMachiningOS && bash deploy/backup.sh >> /var/log/aeromachining-backup.log 2>&1
```

### MinIO 数据同步

使用 `mc mirror` 将 MinIO bucket 定期同步到外部 S3 或本地冷存储：

```bash
# 安装 mc（MinIO Client）
curl https://dl.min.io/client/mc/release/linux-amd64/mc -o /usr/local/bin/mc
chmod +x /usr/local/bin/mc

# 配置别名
mc alias set local http://localhost:9000 $MINIO_ROOT_USER $MINIO_ROOT_PASSWORD
mc alias set backup s3.amazonaws.com ACCESS_KEY SECRET_KEY

# 定期同步（crontab 每周日 03:00）
0 3 * * 0 mc mirror --overwrite local/engineering-documents backup/aeromachining-backup/engineering-documents
0 4 * * 0 mc mirror --overwrite local/shipment-documents backup/aeromachining-backup/shipment-documents
```

### Redis 快照

Redis RDB/AOF 与 PostgreSQL 一起定期快照：

```bash
# 强制 RDB 快照
docker compose exec redis redis-cli BGSAVE
# 文件位置：redis 容器 /data/dump.rdb → redisdata 命名卷
# 复制出来：
docker run --rm -v aeromachiningos_redisdata:/data -v /opt/backups:/backup alpine tar czf /backup/redis-$(date +%Y%m%d).tar.gz -C /data .
```

### 手动备份命令示例

```bash
# PostgreSQL 单表备份
docker compose exec -T postgres pg_dump -U aeromachining -t WorkOrder aeromachining > workorders.sql

# PostgreSQL 压缩备份（与 backup.sh 等价）
docker compose exec -T postgres pg_dump -U aeromachining aeromachining | gzip > pg-manual-$(date +%Y%m%d).sql.gz

# MinIO bucket 完整镜像
mc mirror --overwrite local/aeromachining-docs /opt/minio-backup/

# 查看最近备份
ls -lah /opt/backups/
```

---

## ♻️ 恢复流程

### PostgreSQL 恢复

**脚本**：`deploy/restore.sh <backup_file>`

```bash
#!/bin/bash
BACKUP_FILE=$1
if [ -z "$BACKUP_FILE" ]; then
    echo "用法：bash deploy/restore.sh <backup_file.sql.gz>"
    exit 1
fi

echo "⚠️  即将从 $BACKUP_FILE 恢复，当前数据将被覆盖"
read -p "确认？(yes/no) " confirm
[ "$confirm" != "yes" ] && exit 0

# 1. 停止 backend（防止写入）
docker compose stop backend

# 2. 恢复数据
gunzip -c $BACKUP_FILE | docker compose exec -T postgres psql -U aeromachining aeromachining

# 3. 启动 backend
docker compose start backend

echo "✅ 恢复完成"
```

**手动恢复示例**：

```bash
# 从压缩文件恢复
gunzip -c /opt/backups/pg-20261210-020001.sql.gz | docker compose exec -T postgres psql -U aeromachining aeromachining

# 从 SQL 文件恢复
cat /opt/backups/pg-20261210-020001.sql | docker compose exec -T postgres psql -U aeromachining aeromachining
```

### MinIO 恢复

```bash
# 从外部 S3 镜像回拉
mc mirror --overwrite backup/aeromachining-backup/engineering-documents local/engineering-documents
```

### Redis 恢复

```bash
# 停止 redis → 复制 dump.rdb → 启动
docker compose stop redis
docker run --rm -v aeromachiningos_redisdata:/data -v /opt/backups:/backup alpine sh -c "cd /data && tar xzf /backup/redis-20261210.tar.gz"
docker compose start redis
```

---

## 🚨 数据丢失场景恢复顺序

| 场景 | 恢复优先级 | 操作 |
|------|-----------|------|
| PostgreSQL 误删 | ① | 执行 `restore.sh` 恢复最近 pg_dump |
| MinIO 文件丢失 | ② | `mc mirror` 从备份回拉 |
| Redis 内存数据 | ③ | 重启后 RDB 自动加载；若无 RDB 则可接受（缓存可重建） |
| 全服务器故障 | ①→②→③ | 在新服务器重新 `docker compose up`，然后依次恢复 PostgreSQL → MinIO → Redis |
| 误 `docker compose down -v` | 紧急 | 立即联系存储层恢复（named volume 物理文件通常仍可 rescue） |

## 恢复演练计划

- **月度演练**：每月第一个周末，在隔离环境用最新备份执行完整恢复流程
- **演练记录**：记录恢复耗时、数据完整性校验结果（抽查批次追溯是否完整）
