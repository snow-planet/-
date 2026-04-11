# 构建阶段
FROM node:20-alpine AS builder

# 安装Python和依赖（用于爬虫）
RUN apk add --no-cache python3 py3-pip

WORKDIR /app

# 复制依赖文件
COPY backend/package*.json ./

# 安装Node.js依赖
RUN npm ci --only=production

# 复制源代码
COPY backend/ ./

# 创建输出目录
RUN mkdir -p /app/spider/downloads /app/spider/edge_profile /app/uploads

# 运行阶段
FROM node:20-alpine

# 安装Python和Chrome/Edge用于爬虫（Linux服务器需要headless浏览器）
RUN apk add --no-cache python3 py3-pip chromium chromium-chromedriver

ENV PYTHONUNBUFFERED=1
ENV CHROME_BIN=/usr/bin/chromium-browser
ENV CHROMEDRIVER_PATH=/usr/bin/chromedriver

WORKDIR /app

# 从builder复制依赖
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app ./app

# 复制爬虫文件
COPY spider/ ./spider/

# 创建非root用户
RUN addgroup -g 1000 -S appgroup && \
    adduser -u 1000 -S appuser -G appgroup
chown -R appuser:appgroup /app

USER appuser

EXPOSE 3000

CMD ["node", "src/server.js"]