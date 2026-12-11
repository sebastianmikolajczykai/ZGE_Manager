@echo off
rem Tworzy na pulpicie trzy ikonki: "ZGE Menedzer" (uruchom), "ZGE zamknij" i "ZGE uruchom ponownie".
rem Robi to samo przy pierwszym uruchomieniu programu; ten plik przydaje sie, gdy ktos skasuje ikonki.
rem Wszystko w tym pliku bez polskich liter: cmd i skroty zle je czytaja na Windowsie z inna strona kodowa.
setlocal
rem /cicho: bez pauzy na koncu (gdy wola go "Uruchom ZGE.bat").
if /i "%~1"=="/cicho" set "ZGE_BEZ_PAUZY=1"
set "ZGE_FOLDER=%~dp0"
rem ZGE_PULPIT: inny folder zamiast pulpitu (tylko do testow).
powershell -NoProfile -ExecutionPolicy Bypass -Command "$d = if ($env:ZGE_PULPIT) { $env:ZGE_PULPIT } else { [Environment]::GetFolderPath('Desktop') }; $w = New-Object -ComObject WScript.Shell; foreach ($p in @(@('ZGE Menedzer', 'Uruchom ZGE.bat', 'zge-uruchom.ico'), @('ZGE zamknij', 'Zatrzymaj ZGE.bat', 'zge-zamknij.ico'), @('ZGE uruchom ponownie', 'Uruchom ponownie ZGE.bat', 'zge-uruchom-ponownie.ico'))) { $s = $w.CreateShortcut((Join-Path $d ($p[0] + '.lnk'))); $s.TargetPath = Join-Path $env:ZGE_FOLDER $p[1]; $s.WorkingDirectory = $env:ZGE_FOLDER; $s.IconLocation = (Join-Path $env:ZGE_FOLDER ('ikony\' + $p[2])) + ',0'; $s.WindowStyle = 1; $s.Save() }"
if errorlevel 1 (
  echo Nie udalo sie utworzyc ikonek na pulpicie.
  if not defined ZGE_BEZ_PAUZY pause
  exit /b 1
)
echo Na pulpicie sa ikonki: "ZGE Menedzer", "ZGE zamknij" i "ZGE uruchom ponownie".
if not defined ZGE_BEZ_PAUZY pause
exit /b 0
