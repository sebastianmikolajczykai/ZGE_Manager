@echo off
rem Uruchamia Program Manager od nowa: zamyka stary (takze zawieszony) i wlacza nowy. Bez restartu komputera.
rem Ten plik celowo nie ma polskich liter: cmd zle je czyta na Windowsie z inna strona kodowa.
setlocal
cd /d "%~dp0"
if not defined PORT set "PORT=3000"
rem Ile sekund czekac, az stary program zwolni port.
set "MAKS_SEKUND=15"
echo Zamykam Program Manager...
set "PAUZA=%ZGE_BEZ_PAUZY%"
set "ZGE_BEZ_PAUZY=1"
call "Zatrzymaj program.bat"
set "ZGE_BEZ_PAUZY=%PAUZA%"
set /a SEKUNDY=0
:czekaj
netstat -ano | findstr "LISTENING" | findstr /c:"127.0.0.1:%PORT% " >nul
if errorlevel 1 goto :start
rem ping = pauza na ok. 1 sekunde
ping -n 2 127.0.0.1 >nul
set /a SEKUNDY+=1
if %SEKUNDY% lss %MAKS_SEKUND% goto :czekaj
echo Stary program nie chce sie zamknac. Uruchom ponownie komputer.
if not defined ZGE_BEZ_PAUZY pause
exit /b 1
:start
echo Uruchamiam Program Manager od nowa...
call "Uruchom program.bat"
exit /b %errorlevel%
