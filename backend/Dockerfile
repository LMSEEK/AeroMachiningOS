# ============================================================
# AeroMachiningOS 后端镜像（多阶段构建）
# ============================================================

# ---- 构建阶段 ----
FROM node:20-alpine AS builder
RUN npm install -g pnpm@9
WORKDIR /app

# 先复制依赖清单以利用 Docker 层缓存
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm prisma:generate && pnpm build

# ---- 运行阶段 ----
FROM node:20-alpine
# Noto CJK：交付 PDF 中英文字体，避免依赖 Windows 专有字体。
RUN apk add --no-cache font-noto-cjk
RUN npm install -g pnpm@9
WORKDIR /app
ENV NODE_ENV=production

# 复制完整依赖（含 prisma CLI / ts-node，供 migrate deploy 与可选 seed 使用）
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/package.json ./package.json
COPY docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x docker-entrypoint.sh

EXPOSE 3000
ENTRYPOINT ["./docker-entrypoint.sh"]
