@echo off
chcp 65001 > nul

echo.
echo ================================================
echo            CORS Configuration Test
echo ================================================
echo.
echo Select language / 选择语言:
echo   1. English
echo   2. 中文
echo.
set /p choice="Enter your choice (1 or 2): "

if "%choice%"=="1" (
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0test-cors.ps1"
) else if "%choice%"=="2" (
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0test-cors-cn.ps1"
) else (
    echo Invalid choice. Running English version...
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0test-cors.ps1"
)

echo.
pause
