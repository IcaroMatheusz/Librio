; Janela própria do instalador e do desinstalador. O electron-builder inclui este arquivo sozinho.
;
; São três telas (início, progresso e fim), cada uma com uma cena do maguinho no topo. Botões e animações saem de scripts/installer-art.mjs, uma pasta
; por ampliação de tela. Ao atualizar pelo app aparece só a de progresso,
; sem cliques.

!include MUI2.nsh
!include nsDialogs.nsh
!include WinMessages.nsh
!include LogicLib.nsh

; Ao terminar, passa sozinho do progresso para a tela final.
AutoCloseWindow true

!define LIBRIO_CANVAS "171A27"
!define LIBRIO_INK "FFFFFF"
!define LIBRIO_SOFT "CAD5E2"
!define LIBRIO_ACCENT "C4B4FF"
!define LIBRIO_FIELD "262B3E"
; As mesmas cores na ordem do Windows (BGR).
!define LIBRIO_CANVAS_BGR 0x271A17
!define LIBRIO_TRACK_BGR 0x483228
!define LIBRIO_KEY_BGR 0xFF85A6

!define VERSIONS_PAGE "https://librio-red.vercel.app/versoes"

Var artScale
Var titleFont
Var textFont
Var pageDialog
Var footerPanel
Var sceneControl

; Medida em pixels na ampliação atual. As telas são desenhadas em 620 x 400 e crescem 1,28 vez
; (ZOOM em scripts/installer-art.mjs), o que dá 793 x 512 numa tela sem ampliação.
!macro scaled OUT VALUE
  IntOp ${OUT} ${VALUE} * $artScale
  IntOp ${OUT} ${OUT} / 100
!macroend

!macro place HANDLE X Y W H
  Push $R1
  Push $R2
  Push $R3
  Push $R4
  !insertmacro scaled $R1 ${X}
  !insertmacro scaled $R2 ${Y}
  !insertmacro scaled $R3 ${W}
  !insertmacro scaled $R4 ${H}
  System::Call 'user32::MoveWindow(p ${HANDLE}, i R1, i R2, i R3, i R4, i 1)'
  Pop $R4
  Pop $R3
  Pop $R2
  Pop $R1
!macroend

!macro style HANDLE FONT COLOR BACKGROUND
  SendMessage ${HANDLE} ${WM_SETFONT} ${FONT} 1
  SetCtlColors ${HANDLE} "${COLOR}" "${BACKGROUND}"
!macroend

; Troca a aparência de um botão do Windows por uma imagem. O texto continua nele para leitores de
; tela, e o recorte arredondado esconde a borda antiga.
!macro paintButton HANDLE IMAGE LABEL X Y W H
  System::Store S
  StrCpy $0 ${HANDLE}
  ShowWindow $0 ${SW_HIDE}
  SendMessage $0 ${WM_SETTEXT} 0 "STR:${LABEL}"
  System::Call 'uxtheme::SetWindowTheme(p r0, w " ", w " ")'
  System::Call 'user32::GetWindowLong(p r0, i -16) i .r1'
  IntOp $1 $1 | 0x80
  System::Call 'user32::SetWindowLong(p r0, i -16, i r1)'
  System::Call 'user32::LoadImage(p 0, t "$PLUGINSDIR\${IMAGE}.bmp", i 0, i 0, i 0, i 0x10) p .r2'
  SendMessage $0 0xF7 0 $2
  !insertmacro place $0 ${X} ${Y} ${W} ${H}
  !insertmacro scaled $3 4
  !insertmacro scaled $4 ${W}
  !insertmacro scaled $5 ${H}
  !insertmacro scaled $6 16
  IntOp $4 $4 - $3
  IntOp $5 $5 - $3
  IntOp $4 $4 + 1
  IntOp $5 $5 + 1
  System::Call 'gdi32::CreateRoundRectRgn(i r3, i r3, i r4, i r5, i r6, i r6) p .r7'
  System::Call 'user32::SetWindowRgn(p r0, p r7, i 1)'
  EnableWindow $0 1
  ShowWindow $0 ${SW_SHOW}
  System::Store L
!macroend

!macro footerButton ID IMAGE LABEL X W
  GetDlgItem $R9 $HWNDPARENT ${ID}
  !insertmacro paintButton $R9 ${IMAGE} "${LABEL}" ${X} 348 ${W} 38
  System::Call 'user32::InvalidateRect(p $footerPanel, p 0, i 1)'
