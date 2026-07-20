@echo off
setlocal
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 18 or later is required.
  echo Download it from https://nodejs.org/
  pause
  exit /b 1
)
echo Starting BBX Controller...
npm run dev
if errorlevel 1 pause
