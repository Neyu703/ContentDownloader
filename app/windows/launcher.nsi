; Reaper.exe: runs the server without a window and passes its own arguments on (see server/launcher.ts).
; It stays in the background as long as the server runs, so that it can tell the user when that fails.
Unicode true
!include FileFunc.nsh
!include LogicLib.nsh

Name "Reaper"
OutFile "${OUT}"
Icon "reaper.ico"
RequestExecutionLevel user
SilentInstall silent
VIProductVersion "${VERSION}.0"
VIAddVersionKey ProductName "Reaper"
VIAddVersionKey FileDescription "Reaper"
VIAddVersionKey FileVersion "${VERSION}"
VIAddVersionKey LegalCopyright "MIT License"

LoadLanguageFile "${NSISDIR}\Contrib\Language files\English.nlf"
LoadLanguageFile "${NSISDIR}\Contrib\Language files\German.nlf"
LangString PortTaken ${LANG_ENGLISH} "Another program already uses port 3001, which Reaper needs. Close it and start Reaper again."
LangString PortTaken ${LANG_GERMAN} "Ein anderes Programm benutzt schon den Port 3001, den Reaper braucht. Beende es und starte Reaper noch einmal."
LangString Failed ${LANG_ENGLISH} "Reaper has stopped unexpectedly. Start it again. If that does not help, this file says more:"
LangString Failed ${LANG_GERMAN} "Reaper wurde unerwartet beendet. Starte es noch einmal. Hilft das nicht, steht mehr in dieser Datei:"

Section
  ${GetParameters} $R0
  SetOutPath $EXEDIR
  nsExec::Exec '"$EXEDIR\tools\node.exe" "$EXEDIR\server\start.js" $R0'
  Pop $0
  SetErrorLevel $0
  ${If} $0 == 3
    MessageBox MB_OK|MB_ICONEXCLAMATION $(PortTaken) /SD IDOK
  ${ElseIf} $0 != 0
    MessageBox MB_OK|MB_ICONSTOP "$(Failed)$\r$\n$EXEDIR\data\server.log" /SD IDOK
  ${EndIf}
SectionEnd
