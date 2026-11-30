# Masa'nın ve yardımcısının işlemci süresi: N saniye boyunca bütün Masa.exe + masa-yardimci.exe süreçlerinin
# toplam CPU saniyesi (kısa ömürlü alt süreçler: ping/nvidia-smi sayılmaz, ayrıca sayılır).
# Kullanım: powershell -File tools/perf/cpu.ps1 -Seconds 120
param([int]$Seconds = 120, [string[]]$Names = @("Masa", "masa-yardimci"), [string]$PathLike = "*")
function Snap {
  $h = @{}
  Get-Process -Name $Names -ErrorAction SilentlyContinue | Where-Object { $_.Path -like $PathLike } | ForEach-Object {
    try { $h["$($_.Id)"] = @{ name = $_.ProcessName; cpu = $_.TotalProcessorTime.TotalSeconds; mem = $_.PrivateMemorySize64 } } catch {}
  }
  $h
}
$a = Snap
$spawned = 0
$seen = @{}
$end = (Get-Date).AddSeconds($Seconds)
while ((Get-Date) -lt $end) {
  Get-Process -Name ping, nvidia-smi, powershell -ErrorAction SilentlyContinue | ForEach-Object { if (-not $seen.ContainsKey($_.Id)) { $seen[$_.Id] = 1; $spawned++ } }
  Start-Sleep -Milliseconds 500
}
$b = Snap
$total = 0; $mem = 0
foreach ($k in $b.Keys) {
  $before = if ($a.ContainsKey($k)) { $a[$k].cpu } else { 0 }
  $d = $b[$k].cpu - $before
  $total += $d; $mem += $b[$k].mem
  "{0,-15} {1,7}  cpu {2,7:N2} s  bellek {3,6:N0} MB" -f $b[$k].name, $k, $d, ($b[$k].mem / 1MB)
}
"TOPLAM: {0:N2} CPU sn / {1} sn  (tek çekirdeğin %{2:N2}'si)  özel bellek {3:N0} MB  kısa süreç: {4}" -f $total, $Seconds, (100 * $total / $Seconds), ($mem / 1MB), $spawned
