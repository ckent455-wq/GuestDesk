@echo off
cd /d "%~dp0"
if exist GuestDesk.exe (
  GuestDesk.exe
) else (
  echo Run the standalone GuestDesk Setup EXE from GitHub Releases.
  pause
)
