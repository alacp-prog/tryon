@echo off
chcp 65001 >nul
cd /d "%~dp0"
set /p MSG="Message de la mise a jour (ex: Sprint 3 recherche filtres stock) : "
if "%MSG%"=="" set MSG=Mise a jour
echo.
echo === Verification TypeScript...
call npx tsc --noEmit || (echo ERREUR TypeScript : corrigez avant de publier. & pause & exit /b 1)
echo.
echo === Publication de la mise a jour sur le canal preview...
call npx eas-cli@latest update --channel preview --message "%MSG%"
echo.
echo === Termine. Sur le telephone : fermez completement l'app puis rouvrez-la
echo === (2 fois si besoin) pour recevoir la mise a jour.
pause