!macroend

!macro hideFooterButton ID
  GetDlgItem $R9 $HWNDPARENT ${ID}
  ShowWindow $R9 ${SW_HIDE}
!macroend

; Controle que toca um AVI por conta própria, sem script durante a instalação. Com as animações
; desligadas no Windows, mostra só o primeiro quadro.
!macro playAnimation OUT PARENT FILE X Y W H
  System::Store S
  StrCpy $0 ${PARENT}
  StrCpy $1 1
  System::Call 'user32::SystemParametersInfo(i 0x1042, i 0, *i .r1, i 0)'
  StrCpy $2 0x50000001
  ${if} $1 != 0
    StrCpy $2 0x50000005
  ${endif}
  !insertmacro scaled $3 ${X}
  !insertmacro scaled $4 ${Y}
  !insertmacro scaled $5 ${W}
  !insertmacro scaled $6 ${H}
  System::Call 'user32::CreateWindowEx(i 0, t "SysAnimate32", t "", i r2, i r3, i r4, i r5, i r6, p r0, p 0, p 0, p 0) p .r7'
  SendMessage $7 0x467 0 "STR:$PLUGINSDIR\${FILE}.avi"
  Push $7
  System::Store L
  Pop ${OUT}
!macroend

!macro createFont OUT NAME PIXELS WEIGHT
  Push $R1
  !insertmacro scaled $R1 -${PIXELS}
  System::Call 'gdi32::CreateFont(i R1, i 0, i 0, i 0, i ${WEIGHT}, i 0, i 0, i 0, i 1, i 0, i 0, i 5, i 0, t "${NAME}") p .s'
  Exch
  Pop $R1
  Pop ${OUT}
!macroend

!macro showScene FILE
  SendMessage $sceneControl 0x467 0 "STR:$PLUGINSDIR\${FILE}.avi"
!macroend

; O desinstalador fica só com a cena de início, para pesar menos.
!macro extractArt SCALE
  !ifdef BUILD_UNINSTALLER
    !define ART_FILTER "/x festa.avi /x magia.avi"
  !else
    !define ART_FILTER ""
  !endif
  File ${ART_FILTER} "${BUILD_RESOURCES_DIR}\installer\${SCALE}\*.*"
  !undef ART_FILTER
!macroend

