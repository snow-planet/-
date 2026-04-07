@echo off
chcp 65001 >nul
echo.
echo ============================================
echo   学术论文爬虫系统 - 一键安装脚本 (Windows)
echo ============================================
echo.

echo 步骤 1/5: 检查Node.js安装...
node --version > nul 2>&1
if errorlevel 1 (
    echo ❌ 未检测到Node.js，请先安装Node.js 16+ LTS版本
    echo    下载地址: https://nodejs.org/
    pause
    goto :end
)
echo ✅ Node.js 已安装 (版本: %node_version%)

echo.
echo 步骤 2/5: 检查Python安装...
python --version > nul 2>&1
if errorlevel 1 (
    echo ❌ 未检测到Python，请先安装Python 3.7+ 
    echo    下载地址: https://www.python.org/downloads/
    pause
    goto :end
)
echo ✅ Python 已安装

echo.
echo 步骤 3/5: 检查MySQL数据库...
echo ⚠️  请确保MySQL服务正在运行（默认端口3305，root用户无密码）
echo    如果使用其他配置，请按Ctrl+C中断，然后修改:
echo    backend/config/database.js
echo.
echo 按Enter继续，或Ctrl+C中断...
pause > nul

echo.
echo 步骤 4/5: 安装后端依赖和初始化数据库...
cd backend
call npm install
if errorlevel 1 (
    echo ❌ 后端依赖安装失败
    pause
    goto :end
)
echo ✅ 后端依赖安装成功

echo 正在初始化数据库...
call npm run init:db
if errorlevel 1 (
    echo ⚠️  数据库初始化可能失败，请检查MySQL服务
    echo    可以手动执行: npm run init:db
)
echo ✅ 数据库初始化完成

echo.
echo 步骤 5/5: 安装前端依赖...
cd ../vue3-project
call npm install
if errorlevel 1 (
    echo ❌ 前端依赖安装失败
    pause
    goto :end
)
echo ✅ 前端依赖安装成功

echo.
echo ============================================
echo ✅ 所有组件安装完成！
echo.
echo 启动后端服务:
echo   1. 打开新的命令行窗口
echo   2. cd backend
echo   3. npm start
echo   4. 访问 http://localhost:3000/api/health 确认运行
echo.
echo 启动前端服务:
echo   1. 打开新的命令行窗口
echo   2. cd vue3-project
echo   3. npm run dev
echo   4. 访问 http://localhost:5173 进入系统
echo.
echo 首次使用:
echo   1. 必须先登录知网账号
echo   2. 详细步骤请查看 "安装说明.pdf" 或 "SPIDER_SYSTEM_SETUP.md"
echo ============================================
pause

:end
rem 恢复目录
cd /d "%~dp0"
pause