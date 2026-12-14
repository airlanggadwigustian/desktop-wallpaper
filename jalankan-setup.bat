@echo off
title Setup Desktop Wallpaper
echo Pilih wallpaper yang mau di-build dan dijalankan:
echo   1. Pegboard Wallpaper
echo   2. Mac Style Wallpaper
choice /c 12 /n /m "Ketik 1 atau 2: "
if errorlevel 2 (set APP=macos) else (set APP=pegboard)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1" -App %APP%
echo.
pause
