#!/bin/bash
# CORS测试脚本

echo "=== 测试CORS配置 ==="
echo ""

echo "1. 测试服务器健康检查..."
curl -s http://localhost:3000/api/health | grep -q "success" && echo "✅ 服务器运行正常" || echo "❌ 服务器未响应"
echo ""

echo "2. 测试OPTIONS预检请求..."
RESPONSE=$(curl -s -o /dev/null -w "%{http_code}" -X OPTIONS http://localhost:3000/api/agents -H "Origin: http://localhost:5173" -H "Access-Control-Request-Method: GET")
if [ "$RESPONSE" = "204" ] || [ "$RESPONSE" = "200" ]; then
    echo "✅ OPTIONS预检请求成功 (HTTP $RESPONSE)"
else
    echo "❌ OPTIONS预检请求失败 (HTTP $RESPONSE)"
fi
echo ""

echo "3. 测试GET请求CORS头..."
CORS_HEADER=$(curl -s -I http://localhost:3000/api/agents -H "Origin: http://localhost:5173" 2>&1 | grep -i "access-control-allow-origin")
if [ -n "$CORS_HEADER" ]; then
    echo "✅ CORS头存在: $CORS_HEADER"
else
    echo "❌ 缺少CORS头"
fi
echo ""

echo "4. 测试完整GET请求..."
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/agents -H "Origin: http://localhost:5173")
if [ "$HTTP_CODE" = "200" ]; then
    echo "✅ GET请求成功 (HTTP $HTTP_CODE)"
else
    echo "❌ GET请求失败 (HTTP $HTTP_CODE)"
fi
echo ""

echo "=== 测试完成 ==="
