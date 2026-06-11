#!/bin/bash
# 编译 token_usage_grpc gRPC 钩子服务
#
# 编译为可执行文件，部署后通过环境变量配置参数
#
# 用法:
#   bash build.sh              # 编译到默认输出目录
#   bash build.sh /path/to/out # 编译到指定目录

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
OUTPUT_DIR="${1:-$PROJECT_ROOT/hooks/token_usage_grpc}"

echo "=== 编译 token_usage_grpc gRPC 服务 ==="
echo "源码目录: $SCRIPT_DIR"
echo "输出目录: $OUTPUT_DIR"

# 创建输出目录
mkdir -p "$OUTPUT_DIR"

# 编译
go build -o "$OUTPUT_DIR/token_usage_grpc" .

# 复制配置文件
cp "$SCRIPT_DIR/hook.yaml" "$OUTPUT_DIR/hook.yaml"

echo ""
echo "编译完成: $OUTPUT_DIR/token_usage_grpc"
echo ""
echo "启动方式:"
echo "  export BASE_URL=https://tenant-platform.example.com"
echo "  export TENANT_ID=your-tenant-id"
echo "  export COMPONENT_ID=your-component-id"
echo "  export PRIVATE_KEY='-----BEGIN PRIVATE KEY-----...'"
echo "  ./token_usage_grpc"
