@echo off
cd /d "%~dp0"
echo GuestDesk - leave this window open while testing. Close it to stop.
if not exist runtime\node.exe (
  echo Download and extract the Windows release ZIP first.
  pause
  exit /b 1
)
runtime\node.exe --no-warnings GuestDesk\server.cjs --open
if errorlevel 1 pause
