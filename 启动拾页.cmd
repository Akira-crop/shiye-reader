@echo off
cd /d "%~dp0"
if not exist dist\index.html (
  set "NO_PROXY=registry.npmjs.org,127.0.0.1,localhost"
  if not exist node_modules\vite (
    call npm ci
    if errorlevel 1 goto failed
  )
  call npm run build
  if errorlevel 1 goto failed
)
node server.mjs --open
if not errorlevel 1 exit /b
:failed
pause
