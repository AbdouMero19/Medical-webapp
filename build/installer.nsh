!ifdef BUILD_UNINSTALLER
  !include "MUI2.nsh"
  !include "LogicLib.nsh"
  !include "nsDialogs.nsh"

  Var DentiaDeleteClinicDataCheckbox
  Var DentiaDeleteClinicDataState
  Var DentiaDeleteClinicDataWarning

  !macro customUninstallPage
    UninstPage custom un.DentiaDataPageCreate un.DentiaDataPageLeave
  !macroend

  # Electron Builder loads its language table after this include file. The
  # customHeader hook runs after that table is ready, so localized strings and
  # their page callbacks are declared here.
  !macro customHeader
    LangString DENTIA_DATA_PAGE_TITLE 0 "Clinic records on this computer"
    LangString DENTIA_DATA_PAGE_SUBTITLE 0 "Choose whether to keep the records for a future reinstallation."
    LangString DENTIA_DATA_EXPLANATION 0 "The application has been removed. By default, patient records are kept safely on this computer so they can be recovered if the application is installed again."
    LangString DENTIA_DATA_DELETE_OPTION 0 "Also permanently delete all clinic records and settings stored on this computer"
    LangString DENTIA_DATA_WARNING 0 "Warning: selecting this option deletes the local patient records, appointments, treatments, payments and settings. Backups saved in another folder are not deleted."
    LangString DENTIA_DATA_CONFIRM 0 "Permanently delete all clinic records stored on this computer?$\r$\n$\r$\nChoose No if you may reinstall the application or still need these records."

    LangString DENTIA_DATA_PAGE_TITLE ${LANG_FRENCH} "Dossiers du cabinet sur cet ordinateur"
    LangString DENTIA_DATA_PAGE_SUBTITLE ${LANG_FRENCH} "Choisissez si vous souhaitez les conserver pour une future réinstallation."
    LangString DENTIA_DATA_EXPLANATION ${LANG_FRENCH} "L'application a été supprimée. Par défaut, les dossiers des patients restent conservés sur cet ordinateur afin de pouvoir les récupérer si l'application est réinstallée."
    LangString DENTIA_DATA_DELETE_OPTION ${LANG_FRENCH} "Supprimer aussi définitivement tous les dossiers et réglages du cabinet enregistrés sur cet ordinateur"
    LangString DENTIA_DATA_WARNING ${LANG_FRENCH} "Attention : cette option supprime les patients, rendez-vous, traitements, paiements et réglages enregistrés sur ce PC. Les sauvegardes placées dans un autre dossier ne seront pas supprimées."
    LangString DENTIA_DATA_CONFIRM ${LANG_FRENCH} "Supprimer définitivement tous les dossiers du cabinet enregistrés sur cet ordinateur ?$\r$\n$\r$\nChoisissez Non si vous prévoyez de réinstaller l'application ou si vous avez encore besoin de ces dossiers."

    Function un.DentiaDataPageCreate
      !insertmacro MUI_HEADER_TEXT "$(DENTIA_DATA_PAGE_TITLE)" "$(DENTIA_DATA_PAGE_SUBTITLE)"

      nsDialogs::Create 1018
      Pop $0
      ${If} $0 == error
        Abort
      ${EndIf}

      ${NSD_CreateLabel} 0 4u 100% 40u "$(DENTIA_DATA_EXPLANATION)"
      Pop $0

      ${NSD_CreateCheckbox} 0 52u 100% 34u "$(DENTIA_DATA_DELETE_OPTION)"
      Pop $DentiaDeleteClinicDataCheckbox
      ${NSD_Uncheck} $DentiaDeleteClinicDataCheckbox

      ${NSD_CreateLabel} 0 96u 100% 52u "$(DENTIA_DATA_WARNING)"
      Pop $DentiaDeleteClinicDataWarning
      SetCtlColors $DentiaDeleteClinicDataWarning "8A2731" transparent

      nsDialogs::Show
    FunctionEnd

    Function un.DentiaDataPageLeave
      ${NSD_GetState} $DentiaDeleteClinicDataCheckbox $DentiaDeleteClinicDataState
      ${If} $DentiaDeleteClinicDataState == ${BST_CHECKED}
        MessageBox MB_ICONEXCLAMATION|MB_YESNO|MB_DEFBUTTON2 "$(DENTIA_DATA_CONFIRM)" IDYES deleteClinicData
        ${NSD_Uncheck} $DentiaDeleteClinicDataCheckbox
        Abort

        deleteClinicData:
          ${If} $installMode == "all"
            SetShellVarContext current
          ${EndIf}

          RMDir /r "$APPDATA\${APP_FILENAME}"
          !ifdef APP_PRODUCT_FILENAME
            RMDir /r "$APPDATA\${APP_PRODUCT_FILENAME}"
          !endif
          !ifdef APP_PACKAGE_NAME
            RMDir /r "$APPDATA\${APP_PACKAGE_NAME}"
          !endif

          ${If} $installMode == "all"
            SetShellVarContext all
          ${EndIf}
      ${EndIf}
    FunctionEnd
  !macroend
!endif