!macro windowFunctions UN
  Function ${UN}librioWindow
    System::Store S

    ; Escolhe a arte pela ampliação da tela, e toda a janela segue a medida dela.
    System::Call 'user32::GetDC(p 0) p .r0'
    System::Call 'gdi32::GetDeviceCaps(p r0, i 88) i .r1'
    System::Call 'user32::ReleaseDC(p 0, p r0)'
    System::Call 'user32::GetSystemMetrics(i 1) i .r3'
    InitPluginsDir
    StrCpy $2 $OUTDIR
    SetOutPath $PLUGINSDIR
    ; Em telas baixas, a janela da ampliação maior não caberia.
    ${if} $1 >= 192
    ${andif} $3 >= 1200
      StrCpy $artScale 256
      !insertmacro extractArt 200
    ${elseif} $1 >= 144
    ${andif} $3 >= 900
      StrCpy $artScale 192
      !insertmacro extractArt 150
    ${elseif} $1 >= 120
      StrCpy $artScale 160
      !insertmacro extractArt 125
    ${else}
      StrCpy $artScale 128
      !insertmacro extractArt 100
    ${endif}
    SetOutPath $2

    !insertmacro createFont $titleFont "Segoe UI Semibold" 24 600
    !insertmacro createFont $textFont "Segoe UI" 14 400

    ; Barra de título na cor da janela: a cor exata só existe no Windows 11.
    System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, *i 1, i 4)'
    System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 35, *i ${LIBRIO_CANVAS_BGR}, i 4)'
    SetCtlColors $HWNDPARENT "${LIBRIO_INK}" "${LIBRIO_CANVAS}"

    ; Esconde tudo o que é do assistente padrão. As telas usam só os botões e a área 1018.
    StrCpy $0 0
    ${do}
      FindWindow $0 "" "" $HWNDPARENT $0
      ${if} $0 = 0
        ${break}
      ${endif}
      ShowWindow $0 ${SW_HIDE}
    ${loop}
    GetDlgItem $0 $HWNDPARENT 1018
    !insertmacro place $0 0 210 620 134

    ; Janela de 620 x 400 no centro da tela, descontadas as bordas.
    System::Call '*(i, i, i, i) p .r0'
    System::Call 'user32::GetWindowRect(p $HWNDPARENT, p r0)'
    System::Call '*$0(i .r1, i .r2, i .r3, i .r4)'
    System::Call 'user32::GetClientRect(p $HWNDPARENT, p r0)'
    System::Call '*$0(i, i, i .r5, i .r6)'
    System::Free $0
    IntOp $3 $3 - $1
    IntOp $3 $3 - $5
    IntOp $4 $4 - $2
    IntOp $4 $4 - $6
    !insertmacro scaled $5 620
    !insertmacro scaled $6 400
    IntOp $3 $3 + $5
    IntOp $4 $4 + $6
    System::Call 'user32::GetSystemMetrics(i 0) i .r1'
    System::Call 'user32::GetSystemMetrics(i 1) i .r2'
    IntOp $1 $1 - $3
    IntOp $1 $1 / 2
    IntOp $2 $2 - $4
    IntOp $2 $2 / 2
    System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i r1, i r2, i r3, i r4, i 0x24)'

    !insertmacro playAnimation $sceneControl $HWNDPARENT "inicio" 0 0 620 210

    ; A janela do NSIS não limpa o que sobra em volta dos botões recortados. Este fundo limpa.
    System::Call 'user32::CreateWindowEx(i 0, t "STATIC", t "", i 0x54000000, i 0, i 0, i 0, i 0, p $HWNDPARENT, p 0, p 0, p 0) p .r0'
    StrCpy $footerPanel $0
    SetCtlColors $footerPanel "${LIBRIO_INK}" "${LIBRIO_CANVAS}"
    !insertmacro place $footerPanel 0 344 620 56
    System::Call 'user32::SetWindowPos(p $footerPanel, p 1, i 0, i 0, i 0, i 0, i 0x13)'
    System::Store L
  FunctionEnd

  ; Tela de progresso: a lista de detalhes sai e a barra passa a revelar uma faixa animada.
  Function ${UN}librioProgress
    System::Store S
    FindWindow $0 "#32770" "" $HWNDPARENT
    SetCtlColors $0 "${LIBRIO_INK}" "${LIBRIO_CANVAS}"
    !insertmacro place $0 0 210 620 134
    SetDetailsPrint none
    StrCpy $7 "${PROGRESS_TITLE}"
    StrCpy $8 "${PROGRESS_TEXT}"
    !ifndef BUILD_UNINSTALLER
      !insertmacro showScene "magia"
      ${if} ${isUpdated}
        StrCpy $7 "Atualizando o Librio"
        StrCpy $8 "A versão ${VERSION} está entrando na estante. O Librio abre sozinho em instantes."
        SendMessage $HWNDPARENT ${WM_SETTEXT} 0 "STR:Atualização do Librio"
        ; O app que pediu a atualização acabou de fechar, e a janela poderia nascer atrás de outras.
        BringToFront
      ${endif}
    !endif
    GetDlgItem $1 $0 1016
    ShowWindow $1 ${SW_HIDE}
    GetDlgItem $1 $0 1027
    ShowWindow $1 ${SW_HIDE}

    System::Call 'user32::CreateWindowEx(i 0, t "STATIC", t "$7", i 0x50000000, i 0, i 0, i 0, i 0, p r0, p 0, p 0, p 0) p .r1'
    !insertmacro style $1 $titleFont "${LIBRIO_INK}" "${LIBRIO_CANVAS}"
    !insertmacro place $1 24 16 572 34
    GetDlgItem $1 $0 1006
    SendMessage $1 ${WM_SETTEXT} 0 "STR:$8"
    !insertmacro style $1 $textFont "${LIBRIO_SOFT}" "${LIBRIO_CANVAS}"
    !insertmacro place $1 24 52 572 22

    ; A parte cheia da barra é pintada com uma cor que o Windows trata como transparente, e por
    ; baixo dela corre a faixa animada. Se a transparência faltar, fica uma barra lilás comum.
    GetDlgItem $1 $0 1004
    System::Call 'uxtheme::SetWindowTheme(p r1, w " ", w " ")'
    System::Call 'user32::SetWindowLong(p r1, i -20, i 0x80000)'
    System::Call 'user32::SetLayeredWindowAttributes(p r1, i ${LIBRIO_KEY_BGR}, i 0, i 1)'
    SendMessage $1 0x409 0 ${LIBRIO_KEY_BGR}
    SendMessage $1 0x2001 0 ${LIBRIO_TRACK_BGR}
    !insertmacro place $1 24 92 572 12
    !insertmacro playAnimation $2 $0 "barra" 24 92 572 12
    System::Call 'user32::SetWindowPos(p r2, p 1, i 0, i 0, i 0, i 0, i 0x13)'
    !insertmacro scaled $3 573
    !insertmacro scaled $4 13
    !insertmacro scaled $5 12
    System::Call 'gdi32::CreateRoundRectRgn(i 0, i 0, i r3, i r4, i r5, i r5) p .r6'
    System::Call 'user32::SetWindowRgn(p r1, p r6, i 1)'
    System::Call 'gdi32::CreateRoundRectRgn(i 0, i 0, i r3, i r4, i r5, i r5) p .r6'
    System::Call 'user32::SetWindowRgn(p r2, p r6, i 1)'

    !insertmacro hideFooterButton 1
    !insertmacro hideFooterButton 2
    !insertmacro hideFooterButton 3
    System::Store L
  FunctionEnd

  ; Sem isto, uma falha deixaria a tela de progresso sem nenhum botão.
  Function ${UN}onLibrioFailure
    !insertmacro footerButton 2 "fechar" "Fechar" 492 104
  FunctionEnd
