@echo off
rem Usuwa Program Manager z autostartu Windowsa. Program nadal mozna uruchomic ikonka lub plikiem "Uruchom program.bat".
setlocal
set "ZGE_STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "ZNALEZIONO="
rem Takze stary skrot sprzed zmiany nazwy (11.12.2026).
for %%s in ("Program Manager.lnk" "ZGE Menedzer.lnk") do (
  if exist "%ZGE_STARTUP%\%%~s" (
    del "%ZGE_STARTUP%\%%~s"
    set "ZNALEZIONO=1"
  )
)
if defined ZNALEZIONO (echo Autostart wylaczony.) else (echo Autostart nie byl wlaczony.)
if not defined ZGE_BEZ_PAUZY pause
exit /b 0
