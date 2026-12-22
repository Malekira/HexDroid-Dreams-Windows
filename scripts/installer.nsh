; Marker exists only in a real installation, not in the portable ZIP.
!macro customInstall
  Push $0
  FileOpen $0 "$INSTDIR\.dreams-installed" w
  FileWrite $0 "DreamsIRC Windows"
  FileClose $0
  Pop $0
!macroend
!macro customUnInstall
  Delete "$INSTDIR\.dreams-installed"
!macroend