!macroend

!macro pageLabel FONT COLOR TEXT Y H
  ${NSD_CreateLabel} 0 0 0 0 "${TEXT}"
  Pop $R9
  ; O nsDialogs cria textos transparentes, que somem sobre um fundo pintado.
  System::Call 'user32::SetWindowLong(p $R9, i -20, i 0)'
  !insertmacro style $R9 ${FONT} "${COLOR}" "${LIBRIO_CANVAS}"
  !insertmacro place $R9 24 ${Y} 572 ${H}
!macroend

; Abre uma tela de texto na área abaixo da cena.
!macro createPage TITLE TEXT
  nsDialogs::Create 1018
  Pop $pageDialog
  SetCtlColors $pageDialog "${LIBRIO_INK}" "${LIBRIO_CANVAS}"
  !insertmacro pageLabel $titleFont "${LIBRIO_INK}" "${TITLE}" 16 34
  !insertmacro pageLabel $textFont "${LIBRIO_SOFT}" "${TEXT}" 52 22
  !insertmacro hideFooterButton 3
!macroend

!macro focusMainButton
  GetDlgItem $R9 $HWNDPARENT 1
  SendMessage $HWNDPARENT ${WM_NEXTDLGCTL} $R9 1
!macroend

!ifndef BUILD_UNINSTALLER
  !define PROGRESS_TITLE "Arrumando a sua estante"
  !define PROGRESS_TEXT "O Librio está sendo instalado neste computador."
  !define MUI_CUSTOMFUNCTION_GUIINIT librioWindow

  Var folderField

  ; Instala só para a pessoa atual, sem perguntar. Quem já tem o Librio para todos os usuários
  ; continua assim.
  !macro customInstallMode
    ${if} $hasPerMachineInstallation == "1"
      StrCpy $isForceMachineInstall "1"
    ${else}
      StrCpy $isForceCurrentInstall "1"
    ${endif}
  !macroend

  !macro customPageAfterChangeDir
    !insertmacro windowFunctions ""

    Function .onInstFailed
      Call onLibrioFailure
    FunctionEnd

    Function startPage
      ${if} ${isUpdated}
        Abort
      ${endif}
      !insertmacro createPage "Boas-vindas ao Librio" "Seus livros, mangás e quadrinhos em uma só estante."

      ${NSD_CreateText} 0 0 0 0 "$INSTDIR"
      Pop $folderField
      System::Call 'user32::SetWindowLong(p $folderField, i -20, i 0)'
      SendMessage $folderField ${EM_SETREADONLY} 1 0
      !insertmacro style $folderField $textFont "${LIBRIO_SOFT}" "${LIBRIO_CANVAS}"
      !insertmacro place $folderField 24 95 480 22
      SendMessage $folderField 0xD3 3 0
      ${NSD_CreateButton} 0 0 0 0 "Alterar"
      Pop $R8
      ${NSD_OnClick} $R8 changeFolder
      !insertmacro paintButton $R8 "alterar" "Alterar a pasta de instalação" 516 88 84 30

      !insertmacro footerButton 2 "cancelar" "Cancelar" 356 104
      !insertmacro footerButton 1 "instalar" "Instalar" 464 136
      !insertmacro focusMainButton
      nsDialogs::Show
    FunctionEnd

    Function changeFolder
      Pop $0
      nsDialogs::SelectFolderDialog "Onde instalar o Librio?" "$INSTDIR"
      Pop $0
      ${if} $0 == "error"
        Return
      ${endif}
      ; A pasta do Librio é só dele: a desinstalação apaga tudo o que estiver nela.
      ${GetFileName} "$0" $1
      ${if} $1 != "${APP_FILENAME}"
        StrCpy $1 $0 1 -1
        ${if} $1 == "\"
          StrCpy $0 $0 -1
        ${endif}
        StrCpy $0 "$0\${APP_FILENAME}"
      ${endif}
      StrCpy $INSTDIR $0
      SendMessage $folderField ${WM_SETTEXT} 0 "STR:$INSTDIR"
    FunctionEnd

    Page custom startPage
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW librioProgress
  !macroend

  !macro customFinishPage
    Function finishPage
      ${if} ${isUpdated}
        HideWindow
        Call openLibrio
        Quit
      ${endif}
      !insertmacro showScene "festa"
      !insertmacro createPage "Sua estante está pronta" "O Librio foi instalado e, daqui para a frente, se atualiza sozinho. Boas leituras!"
      ${NSD_CreateLink} 0 0 0 0 "Ver as novidades de cada versão"
      Pop $R8
      !insertmacro style $R8 $textFont "${LIBRIO_ACCENT}" "${LIBRIO_CANVAS}"
      !insertmacro place $R8 24 92 220 22
      ${NSD_OnClick} $R8 openVersions

      !insertmacro footerButton 2 "fechar" "Fechar" 356 104
      !insertmacro footerButton 1 "abrir" "Abrir o Librio" 464 136
      !insertmacro focusMainButton
      nsDialogs::Show
    FunctionEnd

    Function openVersions
      Pop $0
      ExecShell "open" "${VERSIONS_PAGE}"
    FunctionEnd

    Function openLibrio
      StrCpy $1 ""
      ${if} ${isUpdated}
        StrCpy $1 "--updated"
      ${endif}
      ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
    FunctionEnd

    Page custom finishPage openLibrio
  !macroend

  ; Aqui, e não no package.json, porque lá a opção traria de volta a tela padrão de pasta. Ela
  ; ainda é precisa para refazer os atalhos quando a pasta muda.
  !macro customHeader
    !define allowToChangeInstallationDirectory
  !macroend
