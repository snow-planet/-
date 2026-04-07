# 知网爬虫后端服务

基于Node.js + Express + MySQL的知网论文爬虫后端系统，为Vue3前端提供数据API和爬虫管理功能。

## 功能特性

- **院校管理**：院校信息CRUD操作、分类检索、地区筛选
- **论文管理**：论文数据查询、高级搜索、统计分析
- **爬虫任务**：自动化爬虫任务调度、进度监控、日志查看
- **数据导入**：支持CSV文件导入院校和论文数据
- **实时监控**：爬虫任务实时状态监控、WebSocket支持
- **统计分析**：院校论文统计、年度趋势分析、热门论文排行

## 技术栈

- **后端框架**: Node.js + Express
- **数据库**: MySQL 8.0+
- **ORM**: MySQL2 (Promise-based)
- **文件上传**: Multer
- **爬虫引擎**: Python + Selenium
- **API文档**: OpenAPI/Swagger (待实现)

## 快速开始

### 1. 环境要求

- Node.js 16+ 
- Python 3.8+
- MySQL 8.0+ (端口3305)
- Git

### 2. 安装依赖

```bash
cd backend
npm install
```

### 3. 数据库初始化

```bash
# 确保MySQL服务运行在3305端口，root用户无密码
npm run init:db
```

### 4. 启动服务

```bash
# 开发模式（热重载）
npm run dev

# 生产模式
npm start
```

服务启动后访问: http://localhost:3000

## 数据库结构

### 核心表

1. **schools** - 院校信息表
2. **papers** - 论文信息表
3. **spider_tasks** - 爬虫任务表
4. **task_logs** - 任务日志表
5. **school_stats** - 院校统计表

## API接口

### 院校接口
```
GET    /api/schools                # 获取所有院校
GET    /api/schools/:id           # 获取指定院校
GET    /api/schools/:id/papers    # 获取院校论文
GET    /api/schools/:id/stats     # 获取院校统计
POST   /api/schools               # 创建院校
PUT    /api/schools/:id           # 更新院校
DELETE /api/schools/:id           # 删除院校
```

### 论文接口
```
GET    /api/papers                # 获取论文列表
GET    /api/papers/top           # 获取热门论文
GET    /api/papers/search        # 高级搜索
GET    /api/papers/:id           # 获取论文详情
POST   /api/papers               # 创建论文
PUT    /api/papers/:id           # 更新论文
DELETE /api/papers/:id           # 删除论文
```

### 爬虫任务接口
```
GET    /api/spider/tasks          # 获取任务列表
POST   /api/spider/tasks          # 创建任务
POST   /api/spider/tasks/:id/start # 启动任务
POST   /api/spider/tasks/:id/stop  # 停止任务
GET    /api/spider/tasks/:id/logs  # 获取任务日志
GET    /api/spider/test-python    # 测试Python环境
```

### 数据导入
```
POST   /api/import/schools        # 导入院校CSV
POST   /api/import/papers         # 导入论文CSV
```

## 爬虫配置

### 1. 确保Python环境

```bash
# 检查Python版本
python --version  # 需要3.8+

# 安装依赖（在spider目录中）
cd ../spider
python -m venv venv
venv\Scripts\activate  # Windows
pip install selenium
```

### 2. 配置Edge浏览器驱动

爬虫使用Microsoft Edge浏览器，需要自动下载的WebDriver，系统会自动处理。

### 3. 创建爬虫任务

通过API创建学校爬虫任务：

```bash
POST /api/spider/tasks
Content-Type: application/json

{
  "task_type": "school",
  "school_id": 1,
  "max_pages": 10,
  "task_name": "爬取公安大学论文"
}
```

## 项目结构

```
backend/
├── src/
│   ├── controllers/     # 控制器
│   ├── models/         # 数据模型
│   ├── routes/         # 路由定义
│   ├── services/       # 业务服务
│   └── server.js       # 服务器入口
├── config/
│   └── database.js     # 数据库配置
├── scripts/
│   └── init_database.js # 数据库初始化脚本
├── uploads/            # 文件上传目录
├── db_init.sql         # 数据库建表脚本
├── package.json        # 依赖配置
└── README.md           # 说明文档
```

## 配置文件

### 数据库配置 (config/database.js)
```javascript
module.exports = mysql.createPool({
  host: 'localhost',
  port: 3305,
  user: 'root',
  password: '',
  database: 'cnki_spider_db',
  // ... 其他配置
});
```

### 服务器配置 (src/server.js)
```javascript
const PORT = process.env.PORT || 3000;
// CORS配置、中间件等
```

## 部署

### 生产环境建议

1. **使用PM2管理进程**
```bash
npm install -g pm2
pm2 start src/server.js --name cnki-spider
```

2. **配置Nginx反向代理**
```nginx
server {
    listen 80;
    server_name api.example.com;

    location /api {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

3. **环境变量配置**
```bash
# .env文件
NODE_ENV=production
PORT=3000
DB_HOST=localhost
DB_PORT=3305
DB_USER=cnki_user
DB_PASSWORD=your_password
DB_NAME=cnki_spider_db
```

## 故障排除

### 常见问题

1. **数据库连接失败**
   - 检查MySQL服务是否运行
   - 确认端口3305是否正确
   - 检查防火墙设置

2. **爬虫启动失败**
   - 检查Python环境
   - 确保Edge浏览器已安装
   - 查看任务日志 `/api/spider/tasks/:id/logs`

3. **CSV导入失败**
   - 检查文件编码（建议UTF-8）
   - 确认CSV格式正确
   - 检查文件大小限制

### 查看日志

```bash
# 查看控制台日志
npm run dev

# 查看数据库日志
SELECT * FROM task_logs ORDER BY created_at DESC LIMIT 10;
```

## 开发计划

- [ ] WebSocket实时进度推送
- [ ] API文档自动生成
- [ ] 定时爬虫任务
- [ ] 数据可视化报表
- [ ] 多线程爬虫优化
- [ ] 异常处理增强
- [ ] 性能监控

## 许可证

MIT License

## 贡献指南

1. Fork 项目
2. 创建功能分支 (`git checkout -b feature/amazing-feature`)
3. 提交更改 (`git commit -m 'Add amazing feature'`)
4. 推送到分支 (`git push origin feature/amazing-feature`)
5. 开启Pull Request

## 联系方式

如有问题或建议，请提交Issue或联系维护者。