@echo off
cd /d "%~dp0"
if not exist node_modules call npm install --no-fund --no-audit
start "" /b cmd /c "npx electron . --mock"
