@echo off
rem Zatrzymuje dzialajacy Program Manager (np. przed przywroceniem kopii bazy).
setlocal
if not defined PORT set "PORT=3000"
set "ZNALEZIONO="
for /f "tokens=5" %%p in ('netstat -ano ^| findstr "LISTENING" ^| findstr /c:"127.0.0.1:%PORT% "') do (
  taskkill /PID %%p /T /F >nul 2>nul
  set "ZNALEZIONO=1"
)
if defined ZNALEZIONO (echo Program Manager zostal zatrzymany.) else (echo Program Manager nie byl uruchomiony.)
rem Okno zamyka sie samo po 5 sekundach (np. po kliknieciu ikonki "Program Manager - zamknij").
if not defined ZGE_BEZ_PAUZY timeout /t 5 >nul
exit /b 0
