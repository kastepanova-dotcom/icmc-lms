@echo off
cd /d "%~dp0"
node --no-warnings seed.js --reset
echo.
echo Demo data restored.
pause
