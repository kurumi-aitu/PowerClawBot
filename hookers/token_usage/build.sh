#!/bin/bash
# 编译 token_usage 钩子插件
# 输出 hook.so 文件，供 GoPluginHooker 加载
#
# 注意：Go plugin 仅支持 Linux/macOS，不支持 Windows
# 编译环境需要 CGO_ENABLED=1

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

echo "=== 编译 token_usage 钩子插件 ==="

# 清理旧的编译产物
rm -f hook.so

# 编译为 Go plugin
# -buildmode=plugin: 编译为插件模式
# -o hook.so: 输出文件名（与 hook_store.go 中的约定一致）
CGO_ENABLED=1 go build -buildmode=plugin -o hook.so .

echo "编译完成: $SCRIPT_DIR/hook.so"
echo ""
echo "使用方法:"
echo "  1. 将 hook.so 和 hook.yaml 复制到 hooks/token_usage/ 目录"
echo "  2. 编辑 hook.yaml 中的 extra 配置（base_url、tenant_id 等）"
echo "  3. 重启服务，插件将自动加载"
