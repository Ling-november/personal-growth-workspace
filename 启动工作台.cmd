@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 24.14+ required.
  pause
  exit /b 1
)
if not exist node_modules\express (
  call npm.cmd ci
  if errorlevel 1 goto failed
)
if not exist dist\index.html (
  call npm.cmd run build
  if errorlevel 1 goto failed
)
node --env-file-if-exists=.env server/index.ts --open
if not errorlevel 1 exit /b 0
:failed
pause
