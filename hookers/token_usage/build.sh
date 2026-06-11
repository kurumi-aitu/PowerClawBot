#!/bin/bash
# 编译 token_usage 钩子插件
# 输出 hook.so 文件，供 GoPluginHooker 加载
#
# 注意：Go plugin 仅支持 Linux/macOS，不支持 Windows
# Windows 用户请使用: node scripts/hookers/build.js --name=token_usage

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
OUTPUT_DIR="${1:-$PROJECT_ROOT/hooks/token_usage}"

echo "=== 编译 token_usage 钩子插件 ==="
echo "源码目录: $SCRIPT_DIR"
echo "输出目录: $OUTPUT_DIR"

# 创建输出目录
mkdir -p "$OUTPUT_DIR"

# 清理旧的编译产物
rm -f "$OUTPUT_DIR/hook.so"

# 编译为 Go plugin
# -buildmode=plugin: 编译为插件模式
# -o hook.so: 输出文件名（与 hook_store.go 中的约定一致）
CGO_ENABLED=1 go build -buildmode=plugin -o "$OUTPUT_DIR/hook.so" .

# 复制配置文件
cp "$SCRIPT_DIR/hook.yaml" "$OUTPUT_DIR/hook.yaml"

echo ""
echo "编译完成: $OUTPUT_DIR/hook.so"
echo "配置文件: $OUTPUT_DIR/hook.yaml"
