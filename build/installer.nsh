; Masa kaldırılırken (güncelleme sırasında değil): Windows başlangıç kaydı silinir, kilit ekranı resmi
; Masa'dan önceki hâline (Spotlight) döner, duvar kağıdı hâlâ Masa'nınsa öncekisi geri konur.
; Bu adım uygulama kapatıldıktan sonra, dosyalar silinmeden önce çalışır.
; Kullanıcı verisi (%APPDATA%\Masa) normalde silinmez; yeniden kurulunca kaldığı yerden devam eder.
; İstisna: Ayarlar'daki "Masa'yı tamamen kaldır" (aşağıda tam-kaldir.txt).
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.omerbayram.masa"
    ExecWait 'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "$INSTDIR\resources\app.asar.unpacked\helper\geri-yukle.ps1" -Restore "$APPDATA\Masa\geri.txt"'
    IfFileExists "$APPDATA\Masa\kilit-geri-al.ps1" 0 +2
      ExecWait 'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "$APPDATA\Masa\kilit-geri-al.ps1"'
    ; Ayarlar → "Masa'yı tamamen kaldır" (main/uninstall.js) işaret bıraktıysa kullanıcı verisi ve güncelleme önbelleği de
    ; silinir (geri yükleme adımları veriyi kullandığı için en sonda).
    ${If} ${FileExists} "$APPDATA\Masa\tam-kaldir.txt"
      Sleep 500
      RMDir /r "$APPDATA\Masa"
      RMDir /r "$LOCALAPPDATA\masa-updater"
    ${EndIf}
  ${endIf}
!macroend

; Yardımcı exe (masa-yardimci.exe) Masa kapandıktan sonra birkaç saniye daha açık kalabilir (duvar kağıdını geri
; koyar). Kurulum/güncelleme dosyasını üzerine yazamazsa yarıda kalmasın diye önce kapatılır.
!macro customInit
  nsExec::Exec 'taskkill /F /IM masa-yardimci.exe'
  Pop $0
  Sleep 300
  !insertmacro masaSplash
!macroend

; Masa'nın kendi kurulum penceresi (build/splash, tools/installer/build.js): NSIS'in düz penceresi yerine
; maskotlu cam kart. Yalnız elle açılan kurulumda (sessiz kurulum ve otomatik güncelleme eskisi gibi görünmez).
; Pencere ekrana gelip --ready dosyasını yazınca kurulum kendini sessize alır; 4 sn içinde gelmezse (açılamadı)
; NSIS penceresi görünür kalır. Sessizde NSIS uygulamayı başlatmaz: bitince Masa'yı kurulum penceresi açar.
!macro masaSplash
  !if /FileExists "${BUILD_RESOURCES_DIR}\splash\masa-kurulum.exe"
    ${IfNot} ${Silent}
    ${AndIfNot} ${isUpdated}
      SetOverwrite on
      File "/oname=$TEMP\masa-kurulum.exe" "${BUILD_RESOURCES_DIR}\splash\masa-kurulum.exe"
      System::Call 'kernel32::GetCurrentProcessId() i .r1'
      SectionGetSize 0 $2
      StrCpy $3 "$TEMP\masa-kurulum-$1.ok"
      Delete $3
      ClearErrors
      Exec '"$TEMP\masa-kurulum.exe" --pid $1 --dir "$INSTDIR" --kb $2 --ready "$3" --exe "$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
      ${IfNot} ${Errors}
        StrCpy $4 0
        ${Do}
          ${If} ${FileExists} $3
            Delete $3
            SetSilent silent
            ${Break}
          ${EndIf}
          IntOp $4 $4 + 1
          ${If} $4 > 40
            ${Break}
          ${EndIf}
          Sleep 100
        ${Loop}
      ${EndIf}
    ${EndIf}
  !endif
!macroend

!macro customUnInit
  nsExec::Exec 'taskkill /F /IM masa-yardimci.exe'
  Pop $0
  Sleep 300
!macroend

; Kurulum/güncelleme bitince Windows'un simge önbelleği yenilenir: masaüstü ve Başlat menüsü kısayolu yeni logoyu
; hemen gösterir (yoksa eski simge bir süre kalabiliyordu).
!macro customInstall
  nsExec::Exec 'ie4uinit.exe -show'
  Pop $0
!macroend
