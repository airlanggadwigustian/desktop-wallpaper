@echo off
title Setup macos
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0..\setup.ps1" -App macos
echo.
pause
