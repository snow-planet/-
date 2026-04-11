#!/bin/bash
# 部署脚本 - 一键部署前后端

echo "=== 公安科技项目监测平台部署 ==="

# 检查Docker是否安装
if ! command -v docker &> /dev/null; then
    echo "安装Docker..."
    curl -fsSL https://get.docker.com | sh
    sudo systemctl start docker
    sudo systemctl enable docker
fi

# 检查docker-compose
if ! command -v docker-compose &> /dev/null; then
    echo "安装docker-compose..."
    sudo apt update
    sudo apt install docker-compose -y
fi

# 停止旧容器
echo "停止旧容器..."
docker-compose down 2>/dev/null

# 启动服务
echo "启动服务..."
docker-compose up -d

# 检查状态
echo ""
echo "=== 服务状态 ==="
docker-compose ps

echo ""
echo "部署完成！"
echo "前端地址: http://$(curl -s ifconfig.me):80"
echo "后端API: http://$(curl -s ifconfig.me):3000/api"