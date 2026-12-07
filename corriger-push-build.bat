@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo === 1/6 Mise a jour des dependances (expo-mediapipe-pose 0.4.0)...
call npm install --no-audit --no-fund || goto :erreur

echo.
echo === 2/6 Verifications (TypeScript, lint, tests)...
call npx tsc --noEmit || goto :erreur
call npx expo lint || goto :erreur
call npx jest || goto :erreur

echo.
echo === 3/6 Suppression de l'ancien ecran de cle Remove.bg...
if exist "src\components\studio\api-key-sheet.tsx" git rm -q "src/components/studio/api-key-sheet.tsx"

echo.
echo === 4/6 Commit...
git add -A || goto :erreur
git commit -m "fix(build): build EAS Android stable et Studio sans Remove.bg" -m "- expo-mediapipe-pose 0.4.0 (supporte officiellement Expo 58 / RN 0.88), suppression des overrides npm" -m "- build Android limite a arm64-v8a (moitie moins de C++ a compiler sur le builder EAS)" -m "- Kotlin : parametre catch nomme (ignored) au lieu de _" -m "- permission RECORD_AUDIO bloquee (l'app n'enregistre pas de son)" -m "- Studio : detourage sur l'appareil a la place de l'API Remove.bg fermee" -m "- README du projet, version 1.2.0" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -m "Claude-Session: https://claude.ai/code/session_01V68TwzWVnxuNfRpXQhy5UA" || goto :erreur

echo.
echo === 5/6 Push sur GitHub (branche feat/sprint-4-5)...
git push -u origin feat/sprint-4-5 || goto :erreur

echo.
echo === 6/6 Build EAS Android (profil preview, APK)...
call npx eas-cli@latest whoami || call npx eas-cli@latest login
call npx eas-cli@latest build --platform android --profile preview --no-wait || goto :erreur

echo.
echo === Termine. Le lien du build EAS est affiche ci-dessus.
pause
exit /b 0

:erreur
echo.
echo === ERREUR : l'etape ci-dessus a echoue. Rien n'a ete pousse ou lance apres elle.
pause
exit /b 1
