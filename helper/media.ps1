# Çalan medya: Windows'un medya oturumlarından (tarayıcı, YouTube Music, Spotify) şarkı bilgisini okur.
# Her değişiklikte stdout'a bir JSON satırı yazar; çalarken saniyede 20 kez ses seviyesi ({"lv":..}) yazar.
# Komutlar (toggle / next / prev) -Command dosyasından okunur: PowerShell stdin'i kendisi de okuduğu için
# stdin güvenilir değil. Masa kapanınca (-ParentPid) çıkar.
# -Shared: sampler.ps1'in sürecinde çalışıyor; satırlar onun kilitli yazıcısından ([MasaSampler]::Line) gider.
param([long]$ParentPid = 0, [string]$Command = '', [switch]$Shared)
$ErrorActionPreference = 'Stop'
if ($Shared) { function Emit([string]$s) { [MasaSampler]::Line($s) } }
else { [Console]::OutputEncoding = [Text.Encoding]::UTF8; function Emit([string]$s) { [Console]::Out.WriteLine($s); [Console]::Out.Flush() } }
Add-Type -AssemblyName System.Runtime.WindowsRuntime

# PowerShell 5.1 WinRT akış nesnesini tanıyamıyor: shcore ile klasik IStream'e çevrilip okunur.
# Ses seviyesi: varsayılan çıkış aygıtının IAudioMeterInformation tepe değeri (tüm sistem sesi).
Add-Type -TypeDefinition @"
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;

public static class WinStream {
  [DllImport("shcore.dll")] static extern int CreateStreamOverRandomAccessStream([MarshalAs(UnmanagedType.IUnknown)] object ras, ref Guid riid, [MarshalAs(UnmanagedType.Interface)] out IStream stream);
  public static byte[] ReadAll(object ras) {
    Guid iid = new Guid("0000000c-0000-0000-C000-000000000046");
    IStream st;
    int hr = CreateStreamOverRandomAccessStream(ras, ref iid, out st);
    if (hr != 0) Marshal.ThrowExceptionForHR(hr);
    var mem = new MemoryStream();
    byte[] chunk = new byte[65536];
    IntPtr read = Marshal.AllocHGlobal(4);
    try {
      while (mem.Length <= 3 * 1024 * 1024) {
        st.Read(chunk, chunk.Length, read);
        int n = Marshal.ReadInt32(read);
        if (n <= 0) break;
        mem.Write(chunk, 0, n);
      }
    } finally { Marshal.FreeHGlobal(read); Marshal.ReleaseComObject(st); }
    return mem.ToArray();
  }
}

