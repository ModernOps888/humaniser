@echo off
setlocal
title Humaniser v2.6 - Local Desktop Server
echo ============================================================================
echo   HUMANISER v2.6 - 100%% Client-Side AI Text Humanizer ^& Detector
echo ============================================================================

where node >nul 2>nul
if errorlevel 1 goto :try_python
node --version >nul 2>nul
if errorlevel 1 goto :try_python
echo   Starting local Node.js server on http://127.0.0.1:3000 ...
start "" /b cmd /c "timeout /t 1 /nobreak >nul & start http://127.0.0.1:3000"
call npm start
goto :eof

:try_python
where python >nul 2>nul
if errorlevel 1 goto :no_runtime
python --version >nul 2>nul
if errorlevel 1 goto :no_runtime
echo   Starting local Python HTTP server on http://127.0.0.1:3000 ...
start "" /b cmd /c "timeout /t 1 /nobreak >nul & start http://127.0.0.1:3000"
python -m http.server 3000 --bind 127.0.0.1
goto :eof

:no_runtime
echo Either Node.js or Python 3 is required to serve ES modules locally.
pause
