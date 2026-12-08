@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo First run: installing, this takes a minute...
  call npm install --no-fund --no-audit
)
start "" /b cmd /c "npx electron ."
