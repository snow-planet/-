# 学术论文爬虫系统 - 完整安装和使用指南

## 🚀 系统概述

这是一个完整的基于Vue.js前端 + Node.js后端 + Python爬虫 + MySQL数据库的学术论文数据爬取系统。系统能够自动化抓取知网论文数据，并提供数据分析功能。

## 📁 项目结构

```
项目根目录/
├── 安装说明.pdf                      # 完整安装指南
├── SPIDER_SYSTEM_SETUP.md           # 详细说明文档
├── backend/                         # Node.js后端服务
│   ├── src/                         # 源码目录
│   ├── config/                      # 配置文件
│   │   └── database.js              # 数据库连接配置
│   ├── scripts/                     # 脚本目录
│   │   ├── init_database.js         # 数据库初始化脚本
│   │   └── import_existing_data.js  # 数据导入脚本
│   ├── db_init.sql                  # SQL建表语句
│   ├── package.json                 # Node.js依赖配置
│   ├── README.md                    # 后端使用说明
│   └── start_spider.py              # 替代脚本（备用）
├── spider/                          # Python爬虫
│   ├── crawl_by_school.py          # 主要爬虫脚本
│   ├── schools.csv                  # 学校列表配置文件
│   ├── ui.py                        # 爬虫GUI界面（可选）
│   ├── wos_spider.py               # Web of Science爬虫（扩展）
│   ├── edge_profile/                # Edge浏览器用户数据目录
│   └── downloads/                   # 爬取数据存储目录
├── vue3-project/                    # Vue.js前端项目
│   ├── src/                         # 前端源码
│   │   ├── views/spider/SpiderView.vue  # 爬虫控制页面
│   │   ├── views/compare/CompareView.vue # 数据分析页面
│   │   └── api/client.ts             # API客户端
│   ├── package.json                 # 前端依赖配置
│   ├── README.md                    # 前端使用说明
│   └── vite.config.ts               # 前端构建配置
└── downloads/                       # 系统下载目录（空）
```

## 📁 系统架构

```
项目根目录/
├── backend/                    # Node.js后端服务
│   ├── src/
│   │   ├── services/SpiderService.js      # 爬虫调度服务
│   │   ├── services/FullDataUpdateService.js # 完整数据更新服务
│   │   ├── controllers/SpiderController.js # API控制器
│   │   └── server.js                      # 主服务器
│   └── config/database.js                 # 数据库配置
├── spider/                     # Python爬虫
│   ├── crawl_by_school.py     # 主要爬虫脚本（可直接运行）
│   ├── schools.csv            # 学校列表CSV
│   ├── downloads/             # 爬取数据存储（自动生成）
│   └── edge_profile/          # Edge浏览器用户数据（会话保持）
└── vue3-project/              # Vue.js前端
    └── src/views/spider/SpiderView.vue  # 爬虫控制页面
```

## 🔧 完整环境要求

### 1. MySQL数据库（必需）
- **MySQL 8.0+** 或 **MariaDB 10.5+**
- **默认配置**：MySQL运行在3305端口，root用户无密码
- 如果端口不同，需要修改 `backend/config/database.js`

#### MySQL安装指南：
1. **Windows系统**：下载MySQL Installer或使用XAMPP/WAMP集成环境
2. **Linux系统**：使用包管理器安装（如 `apt install mysql-server`）
3. **MAC系统**：使用brew安装（`brew install mysql`）

### 2. Node.js环境（必需）
- Node.js 16+ LTS版本
- npm 8+
- **下载地址**：https://nodejs.org/

### 3. Python环境（必需）
- Python 3.7+
- 必需Python包：
  ```bash
  pip install selenium pandas
  ```

### 4. 浏览器要求（必需）
- **Microsoft Edge浏览器**（必须安装）
- **Edge WebDriver**（Selenium自动管理）

## 📦 一键安装部署脚本（Windows）

在项目根目录创建 `install.bat` 文件：

```batch
@echo off
echo ========== 爬虫系统一键安装 ==========
echo 1. 安装Node.js依赖...
cd backend
call npm install
echo 2. 配置数据库...
echo 请确保MySQL服务正在运行（端口3305）
pause
call npm run init:db
echo 3. 安装前端依赖...
cd ../vue3-project
call npm install
echo 4. 安装Python依赖...
cd ../spider
echo 如果尚未安装Python，请先安装Python 3.7+
pause
pip install selenium pandas
echo 安装完成！
pause
```

## 🗄️ 数据库创建与初始化

### 方式一：使用脚本（推荐）
```bash
cd backend
# 确保MySQL服务运行在3305端口，root用户无密码
npm run init:db
```

### 方式二：手动执行SQL
1. 启动MySQL客户端：
```bash
mysql -u root -P 3305
```
2. 导入SQL脚本：
```sql
source ./backend/db_init.sql
-- 或使用完整路径（根据实际位置调整）
-- source /path/to/你的项目/backend/db_init.sql
```

### 方式三：使用其他端口或密码
修改 `backend/config/database.js`：
```javascript
const pool = mysql.createPool({
  host: 'localhost',
  port: 3306,              // 修改端口
  user: 'root',           // 修改用户名
  password: 'your_password', // 修改密码
  database: 'cnki_spider_db',
  // ... 其他配置
});
```

