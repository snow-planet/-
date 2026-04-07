# 公安科技项目监测平台

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-18.x-green.svg)]()
[![Python](https://.shields.io/badge/Python-3.7+-blue.svg)]()
[![Vue.js](https://img.shields.io/badge/Vue.js-3.x-green.svg)]()

一个完整的公安科技项目监测平台，支持知网论文自动化爬取、学术数据对比分析和可视化展示。

## ✨ 主要特性

- **🔍 智能爬虫**：自动化知网论文数据抓取，支持增量更新
- **📊 数据分析**：院校排名对比、论文趋势分析、期刊统计
- **🎨 可视化界面**：现代化的Vue.js前端，响应式设计
- **⚡ 实时监控**：爬虫任务进度实时跟踪，日志查看
- **📈 多维度统计**：被引分析、下载统计、论文分布
- **🧩 模块化设计**：前后端分离，易于扩展和维护

## 📁 项目结构

```
├── README.md                     # 项目说明文档
├── 安装说明.txt                  # 快速安装指南
├── SPIDER_SYSTEM_SETUP.md       # 详细系统手册
├── install.bat                   # Windows一键安装脚本
│
├── backend/                      # Node.js后端服务
│   ├── src/                      # 后端源码目录
│   ├── config/                   # 配置文件
│   ├── scripts/                  # 系统脚本
│   ├── db_init.sql               # 数据库初始化SQL
│   ├── package.json              # Node.js依赖配置
│   └── README.md                 # 后端使用说明
│
├── spider/                       # Python爬虫
│   ├── crawl_by_school.py       # 主要爬虫脚本
│   ├── schools.csv               # 院校配置文件
│   ├── wos_spider.py            # WOS爬虫（扩展）
│   ├── edge_profile/            # 浏览器用户数据目录
│   └── downloads/               # 爬取数据存储目录
│
└── vue3-project/                 # Vue.js前端项目
    ├── src/                      # 前端源码目录
    ├── package.json              # 前端依赖配置
    └── README.md                 # 前端使用说明
```

## 🚀 快速开始

### 系统要求

1. **数据库**：MySQL 8.0+ 或 MariaDB 10.5+（默认端口3305）
2. **Node.js**：16.x LTS 或更高版本
3. **Python**：3.7+ 并安装 `selenium` 和 `pandas`
4. **浏览器**：Microsoft Edge（最新版本）
5. **操作系统**：Windows 10/11，Linux，macOS

### 🖥️ 一键安装（Windows）

1. 双击运行 `install.bat`
2. 按照提示完成环境检查
3. 脚本会自动安装所有依赖

### 🔧 手动安装

#### 1. 配置数据库
```bash
# 启动MySQL服务后，执行数据库初始化
cd backend
npm run init:db
```

#### 2. 安装后端依赖
```bash
cd backend
npm install
```

#### 3. 安装前端依赖
```bash
cd ../vue3-project
npm install
```

#### 4. 安装Python依赖
```bash
cd ../spider
pip install selenium pandas
```

### ⚡ 启动系统

#### 1. 启动后端服务（终端1）
```bash
cd backend
npm start
```
后端运行在：http://localhost:3000

#### 2. 启动前端服务（终端2）
```bash
cd ../vue3-project
npm run dev
```
前端运行在：http://localhost:5173

## 🔑 首次使用

### 重要：必须完成的登录步骤

1. **访问系统**：打开浏览器访问 http://localhost:5173
2. **进入爬虫页面**：点击导航栏中的"爬虫管理"
3. **测试登录**：
   - 点击"开始爬虫"
   - 选择"选择学校"模式，任意选一所学校
   - 设置最大页数：1页（用于测试）
   - 点击"确认开始"
4. **手动登录知网**：
   - 系统会弹出Edge浏览器窗口
   - **输入你的知网账号和密码**
   - **务必勾选"记住登录状态"**
   - 完成任何必要的安全验证
5. **登录成功后**：
   - 浏览器会自动关闭
   - 爬虫开始工作
   - 登录状态保存在 `spider/edge_profile/` 中
   - **以后无需再次登录**

## 📊 主要功能

### 1. 爬虫管理
- **两种爬取模式**：
  - **完整更新**：爬取所有学校所有论文
  - **增量更新**：只爬取选定学校
- **实时监控**：任务进度、日志实时查看
- **任务管理**：启动、停止、删除爬虫任务

### 2. 数据分析
- **院校对比**：多维度学术数据对比分析
- **论文统计**：年度发文趋势、被引分析
- **期刊分布**：论文来源期刊统计
- **数据可视化**：图表展示关键指标

### 3. 数据管理
- **数据导入**：支持CSV格式批量导入
- **数据导出**：爬取结果自动保存为CSV
- **数据清理**：过期数据批量删除
- **备份恢复**：系统数据备份功能

## 🛠️ 配置文件

### 数据库配置 (`backend/config/database.js`)
```javascript
module.exports = mysql.createPool({
  host: 'localhost',      // 数据库主机
  port: 3305,             // 数据库端口（默认3305）
  user: 'root',           // 数据库用户
  password: '',           // 数据库密码
  database: 'cnki_spider_db', // 数据库名
  // ... 其他配置
});
```

### 院校配置 (`spider/schools.csv`)
```csv
院校类别,院校名称,所在地区
公安部直属院校,公安大学,北京
地方公安院校,广西警察学院,广西
地方公安院校,广东警官学院,广东
...
```

## 🐛 常见问题

### Q1：数据库连接失败
**问题**：启动后端时提示数据库连接错误
**解决**：
1. 确保MySQL服务正在运行
2. 检查 `backend/config/database.js` 中的端口、用户名、密码
3. 默认配置：端口3305，root用户，无密码

### Q2：浏览器没有弹出
**问题**：启动爬虫任务后Edge没有弹出
**解决**：
1. 确保已安装Microsoft Edge浏览器
2. 手动测试Selenium：`python -c "from selenium import webdriver; driver = webdriver.Edge(); driver.quit()"`
3. 检查是否被防火墙或杀毒软件阻止

### Q3：知网登录失败
**问题**：浏览器弹出但登录失败
**解决**：
1. 检查知网账号密码是否正确
2. 确保勾选了"记住登录状态"
3. 清除浏览器缓存后重试

### Q4：数据不显示
**问题**：爬虫完成后前端没有数据显示
**解决**：
1. 检查后端API是否正常响应
2. 查看数据库是否有数据
3. 检查网络连接和跨域设置

## 📞 技术支持

### 检查系统状态
```bash
# 检查后端服务
curl http://localhost:3000/api/health

# 检查数据库连接
cd backend
node scripts/test_database.js

# 检查Python环境
cd spider
python -c "import selenium; print('Selenium OK')"
```

### 日志查看
- **后端日志**：控制台输出或 `backend/server.log`
- **爬虫日志**：前端任务日志功能
- **数据库日志**：MySQL错误日志

### 获取帮助
1. **详细文档**：参考 `SPIDER_SYSTEM_SETUP.md`
2. **安装指南**：阅读 `安装说明.txt`
3. **代码查阅**：各目录下的 `README.md`

## ⚠️ 重要提示

1. **合规使用**：请遵守知网服务条款，合理使用爬虫
2. **账号安全**：妥善保管知网账号，避免频繁爬取
3. **数据备份**：定期备份爬取的数据
4. **系统更新**：关注项目更新，及时升级依赖

## 🔗 相关文档

- [详细系统手册](./SPIDER_SYSTEM_SETUP.md)
- [快速安装指南](./安装说明.txt)
- [后端使用说明](./backend/README.md)
- [前端使用说明](./vue3-project/README.md)

## 📄 许可证

本项目采用 MIT 许可证 - 查看 [LICENSE](LICENSE) 文件了解详情

## 🙏 致谢

感谢所有为本项目做出贡献的开发者
特别感谢知网提供的数据资源（请合理合规使用）

---

## 📬 反馈与支持

如果在使用过程中遇到问题：

1. 仔细阅读相关文档
2. 查看常见问题解决方案
3. 提交详细的bug报告

**祝您使用愉快！🎉**

---

*项目最后更新：2026年4月7日*  
*版本：v1.0.0*  
*系统状态：✅ 完全可用*