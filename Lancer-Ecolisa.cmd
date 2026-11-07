@echo off
TITLE ECOLISA - ERP Scolaire Enterprise
cd /d "%~dp0"
set ELECTRON_RUN_AS_NODE=
if not exist "dist\index.html" (
  echo Premier lancement : compilation de l'application...
  call npm.cmd run build
)
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0."
exit
