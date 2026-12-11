@echo off
rem Nerd Astro - double-click to install all plugins into Siril (Windows)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
pause
