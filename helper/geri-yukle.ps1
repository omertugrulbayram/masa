param([string]$Restore = '')
# Masa kaldırılırken: duvar kağıdı hâlâ Masa'nın resmiyse, Masa'dan önceki duvar kağıdı (geri.txt) geri konur.
# Masa normal kapanınca bunu sampler.ps1 kendisi yapar; kaldırıcı Masa'yı zorla kapattığı için burada da yapılır.
if (-not $Restore -or -not (Test-Path -LiteralPath $Restore)) { exit 0 }
$old = (Get-Content -LiteralPath $Restore -Raw -Encoding UTF8)
if ($old) { $old = $old.Trim() }
$now = (Get-ItemProperty 'HKCU:\Control Panel\Desktop').WallPaper
if ($now -notmatch 'masa-duvar') { exit 0 }
if (-not $old -or -not (Test-Path -LiteralPath $old)) { exit 0 }
Add-Type -Namespace Masa -Name Wall -MemberDefinition '[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern bool SystemParametersInfo(uint a, uint p, string v, uint f);'
[Masa.Wall]::SystemParametersInfo(20, 0, $old, 3) | Out-Null
