# 部署指南

## 方案一：完整Docker部署（包含爬虫）

适用于：有显示器连接到服务器的开发和测试场景

```bash
# 1. 上传项目
scp -r ./项目目录 root@服务器IP:/opt/cnki-spider/

# 2. SSH到服务器
ssh root@服务器IP

# 3. 修改数据库配置
cd /opt/cnki-spider
vim backend/config/database.js
# 修改 host 为实际MySQL地址

# 4. 启动Docker
docker-compose up -d --build

# 5. 查看日志
docker-compose logs -f
```

## 方案二：前端+后端Docker，爬虫本地运行

生产环境推荐方案：
- 前端和后端使用Docker部署
- 爬虫在本地Windows机器运行（需要浏览器）

```bash
# 只需启动前端和后端
docker-compose up -d frontend backend

# 爬虫在本地运行
cd spider
python crawl_by_school.py --schools-csv schools.csv --max-pages 1
```

## 方案三：使用外部MySQL

修改 `backend/config/database.js`：
```javascript
module.exports = mysql.createPool({
  host: process.env.DB_HOST || 'your-mysql-server-ip',
  port: parseInt(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'your-password',
  database: process.env.DB_NAME || 'cnki_spider_db',
  // ...
});
```

然后修改 docker-compose.yml 注释掉 mysql 服务。

## 服务器要求

- 操作系统：Ubuntu 20.04+ / CentOS 8+
- Docker：20.10+
- 内存：至少2GB
- 端口：80, 3000, 3306

## 常用命令

```bash
# 查看容器
docker-compose ps

# 查看日志
docker-compose logs -f backend

# 重启服务
docker-compose restart

# 停止服务
docker-compose down

# 重新构建
docker-compose build --no-cache
```

## 验证部署

```bash
# 检查前端
curl http://服务器IP

# 检查后端API
curl http://服务器IP/api/health

# 检查数据库连接
docker exec -it cnki-backend node -e "require('./config/database.js').getConnection().then(c=>console.log('OK')).catch(e=>console.log(e))"
```