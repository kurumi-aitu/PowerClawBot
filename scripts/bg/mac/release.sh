#!/bin/bash
# Release 打包脚本 (macOS)
# Usage: ./scripts/bg/mac/release.sh [version] [mode] [platforms] [arch]
# Example: ./scripts/bg/mac/release.sh v1.0.0 release "darwin,linux" "amd64,arm64"

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
# 脚本位于 scripts/bg/mac/，向上三级到项目根目录
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"
PUBLISH_DIR="$PROJECT_ROOT/publish/bg/release"
BINARY_NAME="power-claw-bot"

VERSION="${1:-}"
MODE="${2:-release}"
PLATFORMS="${3:-darwin}"
ARCH="${4:-amd64,arm64}"

# 平台目录名映射
get_platform_dir() {
    case "$1" in
        windows) echo "win" ;;
        linux)   echo "linux" ;;
        darwin)  echo "mac" ;;
        *)       echo "$1" ;;
    esac
}

# 获取版本号
if [ -z "$VERSION" ]; then
    cd "$PROJECT_ROOT"
    if git describe --tags --abbrev=0 >/dev/null 2>&1; then
        VERSION=$(git describe --tags --abbrev=0)
    else
        VERSION="v0.0.0-dev"
    fi
    GIT_HASH=$(git rev-parse --short HEAD 2>/dev/null || echo "")
    if [ -n "$GIT_HASH" ]; then
        VERSION="${VERSION}+${GIT_HASH}"
    fi
fi

echo "========================================"
echo " Release Build"
echo " Version : $VERSION"
echo " Mode    : $MODE"
echo "========================================"
echo ""

IFS=',' read -ra PLATFORM_LIST <<< "$PLATFORMS"
IFS=',' read -ra ARCH_LIST <<< "$ARCH"

for os in "${PLATFORM_LIST[@]}"; do
    for arch in "${ARCH_LIST[@]}"; do
        os=$(echo "$os" | xargs)
        arch=$(echo "$arch" | xargs)

        PLATFORM_DIR=$(get_platform_dir "$os")

        # 输出目录: publish/bg/release/<platform>/
        OUTPUT_DIR="$PUBLISH_DIR/$PLATFORM_DIR"

        # 清理
        if [ "${5:-}" = "--clean" ] && [ -d "$OUTPUT_DIR" ]; then
            echo "==> Cleaning $OUTPUT_DIR..."
            rm -rf "$OUTPUT_DIR"
        fi

        mkdir -p "$OUTPUT_DIR"

        # 文件扩展名
        EXT=""
        ARCHIVE_EXT="tar.gz"
        if [ "$os" = "windows" ]; then
            EXT=".exe"
            ARCHIVE_EXT="zip"
        fi

        BINARY_PATH="$OUTPUT_DIR/${BINARY_NAME}${EXT}"

        echo ""
        echo "==> Building ${os}/${arch} -> publish/bg/release/${PLATFORM_DIR}/"

        # 编译参数
        LDFLAGS="-s -w -X main.Version=${VERSION}"
        if [ "$MODE" = "debug" ]; then
            LDFLAGS="-X main.Version=${VERSION}"
        fi

        # 编译（需要在 background 目录下运行 go build）
        cd "$PROJECT_ROOT/background"
        CGO_ENABLED=0 GOOS="$os" GOARCH="$arch" \
            go build -ldflags "$LDFLAGS" -o "$BINARY_PATH" ./gateway/

        echo "    Binary: $BINARY_PATH"

        # 复制必要文件
        echo "    Copying assets..."
        [ -f "$PROJECT_ROOT/README.md" ] && cp "$PROJECT_ROOT/README.md" "$OUTPUT_DIR/"

        # 打包
        echo "    Packaging..."
        ARCHIVE_NAME="${BINARY_NAME}-${VERSION}-${PLATFORM_DIR}-${arch}.${ARCHIVE_EXT}"
        ARCHIVE_PATH="$OUTPUT_DIR/$ARCHIVE_NAME"

        cd "$OUTPUT_DIR"
        if [ "$ARCHIVE_EXT" = "zip" ]; then
            zip -r "$ARCHIVE_NAME" . -x "*.zip" -x "*.tar.gz" >/dev/null
        else
            tar -czf "$ARCHIVE_NAME" --exclude="*.tar.gz" --exclude="*.zip" .
        fi

        echo "    Archive: $ARCHIVE_PATH"
    done
done

echo ""
echo "========================================"
echo " Release Complete!"
echo "========================================"
echo ""

# 列出生成的文件
find "$PUBLISH_DIR" -type f \( -name "*.tar.gz" -o -name "*.zip" \) -exec sh -c 'size=$(du -h "$1" | cut -f1); relpath="${1#'"$PROJECT_ROOT"'/}"; echo "  $relpath ($size)"' _ {} \;
