# Release 打包脚本 (Windows)
# Usage: .\scripts\bg\windows\release.ps1 [-Version v1.0.0] [-Mode release|debug] [-Platforms "windows,linux,darwin"] [-Arch "amd64,arm64"]

param (
    [string]$Version = "",
    [string]$Mode = "release",
    [string]$Platforms = "windows",
    [string]$Arch = "amd64",
    [switch]$Clean
)

$ErrorActionPreference = "Stop"

# 脚本位于 scripts/bg/windows/，向上三级到项目根目录
$ProjectRoot = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$PublishDir = Join-Path $ProjectRoot "publish\bg\release"
$BinaryName = "power-claw-bot"

# 平台目录名映射
$platformMap = @{
    "windows" = "win"
    "linux"   = "linux"
    "darwin"  = "mac"
}

# 获取版本号
if (-not $Version) {
    Push-Location $ProjectRoot
    $gitTag = cmd /c "git describe --tags --abbrev=0 2>nul"
    if ($LASTEXITCODE -eq 0) {
        $Version = $gitTag
    } else {
        $Version = "v0.0.0-dev"
    }
    $gitHash = cmd /c "git rev-parse --short HEAD 2>nul"
    if ($gitHash) {
        $Version = "$Version+$gitHash"
    }
    Pop-Location
}

Write-Host "========================================" -ForegroundColor Cyan
Write-Host " Release Build" -ForegroundColor Cyan
Write-Host " Version : $Version" -ForegroundColor Cyan
Write-Host " Mode    : $Mode" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

$platformList = $Platforms -split ","
$archList = $Arch -split ","

foreach ($os in $platformList) {
    foreach ($a in $archList) {
        $os = $os.Trim()
        $a = $a.Trim()

        # 平台目录名
        $platformDir = if ($platformMap.ContainsKey($os)) { $platformMap[$os] } else { $os }

        # 输出目录: publish/bg/release/<platform>/
        $outputDir = Join-Path $PublishDir $platformDir

        # 清理
        if ($Clean -and (Test-Path $outputDir)) {
            Write-Host "==> Cleaning $outputDir..." -ForegroundColor Yellow
            Remove-Item -Recurse -Force $outputDir
        }

        # 临时目录用于打包
        $tempDir = Join-Path $env:TEMP "${BinaryName}-build-${os}-${a}"
        if (Test-Path $tempDir) {
            Remove-Item -Recurse -Force $tempDir
        }
        New-Item -ItemType Directory -Force -Path $tempDir | Out-Null
        New-Item -ItemType Directory -Force -Path $outputDir | Out-Null

        # 文件扩展名
        $ext = ""
        $archiveExt = "tar.gz"
        if ($os -eq "windows") {
            $ext = ".exe"
            $archiveExt = "zip"
        }

        $binaryPath = Join-Path $tempDir "${BinaryName}${ext}"

        Write-Host ""
        Write-Host "==> Building ${os}/${a} -> publish/bg/release/${platformDir}/" -ForegroundColor Green

        # 设置环境变量
        $env:GOOS = $os
        $env:GOARCH = $a
        $env:CGO_ENABLED = "0"

        # 编译参数
        $ldflags = "-s -w -X main.Version=${Version}"
        if ($Mode -eq "debug") {
            $ldflags = "-X main.Version=${Version}"
        }

        # 编译（需要在 background 目录下运行 go build）
        Push-Location (Join-Path $ProjectRoot "background")
        go build -ldflags $ldflags -o $binaryPath ./gateway/
        $buildResult = $LASTEXITCODE
        Pop-Location

        if ($buildResult -ne 0) {
            Write-Host "    Build failed for ${os}/${a}" -ForegroundColor Red
            Remove-Item -Recurse -Force $tempDir
            continue
        }

        Write-Host "    Binary: $binaryPath" -ForegroundColor Gray

        # 复制必要文件到临时目录
        Write-Host "    Copying assets..." -ForegroundColor Gray
        $readmeSrc = Join-Path $ProjectRoot "README.md"
        if (Test-Path $readmeSrc) {
            Copy-Item $readmeSrc $tempDir
        }

        # 复制二进制到输出目录
        Copy-Item $binaryPath $outputDir -Force

        # 打包
        Write-Host "    Packaging..." -ForegroundColor Gray
        $archiveName = "${BinaryName}-${Version}-${platformDir}-${a}.${archiveExt}"
        $archivePath = Join-Path $outputDir $archiveName

        if ($archiveExt -eq "zip") {
            Compress-Archive -Path "$tempDir\*" -DestinationPath $archivePath -Force
        } else {
            Push-Location $tempDir
            tar -czf $archivePath *
            Pop-Location
        }

        Write-Host "    Archive: $archivePath" -ForegroundColor Green

        # 清理临时目录
        Remove-Item -Recurse -Force $tempDir
    }
}

# 恢复环境变量
Remove-Item Env:GOOS -ErrorAction SilentlyContinue
Remove-Item Env:GOARCH -ErrorAction SilentlyContinue
Remove-Item Env:CGO_ENABLED -ErrorAction SilentlyContinue

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host " Release Complete!" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# 列出生成的文件
Get-ChildItem $PublishDir -Recurse -File | Where-Object { $_.Extension -match '\.(zip|tar\.gz)$' } | ForEach-Object {
    $size = [math]::Round($_.Length / 1MB, 2)
    $relPath = $_.FullName.Replace($ProjectRoot, "").TrimStart("\")
    Write-Host "  $relPath ($size MB)" -ForegroundColor White
}
