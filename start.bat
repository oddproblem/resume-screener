@echo off
title Unthinkable HR Resume Screener - Launcher
color 0A

echo ========================================================
echo    Launching Unthinkable HR Resume Screener Project
echo ========================================================
echo.

:: Change directory to script folder
cd /d "%~dp0"

:: 1. Start Backend Server in a new window
echo [1/3] Starting Backend Server (Port 5000)...
start "Unthinkable - Backend Server (Port 5000)" cmd /k "cd /d "%~dp0server" && node --env-file=.env index.js"

:: 2. Wait 2 seconds for server DB connection
timeout /t 2 /nobreak >nul

:: 3. Start Frontend Client in a new window
echo [2/3] Starting Frontend Client (Port 5173)...
start "Unthinkable - Frontend Client (Port 5173)" cmd /k "cd /d "%~dp0client" && npm run dev"

:: 4. Open Browser
timeout /t 3 /nobreak >nul
echo [3/3] Opening App in Web Browser (http://localhost:5173)...
start http://localhost:5173

echo.
echo ========================================================
echo    SUCCESS! Both Client & Backend Servers are running.
echo    - Frontend: http://localhost:5173
echo    - Backend:  http://localhost:5000
echo    Close the terminal windows to stop the servers.
echo ========================================================
echo.
pause
