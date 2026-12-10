#!/usr/bin/env bash
# ============================================================
# AeroMachiningOS 内网 HTTPS 证书生成脚本（内部 CA + 服务端证书）
#
# 为什么用内部 CA 而不是单张自签名证书：
#   单张自签名证书在每台客户端都会告警，且无法“一劳永逸”地信任；
#   内部 CA 方案下，客户端只需把 ca.crt 导入一次“受信任的根证书
#   颁发机构”，之后所有由该 CA 签发的服务端证书都不会再告警。
#
# 用法：
#   ./deploy/init-cert.sh 192.168.1.100            # 内网 IP 访问
#   ./deploy/init-cert.sh 192.168.1.100 mes01      # IP + 主机名
#   或通过环境变量：SAN_IP="192.168.1.100" SAN_DNS="mes01" ./deploy/init-cert.sh
#
# 产物（输出到 ./certs，已加入 .gitignore，勿提交）：
#   ca.crt        内部根证书 —— 分发给客户端导入“受信任的根证书颁发机构”
#   ca.key        根证书私钥（务必保密，切勿分发）
#   server.crt    服务端证书（nginx 使用）
#   server.key    服务端私钥
#   fullchain.crt 服务端证书 + CA 链（nginx ssl_certificate 指向它）
# ============================================================
set -euo pipefail
cd "$(dirname "$0")/.."

command -v openssl >/dev/null 2>&1 || {
  echo "错误：未找到 openssl，请先安装（Debian/Ubuntu: apt-get install -y openssl）" >&2
  exit 1
}

CERT_DIR="${CERT_DIR:-./certs}"
CA_CN="${CA_CN:-AeroMachiningOS Internal CA}"
CA_DAYS="${CA_DAYS:-3650}"     # 根 CA 有效期 10 年
SRV_DAYS="${SRV_DAYS:-1825}"   # 服务端证书有效期 5 年
SRV_CN="${SRV_CN:-aeromachiningos-server}"

mkdir -p "$CERT_DIR"

# ---- 收集 SAN（IP 与 DNS 分开）----
IPS=()
DNS=()
for arg in "$@"; do
  if [[ "$arg" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]]; then
    IPS+=("$arg")
  else
    DNS+=("$arg")
  fi
done

# 若未显式提供内网 IP，尝试自动探测本机第一个内网 IP
if [ "${#IPS[@]}" -eq 0 ]; then
  LOCAL_IP="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"
  if [ -n "$LOCAL_IP" ]; then
    IPS+=("$LOCAL_IP")
    echo ">> 未提供内网 IP，已自动探测: $LOCAL_IP"
  fi
fi

# 兜底：始终包含 localhost / 127.0.0.1
DNS+=("localhost")
IPS+=("127.0.0.1")
[ -n "${SAN_IP:-}" ]  && IPS+=("$SAN_IP")
[ -n "${SAN_DNS:-}" ] && DNS+=("$SAN_DNS")

# 去重（IP 无空格，sort -u 安全）
IPS=($(printf '%s\n' "${IPS[@]}" | sort -u))
DNS=($(printf '%s\n' "${DNS[@]}" | sort -u))

# ---- 生成 openssl 配置（含 SAN）----
CNF="$CERT_DIR/openssl-san.cnf"
{
  echo "[req]"
  echo "default_bits = 2048"
  echo "distinguished_name = dn"
  echo "req_extensions = v3_ext"
  echo "prompt = no"
  echo "[dn]"
  echo "CN = ${SRV_CN}"
  echo "[v3_ext]"
  echo "basicConstraints = CA:FALSE"
  echo "keyUsage = digitalSignature, keyEncipherment"
  echo "extendedKeyUsage = serverAuth"
  echo "subjectAltName = @alt_names"
  echo "[alt_names]"
  i=1
  for ip in "${IPS[@]}"; do echo "IP.$i = $ip"; i=$((i+1)); done
  i=1
  for d in "${DNS[@]}"; do echo "DNS.$i = $d"; i=$((i+1)); done
} > "$CNF"

echo ">> 生成内部根证书 CA（${CA_CN}）..."
openssl genrsa -out "$CERT_DIR/ca.key" 4096 2>/dev/null
openssl req -x509 -new -nodes \
  -key "$CERT_DIR/ca.key" \
  -sha256 -days "$CA_DAYS" \
  -subj "/CN=${CA_CN}" \
  -addext "basicConstraints=critical,CA:TRUE" \
  -addext "keyUsage=critical,keyCertSign,cRLSign" \
  -out "$CERT_DIR/ca.crt"

echo ">> 生成服务端证书（SAN: ${IPS[*]} ${DNS[*]}）..."
openssl genrsa -out "$CERT_DIR/server.key" 2048 2>/dev/null
openssl req -new \
  -key "$CERT_DIR/server.key" \
  -out "$CERT_DIR/server.csr" \
  -config "$CNF"
openssl x509 -req \
  -in "$CERT_DIR/server.csr" \
  -CA "$CERT_DIR/ca.crt" -CAkey "$CERT_DIR/ca.key" -CAcreateserial \
  -out "$CERT_DIR/server.crt" \
  -days "$SRV_DAYS" -sha256 \
  -extfile "$CNF" -extensions v3_ext

# fullchain = 服务端证书 + CA 链
cat "$CERT_DIR/server.crt" "$CERT_DIR/ca.crt" > "$CERT_DIR/fullchain.crt"

chmod 600 "$CERT_DIR/ca.key" "$CERT_DIR/server.key"
rm -f "$CERT_DIR/server.csr"

echo ""
echo ">> 证书已生成于 $CERT_DIR/"
echo "   客户端导入（受信任的根证书颁发机构）: $CERT_DIR/ca.crt"
echo "   nginx 使用: $CERT_DIR/fullchain.crt + $CERT_DIR/server.key"
echo ""
echo ">> 后续步骤:"
echo "   1) 将 certs/ca.crt 分发到各客户端并导入为受信任根证书"
echo "   2) docker compose up -d --build"
echo "   3) 浏览器访问 https://<内网IP> （HTTPS 默认端口 443，可省略）"
