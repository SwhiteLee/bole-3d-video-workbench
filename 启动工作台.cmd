@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules\.bin\vite.cmd" (
  call npm ci
  if errorlevel 1 goto failed
)
echo http://127.0.0.1:5230/
call npm run dev
if not errorlevel 1 exit /b
:failed
echo Check Node.js and port 5230. If the studio is already running, open http://127.0.0.1:5230/
pause
exit /b 1
