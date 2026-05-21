# Unified dependency management for the Go workspace
# Usage: .\scripts\bg\windows\install.ps1 [install|tidy|update|build|test]

param (
    [string]$Command = "install"
)

# 切换到 background 目录（假设从项目根目录运行）
$BackgroundDir = Join-Path $PWD.Path "background"
if (-not (Test-Path $BackgroundDir)) {
    Write-Error "background directory not found at: $BackgroundDir"
    exit 1
}
Push-Location $BackgroundDir
try {

$modules = @(
    "common",
    "env",
    "impls",
    "logger",
    "memory",
    "node-manager",
    "python-manager",
    "mcps",
    "rag",
    "embed",
    "prompt",
    "ai",
    "execute",
    "tasks",
    "gateway"
)

switch ($Command.ToLower()) {
    "install" {
        Write-Host "==> Syncing workspace..."
        go work sync
        foreach ($mod in $modules) {
            if (Test-Path "$mod/go.mod") {
                Write-Host "==> Tidying $mod..."
                Push-Location $mod
                try {
                    go mod tidy
                } finally {
                    Pop-Location
                }
            } else {
                Write-Host "==> Skipping $mod (no go.mod found)"
            }
        }
        Write-Host "==> Done."
    }

    "tidy" {
        foreach ($mod in $modules) {
            if (Test-Path "$mod/go.mod") {
                Write-Host "==> Tidying $mod..."
                Push-Location $mod
                try {
                    go mod tidy
                } finally {
                    Pop-Location
                }
            }
        }
    }

    "update" {
        foreach ($mod in $modules) {
            if (Test-Path "$mod/go.mod") {
                Write-Host "==> Updating $mod..."
                Push-Location $mod
                try {
                    go get -u ./...
                    go mod tidy
                } finally {
                    Pop-Location
                }
            }
        }
        Write-Host "==> Syncing workspace..."
        go work sync
    }

    "build" {
        foreach ($mod in $modules) {
            Write-Host "==> Building $mod..."
            go build "./$mod/..."
        }
    }

    "test" {
        foreach ($mod in $modules) {
            Write-Host "==> Testing $mod..."
            go test "./$mod/..."
        }
    }

    default {
        Write-Host "Usage: .\scripts\bg\windows\install.ps1 [install|tidy|update|build|test]"
        Write-Host ""
        Write-Host "  install  - Sync workspace + tidy all modules (default)"
        Write-Host "  tidy     - Run go mod tidy in all modules"
        Write-Host "  update   - Update all deps to latest"
        Write-Host "  build    - Build all modules"
        Write-Host "  test     - Run tests in all modules"
        exit 1
    }
}

} finally {
    Pop-Location
}
