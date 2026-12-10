#!/bin/sh
set -e

# 将 *_FILE 形式的密钥注入为对应环境变量（供 prisma migrate / seed / 应用使用）
for var in $(env | sed -n 's/^\([A-Za-z_][A-Za-z0-9_]*_FILE\)=.*/\1/p'); do
  target="${var%_FILE}"
  file="$(printenv "$var" 2>/dev/null || true)"
  if [ -n "$file" ] && [ -f "$file" ]; then
    export "$target"="$(cat "$file")"
  fi
done

echo ">> 应用数据库迁移..."
npx prisma migrate deploy

# 可选：首次启动时初始化管理员（仅当 SEED_ON_START=true 时执行）
if [ "$SEED_ON_START" = "true" ]; then
  echo ">> 执行数据库 seed（初始化管理员/角色/权限）..."
  npx ts-node prisma/seed.ts || echo ">> seed 结束（可能已存在管理员）"
fi

echo ">> 启动 AeroMachiningOS 后端..."
exec node dist/main
