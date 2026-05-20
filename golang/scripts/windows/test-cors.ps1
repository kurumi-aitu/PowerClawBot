# CORS Test Script for PowerShell
# Usage: .\scripts\windows\test-cors.ps1

# Set console encoding to UTF-8
chcp 65001 > $null
$OutputEncoding = [Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host ""
Write-Host "=== CORS Configuration Test ===" -ForegroundColor Cyan
Write-Host ""

# Define color output functions
function Write-Success { param($msg) Write-Host $msg -ForegroundColor Green }
function Write-Error { param($msg) Write-Host $msg -ForegroundColor Red }
function Write-Info { param($msg) Write-Host $msg -ForegroundColor Yellow }

# Test 1: Server Health Check
Write-Info "1. Server Health Check..."
try {
    $response = Invoke-RestMethod -Uri "http://localhost:3000/api/health" -Method Get -ErrorAction Stop
    if ($response.success) {
        Write-Success "   [OK] Server is running"
    } else {
        Write-Error "   [FAIL] Server response error"
    }
} catch {
    Write-Error "   [FAIL] Server not responding"
}
Write-Host ""

# Test 2: OPTIONS Preflight Request
Write-Info "2. OPTIONS Preflight Request..."
try {
    $headers = @{
        "Origin" = "http://localhost:5173"
        "Access-Control-Request-Method" = "GET"
    }
    $response = Invoke-WebRequest -Uri "http://localhost:3000/api/agents" -Method Options -Headers $headers -ErrorAction Stop
    $statusCode = $response.StatusCode
    if ($statusCode -eq 204 -or $statusCode -eq 200) {
        Write-Success "   [OK] OPTIONS request success (HTTP $statusCode)"
    } else {
        Write-Error "   [FAIL] OPTIONS request failed (HTTP $statusCode)"
    }
} catch {
    Write-Error "   [FAIL] OPTIONS request failed"
}
Write-Host ""

# Test 3: GET Request CORS Headers
Write-Info "3. GET Request CORS Headers..."
try {
    $headers = @{ "Origin" = "http://localhost:5173" }
    $response = Invoke-WebRequest -Uri "http://localhost:3000/api/agents" -Method Get -Headers $headers -ErrorAction Stop

    $corsHeader = $null
    if ($response.Headers.ContainsKey("Access-Control-Allow-Origin")) {
        $corsHeader = $response.Headers["Access-Control-Allow-Origin"]
    }

    if ($corsHeader) {
        Write-Success "   [OK] CORS header exists: $corsHeader"
    } else {
        Write-Error "   [FAIL] CORS header missing"
    }
} catch {
    Write-Error "   [FAIL] GET request failed: $($_.Exception.Message)"
}
Write-Host ""

# Test 4: Complete GET Request
Write-Info "4. Complete GET Request..."
try {
    $headers = @{ "Origin" = "http://localhost:5173" }
    $response = Invoke-WebRequest -Uri "http://localhost:3000/api/agents" -Method Get -Headers $headers -ErrorAction Stop
    $statusCode = $response.StatusCode

    if ($statusCode -eq 200) {
        Write-Success "   [OK] GET request success (HTTP $statusCode)"

        # Check returned data
        $content = $response.Content | ConvertFrom-Json
        if ($content.success) {
            $count = if ($content.data) { $content.data.Count } else { 0 }
            Write-Host "   Data: Returned $count agents" -ForegroundColor Gray
        }
    } else {
        Write-Error "   [FAIL] GET request failed (HTTP $statusCode)"
    }
} catch {
    Write-Error "   [FAIL] GET request failed"
}
Write-Host ""

Write-Host "=== Test Complete ===" -ForegroundColor Cyan
Write-Host ""