!else
  !define PROGRESS_TITLE "Guardando os livros"
  !define PROGRESS_TEXT "O Librio está sendo removido deste computador."
  !define MUI_CUSTOMFUNCTION_UNGUIINIT un.librioWindow

  ; Entre a escolha de usuário e o progresso não há ponto de extensão, então a tela de progresso é
  ; redefinida para usar a aparência do Librio.
  !macroundef MUI_UNPAGE_INSTFILES
  !macro MUI_UNPAGE_INSTFILES
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW un.librioProgress
    !insertmacro MUI_UNPAGE_INIT
    !insertmacro MUI_PAGEDECLARATION_INSTFILES
  !macroend

  !macro customUnWelcomePage
    !insertmacro windowFunctions "un."

    Function un.onUninstFailed
      Call un.onLibrioFailure
    FunctionEnd

    Function un.startPage
      !insertmacro createPage "Remover o Librio?" "O aplicativo sai deste computador. Você pode instalar de novo quando quiser."
      !insertmacro footerButton 2 "cancelar" "Cancelar" 356 104
      !insertmacro footerButton 1 "desinstalar" "Desinstalar" 464 136
      !insertmacro focusMainButton
      nsDialogs::Show
    FunctionEnd

    UninstPage custom un.startPage
  !macroend

  !macro customUninstallPage
    Function un.finishPage
      !insertmacro createPage "O Librio foi removido" "Obrigado pela companhia. Até a próxima leitura!"
      !insertmacro hideFooterButton 2
      !insertmacro footerButton 1 "concluir" "Concluir" 464 136
      !insertmacro focusMainButton
      nsDialogs::Show
    FunctionEnd

    ; O electron-builder sempre acrescenta a tela final padrão. Ela é pulada.
    Function un.skipPage
      Abort
    FunctionEnd

    UninstPage custom un.finishPage
    !define MUI_PAGE_CUSTOMFUNCTION_PRE un.skipPage
  !macroend
!endif
