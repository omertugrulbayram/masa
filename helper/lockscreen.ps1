# Windows kilit ekranı resmini verilen dosya yapar (WinRT LockScreen, yönetici izni gerekmez).
# Spotlight (değişen fotoğraflar + "ilginç bilgiler") kapatılır; eski değerler bir kez kilit-geri-al.ps1'e yazılır.
param([string]$Image, [string]$Undo)
$ErrorActionPreference = 'Stop'
$cdm = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager'
if ($Undo -and -not (Test-Path -LiteralPath $Undo)) {
  $old = Get-ItemProperty -Path $cdm -ErrorAction SilentlyContinue
  $rot = if ($null -ne $old.RotatingLockScreenEnabled) { $old.RotatingLockScreenEnabled } else { 1 }
  $ovl = if ($null -ne $old.RotatingLockScreenOverlayEnabled) { $old.RotatingLockScreenOverlayEnabled } else { 1 }
  $body = @"
# Masa'nın kilit ekranı değişikliğini geri alır: Windows Spotlight eski hâline döner.
`$cdm = '$cdm'
Set-ItemProperty -Path `$cdm -Name RotatingLockScreenEnabled -Value $rot -Type DWord
Set-ItemProperty -Path `$cdm -Name RotatingLockScreenOverlayEnabled -Value $ovl -Type DWord
Write-Output 'Kilit ekranı eski hâline döndü (Spotlight). Masa ayarlarında "Kilit ekranı resmi"ni de kapat.'
"@
  [IO.File]::WriteAllText($Undo, $body, (New-Object Text.UTF8Encoding($true)))
}
Set-ItemProperty -Path $cdm -Name RotatingLockScreenEnabled -Value 0 -Type DWord
Set-ItemProperty -Path $cdm -Name RotatingLockScreenOverlayEnabled -Value 0 -Type DWord

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.System.UserProfile.LockScreen, Windows.System.UserProfile, ContentType = WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$asAction = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1
$op = [Windows.Storage.StorageFile]::GetFileFromPathAsync($Image)
$t = $asTask.MakeGenericMethod([Windows.Storage.StorageFile]).Invoke($null, @($op)); $t.Wait(10000) | Out-Null
$file = $t.Result
$a = $asAction.Invoke($null, @([Windows.System.UserProfile.LockScreen]::SetImageFileAsync($file))); $a.Wait(15000) | Out-Null
if ($a.Exception) { throw $a.Exception.InnerException }
Write-Output 'tamam'