## 🚀 快速开始

### 步骤1：启动后端服务
```bash
cd backend
npm install
npm start
# 或
node src/server.js
```

后端将在 http://localhost:3000 启动，API端点：http://localhost:3000/api

### 步骤2：启动前端服务
```bash
cd vue3-project
npm install
npm run dev
```

前端将在 http://localhost:5173 启动（或其他端口）

### 步骤3：手动登录知网

由于知网反爬虫机制，**第一次使用时需要手动完成登录**：

1. **通过前端界面启动爬虫任务**：
   - 访问 http://localhost:5173/spider
   - 点击"开始爬虫"按钮
   - 选择"单个学校"模式进行测试
   - 点击"确认开始"

2. **完成手动登录**：
   - 系统会弹出Edge浏览器窗口
   - 如果未登录知网，需要输入账号密码登录
   - **重要：务必勾选"记住登录状态"**
   - 完成安全验证（如果需要）

3. **登录后**：
   - 爬虫会自动开始爬取
   - 登录状态会保存在 `spider/edge_profile/` 目录
   - 之后的任务**无需再次登录**

## 📊 爬虫功能说明

### 两种爬取模式

#### 1. 所有学校完整更新 (`update_type: 'all'`)
- **功能**：爬取所有37所学校的所有论文数据
- **特点**：无页数限制，全面更新数据库
- **用时**：根据数据量，可能需要几小时
- **输出**：每所学校生成独立CSV文件

#### 2. 选定学校增量更新 (`update_type: 'selected'`)
- **功能**：只爬取指定学校的数据
- **特点**：可设置最大页数限制
- **用时**：通常几分钟到半小时
- **用途**：测试、快速更新、增量数据补充

### 数据流程
```
浏览器爬取 → CSV文件生成 → 数据解析 → 去重处理 → 数据库导入 → 统计更新
```

## 🔍 故障排除

### 常见问题1：浏览器没有弹出
**可能原因**：
1. Edge浏览器未安装
2. WebDriver自动下载失败
3. Windows服务阻止浏览器启动

**解决方案**：
```bash
# 检查Selenium是否能启动Edge
cd spider
python -c "from selenium import webdriver; driver = webdriver.Edge(); print('Edge启动成功'); driver.quit()"
```

### 常见问题2：知网登录失败
**症状**：浏览器打开后停留在登录页面

**解决方案**：
1. 清除Edge浏览器缓存
2. 删除 `spider/edge_profile/` 文件夹重新登录
3. 确保使用正确的知网账号密码

### 常见问题3：爬虫卡在"等待验证"
**症状**：长时间显示"等待人工验证"

**解决方案**：
1. 手动完成浏览器中的验证码
2. 检查网络连接
3. 如果持续失败，降低 `--verify-wait` 参数值

### 常见问题4：数据库导入失败
**症状**：爬虫完成但没有数据进入数据库

**检查方法**：
1. 查看 `spider/downloads/schools/` 是否有CSV文件
2. 检查后端日志
3. 运行数据导入测试：
   ```bash
   cd backend
   node test_data_import.js
   ```

## 📈 系统测试

运行完整测试脚本验证系统：
```bash
cd 项目根目录
python final_system_test.py
```

测试脚本会生成 `系统测试报告.html` 包含：
- 后端连接状态
- Python环境检测
- 任务创建和启动测试
- 数据导入验证

## 🔒 安全注意事项

1. **账号安全**：
   - 不要在公共计算机上保存知网登录状态
   - 定期清理 `edge_profile` 目录
   - 避免使用主账号进行爬虫

2. **爬虫限制**：
   - 适当设置 `--max-pages` 避免被封IP
   - 不建议短时间内频繁爬取
   - 尊重知网服务条款

3. **数据存储**：
   - 爬取的数据存储在 `spider/downloads/`
   - 定期备份重要数据
   - 数据库连接信息保存在 `backend/config/`

## 📞 技术支持

如果遇到问题：

1. **查看日志**：
   - 后端日志：`backend/server.log`
   - 爬虫日志：后端任务日志或控制台输出

2. **验证各组件**：
   ```bash
   # 1. 验证后端
   curl http://localhost:3000/api/health
   
   # 2. 验证Python爬虫（独立运行）
   cd spider
   python crawl_by_school.py --limit-schools 1 --max-pages 1 --no-resume
   
   # 3. 验证数据库
   cd backend
   node test_database.js
   ```

3. **系统配置检查**：
   - `backend/config/database.js` - 数据库连接配置
   - `spider/schools.csv` - 学校列表格式
   - 系统路径是否正确

## 🎯 最佳实践

1. **首次运行**：
   - 先用"单个学校"模式测试
   - 完成知网手动登录
   - 确认数据能正常导入数据库

2. **生产环境使用**：
   - 安排在夜间进行"所有学校"完整更新
   - 设置合适的 `--max-pages` 避免超时
   - 监控系统日志和磁盘空间

3. **数据处理**：
   - 定期清理旧的爬取数据
   - 备份重要CSV文件
   - 验证数据统计的正确性

---

如果所有测试都通过，系统应该可以正常工作。如果仍有问题，请提供具体的错误信息和日志进行进一步调试。