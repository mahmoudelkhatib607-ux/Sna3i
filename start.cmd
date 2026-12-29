@echo off
rem Double-cliquez ce fichier (ou lancez start.cmd) pour démarrer YedPro : voir start.ps1 et README.md.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" %*
if errorlevel 1 pause
