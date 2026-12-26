# Installs the real setup file quietly, starts the app from where it was put, and removes it.
$ErrorActionPreference = 'Stop'
Start-Process dist/MediaCenter-Setup.exe -ArgumentList '/S' -Wait
$exe = Get-ChildItem "$env:LOCALAPPDATA\Programs" -Recurse -Filter MediaCenter.exe | Select-Object -First 1
if (-not $exe) { throw 'not installed' }
"installed: $($exe.FullName)"
$link = Get-ChildItem ([Environment]::GetFolderPath('Desktop')), ([Environment]::GetFolderPath('Programs')) -Recurse -Filter *.lnk | Where-Object { (New-Object -ComObject WScript.Shell).CreateShortcut($_.FullName).TargetPath -eq $exe.FullName }
"shortcuts: $($link.Count)"; if ($link.Count -lt 1) { throw 'no shortcut' }
$ff = Get-ChildItem $exe.DirectoryName -Recurse -Filter ffmpeg.exe; if (-not $ff) { throw 'ffmpeg.exe is missing' }
& $ff.FullName -version | Select-Object -First 1
$p = Start-Process $exe.FullName -PassThru; Start-Sleep 10
if ($p.HasExited) { throw 'the app closed by itself' }
"running, window: $((Get-Process MediaCenter | Where-Object MainWindowTitle | Select-Object -First 1).MainWindowTitle)"
Get-Process MediaCenter | Stop-Process -Force; Start-Sleep 2
$un = Get-ChildItem $exe.DirectoryName -Filter 'Uninstall*.exe' | Select-Object -First 1
Start-Process $un.FullName -ArgumentList '/S' -Wait; Start-Sleep 5
if (Test-Path $exe.FullName) { throw 'not removed' }; 'removed'
