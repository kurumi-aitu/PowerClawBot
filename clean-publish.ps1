# 清理 publish 目录脚本
# 使用方式: .\clean-publish.ps1

# 设置控制台编码为 UTF-8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
chcp 65001 | Out-Null

Write-Host "强制清理 publish 目录..." -ForegroundColor Yellow

$publishPath = "publish"

# 尝试多种方法删除
if (Test-Path $publishPath) {
    # 方法 1: PowerShell Remove-Item
    Write-Host "尝试方法 1: PowerShell Remove-Item..." -ForegroundColor Gray
    Remove-Item -Path $publishPath -Recurse -Force -ErrorAction SilentlyContinue

    Start-Sleep -Seconds 1

    # 方法 2: cmd rmdir
    if (Test-Path $publishPath) {
        Write-Host "尝试方法 2: cmd rmdir..." -ForegroundColor Gray
        cmd /c "rmdir /s /q $publishPath 2>nul"
    }

    Start-Sleep -Seconds 1

    # 方法 3: 逐个删除文件
    if (Test-Path $publishPath) {
        Write-Host "尝试方法 3: 逐个删除..." -ForegroundColor Gray
        Get-ChildItem -Path $publishPath -Recurse -Force | Remove-Item -Force -Recurse -ErrorAction SilentlyContinue
        Remove-Item -Path $publishPath -Force -ErrorAction SilentlyContinue
    }

    Start-Sleep -Seconds 1

    # 方法 4: 使用 .NET 方法
    if (Test-Path $publishPath) {
        Write-Host "尝试方法 4: .NET Directory.Delete..." -ForegroundColor Gray
        try {
            [System.IO.Directory]::Delete((Resolve-Path $publishPath).Path, $true)
        } catch {
            # 忽略错误
        }
    }
}

# 检查结果
if (Test-Path $publishPath) {
    Write-Host ""
    Write-Host "无法删除，请手动删除或以管理员身份运行" -ForegroundColor Red
    Write-Host ""
    Write-Host "你可以尝试:" -ForegroundColor Yellow
    Write-Host "  1. 关闭所有打开 publish 目录的程序"
    Write-Host "  2. 关闭 VS Code 或其他 IDE"
    Write-Host "  3. 以管理员身份运行 PowerShell"
    Write-Host "  4. 手动删除 publish 目录"
    Write-Host ""
    exit 1
} else {
    Write-Host ""
    Write-Host "清理完成！" -ForegroundColor Green
    Write-Host "现在可以运行 .\pack.ps1 进行打包" -ForegroundColor Cyan
    Write-Host ""
}
