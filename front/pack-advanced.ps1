# Power Claw Bot 高级打包脚本 (PowerShell)
# 使用方式:
#   .\pack-advanced.ps1                    # 正常打包
#   .\pack-advanced.ps1 -Clean            # 打包前清理 node_modules
#   .\pack-advanced.ps1 -SkipBuild        # 跳过构建，直接打包
#   .\pack-advanced.ps1 -Compress         # 打包后压缩为 zip

param(
    [switch]$Clean = $false,
    [switch]$SkipBuild = $false,
    [switch]$Compress = $false,
    [switch]$Help = $false
)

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
            # 尝试直接删除
            Remove-Item -Path $Path -Recurse -Force -ErrorAction Stop
        } catch {
            # 如果失败，先删除所有文件和子目录
            Get-ChildItem -Path $Path -Recurse -Force | ForEach-Object {
                try {
                    $_.Delete()
                } catch {
                    # 忽略单个文件删除失败
                }
            }

            # 等待一下
            Start-Sleep -Milliseconds 500

            # 再次尝试删除
            try {
                Remove-Item -Path $Path -Recurse -Force -ErrorAction Stop
            } catch {
                Write-ColorOutput "     警告: 无法完全删除旧目录，将继续..." "Yellow"
            }
        }
    }
}

# 显示帮助信息
if ($Help) {
    Write-Host ""
    Write-ColorOutput "Power Claw Bot 打包脚本" "Cyan"
    Write-Host ""
    Write-Host "使用方式:"
    Write-Host "  .\pack-advanced.ps1 [选项]"
    Write-Host ""
    Write-Host "选项:"
    Write-Host "  -Clean          清理 node_modules 后重新安装依赖"
    Write-Host "  -SkipBuild      跳过构建步骤（假设已构建）"
    Write-Host "  -Compress       打包后压缩为 zip 文件"
    Write-Host "  -Help           显示此帮助信息"
    Write-Host ""
    Write-Host "示例:"
    Write-Host "  .\pack-advanced.ps1                    # 正常打包"
    Write-Host "  .\pack-advanced.ps1 -Clean            # 完全重新构建"
    Write-Host "  .\pack-advanced.ps1 -Compress         # 打包并压缩"
    Write-Host "  .\pack-advanced.ps1 -Clean -Compress  # 组合使用"
    Write-Host ""
    exit 0
}

# 显示标题
Write-Host ""
Write-ColorOutput "========================================" "Cyan"
Write-ColorOutput "  Power Claw Bot 高级打包工具" "Cyan"
Write-ColorOutput "========================================" "Cyan"
Write-Host ""

$startTime = Get-Date

try {
    # 可选: 清理 node_modules
    if ($Clean) {
        Write-ColorOutput "[可选] 清理并重新安装依赖..." "Blue"

        if (Test-Path "node_modules") {
            Remove-Item -Path "node_modules" -Recurse -Force -ErrorAction SilentlyContinue
        }

        if (Test-Path "pnpm-lock.yaml") {
            Remove-Item -Path "pnpm-lock.yaml" -Force
        }

        pnpm install

        if ($LASTEXITCODE -ne 0) {
            throw "依赖安装失败"
        }

        Write-ColorOutput "     完成!" "Green"
        Write-Host ""
    }

    # 可选: 构建项目
    if (-not $SkipBuild) {
        Write-ColorOutput "[1/3] 构建项目..." "Blue"
        pnpm build:deploy

        if ($LASTEXITCODE -ne 0) {
            throw "项目构建失败"
        }

        Write-ColorOutput "     完成!" "Green"
        Write-Host ""
    } else {
        Write-ColorOutput "[跳过] 构建步骤已跳过" "Yellow"
        Write-Host ""
    }

    # 步骤 1: 清理旧的 publish 目录
    Write-ColorOutput "[2/3] 清理旧的 publish 目录..." "Blue"
    Remove-DirectoryForce "publish"
    Write-ColorOutput "     完成!" "Green"
    Write-Host ""

    # 步骤 2: 执行打包脚本（跳过内部清理）
    Write-ColorOutput "[3/3] 执行打包..." "Blue"
    $env:SKIP_CLEAN = "true"
    node scripts/pack-for-deploy.js
    Remove-Item Env:\SKIP_CLEAN -ErrorAction SilentlyContinue

    if ($LASTEXITCODE -ne 0) {
        throw "打包脚本执行失败"
    }

    # 可选: 压缩为 zip
    if ($Compress) {
        Write-Host ""
        Write-ColorOutput "[额外] 压缩为 ZIP 文件..." "Blue"

        $timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
        $zipName = "power-claw-bot-$timestamp.zip"

        Compress-Archive -Path "publish\*" -DestinationPath $zipName -Force

        $zipSize = (Get-Item $zipName).Length / 1MB
        $zipSizeStr = "{0:N2}" -f $zipSize

        Write-ColorOutput "     完成! 文件: $zipName (${zipSizeStr}MB)" "Green"
    }

    # 计算耗时
    $endTime = Get-Date
    $duration = $endTime - $startTime
    $durationStr = "{0:N1}" -f $duration.TotalSeconds

    # 显示成功消息
    Write-Host ""
    Write-ColorOutput "========================================" "Green"
    Write-ColorOutput "  打包成功!" "Green"
    Write-ColorOutput "========================================" "Green"
    Write-Host ""

    Write-ColorOutput "📦 发布包位置: $PWD\publish" "Blue"

    # 显示大小信息
    if (Test-Path "publish") {
        $publishSize = (Get-ChildItem -Path "publish" -Recurse | Measure-Object -Property Length -Sum).Sum / 1MB
        $publishSizeStr = "{0:N2}" -f $publishSize
        Write-ColorOutput "📊 打包大小: ${publishSizeStr}MB" "Blue"
    }

    if ($Compress) {
        Write-ColorOutput "📦 压缩文件: $PWD\$zipName" "Blue"
    }

    Write-ColorOutput "⏱️  总耗时: ${durationStr}秒" "Blue"

    Write-Host ""
    Write-ColorOutput "后续步骤:" "Yellow"

    if ($Compress) {
        Write-Host "  1. 上传压缩文件到服务器: $zipName"
        Write-Host "  2. 在服务器上解压并运行"
    } else {
        Write-Host "  1. 将 publish 目录上传到服务器"
        Write-Host "  2. 在服务器上运行: npm start 或 npm run pm2:start"
    }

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

    # 显示错误堆栈
    if ($_.ScriptStackTrace) {
        Write-ColorOutput "堆栈跟踪:" "DarkGray"
        Write-Host $_.ScriptStackTrace -ForegroundColor DarkGray
    }

    Write-Host ""
    exit 1
}

# 等待用户按键
Write-Host "按任意键退出..."
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
