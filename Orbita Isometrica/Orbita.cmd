@echo off
chcp 65001 >nul
title Orbita
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Falta Node.js. Descargalo en https://nodejs.org y vuelve a abrir este archivo.
  echo.
  pause
  exit /b 1
)
node "servidor\oficina.mjs"
if errorlevel 1 pause
