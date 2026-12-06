@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === Compte Expo connecte :
call npx eas-cli@latest whoami || call npx eas-cli@latest login
echo.
echo === Lancement du build EAS preview (APK Android)...
call npx eas-cli@latest build --platform android --profile preview
echo.
echo === Termine. Le lien de telechargement de l'APK est affiche ci-dessus.
pause
