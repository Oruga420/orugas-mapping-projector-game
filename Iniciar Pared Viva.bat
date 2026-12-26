@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Pared Viva
where node >nul 2>nul || (echo Falta Node 20 o mas nuevo: https://nodejs.org & pause & exit /b 1)
node servidor.mjs --remoto --abrir
pause
