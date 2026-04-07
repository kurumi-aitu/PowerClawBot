#!/bin/bash
# Power Claw Bot 打包脚本 (Linux/Mac)

set -e

echo ""
echo "========================================"
echo "  Power Claw Bot 打包工具"
echo "========================================"
echo ""

# 清理旧的 publish 目录
echo "[1/2] 清理旧的 publish 目录..."
rm -rf publish
echo "     完成!"
echo ""

# 执行打包脚本
echo "[2/2] 执行打包..."
node scripts/pack-for-deploy.js

echo ""
echo "========================================"
echo "  打包成功!"
echo "========================================"
echo ""
echo "发布包位置: $(pwd)/publish"
echo ""
echo "后续步骤:"
echo "  1. 将 publish 目录上传到服务器"
echo "  2. 在服务器上运行: npm start 或 npm run pm2:start"
echo "  3. 访问 http://服务器IP:3000"
echo ""
