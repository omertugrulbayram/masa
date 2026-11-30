# Kartlar penceresinin görüntüsü (başka pencerelerin altında olsa da): PrintWindow ile, pencere.txt'teki tutamaçtan.
# Kullanım: powershell -File tools/perf/shot.ps1 -HwndFile "$env:APPDATA\Masa-dev\pencere.txt" -Out kare.png
param([string]$HwndFile, [string]$Out)
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class Shot {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint flags);
  [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
}
"@
[Shot]::SetThreadDpiAwarenessContext([IntPtr](-4)) | Out-Null
$h = [IntPtr][long]((Get-Content $HwndFile -TotalCount 1).Trim())
$r = New-Object Shot+RECT
[Shot]::GetWindowRect($h, [ref]$r) | Out-Null
$bmp = New-Object System.Drawing.Bitmap ($r.R - $r.L), ($r.B - $r.T)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$dc = $g.GetHdc()
[Shot]::PrintWindow($h, $dc, 2) | Out-Null
$g.ReleaseHdc($dc)
$bmp.Save($Out)
"$($r.R - $r.L)x$($r.B - $r.T)"
