#!/usr/bin/env bash
# ============================================================
# AeroMachiningOS 密钥生成脚本（P0-4 密钥管理）
# 将敏感值（数据库密码 / JWT / 连接串 / MinIO / 管理员）生成到 ./secrets，
# 通过 *_FILE 方式注入容器，避免明文落入 .env 与版本库。
# 幂等：已存在的密钥文件不会覆盖，重复执行安全。
# ============================================================
set -euo pipefail
cd "$(dirname "$0")/.."

command -v openssl >/dev/null 2>&1 || {
  echo "错误：未找到 openssl，请先安装（Debian/Ubuntu: apt-get install -y openssl）" >&2
  exit 1
}

SECRETS_DIR="${SECRETS_DIR:-./secrets}"
mkdir -p "$SECRETS_DIR"

# 从 .env 读取非敏感配置（若存在），缺失时用默认值
read_env() {
  local key="$1"; local def="$2"; local val
  val="$(grep -E "^${key}=[^#]*" .env 2>/dev/null | head -1 | cut -d= -f2- | sed 's/^[[:space:]]*//; s/[[:space:]]*$//')"
  [ -n "$val" ] && echo "$val" || echo "$def"
}

POSTGRES_USER="$(read_env POSTGRES_USER aeromachining)"
POSTGRES_DB="$(read_env POSTGRES_DB aeromachining)"
MINIO_ROOT_USER="$(read_env MINIO_ROOT_USER minioadmin)"

# 生成密钥（已存在则跳过）
gen_secret() {
  local file="$1" len="$2" fmt="${3:-hex}"
  if [ -f "$file" ]; then
    echo ">> 已存在，跳过: $file"
    return 0
  fi
  if [ "$fmt" = "base64" ]; then
    openssl rand -base64 "$len" > "$file"
  else
    openssl rand -hex "$len" > "$file"
  fi
  chmod 600 "$file"
  echo ">> 已生成: $file"
}

gen_secret "$SECRETS_DIR/postgres_password.txt" 24 hex
gen_secret "$SECRETS_DIR/jwt_secret.txt" 48 base64
gen_secret "$SECRETS_DIR/minio_root_password.txt" 24 hex

# 完整数据库连接串（含密码，整串入文件，避免明文出现在 .env）
if [ ! -f "$SECRETS_DIR/database_url.txt" ]; then
  PG_PASS="$(cat "$SECRETS_DIR/postgres_password.txt")"
  printf 'postgresql://%s:%s@postgres:5432/%s?schema=public' \
    "$POSTGRES_USER" "$PG_PASS" "$POSTGRES_DB" > "$SECRETS_DIR/database_url.txt"
  chmod 600 "$SECRETS_DIR/database_url.txt"
  echo ">> 已生成: $SECRETS_DIR/database_url.txt"
else
  echo ">> 已存在，跳过: $SECRETS_DIR/database_url.txt"
fi

# 初始管理员密码（仅首次 seed 用，登录后应立即修改）
if [ ! -f "$SECRETS_DIR/admin_initial_password.txt" ]; then
  openssl rand -hex 12 > "$SECRETS_DIR/admin_initial_password.txt"
  chmod 600 "$SECRETS_DIR/admin_initial_password.txt"
  echo ">> 已生成: $SECRETS_DIR/admin_initial_password.txt"
else
  echo ">> 已存在，跳过: $SECRETS_DIR/admin_initial_password.txt"
fi

echo ""
echo ">> 密钥已生成于 $SECRETS_DIR/（均 chmod 600，已加入 .gitignore）"
echo "   管理员初始密码（首次登录 admin 用，登录后请立即修改）:"
echo "   $(cat "$SECRETS_DIR/admin_initial_password.txt")"
echo ""
echo ">> 后续步骤:"
echo "   bash deploy/init-cert.sh <内网IP>"
echo "   docker compose up -d --build"
