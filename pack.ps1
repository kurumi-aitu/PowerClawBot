# Power Claw Bot 打包脚本 (PowerShell)
# 使用方式: .\pack.ps1

# 设置控制台编码为 UTF-8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
chcp 65001 | Out-Null

# 设置错误时停止执行
$ErrorActionPreference = "Stop"

# 颜色输出函数
function Write-ColorOutput {
    param(
        [string]$Message,
        [string]$Color = "White"
    )
    Write-Host $Message -ForegroundColor $Color
}

# 强制删除目录函数
function Remove-DirectoryForce {
    param([string]$Path)

    if (Test-Path $Path) {
        try {
            Remove-Item -Path $Path -Recurse -Force -ErrorAction Stop
        } catch {
            Get-ChildItem -Path $Path -Recurse -Force | ForEach-Object {
                try {
                    $_.Delete()
                } catch {
                    # 忽略错误
                }
            }
            Start-Sleep -Milliseconds 500
            try {
                Remove-Item -Path $Path -Recurse -Force -ErrorAction Stop
            } catch {
                Write-ColorOutput "     警告: 无法完全删除旧目录，将继续..." "Yellow"
            }
        }
    }
}

# 显示标题
Write-Host ""
Write-ColorOutput "========================================" "Cyan"
Write-ColorOutput "  Power Claw Bot 打包工具" "Cyan"
Write-ColorOutput "========================================" "Cyan"
Write-Host ""

try {
    # 步骤 1: 清理旧的 publish 目录
    Write-ColorOutput "[1/2] 清理旧的 publish 目录..." "Blue"
    Remove-DirectoryForce "publish"
    Write-ColorOutput "     完成!" "Green"
    Write-Host ""

    # 步骤 2: 执行打包脚本
    Write-ColorOutput "[2/2] 执行打包..." "Blue"
    $env:SKIP_CLEAN = "true"
    node scripts/pack-for-deploy.js
    Remove-Item Env:\SKIP_CLEAN -ErrorAction SilentlyContinue

    if ($LASTEXITCODE -ne 0) {
        throw "打包脚本执行失败"
    }

    # 显示成功消息
    Write-Host ""
    Write-ColorOutput "========================================" "Green"
    Write-ColorOutput "  打包成功!" "Green"
    Write-ColorOutput "========================================" "Green"
    Write-Host ""

    Write-ColorOutput "📦 发布包位置: $PWD\publish" "Blue"
    Write-Host ""
    Write-ColorOutput "后续步骤:" "Yellow"
    Write-Host "  1. 将 publish 目录上传到服务器"
    Write-Host "  2. 在服务器上运行: npm start 或 npm run pm2:start"
    Write-Host "  3. 访问 http://服务器IP:3000"
    Write-Host ""

} catch {
    Write-Host ""
    Write-ColorOutput "========================================" "Red"
    Write-ColorOutput "  打包失败!" "Red"
    Write-ColorOutput "========================================" "Red"
    Write-Host ""
    Write-ColorOutput "错误信息: $_" "Red"
    Write-Host ""
    exit 1
}

# 等待用户按键
Write-Host "按任意键退出..."
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
