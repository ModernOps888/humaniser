@echo off
title Humaniser v2.6 — Local Desktop Server
echo ============================================================================
echo   HUMANISER v2.6 — 100%% Client-Side AI Text Humanizer ^& Detector
echo   Opening http://127.0.0.1:3000 in your default browser...
echo ============================================================================
start http://127.0.0.1:3000
where python >nul 2>nul
if %ERRORLEVEL% EQU 0 (
  python -m http.server 3000 --bind 127.0.0.1
  goto :eof
)
where node >nul 2>nul
if %ERRORLEVEL% EQU 0 (
  npm start
  goto :eof
)
echo Either Python 3 or Node.js is required to serve ES modules locally.
pause
