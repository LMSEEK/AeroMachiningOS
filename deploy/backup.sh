#!/usr/bin/env bash
# ============================================================
# AeroMachiningOS 全量备份：PostgreSQL（业务数据）+ MinIO（附件）
# 用法：./deploy/backup.sh
# 可覆盖环境变量：BACKUP_DIR / RETENTION_DAYS / POSTGRES_USER / POSTGRES_DB / MINIO_BUCKET
# ============================================================
set -euo pipefail
cd "$(dirname "$0")/.."

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
POSTGRES_USER="${POSTGRES_USER:-aeromachining}"
POSTGRES_DB="${POSTGRES_DB:-aeromachining}"
MINIO_ROOT_USER="${MINIO_ROOT_USER:-minioadmin}"
MINIO_BUCKET="${MINIO_BUCKET:-aeromachining}"

mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d_%H%M%S)"

# ---- 1. PostgreSQL（custom 格式，可用 pg_restore --clean 恢复）----
DB_FILE="$BACKUP_DIR/db_${STAMP}.dump"
echo ">> [1/2] 备份 PostgreSQL -> $DB_FILE"
docker compose exec -T postgres pg_dump -Fc \
  -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  --no-owner --no-privileges > "$DB_FILE"

# ---- 2. MinIO 附件 ----
MINIO_PASSWORD="${MINIO_ROOT_PASSWORD:-}"
if [ -z "$MINIO_PASSWORD" ] && [ -f ./secrets/minio_root_password.txt ]; then
  MINIO_PASSWORD="$(cat ./secrets/minio_root_password.txt)"
fi

if [ -n "$MINIO_PASSWORD" ]; then
  MINIO_TARGET="$BACKUP_DIR/minio_${STAMP}"
  mkdir -p "$MINIO_TARGET"
  echo ">> [2/2] 备份 MinIO 存储桶 $MINIO_BUCKET -> $MINIO_TARGET"
  docker compose run --rm \
    -v "$PWD/$MINIO_TARGET:/backup" \
    --entrypoint /bin/sh minio-init \
    -c "until mc alias set local http://minio:9000 '$MINIO_ROOT_USER' '$MINIO_PASSWORD'; do sleep 2; done; mc mirror --overwrite local/$MINIO_BUCKET /backup"
else
  echo ">> [2/2] 未找到 MinIO 密码，跳过附件备份"
fi

# ---- 清理过期备份 ----
find "$BACKUP_DIR" -type f -name 'db_*.dump' -mtime "+${RETENTION_DAYS}" -delete
find "$BACKUP_DIR" -type d -name 'minio_*' -mtime "+${RETENTION_DAYS}" -exec rm -rf {} +

echo ">> 备份完成: $DB_FILE"
