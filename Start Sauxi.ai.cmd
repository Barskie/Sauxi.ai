@echo off
cd /d "%~dp0"
if not defined AVATAR_STUDIO_PORT set AVATAR_STUDIO_PORT=4318
node sauxi.mjs start
if errorlevel 1 (
  pause
  exit /b 1
)
start "" "http://127.0.0.1:%AVATAR_STUDIO_PORT%/studio"
