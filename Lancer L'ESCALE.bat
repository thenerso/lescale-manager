@echo off
title L'ESCALE Manager
cd /d "%~dp0"
if not exist node_modules (
  echo Premiere installation, patientez quelques minutes...
  call npm ci --no-audit --no-fund || goto erreur
)
if not exist .next\BUILD_ID (
  echo Preparation de l'application...
  call npm run build || goto erreur
)
start "" /b cmd /c "timeout /t 12 >nul & start http://localhost:3000"
call npm run local
goto fin
:erreur
echo.
echo Une erreur est survenue. Copiez le message ci-dessus et envoyez-le a Claude.
pause
:fin
