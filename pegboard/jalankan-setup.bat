@echo off
title Setup pegboard
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0..\setup.ps1" -App pegboard
echo.
pause
