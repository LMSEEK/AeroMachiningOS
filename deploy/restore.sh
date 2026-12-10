#!/usr/bin/env bash
# ============================================================
# AeroMachiningOS 数据库恢复：将备份文件导入 postgres 容器
# 用法：./deploy/restore.sh <备份文件.dump>
# 注意：会清理并覆盖目标库现有数据，请先确认；
#       用 RESTORE_FORCE=yes 可跳过交互确认（供自动化使用）。
# ============================================================
set -euo pipefail
cd "$(dirname "$0")/.."

if [ $# -lt 1 ]; then
  echo "用法: $0 <备份文件.dump>" >&2
  exit 1
fi
IN="$1"

if [ ! -f "$IN" ]; then
  echo "错误：备份文件不存在: $IN" >&2
  exit 1
fi

POSTGRES_USER="${POSTGRES_USER:-aeromachining}"
POSTGRES_DB="${POSTGRES_DB:-aeromachining}"

echo ">> 即将从 $IN 恢复数据库 $POSTGRES_DB"
echo ">> 警告：将清理并覆盖现有数据！"

if [ "${RESTORE_FORCE:-}" != "yes" ]; then
  read -r -p "输入 yes 确认继续: " ANS
  if [ "$ANS" != "yes" ]; then
    echo ">> 已取消"
    exit 0
  fi
fi

docker compose exec -T postgres pg_restore \
  --clean --if-exists --no-owner --no-privileges \
  -U "$POSTGRES_USER" -d "$POSTGRES_DB" < "$IN"

echo ">> 恢复完成"
