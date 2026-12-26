# Installs the real setup file quietly, starts the app from where it was put, and removes it.
$ErrorActionPreference = 'Stop'
Start-Process dist/MediaCenter-Setup.exe -ArgumentList '/S' -Wait
$exe = Get-ChildItem "$env:LOCALAPPDATA\Programs" -Recurse -Filter MediaCenter.exe | Select-Object -First 1
if (-not $exe) { throw 'not installed' }
"installed: $($exe.FullName)"
foreach ($d in 'Desktop', 'Programs') { $l = Join-Path ([Environment]::GetFolderPath($d)) 'מרכז המדיה.lnk'; if (-not (Test-Path $l)) { Get-ChildItem ([Environment]::GetFolderPath($d)); throw "no shortcut in $d" } }
'shortcuts: desktop and start menu'
$ff = Get-ChildItem $exe.DirectoryName -Recurse -Filter ffmpeg.exe; if (-not $ff) { throw 'ffmpeg.exe is missing' }
& $ff.FullName -version | Select-Object -First 1
$p = Start-Process $exe.FullName -PassThru; Start-Sleep 10
if ($p.HasExited) { throw 'the app closed by itself' }
"running, window: $((Get-Process MediaCenter | Where-Object MainWindowTitle | Select-Object -First 1).MainWindowTitle)"
Get-Process MediaCenter | Stop-Process -Force; Start-Sleep 2
$un = Get-ChildItem $exe.DirectoryName -Filter 'Uninstall*.exe' | Select-Object -First 1
Start-Process $un.FullName -ArgumentList '/S' -Wait; Start-Sleep 5
if (Test-Path $exe.FullName) { throw 'not removed' }; 'removed'
