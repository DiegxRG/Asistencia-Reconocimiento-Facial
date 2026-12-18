@echo off
cd /d "%~dp0"
pwsh.exe -NoProfile -File "%~dp0scripts\reparar-wifiman.ps1"
if errorlevel 1 (
  pause
  exit /b 1
)
call "%~dp0Iniciar TRENER.cmd"
