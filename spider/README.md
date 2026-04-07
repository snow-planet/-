# 爬虫模块

## 介绍
本模块是学术论文爬虫系统的Python爬虫部分，负责从知网(CNKI)自动化爬取论文数据。

## 核心功能
1. **多学校爬取**：支持爬取指定学校或所有学校的论文数据
2. **自动浏览**：使用Edge浏览器模拟人类操作，绕过反爬机制
3. **数据导出**：爬取结果自动保存为CSV格式
4. **会话保持**：使用Edge用户数据目录保持登录状态

## 配置文件
### 1. `schools.csv` - 学校列表
格式：
```
院校类别,院校名称,所在地区
公安部直属院校,XX警察学院,XX省
地方公安院校,XX警官学院,XX省
```

### 2. 爬虫配置 (crawl_by_school.py)
主要配置参数：
- `--schools-csv`：学校列表文件路径
- `--max-pages`：最大爬取页数
- `--limit-schools`：限制爬取的学校数量
- `--no-resume`：不恢复上次爬取，重新开始

## 使用方法

### 独立运行
```bash
cd spider
python crawl_by_school.py --limit-schools 1 --max-pages 2 --no-resume
```

### 通过后端API运行
1. 启动后端服务
2. 通过前端界面创建爬虫任务
3. 系统自动调用本爬虫脚本

## 依赖库
```bash
pip install selenium pandas
```

## 环境要求
1. Python 3.7+
2. Microsoft Edge浏览器
3. Edge WebDriver (Selenium自动管理)

## 数据流程
```
浏览器自动化 → 页面解析 → 数据提取 → CSV保存 → 数据库导入
```

## 输出文件
爬取的数据保存在：
```
spider/downloads/schools/学校名称/results_all.csv
```

CSV格式包含：
- 论文标题、作者、来源
- 发表时间、被引次数、下载次数
- 论文链接、数据库来源等

## 注意事项
1. 首次使用需手动登录知网（保存登录状态）
2. 尊重知网服务条款，不要频繁爬取
3. 适当设置爬取间隔，避免被封IP
4. 定期清理downloads目录释放空间

## 故障排除
### 1. 浏览器无法启动
- 检查Edge浏览器是否安装
- 检查Selenium是否能正常驱动Edge
- 运行测试：`python -c "from selenium import webdriver; driver = webdriver.Edge(); driver.quit()"`

### 2. 登录状态无效
- 删除edge_profile目录重新登录
- 清除浏览器缓存
- 换个知网账号尝试

### 3. 爬取速度慢
- 适当增加爬取间隔
- 检查网络连接
- 减少同时爬取的学校数量

## 扩展功能
### Web of Science爬虫
`wos_spider.py` 提供了Web of Science数据爬取功能（可选）

### 可视化界面
`ui.py` 提供了简单的图形界面（可选）

## 版本历史
- v1.0.0 (2026-04-07): 初始版本
- 支持知网高级搜索爬取
- 支持学校列表批量爬取
- 数据导出为CSV格式