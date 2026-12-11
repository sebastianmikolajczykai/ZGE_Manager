@echo off
rem Uruchamia Program Manager i otwiera go w przegladarce.
rem Wystarczy kliknac dwa razy. Jesli program juz dziala, tylko otwiera przegladarke.
setlocal
rem Ten plik celowo nie ma polskich liter: cmd zle je czyta na Windowsie z inna strona kodowa.
cd /d "%~dp0"
if not defined PORT set "PORT=3000"
set "ADRES=http://localhost:%PORT%"
rem Ile sekund czekac na start programu (pierwszy start po wlaczeniu laptopa bywa wolny).
set "MAKS_SEKUND=90"
rem Z autostartu (po wlaczeniu komputera) czekamy dluzej: Windows dopiero sie uruchamia.
if /i "%~1"=="/autostart" set "MAKS_SEKUND=300"
set "ZGE_STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"

where node >nul 2>nul
if errorlevel 1 (
  echo Brakuje programu Node.js. Zainstaluj go ze strony https://nodejs.org ^(wersja LTS^) i sprobuj ponownie.
  goto :blad
)

curl.exe -s -f -o nul "%ADRES%/health"
if not errorlevel 1 goto :otworz

if not exist "node_modules\" (
  echo Pierwsze uruchomienie: instaluje potrzebne pliki. To potrwa kilka minut...
  call npm ci
  if errorlevel 1 (
    echo Instalacja sie nie udala. Sprawdz polaczenie z internetem i sprobuj ponownie.
    goto :blad
  )
)

if not exist "dane\" mkdir dane
rem Dziennik uruchomien: gdyby program nie wstal, widac kiedy i skad go uruchamiano.
>> "dane\uruchomienia.log" echo %date% %time% start %~1
rem Ikonki na pulpicie tworza sie same przy pierwszym uruchomieniu tej wersji (potem juz nie, gdyby ktos je skasowal celowo).
if not exist "dane\ikonki-program-manager.txt" (
  call "Ikonki na pulpicie.bat" /cicho >nul 2>nul && > "dane\ikonki-program-manager.txt" echo %date% %time%
)
rem Aktualizacja ze starej nazwy: stary skrot w autostarcie zamieniamy na nowy (ta sama funkcja, nowa nazwa).
if exist "%ZGE_STARTUP%\ZGE Menedzer.lnk" (
  set "ZGE_FOLDER=%~dp0"
  powershell -NoProfile -ExecutionPolicy Bypass -Command "$s = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $env:ZGE_STARTUP 'Program Manager.lnk')); $s.TargetPath = Join-Path $env:ZGE_FOLDER 'Uruchom program.bat'; $s.Arguments = '/autostart'; $s.IconLocation = $env:ZGE_FOLDER + 'ikony\uruchom.ico,0'; $s.WorkingDirectory = $env:ZGE_FOLDER; $s.WindowStyle = 7; $s.Save()" >nul 2>nul && del "%ZGE_STARTUP%\ZGE Menedzer.lnk"
)
echo Uruchamiam Program Manager...
rem "node --import tsx" (a nie npx) zostawia oknu ten tytul.
start "Program Manager - nie zamykaj tego okna" /min cmd /c "node --import tsx src/server.ts >> dane\serwer.log 2>&1"

set /a SEKUNDY=0
:czekaj
rem ping = pauza na ok. 1 sekunde (dziala takze bez klawiatury, np. przy starcie Windowsa)
ping -n 2 127.0.0.1 >nul
curl.exe -s -f -o nul "%ADRES%/health"
if not errorlevel 1 goto :otworz
set /a SEKUNDY+=1
if %SEKUNDY% lss %MAKS_SEKUND% goto :czekaj
>> "dane\uruchomienia.log" echo %date% %time% nie wystartowal po %MAKS_SEKUND% s
echo Program nie wystartowal. Szczegoly sa w pliku dane\serwer.log
goto :blad

:otworz
if not defined ZGE_BEZ_PRZEGLADARKI start "" "%ADRES%"
exit /b 0

:blad
if not defined ZGE_BEZ_PAUZY pause
exit /b 1
