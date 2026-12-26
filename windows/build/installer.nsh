!macro customUnInstall
  ${ifNot} ${isUpdated}
    nsExec::Exec 'schtasks.exe /Delete /TN MediaCenterTimer /F'
  ${endIf}
!macroend
