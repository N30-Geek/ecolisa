@echo off
title ECOLISA - Console d'Execution
cls
echo ======================================================================
echo    ECOLISA - ERP Scolaire Enterprise (Offline-First EPST RDC)
echo ======================================================================
echo.
echo [1/2] Initialisation du moteur SQLite local...
echo [2/2] Lancement de la fenetre native Electron Desktop...
echo.
cd /d "%~dp0"
"node_modules\electron\dist\electron.exe" .
pause
