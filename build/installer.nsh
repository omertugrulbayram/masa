; Masa kaldırılırken (güncelleme sırasında değil): Windows başlangıç kaydı silinir, kilit ekranı resmi
; Masa'dan önceki hâline (Spotlight) döner, duvar kağıdı hâlâ Masa'nınsa öncekisi geri konur.
; Bu adım uygulama kapatıldıktan sonra, dosyalar silinmeden önce çalışır.
; Kullanıcı verisi (%APPDATA%\Masa) silinmez; yeniden kurulunca kaldığı yerden devam eder.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.omerbayram.masa"
    ExecWait 'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "$INSTDIR\resources\app.asar.unpacked\helper\geri-yukle.ps1" -Restore "$APPDATA\Masa\geri.txt"'
    IfFileExists "$APPDATA\Masa\kilit-geri-al.ps1" 0 +2
      ExecWait 'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "$APPDATA\Masa\kilit-geri-al.ps1"'
  ${endIf}
!macroend

; Yardımcı exe (masa-yardimci.exe) Masa kapandıktan sonra birkaç saniye daha açık kalabilir (duvar kağıdını geri
; koyar). Kurulum/güncelleme dosyasını üzerine yazamazsa yarıda kalmasın diye önce kapatılır.
!macro customInit
  nsExec::Exec 'taskkill /F /IM masa-yardimci.exe'
  Pop $0
  Sleep 300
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
