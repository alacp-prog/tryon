@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === ETAPE UNIQUE : activer les mises a jour a distance (EAS Update)
echo.
echo === Compte Expo connecte :
call npx eas-cli@latest whoami || call npx eas-cli@latest login
echo.
echo === 1/3 Installation de expo-updates (version compatible SDK)...
call npx expo install expo-updates
echo.
echo === 2/3 Configuration EAS Update (url, runtimeVersion, channels dans eas.json)...
call npx eas-cli@latest update:configure
echo.
echo === 3/3 Nouveau build preview (le DERNIER necessaire pour ce code natif)...
call npx eas-cli@latest build --platform android --profile preview
echo.
echo === Termine. Installez ce nouvel APK une fois sur le telephone.
echo === Ensuite, utilisez publier-mise-a-jour.bat : plus besoin de build.
pause
