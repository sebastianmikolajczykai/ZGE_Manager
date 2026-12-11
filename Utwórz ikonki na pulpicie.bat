@echo off
rem Tworzy na pulpicie dwie ikonki: "ZGE Menedzer" (uruchom) i "ZGE uruchom ponownie" (gdy program sie zawiesi lub wylaczy).
rem Wszystko w tym pliku bez polskich liter: cmd i skroty zle je czytaja na Windowsie z inna strona kodowa.
setlocal
set "ZGE_FOLDER=%~dp0"
rem ZGE_PULPIT: inny folder zamiast pulpitu (tylko do testow).
powershell -NoProfile -ExecutionPolicy Bypass -Command "$d = if ($env:ZGE_PULPIT) { $env:ZGE_PULPIT } else { [Environment]::GetFolderPath(Desktop) }; $w = New-Object -ComObject WScript.Shell; foreach ($p in @(@(ZGE Menedzer, Uruchom ZGE.bat), @(ZGE uruchom ponownie, Uruchom ponownie ZGE.bat))) { $s = $w.CreateShortcut((Join-Path $d ($p[0] + .lnk))); $s.TargetPath = Join-Path $env:ZGE_FOLDER $p[1]; $s.WorkingDirectory = $env:ZGE_FOLDER; $s.WindowStyle = 7; $s.Save() }"
if errorlevel 1 (
  echo Nie udalo sie utworzyc ikonek na pulpicie.
  if not defined ZGE_BEZ_PAUZY pause
  exit /b 1
)
echo Na pulpicie sa ikonki "ZGE Menedzer" i "ZGE uruchom ponownie".
if not defined ZGE_BEZ_PAUZY pause
exit /b 0
