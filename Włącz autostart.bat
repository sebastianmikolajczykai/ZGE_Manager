@echo off
rem Dodaje Program Manager do autostartu Windowsa: program uruchomi sie sam po zalogowaniu.
rem Cofniecie: "Wylacz autostart.bat".
setlocal
set "ZGE_CEL=%~dp0Uruchom program.bat"
set "ZGE_FOLDER=%~dp0"
set "ZGE_STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "ZGE_SKROT=%ZGE_STARTUP%\Program Manager.lnk"
if not exist "%ZGE_STARTUP%\" mkdir "%ZGE_STARTUP%"
rem Stary skrot sprzed zmiany nazwy (11.12.2026): usuwamy, zeby program nie startowal dwa razy.
if exist "%ZGE_STARTUP%\ZGE Menedzer.lnk" del "%ZGE_STARTUP%\ZGE Menedzer.lnk"
rem Wszystko w tym pliku bez polskich liter: cmd i skroty zle je czytaja na Windowsie z inna strona kodowa.
rem Skrot tworzy PowerShell; sciezki ida przez zmienne, wiec spacje i polskie litery nie przeszkadzaja.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s = (New-Object -ComObject WScript.Shell).CreateShortcut($env:ZGE_SKROT); $s.TargetPath = $env:ZGE_CEL; $s.Arguments = '/autostart'; $s.IconLocation = $env:ZGE_FOLDER + 'ikony\uruchom.ico,0'; $s.WorkingDirectory = $env:ZGE_FOLDER; $s.WindowStyle = 7; $s.Save()"
if errorlevel 1 (
  echo Nie udalo sie wlaczyc autostartu.
  if not defined ZGE_BEZ_PAUZY pause
  exit /b 1
)
echo Autostart wlaczony: Program Manager uruchomi sie sam po wlaczeniu komputera.
if not defined ZGE_BEZ_PAUZY pause
exit /b 0
