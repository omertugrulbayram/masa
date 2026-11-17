param([long]$ParentPid = 0, [string]$Target = '', [string]$Restore = '', [long]$Hwnd = 0, [string]$HwndFile = '', [int]$Pin = 1,
  [string]$MediaScript = '', [string]$MediaCommand = '')
$ErrorActionPreference = 'Stop'

# C# kodu yardimci/Sampler.cs'te; masa-yardimci.exe de ayni dosyadan derlenir. Bu betik exe calismazsa yedek yoldur.
Add-Type -ReferencedAssemblies System.Management -Path (Join-Path $PSScriptRoot 'yardimci\Sampler.cs')

[MasaSampler]::Open()

# Çalan müzik (media.ps1) ayrı bir PowerShell süreci yerine bu süreçte, kendi runspace'inde çalışır: boş bir
# powershell.exe tek başına ~60 MB tutuyor. Satırlarını [MasaSampler]::Line ile aynı çıkışa yazar.
# Durursa (WinRT hatası vb.) artan aralıklarla 6 kez yeniden başlatılır; Masa kapanınca bırakılır.
if ($MediaScript) {
  $media = [powershell]::Create()
  [void]$media.AddScript({
    param($file, $parent, $cmd)
    for ($i = 1; $i -le 6; $i++) {
      try { & $file -ParentPid $parent -Command $cmd -Shared } catch { [Console]::Error.WriteLine("müzik: $($_.Exception.Message)") }
      if ($parent -and -not (Get-Process -Id $parent -ErrorAction SilentlyContinue)) { return }
      [Console]::Error.WriteLine("müzik yardımcısı durdu, $(5 * $i) sn sonra yeniden başlıyor")
      Start-Sleep -Seconds (5 * $i)
    }
    [Console]::Error.WriteLine('müzik yardımcısı 6 kez durdu, bırakıldı')
  }.ToString()).AddArgument($MediaScript).AddArgument($ParentPid).AddArgument($MediaCommand)
  [void]$media.BeginInvoke()
}

[MasaSampler]::Run($ParentPid, $Target, $Restore, $Hwnd, $HwndFile, $Pin)
[Environment]::Exit(0)
