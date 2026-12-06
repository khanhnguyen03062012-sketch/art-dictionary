@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel%==0 (
  start "ART DICTIONARY" http://localhost:8000
  py -m http.server 8000
) else (
  where python >nul 2>nul
  if %errorlevel%==0 (
    start "ART DICTIONARY" http://localhost:8000
    python -m http.server 8000
  ) else (
    echo Python 3 chua duoc cai dat. Cai Python hoac chay: npx serve .
    pause
  )
)
endlocal
