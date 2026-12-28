@echo off
rem Doble clic: prepara la oficina la primera vez y la abre (scripts/oficina.mjs).
rem Solo ASCII: cmd.exe lee este archivo con la pagina de codigos de la consola.
title Oficina NVIDIA - cierra esta ventana para cerrarla
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto nonode
chcp 65001 >nul
node scripts\oficina.mjs %*
if errorlevel 1 pause
exit /b

:nonode
echo Falta Node.js 22 o posterior. Descargalo en https://nodejs.org y vuelve a abrir este archivo.
pause
exit /b 1
