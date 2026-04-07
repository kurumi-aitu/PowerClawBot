# 多阶段构建 Dockerfile
# 使用方式：
#   构建镜像: docker build -f configs/Dockerfile -t power-claw-bot:latest .
#   运行容器: docker run -d -p 3000:3000 --name power-claw-bot power-claw-bot:latest
#   查看日志: docker logs power-claw-bot
#   停止容器: docker stop power-claw-bot
#   删除容器: docker rm power-claw-bot

# ============================================
# 阶段 1: 依赖安装和构建
# ============================================
FROM node:20-alpine AS builder

# 安装 pnpm
RUN npm install -g pnpm@10.31.0

# 设置工作目录
WORKDIR /app

# 复制 package.json 和 pnpm 相关文件
COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml ./
COPY packages/gateway/package.json ./packages/gateway/
COPY packages/web-ui/package.json ./packages/web-ui/
COPY packages/common/package.json ./packages/common/
COPY packages/ai/package.json ./packages/ai/
COPY packages/embed/package.json ./packages/embed/
COPY packages/env/package.json ./packages/env/
COPY packages/execute/package.json ./packages/execute/
COPY packages/mcps/package.json ./packages/mcps/
COPY packages/prompt/package.json ./packages/prompt/
COPY packages/rag/package.json ./packages/rag/
COPY packages/autoCompact/package.json ./packages/autoCompact/

# 安装依赖
RUN pnpm install --frozen-lockfile

# 复制所有源代码
COPY . .

# 构建前端和后端
RUN pnpm --filter @xyxandwxx/power-claw-web-ui build
RUN pnpm --filter @xyxandwxx/power-claw-gateway build

# ============================================
# 阶段 2: 生产运行环境
# ============================================
FROM node:20-alpine AS runner

# 安装 pnpm 和必要的运行时依赖
RUN npm install -g pnpm@10.31.0 && \
    apk add --no-cache tini

# 创建应用用户
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# 设置工作目录
WORKDIR /app

# 从构建阶段复制必要文件
COPY --from=builder --chown=nodejs:nodejs /app/package.json /app/pnpm-lock.yaml* /app/pnpm-workspace.yaml ./
COPY --from=builder --chown=nodejs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nodejs:nodejs /app/packages ./packages

# 创建必要的目录
RUN mkdir -p ./logs ./data && \
    chown -R nodejs:nodejs ./logs ./data

# 切换到非 root 用户
USER nodejs

# 暴露端口
EXPOSE 3000

# 设置环境变量
ENV NODE_ENV=production \
    PORT=3000

# 健康检查
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD node -e "require('http').get('http://localhost:3000/api/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# 使用 tini 作为初始化进程（处理僵尸进程）
ENTRYPOINT ["/sbin/tini", "--"]

# 启动应用
CMD ["node", "packages/gateway/dist/index.js"]
