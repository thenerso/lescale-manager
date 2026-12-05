@echo off
chcp 65001 >nul
title L'ESCALE Manager
cd /d "%~dp0"
rem Déjà lancé ? On ouvre simplement l'application.
powershell -NoProfile -Command "try { Invoke-WebRequest http://localhost:3100/login -UseBasicParsing -TimeoutSec 3 | Out-Null; exit 0 } catch { exit 1 }"
if %errorlevel%==0 (
  start "" http://localhost:3100
  exit /b
)
if not exist node_modules (
  echo Premiere installation, patientez quelques minutes...
  call npm ci --no-audit --no-fund || goto erreur
)
if not exist .next\BUILD_ID (
  echo Preparation de l'application...
  call npm run build || goto erreur
)
start "" /b cmd /c "timeout /t 12 >nul & start http://localhost:3100"
call npm run local
goto fin
:erreur
echo.
echo Une erreur est survenue. Copiez le message ci-dessus et envoyez-le a Claude.
pause
:fin
