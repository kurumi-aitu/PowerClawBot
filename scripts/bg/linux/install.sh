#!/bin/bash
# Unified dependency management for the Go workspace
# Usage: ./scripts/bg/linux/install.sh [install|tidy|update|build|test]

set -e

# 切换到 background 目录（假设从项目根目录运行）
BACKGROUND_DIR="$(pwd)/background"
if [ ! -d "$BACKGROUND_DIR" ]; then
    echo "Error: background directory not found at: $BACKGROUND_DIR" >&2
    exit 1
fi
cd "$BACKGROUND_DIR"

COMMAND=${1:-install}

MODULES=(
    "common"
    "env"
    "impls"
    "logger"
    "memory"
    "node-manager"
    "python-manager"
    "mcps"
    "rag"
    "embed"
    "prompt"
    "ai"
    "execute"
    "tasks"
    "gateway"
)

case "$COMMAND" in
    install)
        echo "==> Syncing workspace..."
        go work sync
        for mod in "${MODULES[@]}"; do
            if [ -f "$mod/go.mod" ]; then
                echo "==> Tidying $mod..."
                (cd "$mod" && go mod tidy)
            else
                echo "==> Skipping $mod (no go.mod found)"
            fi
        done
        echo "==> Done."
        ;;

    tidy)
        for mod in "${MODULES[@]}"; do
            if [ -f "$mod/go.mod" ]; then
                echo "==> Tidying $mod..."
                (cd "$mod" && go mod tidy)
            fi
        done
        ;;

    update)
        for mod in "${MODULES[@]}"; do
            if [ -f "$mod/go.mod" ]; then
                echo "==> Updating $mod..."
                (cd "$mod" && go get -u ./... && go mod tidy)
            fi
        done
        echo "==> Syncing workspace..."
        go work sync
        ;;

    build)
        for mod in "${MODULES[@]}"; do
            echo "==> Building $mod..."
            go build "./$mod/..."
        done
        ;;

    test)
        for mod in "${MODULES[@]}"; do
            echo "==> Testing $mod..."
            go test "./$mod/..."
        done
        ;;

    *)
        echo "Usage: ./install.sh [install|tidy|update|build|test]"
        echo ""
        echo "  install  - Sync workspace + tidy all modules (default)"
        echo "  tidy     - Run go mod tidy in all modules"
        echo "  update   - Update all deps to latest"
        echo "  build    - Build all modules"
        echo "  test     - Run tests in all modules"
        exit 1
        ;;
esac
