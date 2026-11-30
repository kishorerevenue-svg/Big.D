@echo off
rem Habit AI: links this PC's brain (Ollama) to the Habit server (version 2: the PC helper, normal HTTPS, no SSH, no open ports).
rem It fetches the newest helper each time it starts. Close this window to stop the link.
title Habit home brain - keep this window open
curl -s -f -o "%TEMP%\habit-helper.ps1" https://raw.githubusercontent.com/kishorerevenue-svg/Big.D/main/pc/habit-helper.ps1
if not exist "%TEMP%\habit-helper.ps1" (
  echo Could not download the helper. Check the internet and try again.
  pause
  exit /b
)
:loop
powershell -NoProfile -ExecutionPolicy Bypass -File "%TEMP%\habit-helper.ps1"
echo The helper stopped. Starting again in 10 seconds...
timeout /t 10 >nul
goto loop