[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorCom {}

[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator {
  [PreserveSig] int EnumAudioEndpoints(int dataFlow, int mask, out IntPtr devices);
  [PreserveSig] int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice device);
}

[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice {
  [PreserveSig] int Activate(ref Guid iid, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface);
}

[ComImport, Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioMeterInformation { [PreserveSig] int GetPeakValue(out float peak); }

public static class Meter {
  static IAudioMeterInformation meter;
  static DateTime at;
  // Kulaklik takilinca varsayilan aygit degisir: 5 sn'de bir yeniden alinir.
  public static float Peak() {
    try {
      if (meter == null || (DateTime.UtcNow - at).TotalSeconds > 5) {
        var en = (IMMDeviceEnumerator)new MMDeviceEnumeratorCom();
        IMMDevice dev;
        if (en.GetDefaultAudioEndpoint(0, 1, out dev) != 0) return -1;
        Guid iid = typeof(IAudioMeterInformation).GUID;
        object o;
        if (dev.Activate(ref iid, 23, IntPtr.Zero, out o) != 0) return -1;
        meter = (IAudioMeterInformation)o;
        at = DateTime.UtcNow;
      }
      float v;
      if (meter.GetPeakValue(out v) != 0) { meter = null; return -1; }
      return v;
    } catch { meter = null; return -1; }
  }
}
"@

$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]
function Await($op, [Type]$type) {
  $task = $asTask.MakeGenericMethod($type).Invoke($null, @($op))
  if (-not $task.Wait(4000)) { throw 'zaman aşımı' }
  $task.Result
}

$NS = 'Windows.Media.Control.GlobalSystemMediaTransportControlsSession'
[void][Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
[void][Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Type]"${NS}Manager")

function Pick() {
  $all = @($mgr.GetSessions())
  $playing = $all | Where-Object { [string]$_.GetPlaybackInfo().PlaybackStatus -eq 'Playing' } | Select-Object -First 1
  if ($playing) { return $playing }
  return $mgr.GetCurrentSession()
}

function Art($props) {
  try {
    if (-not $props.Thumbnail) { return '' }
    $stream = Await ($props.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
    $bytes = [WinStream]::ReadAll($stream)
    if ($bytes.Length -lt 16) { return '' }
    $type = if ($bytes[0] -eq 0xFF -and $bytes[1] -eq 0xD8) { 'image/jpeg' } elseif ($bytes[0] -eq 0x52 -and $bytes[1] -eq 0x49) { 'image/webp' } else { 'image/png' }
    return "data:$type;base64," + [Convert]::ToBase64String($bytes)
  } catch {
    [Console]::Error.WriteLine("kapak okunamadı: $($_.Exception.Message)")
    return ''
  }
}

function Send($obj) { Emit ($obj | ConvertTo-Json -Compress -Depth 3) }
function SendLevel([double]$v) { Emit ('{"lv":' + $v.ToString([Globalization.CultureInfo]::InvariantCulture) + '}') }

$last = $null
$lastTrack = ''
$lastStatus = ''
$lastPos = $null
$lastAt = 0
$gotArt = $false
$artTries = 0
$lastLv = -1
$tick = 0
while ($true) {
  $tick++

  # Ses seviyesi: yalnızca çalarken, her turda (50 ms).
  if ($lastStatus -eq 'Playing') {
    $v = [Meter]::Peak()
    if ($v -ge 0) {
      $lv = [math]::Round([double]$v, 3)
      if ($lv -ne $lastLv) { SendLevel $lv; $lastLv = $lv }
    }
  }

  if ($tick % 40 -eq 0 -and $ParentPid -and -not (Get-Process -Id $ParentPid -ErrorAction SilentlyContinue)) { exit 0 }

  $force = $false
  if ($tick % 5 -eq 0 -and $Command -and [IO.File]::Exists($Command)) {
    $cmd = $null
    try { $cmd = [IO.File]::ReadAllText($Command).Trim(); [IO.File]::Delete($Command) } catch { $cmd = $null }
    if ($cmd) {
      try {
        $s = Pick
        if ($s) {
          switch ($cmd) {
            'toggle' { [void](Await ($s.TryTogglePlayPauseAsync()) ([bool])) }
            'next' { [void](Await ($s.TrySkipNextAsync()) ([bool])) }
            'prev' { [void](Await ($s.TrySkipPreviousAsync()) ([bool])) }
          }
        }
      } catch { [Console]::Error.WriteLine("medya komutu: $($_.Exception.Message)") }
      $force = $true
    }
  }

  if ($force -or $tick % 20 -eq 1) {
    try {
      $s = Pick
      if (-not $s) {
        if ($last -ne 'none') { Send @{ media = $null }; $last = 'none'; $lastTrack = ''; $lastStatus = ''; $lastPos = $null }
      } else {
        $p = Await ($s.TryGetMediaPropertiesAsync()) ([Type]"${NS}MediaProperties")
        $status = [string]$s.GetPlaybackInfo().PlaybackStatus
        $tl = $s.GetTimelineProperties()
        $dur = [math]::Round(($tl.EndTime - $tl.StartTime).TotalSeconds, 1)
        $pos = $tl.Position.TotalSeconds
        $updated = $tl.LastUpdatedTime.UtcDateTime
        if ($status -eq 'Playing' -and $updated.Year -gt 2000) { $pos += ([DateTime]::UtcNow - $updated).TotalSeconds }
        if ($dur -gt 0) { $pos = [math]::Min($pos, $dur) }
        $track = "$($s.SourceAppUserModelId)|$($p.Title)|$($p.Artist)"
        $art = $null
        if ($track -ne $lastTrack) { $lastTrack = $track; $artTries = 0; $gotArt = $false }
        # Tarayıcı kapağı şarkı adından biraz sonra verebilir: birkaç kez yeniden dener.
        if (-not $gotArt -and $artTries -lt 6) {
          $artTries++
          $a = Art $p
          if ($a) { $art = $a; $gotArt = $true } elseif ($artTries -ge 6) { $art = '' }
        }
        $nowMs = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
        $key = "$track|$status|$dur"
        # Konum beklenenden 1 sn fazla saparsa (ileri sarma, takılma) yeniden gönderilir: şarkı sözleri buna göre akar.
        $expected = if ($null -ne $lastPos -and $status -eq 'Playing') { $lastPos + ($nowMs - $lastAt) / 1000 } else { $lastPos }
        if ($key -ne $last -or $null -ne $art -or $null -eq $expected -or [math]::Abs($pos - $expected) -gt 1.0) {
          $msg = @{ media = @{ app = $s.SourceAppUserModelId; title = $p.Title; artist = $p.Artist; album = $p.AlbumTitle; status = $status; pos = [math]::Round($pos, 1); dur = $dur; at = $nowMs } }
          if ($null -ne $art) { $msg.art = $art }
          Send $msg
          $last = $key
          $lastPos = $pos
          $lastAt = $nowMs
        }
        if ($status -ne 'Playing' -and $lastStatus -eq 'Playing') { SendLevel 0; $lastLv = 0 }
        $lastStatus = $status
      }
    } catch { [Console]::Error.WriteLine("medya okunamadı: $($_.Exception.Message)") }
  }
  Start-Sleep -Milliseconds 50
}
