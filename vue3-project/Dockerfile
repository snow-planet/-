# 运行阶段 - 使用nginx
FROM nginx:alpine

# 复制本地构建产物
COPY vue3-project/dist/ /usr/share/nginx/html/

# 复制nginx配置
COPY nginx/vue.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]