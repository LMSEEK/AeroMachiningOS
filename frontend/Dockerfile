# ============================================================
# AeroMachiningOS 前端镜像（多阶段构建：Vite 构建 -> Nginx 托管）
# ============================================================

# ---- 构建阶段 ----
FROM node:20-alpine AS builder
RUN npm install -g pnpm@9
WORKDIR /app

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
# 生产环境 API 走相对路径 /api，由 Nginx 反代到后端（避免跨域）
ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
RUN pnpm build

# ---- 运行阶段 ----
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 80 443
