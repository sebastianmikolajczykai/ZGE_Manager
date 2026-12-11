@echo off
rem Tworzy na pulpicie trzy ikonki: "Program Manager" (uruchom), "Program Manager - zamknij" i "Program Manager - uruchom ponownie".
rem Robi to samo przy pierwszym uruchomieniu programu; ten plik przydaje sie, gdy ktos skasuje ikonki.
rem Usuwa tez stare ikonki sprzed zmiany nazwy (11.12.2026).
rem Wszystko w tym pliku bez polskich liter: cmd i skroty zle je czytaja na Windowsie z inna strona kodowa.
setlocal
rem /cicho: bez pauzy na koncu (gdy wola go "Uruchom program.bat").
if /i "%~1"=="/cicho" set "ZGE_BEZ_PAUZY=1"
set "ZGE_FOLDER=%~dp0"
rem ZGE_PULPIT: inny folder zamiast pulpitu (tylko do testow).
powershell -NoProfile -ExecutionPolicy Bypass -Command "$d = if ($env:ZGE_PULPIT) { $env:ZGE_PULPIT } else { [Environment]::GetFolderPath('Desktop') }; foreach ($o in @('ZGE Menedzer.lnk', 'ZGE zamknij.lnk', 'ZGE uruchom ponownie.lnk')) { Remove-Item -LiteralPath (Join-Path $d $o) -ErrorAction SilentlyContinue }; $w = New-Object -ComObject WScript.Shell; foreach ($p in @(@('Program Manager', 'Uruchom program.bat', 'uruchom.ico'), @('Program Manager - zamknij', 'Zatrzymaj program.bat', 'zamknij.ico'), @('Program Manager - uruchom ponownie', 'Uruchom ponownie program.bat', 'uruchom-ponownie.ico'))) { $s = $w.CreateShortcut((Join-Path $d ($p[0] + '.lnk'))); $s.TargetPath = Join-Path $env:ZGE_FOLDER $p[1]; $s.WorkingDirectory = $env:ZGE_FOLDER; $s.IconLocation = (Join-Path $env:ZGE_FOLDER ('ikony\' + $p[2])) + ',0'; $s.WindowStyle = 1; $s.Save() }"
if errorlevel 1 (
  echo Nie udalo sie utworzyc ikonek na pulpicie.
  if not defined ZGE_BEZ_PAUZY pause
  exit /b 1
)
echo Na pulpicie sa ikonki: "Program Manager", "Program Manager - zamknij" i "Program Manager - uruchom ponownie".
if not defined ZGE_BEZ_PAUZY pause
exit /b 0
