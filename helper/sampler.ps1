param([long]$ParentPid = 0, [string]$Target = '', [string]$Restore = '', [long]$Hwnd = 0, [string]$HwndFile = '', [int]$Pin = 1,
  [string]$MediaScript = '', [string]$MediaCommand = '')
$ErrorActionPreference = 'Stop'

Add-Type -ReferencedAssemblies System.Management -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Management;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class MasaSampler {
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
    delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent, EnumProc cb, IntPtr lParam);
    [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "SystemParametersInfoW")] static extern bool SystemParametersInfo(uint action, uint param, string value, uint flags);
    [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "SystemParametersInfoW")] static extern bool SystemParametersInfoGet(uint action, uint param, StringBuilder value, uint flags);


    [DllImport("powrprof.dll")] static extern uint CallNtPowerInformation(int level, IntPtr inBuf, uint inLen, out uint outBuf, uint outLen);
    [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int state);

    // Kilit saati icin: exec = sistem calisma durumu (0x2 = biri ekrani acik tutuyor, orn. video),
    // quns = bildirim durumu (5 normal; 2/3/4/7 tam ekran uygulama, oyun, sunum).
    static string Busy() {
        uint exec = 0;
        int quns = 0;
        try { CallNtPowerInformation(16, IntPtr.Zero, 0, out exec, 4); } catch { }
        try { SHQueryUserNotificationState(out quns); } catch { }
        return "{\"exec\":" + exec + ",\"quns\":" + quns + "}";
    }

    static readonly Dictionary<string, string> labels = new Dictionary<string, string>();
    static Dictionary<int, double> lastCpu = new Dictionary<int, double>();
    static DateTime lastCpuAt = DateTime.MinValue;

    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
    static readonly IntPtr HWND_BOTTOM = new IntPtr(1);
    static readonly IntPtr HWND_NOTOPMOST = new IntPtr(-2);
    const uint NO_MOVE_SIZE_ACTIVATE = 0x0001 | 0x0002 | 0x0010;

    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string cls, string title);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string title);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr hWnd);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int index);
    [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")] static extern IntPtr SetWindowLongPtr(IntPtr hWnd, int index, IntPtr value);
    const int GWLP_HWNDPARENT = -8;

    // Masaustu simgelerini tasiyan pencere: Win11 24H2 ve sonrasinda Progman'in kendisi; eski duzende (or. duvar
    // kagidi slayt gosterisi) SHELLDLL_DefView'i tasiyan ust duzey WorkerW.
    static IntPtr DesktopHost() {
        IntPtr pm = FindWindow("Progman", null);
        if (pm != IntPtr.Zero && FindWindowEx(pm, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero) return pm;
        IntPtr w = IntPtr.Zero;
        while ((w = FindWindowEx(IntPtr.Zero, w, "WorkerW", null)) != IntPtr.Zero) {
            if (FindWindowEx(w, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero) return w;
        }
        return pm;
    }

    // Paneller masaustune baglanir: sahibi masaustu penceresi yapilir. Windows sahipli pencereyi her zaman sahibinin
    // ustunde tutar; boylece paneller hep masaustunde gorunur, uygulamalarin arkasinda kalir, Win+D ile masaustuyle
    // birlikte one gelir. Explorer yeniden baslarsa (masaustu penceresi degisir) yeniden baglanir.
    // Kartlar penceresi yeniden kurulunca (ekran degisti, Explorer yeniden basladi) Masa yeni tutamaci dosyaya yazar;
    // yardimci yeniden baslatilmaz, yeni pencereyi yarim saniye icinde baglar.
    static IntPtr ReadHwnd(string file, IntPtr fallback) {
        if (string.IsNullOrEmpty(file)) return fallback;
        try {
            long v;
            if (System.IO.File.Exists(file) && long.TryParse(System.IO.File.ReadAllText(file).Trim(), out v)) return new IntPtr(v);
        } catch { }
        return fallback;
    }

    static void AttachToDesktop(IntPtr first, string file) {
        IntPtr host = IntPtr.Zero, last = IntPtr.Zero;
        for (int i = 0; ; i++) {
            try {
                IntPtr own = ReadHwnd(file, first);
                if (own != last) { last = own; host = IntPtr.Zero; i = 0; }
                if (i % 4 == 0 && own != IntPtr.Zero && IsWindow(own)) {
                    IntPtr h = DesktopHost();
                    if (h != IntPtr.Zero && (h != host || GetWindowLongPtr(own, GWLP_HWNDPARENT) != h)) {
                        SetWindowPos(own, HWND_NOTOPMOST, 0, 0, 0, 0, NO_MOVE_SIZE_ACTIVATE);
                        SetWindowLongPtr(own, GWLP_HWNDPARENT, h);
                        SetWindowPos(own, HWND_BOTTOM, 0, 0, 0, 0, NO_MOVE_SIZE_ACTIVATE);
                        host = h;
                    }
                }
            } catch { }
            Thread.Sleep(500);
        }
    }

    // Tek cikis: olcum satirlari ve ayni surecte calisan muzik betiginin satirlari (kapak resmi birkac yuz KB
    // olabilir) birbirine karismasin diye her satir kilit altinda, tek seferde yazilir.
    static System.IO.StreamWriter output;
    static readonly object outLock = new object();
    public static void Open() {
        if (output != null) return;
        output = new System.IO.StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false), 65536);
        output.AutoFlush = false;
    }
    public static void Line(string s) {
        lock (outLock) {
            output.Write(s);
            output.Write('\n');
            output.Flush();
        }
    }

    static string Num(double v) { return v.ToString("0.0", CultureInfo.InvariantCulture); }

    static string Str(string s) {
        var b = new StringBuilder("\"");
        foreach (char c in s ?? "") {
            if (c == '"' || c == '\\') { b.Append('\\').Append(c); }
            else if (c < 32) { b.Append("\\u").Append(((int)c).ToString("x4")); }
            else { b.Append(c); }
        }
        return b.Append('"').ToString();
    }

    static string Label(Process p) {
        string exe = p.ProcessName;
        string found;
        if (labels.TryGetValue(exe, out found)) return found;
        string label = exe;
        try {
            string desc = p.MainModule.FileVersionInfo.FileDescription;
            if (!string.IsNullOrWhiteSpace(desc)) label = desc.Trim();
            labels[exe] = label;
        } catch { }
        return label;
    }

    static string Foreground(long ownHwnd) {
        IntPtr hwnd = GetForegroundWindow();
        if (hwnd == IntPtr.Zero) return null;
        uint pid;
        GetWindowThreadProcessId(hwnd, out pid);
        Process p;
        try { p = Process.GetProcessById((int)pid); } catch { return null; }
        if (p.ProcessName == "ApplicationFrameHost") {
            uint hostPid = pid, realPid = 0;
            EnumChildWindows(hwnd, delegate(IntPtr child, IntPtr l) {
                uint cp;
                GetWindowThreadProcessId(child, out cp);
                if (cp != hostPid) { realPid = cp; return false; }
                return true;
            }, IntPtr.Zero);
            if (realPid != 0) { try { p = Process.GetProcessById((int)realPid); } catch { } }
        }
        if (p.ProcessName == "LockApp") return null;
        return "{\"exe\":" + Str(p.ProcessName) + ",\"name\":" + Str(Label(p)) + "}";
    }

    class Group { public double Ms; public long Mem; public Process Sample; }

    static string Top(out double total) {
        total = 0;
        DateTime now = DateTime.UtcNow;
        double elapsed = lastCpuAt == DateTime.MinValue ? 0 : (now - lastCpuAt).TotalMilliseconds;
        var current = new Dictionary<int, double>();
        var groups = new Dictionary<string, Group>();
        foreach (Process p in Process.GetProcesses()) {
            if (p.Id == 0) continue;
            Group g;
            if (!groups.TryGetValue(p.ProcessName, out g)) {
                g = new Group();
                g.Sample = p;
                groups[p.ProcessName] = g;
            }
            try { g.Mem += p.WorkingSet64; } catch { }
            try {
                double ms = p.TotalProcessorTime.TotalMilliseconds;
                current[p.Id] = ms;
                double old;
                if (lastCpu.TryGetValue(p.Id, out old) && ms >= old) g.Ms += ms - old;
            } catch { }
        }
        lastCpu = current;
        lastCpuAt = now;
        if (elapsed <= 0) return "[]";
        double scale = 100.0 / (elapsed * Environment.ProcessorCount);
        var parts = new List<string>();
        foreach (Group g in groups.Values) total += g.Ms * scale;
        var sorted = new List<Group>(groups.Values);
        sorted.Sort(delegate(Group x, Group y) { return y.Ms.CompareTo(x.Ms); });
        if (sorted.Count > 5) sorted.RemoveRange(5, sorted.Count - 5);
        foreach (Group g in sorted) {
            parts.Add("{\"name\":" + Str(Label(g.Sample)) + ",\"cpu\":" + Num(g.Ms * scale) + ",\"mem\":" + g.Mem + "}");
        }
        return "[" + string.Join(",", parts) + "]";
    }

    static double? Sensor(string scope) {
        try {
            using (var s = new ManagementObjectSearcher(scope, "SELECT Name,Value FROM Sensor WHERE SensorType='Temperature'")) {
                double? best = null;
                foreach (ManagementBaseObject o in s.Get()) {
                    string name = Convert.ToString(o["Name"]);
                    if (name.IndexOf("CPU", StringComparison.OrdinalIgnoreCase) < 0 && name.IndexOf("Core", StringComparison.OrdinalIgnoreCase) < 0) continue;
                    double v = Convert.ToDouble(o["Value"]);
                    if (!best.HasValue || v > best.Value) best = v;
                }
                return best;
            }
        } catch { return null; }
    }

    static double? Zone(string scope, string query, string field, double divide) {
        try {
            using (var s = new ManagementObjectSearcher(scope, query)) {
                double? best = null;
                foreach (ManagementBaseObject o in s.Get()) {
                    double raw = Convert.ToDouble(o[field]);
                    if (raw <= 0) continue;
                    double c = raw / divide - 273.15;
                    if (c < 15 || c > 115) continue;
                    if (!best.HasValue || c > best.Value) best = c;
                }
                return best;
            }
        } catch { return null; }
    }

    static string Temperature() {
        double? v = Sensor(@"root\LibreHardwareMonitor");
        if (!v.HasValue) v = Sensor(@"root\OpenHardwareMonitor");
        if (v.HasValue) return "{\"value\":" + Num(v.Value) + ",\"source\":\"sensor\"}";
        v = Zone(@"root\cimv2", "SELECT HighPrecisionTemperature FROM Win32_PerfFormattedData_Counters_ThermalZoneInformation", "HighPrecisionTemperature", 10);
        if (!v.HasValue) v = Zone(@"root\wmi", "SELECT CurrentTemperature FROM MSAcpi_ThermalZoneTemperature", "CurrentTemperature", 10);
        if (v.HasValue) return "{\"value\":" + Num(v.Value) + ",\"source\":\"zone\"}";
        return "null";
    }

    static bool ParentAlive(long pid) {
        if (pid <= 0) return true;
        try { return !Process.GetProcessById((int)pid).HasExited; } catch { return false; }
    }

    const uint SPI_SETDESKWALLPAPER = 20, SPI_GETDESKWALLPAPER = 0x73, UPDATE_AND_NOTIFY = 3;

    static string CurrentWallpaper() {
        var b = new StringBuilder(1024);
        SystemParametersInfoGet(SPI_GETDESKWALLPAPER, (uint)b.Capacity, b, 0);
        return b.ToString();
    }

    static void ApplyFrom(string file) {
        string path = System.IO.File.ReadAllText(file, Encoding.UTF8).Trim();
        SystemParametersInfo(SPI_SETDESKWALLPAPER, 0, path, UPDATE_AND_NOTIFY);
    }

    // Masa hedef dosyasina resim yolunu yazar; degisince Windows duvar kagidi olarak uygulanir.
    static void WatchTarget(string file) {
        DateTime seen = DateTime.MinValue;
        while (true) {
            try {
                if (System.IO.File.Exists(file)) {
                    DateTime t = System.IO.File.GetLastWriteTimeUtc(file);
                    if (t != seen) {
                        seen = t;
                        ApplyFrom(file);
                    }
                }
            } catch { }
            Thread.Sleep(1000);
        }
    }

    public static void Run(long parentPid, string target, string restore, long hwnd, string hwndFile, int pin) {
        Open();
        try {
            Line("{\"wallpaper\":" + Str(CurrentWallpaper()) + "}");
            if (pin == 1 && (hwnd != 0 || !string.IsNullOrEmpty(hwndFile))) {
                var keeper = new Thread(delegate() { AttachToDesktop(new IntPtr(hwnd), hwndFile); });
                keeper.IsBackground = true;
                keeper.Start();
            }
            if (!string.IsNullOrEmpty(target)) {
                var watcher = new Thread(delegate() { WatchTarget(target); });
                watcher.IsBackground = true;
                watcher.Start();
            }
            for (int tick = 0; ParentAlive(parentPid); tick++) {
                var line = new StringBuilder("{");
                line.Append("\"fg\":").Append(Foreground(0) ?? "null");
                line.Append(",\"busy\":").Append(Busy());
                if (tick % 2 == 0) {
                    double total;
                    string top = Top(out total);
                    line.Append(",\"top\":").Append(top).Append(",\"cpuTotal\":").Append(Num(total));
                }
                if (tick % 5 == 0) line.Append(",\"temp\":").Append(Temperature());
                line.Append("}");
                Line(line.ToString());
                Thread.Sleep(2000);
            }
        } catch (System.IO.IOException) { }
        // Masa kapaninca eski duvar kagidini geri koyar.
        try {
            if (!string.IsNullOrEmpty(restore) && System.IO.File.Exists(restore)) ApplyFrom(restore);
        } catch { }
    }
}
'@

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
