; Reaper-Setup.exe: installs for the current user only, so Windows asks for no administrator.
; Settings and downloads stay in the program folder (data, downloads, logs) and survive an update.
Unicode true
!include MUI2.nsh
!include FileFunc.nsh
!include LogicLib.nsh
!include Sections.nsh

!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Reaper"

Name "Reaper"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Reaper"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 64
VIProductVersion "${VERSION}.0"
VIAddVersionKey ProductName "Reaper"
VIAddVersionKey FileDescription "Reaper Setup"
VIAddVersionKey FileVersion "${VERSION}"
VIAddVersionKey LegalCopyright "MIT License"

!define MUI_ICON "reaper.ico"
!define MUI_UNICON "reaper.ico"
!define MUI_COMPONENTSPAGE_NODESC
!define MUI_FINISHPAGE_RUN "$INSTDIR\Reaper.exe"
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "German"

LangString Autostart ${LANG_ENGLISH} "Start together with Windows"
LangString Autostart ${LANG_GERMAN} "Zusammen mit Windows starten"
LangString Desktop ${LANG_ENGLISH} "Icon on the desktop"
LangString Desktop ${LANG_GERMAN} "Symbol auf dem Desktop"
LangString Quit ${LANG_ENGLISH} "Quit Reaper"
LangString Quit ${LANG_GERMAN} "Reaper beenden"
LangString StillRunning ${LANG_ENGLISH} "Reaper is still running and could not be closed. Quit it in the start menu and try again."
LangString StillRunning ${LANG_GERMAN} "Reaper läuft noch und ließ sich nicht schließen. Beende es im Startmenü und versuche es noch einmal."

; Removes the program but nothing of the user's.
!macro RemoveProgram
  Delete "$INSTDIR\Reaper.exe"
  Delete "$INSTDIR\package.json"
  RMDir /r "$INSTDIR\licences"
  RMDir /r "$INSTDIR\node_modules"
  RMDir /r "$INSTDIR\public"
  RMDir /r "$INSTDIR\server"
  RMDir /r "$INSTDIR\tools"
!macroend

; A program that runs can't be replaced.
!macro QuitReaper
  ${If} ${FileExists} "$INSTDIR\Reaper.exe"
    ExecWait '"$INSTDIR\Reaper.exe" --quit' $0
    ${If} $0 != 0
      MessageBox MB_OK|MB_ICONSTOP $(StillRunning) /SD IDOK
      Abort
    ${EndIf}
  ${EndIf}
!macroend

Section "Reaper"
  SectionIn RO
  !insertmacro QuitReaper
  !insertmacro RemoveProgram
  SetOutPath $INSTDIR
  File /r "${STAGE}\*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  CreateDirectory "$SMPROGRAMS\Reaper"
  CreateShortcut "$SMPROGRAMS\Reaper\Reaper.lnk" "$INSTDIR\Reaper.exe"
  CreateShortcut "$SMPROGRAMS\Reaper\$(Quit).lnk" "$INSTDIR\Reaper.exe" "--quit"

  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "Reaper"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\Reaper.exe"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "Publisher" "Neyu703"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "URLInfoAbout" "https://github.com/Neyu703/Reaper"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNINSTALL_KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
  SectionGetSize 0 $0
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "EstimatedSize" $0

  ; Whoever unticks a box of an earlier installation wants it gone.
  Delete "$SMSTARTUP\Reaper.lnk"
  Delete "$DESKTOP\Reaper.lnk"
SectionEnd

Section /o "$(Autostart)" AutostartSection
  CreateShortcut "$SMSTARTUP\Reaper.lnk" "$INSTDIR\Reaper.exe" "--background"
SectionEnd

Section /o "$(Desktop)" DesktopSection
  CreateShortcut "$DESKTOP\Reaper.lnk" "$INSTDIR\Reaper.exe"
SectionEnd

Function .onInit
  ; An update keeps what was chosen before.
  ${If} ${FileExists} "$SMSTARTUP\Reaper.lnk"
    !insertmacro SelectSection ${AutostartSection}
  ${EndIf}
  ${If} ${FileExists} "$DESKTOP\Reaper.lnk"
    !insertmacro SelectSection ${DesktopSection}
  ${EndIf}
FunctionEnd

Section "Uninstall"
  !insertmacro QuitReaper
  !insertmacro RemoveProgram
  ; Nothing in here is worth keeping: the downloads are copies that expire after hours, and data holds cookies.
  RMDir /r "$INSTDIR\data"
  RMDir /r "$INSTDIR\downloads"
  RMDir /r "$INSTDIR\logs"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  Delete "$SMSTARTUP\Reaper.lnk"
  Delete "$DESKTOP\Reaper.lnk"
  RMDir /r "$SMPROGRAMS\Reaper"
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
SectionEnd
