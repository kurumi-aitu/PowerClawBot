# PowerShell 脚本：简化 Python 项目管理

param(
    [Parameter(Position=0)]
    [string]$Command = "help"
)

function Show-Help {
    Write-Host "可用命令:" -ForegroundColor Cyan
    Write-Host "  install      - 安装依赖" -ForegroundColor Green
    Write-Host "  dev          - 安装开发依赖" -ForegroundColor Green
    Write-Host "  test         - 运行测试" -ForegroundColor Green
    Write-Host "  clean        - 清理缓存和临时文件" -ForegroundColor Green
    Write-Host "  format       - 格式化代码" -ForegroundColor Green
    Write-Host "  lint         - 检查代码质量" -ForegroundColor Green
    Write-Host "  run          - 运行服务（本地模式）" -ForegroundColor Green
    Write-Host "  lock         - 更新锁文件" -ForegroundColor Green
    Write-Host "  update       - 更新所有依赖" -ForegroundColor Green
    Write-Host "  check        - 检查项目配置" -ForegroundColor Green
    Write-Host ""
    Write-Host "使用方法: .\run.ps1 <command>" -ForegroundColor Yellow
}

function Install-Dependencies {
    Write-Host "安装依赖..." -ForegroundColor Cyan
    uv sync
}

function Install-DevDependencies {
    Write-Host "安装开发依赖..." -ForegroundColor Cyan
    uv sync --all-extras
}

function Run-Tests {
    Write-Host "运行测试..." -ForegroundColor Cyan
    uv run pytest
}

function Clean-Cache {
    Write-Host "清理缓存和临时文件..." -ForegroundColor Cyan
    Remove-Item -Path "__pycache__" -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -Path ".pytest_cache" -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -Path "*.log" -Force -ErrorAction SilentlyContinue
    Get-ChildItem -Path . -Filter "*.pyc" -Recurse | Remove-Item -Force
    Get-ChildItem -Path . -Filter "__pycache__" -Directory -Recurse | Remove-Item -Recurse -Force
    Write-Host "清理完成" -ForegroundColor Green
}

function Format-Code {
    Write-Host "格式化代码..." -ForegroundColor Cyan
    uv run black .
    uv run ruff check --fix .
}

function Lint-Code {
    Write-Host "检查代码质量..." -ForegroundColor Cyan
    uv run ruff check .
    uv run black --check .
}

function Run-Service {
    Write-Host "运行服务（本地模式）..." -ForegroundColor Cyan
    uv run python main.py --embedding-mode local --model-name all-MiniLM-L6-v2
}

function Update-Lock {
    Write-Host "更新锁文件..." -ForegroundColor Cyan
    uv lock
}

function Update-Dependencies {
    Write-Host "更新所有依赖..." -ForegroundColor Cyan
    uv lock --upgrade
}

function Check-Project {
    Write-Host "检查项目配置..." -ForegroundColor Cyan
    uv tree
}

switch ($Command.ToLower()) {
    "help" { Show-Help }
    "install" { Install-Dependencies }
    "dev" { Install-DevDependencies }
    "test" { Run-Tests }
    "clean" { Clean-Cache }
    "format" { Format-Code }
    "lint" { Lint-Code }
    "run" { Run-Service }
    "lock" { Update-Lock }
    "update" { Update-Dependencies }
    "check" { Check-Project }
    default {
        Write-Host "未知命令: $Command" -ForegroundColor Red
        Show-Help
    }
}
