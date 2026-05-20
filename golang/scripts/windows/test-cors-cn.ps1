# CORS测试脚本 (PowerShell)
# 使用方法: .\scripts\windows\test-cors-cn.ps1

# 设置控制台编码为UTF-8
chcp 65001 > $null
$OutputEncoding = [Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host ""
Write-Host "=== CORS配置测试 ===" -ForegroundColor Cyan
Write-Host ""

# 定义颜色输出函数
function Write-Success { param($msg) Write-Host $msg -ForegroundColor Green }
function Write-Fail { param($msg) Write-Host $msg -ForegroundColor Red }
function Write-Info { param($msg) Write-Host $msg -ForegroundColor Yellow }

# 测试1: 服务器健康检查
Write-Info "1. 测试服务器健康检查..."
try {
    $response = Invoke-RestMethod -Uri "http://localhost:3000/api/health" -Method Get -ErrorAction Stop
    if ($response.success) {
        Write-Success "   [成功] 服务器运行正常"
    } else {
        Write-Fail "   [失败] 服务器响应异常"
    }
} catch {
    Write-Fail "   [失败] 服务器未响应"
}
Write-Host ""

# 测试2: OPTIONS预检请求
Write-Info "2. 测试OPTIONS预检请求..."
try {
    $headers = @{
        "Origin" = "http://localhost:5173"
        "Access-Control-Request-Method" = "GET"
    }
    $response = Invoke-WebRequest -Uri "http://localhost:3000/api/agents" -Method Options -Headers $headers -ErrorAction Stop
    $statusCode = $response.StatusCode
    if ($statusCode -eq 204 -or $statusCode -eq 200) {
        Write-Success "   [成功] OPTIONS请求成功 (HTTP $statusCode)"
    } else {
        Write-Fail "   [失败] OPTIONS请求失败 (HTTP $statusCode)"
    }
} catch {
    Write-Fail "   [失败] OPTIONS请求失败"
}
Write-Host ""

# 测试3: GET请求CORS头
Write-Info "3. 测试GET请求CORS头..."
try {
    $headers = @{ "Origin" = "http://localhost:5173" }
    $response = Invoke-WebRequest -Uri "http://localhost:3000/api/agents" -Method Get -Headers $headers -ErrorAction Stop

    $corsHeader = $null
    if ($response.Headers.ContainsKey("Access-Control-Allow-Origin")) {
        $corsHeader = $response.Headers["Access-Control-Allow-Origin"]
    }

    if ($corsHeader) {
        Write-Success "   [成功] CORS头存在: $corsHeader"
    } else {
        Write-Fail "   [失败] 缺少CORS头"
    }
} catch {
    Write-Fail "   [失败] GET请求失败: $($_.Exception.Message)"
}
Write-Host ""

# 测试4: 完整GET请求
Write-Info "4. 测试完整GET请求..."
try {
    $headers = @{ "Origin" = "http://localhost:5173" }
    $response = Invoke-WebRequest -Uri "http://localhost:3000/api/agents" -Method Get -Headers $headers -ErrorAction Stop
    $statusCode = $response.StatusCode

    if ($statusCode -eq 200) {
        Write-Success "   [成功] GET请求成功 (HTTP $statusCode)"

        # 检查返回的数据
        $content = $response.Content | ConvertFrom-Json
        if ($content.success) {
            $count = if ($content.data) { $content.data.Count } else { 0 }
            Write-Host "   数据: 返回 $count 个智能体" -ForegroundColor Gray
        }
    } else {
        Write-Fail "   [失败] GET请求失败 (HTTP $statusCode)"
    }
} catch {
    Write-Fail "   [失败] GET请求失败"
}
Write-Host ""

Write-Host "=== 测试完成 ===" -ForegroundColor Cyan
Write-Host ""
