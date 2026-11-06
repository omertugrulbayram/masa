; Masa kaldırılırken (güncelleme sırasında değil): Windows başlangıç kaydı silinir, kilit ekranı resmi
; Masa'dan önceki hâline (Spotlight) döner. Duvar kağıdını Masa kapanırken yardımcısı kendisi geri koyar.
; Kullanıcı verisi (%APPDATA%\Masa) silinmez; yeniden kurulunca kaldığı yerden devam eder.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.omerbayram.masa"
    IfFileExists "$APPDATA\Masa\kilit-geri-al.ps1" 0 +2
      ExecWait 'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "$APPDATA\Masa\kilit-geri-al.ps1"'
  ${endIf}
!macroend
