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
