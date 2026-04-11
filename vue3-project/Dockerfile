# 构建阶段
FROM node:20-alpine AS builder

WORKDIR /app

# 复制依赖文件
COPY vue3-project/package*.json ./

# 安装依赖
RUN npm ci

# 复制源代码
COPY vue3-project/ ./

# 构建生产版本
RUN npm run build

# 运行阶段 - 使用nginx
FROM nginx:alpine

# 复制构建产物
COPY --from=builder /app/dist /usr/share/nginx/html

# 复制nginx配置
COPY nginx/vue.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]