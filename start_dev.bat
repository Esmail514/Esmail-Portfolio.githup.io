@echo off
cd /d "%~dp0"
title Esmail Portfolio Dev Server
echo Starting Portfolio Dev Server on http://localhost:3000 ...
call npm run dev
pause
