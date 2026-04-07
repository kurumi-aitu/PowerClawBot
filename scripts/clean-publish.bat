@echo off
echo Cleaning publish directory...
cd /d "%~dp0.."
if exist publish (
    rmdir /s /q publish 2>nul
    if exist publish (
        echo Retrying with PowerShell...
        powershell -Command "Remove-Item -Path 'publish' -Recurse -Force -ErrorAction SilentlyContinue"
    )
)
echo Done!
