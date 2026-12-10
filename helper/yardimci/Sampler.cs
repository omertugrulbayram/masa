// Masa arka plan yardimcisi: olcum, duvar kagidi, kart penceresini masaustune baglama, masaustu simgeleri.
// Hem masa-yardimci.exe (tools/helper/build.js, csc ile) hem de yedek yol sampler.ps1 (Add-Type) bu dosyayi derler.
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
    // Dosya: 1. satir tutamac; 2. satir "edit" (Duzen modu: pencere one gelir, alta itilmez); sonraki satirlar
    // "sol ust sag alt" kart alanlari (ekran pikseli). Alan varsa masaustu simgeleri kartlarin altindan cekilir.
    // 2. satir bosluklu bayraklar: "edit" Duzen modu; "icons" simgeler kartlarin altindan cekilir; "top" sistem karti
    // gorunuyor (surec listesi ve sik sicaklik olcumu gerekir); "quiet" kartlar gorunmuyor (ses seviyesi olculmez);
    // "lite" hafif mod (ses seviyesi saniyede 10 kez).
    public struct Panel { public IntPtr Hwnd; public bool Edit, Icons, Top, Quiet, Lite; public List<RECT> Cards; public List<IntPtr> Extra; }
    public static Panel ReadPanel(string file, IntPtr fallback) {
        var p = new Panel { Hwnd = fallback, Cards = new List<RECT>(), Extra = new List<IntPtr>() };
        if (string.IsNullOrEmpty(file)) return p;
        try {
            if (!System.IO.File.Exists(file)) return p;
            string[] lines = System.IO.File.ReadAllText(file).Split('\n');
            long v;
            if (lines.Length > 0 && long.TryParse(lines[0].Trim(), out v)) p.Hwnd = new IntPtr(v);
            if (lines.Length > 1) {
                var flags = new HashSet<string>(lines[1].Trim().Split(' '));
                p.Edit = flags.Contains("edit"); p.Icons = flags.Contains("icons"); p.Top = flags.Contains("top");
                p.Quiet = flags.Contains("quiet"); p.Lite = flags.Contains("lite");
            }
            for (int i = 2; i < lines.Length; i++) {
                string[] n = lines[i].Trim().Split(' ');
                // "x <tutamac>": masaustune baglanacak baska bir Masa penceresi (ikinci ekran).
                if (n.Length == 2 && n[0] == "x" && long.TryParse(n[1], out v)) { p.Extra.Add(new IntPtr(v)); continue; }
                int l, t, r, b;
                if (n.Length == 4 && int.TryParse(n[0], out l) && int.TryParse(n[1], out t) && int.TryParse(n[2], out r) && int.TryParse(n[3], out b) && r > l && b > t)
                    p.Cards.Add(new RECT { Left = l, Top = t, Right = r, Bottom = b });
            }
        } catch { }
        return p;
    }

    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr hWnd, uint cmd);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr ctx);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr hWnd, int attr, out int value, int size);
    const uint GW_HWNDNEXT = 2, GW_OWNER = 4;

    static bool Overlaps(RECT a, RECT b) { return a.Left < b.Right && b.Left < a.Right && a.Top < b.Bottom && b.Top < a.Bottom; }

    // Kartlar penceresi tiklaninca etkinlesir ve uygulamalarin ustune cikar; baska pencereye gecilse bile, tiklanmayan
    // uygulamalarin ustunde kaliyordu. Pencere ile masaustu arasinda kartlarla cakisan gorunur bir uygulama penceresi
    // varsa pencere yeniden en alta (sahibi masaustunun hemen ustune) itilir. Duzen modunda itilmez.
    // Donus: itildiyse true.
    public static bool KeepBottom(IntPtr own, IntPtr host) {
        RECT me;
        if (!GetWindowRect(own, out me)) return false;
        IntPtr w = own;
        for (int i = 0; i < 4000; i++) {
            w = GetWindow(w, GW_HWNDNEXT);
            if (w == IntPtr.Zero || w == host) return false;
            if (!IsWindowVisible(w) || IsIconic(w) || GetWindow(w, GW_OWNER) == host) continue;
            int cloaked = 0;
            DwmGetWindowAttribute(w, 14, out cloaked, 4); // DWMWA_CLOAKED: baska sanal masaustu, gizli UWP
            if (cloaked != 0) continue;
            RECT r;
            if (!GetWindowRect(w, out r) || r.Right - r.Left < 2 || r.Bottom - r.Top < 2 || !Overlaps(me, r)) continue;
            SetWindowPos(own, HWND_BOTTOM, 0, 0, 0, 0, NO_MOVE_SIZE_ACTIVATE);
            return true;
        }
        return false;
    }

    // Masa'nin bayraklari (kart penceresi dosyasindan): olcum ve muzik is parcaciklari okur.
    public static volatile bool WantTop = true, Quiet = false, Lite = false;

    delegate void WinEventProc(IntPtr hook, uint ev, IntPtr hwnd, int idObject, int idChild, uint thread, uint time);
    [DllImport("user32.dll")] static extern IntPtr SetWinEventHook(uint min, uint max, IntPtr module, WinEventProc cb, uint pid, uint tid, uint flags);
    [StructLayout(LayoutKind.Sequential)] struct MSG { public IntPtr Hwnd; public uint Message; public IntPtr W, L; public uint Time; public int X, Y; }
    [DllImport("user32.dll")] static extern int GetMessage(out MSG m, IntPtr hwnd, uint min, uint max);
    [DllImport("user32.dll")] static extern bool TranslateMessage(ref MSG m);
    [DllImport("user32.dll")] static extern IntPtr DispatchMessage(ref MSG m);
    static readonly AutoResetEvent wake = new AutoResetEvent(false);
    static WinEventProc hookProc; // cop toplayici silmesin

    // Pencere olaylari (on plana gecis, kucultme/geri getirme, tasima bitti, gorunme/gizlenme, sanal masaustu) kart
    // penceresi dongusunu hemen uyandirir: kartlar penceresi uygulamalarin ustune ciktiysa beklemeden alta itilir.
    // Olaylar yalniz kullanici bir sey yaptiginda gelir; arada dongu saniyede bir bakar.
    static void HookEvents() {
        hookProc = delegate(IntPtr hook, uint ev, IntPtr hwnd, int idObject, int idChild, uint thread, uint time) {
            if (idObject == 0 && idChild == 0) wake.Set();
        };
        const uint OUT_OF_CONTEXT = 0, SKIP_OWN = 2;
        uint[,] ranges = { { 0x0003, 0x0003 }, { 0x000B, 0x000B }, { 0x0016, 0x0017 }, { 0x8002, 0x8003 }, { 0x8017, 0x8018 } };
        for (int i = 0; i < ranges.GetLength(0); i++) SetWinEventHook(ranges[i, 0], ranges[i, 1], IntPtr.Zero, hookProc, 0, 0, OUT_OF_CONTEXT | SKIP_OWN);
        MSG m;
        while (GetMessage(out m, IntPtr.Zero, 0, 0) > 0) { TranslateMessage(ref m); DispatchMessage(ref m); }
    }

    static void AttachToDesktop(IntPtr first, string file, long parentPid) {
        // Ekran pikseliyle calisilir (kart alanlari ve simge konumlari olceklenmeden).
        try { SetThreadDpiAwarenessContext(new IntPtr(-4)); } catch { }
        try {
            var hooks = new Thread(HookEvents);
            hooks.IsBackground = true;
            hooks.Start();
        } catch { }
        IntPtr host = IntPtr.Zero, last = IntPtr.Zero;
        DateTime seenAt = DateTime.MinValue, iconsAt = DateTime.MinValue;
        Panel p = ReadPanel(file, first);
        string cardsKey = "";
        for (int i = 0; ; i++) {
            try {
                // Dosya yalniz degisince okunur.
                DateTime t = string.IsNullOrEmpty(file) ? DateTime.MinValue : System.IO.File.GetLastWriteTimeUtc(file);
                if (t != seenAt) { seenAt = t; p = ReadPanel(file, first); }
                WantTop = p.Top; Quiet = p.Quiet; Lite = p.Lite;
                IntPtr own = p.Hwnd;
                if (own != last) { last = own; host = IntPtr.Zero; i = 0; }
                if (own != IntPtr.Zero && IsWindow(own)) {
                    if (i % 2 == 0) {
                        IntPtr h = DesktopHost();
                        if (h != IntPtr.Zero && (h != host || GetWindowLongPtr(own, GWLP_HWNDPARENT) != h)) {
                            SetWindowPos(own, HWND_NOTOPMOST, 0, 0, 0, 0, NO_MOVE_SIZE_ACTIVATE);
                            SetWindowLongPtr(own, GWLP_HWNDPARENT, h);
                            SetWindowPos(own, HWND_BOTTOM, 0, 0, 0, 0, NO_MOVE_SIZE_ACTIVATE);
                            host = h;
                        }
                    }
                    if (host != IntPtr.Zero && !p.Edit) KeepBottom(own, host);
                    // Ek pencereler (ikinci ekran): ayni sahiplik, ayni alta itme.
                    if (host != IntPtr.Zero) foreach (IntPtr x in p.Extra) {
                        if (!IsWindow(x)) continue;
                        if (GetWindowLongPtr(x, GWLP_HWNDPARENT) != host) {
                            SetWindowPos(x, HWND_NOTOPMOST, 0, 0, 0, 0, NO_MOVE_SIZE_ACTIVATE);
                            SetWindowLongPtr(x, GWLP_HWNDPARENT, host);
                            SetWindowPos(x, HWND_BOTTOM, 0, 0, 0, 0, NO_MOVE_SIZE_ACTIVATE);
                        }
                        KeepBottom(x, host);
                    }
                    // Simgeler: kart alanlari degisince hemen, yoksa 10 sn'de bir (Explorer'a capraz surec mesajlari).
                    var key = new StringBuilder();
                    foreach (RECT c in p.Cards) key.Append(c.Left).Append(',').Append(c.Top).Append(',').Append(c.Right).Append(',').Append(c.Bottom).Append(';');
                    string k = key.ToString();
                    if (p.Icons && !p.Edit && p.Cards.Count > 0 && (k != cardsKey || (DateTime.UtcNow - iconsAt).TotalSeconds >= 10)) {
                        cardsKey = k; iconsAt = DateTime.UtcNow;
                        DesktopIcons.ClearAsync(new List<RECT>(p.Cards));
                    }
                }
            } catch { }
            // Olay gelirse beklemeden bakilir; art arda gelen olaylar (pencere acilisi) kisa bir aralikla birlesir.
            if (wake.WaitOne(1000)) { Thread.Sleep(60); wake.Reset(); }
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

    // On plandaki pencere degismediyse son sonuc kullanilir (Process.GetProcessById butun surecleri tarar).
    static IntPtr fgHwnd = IntPtr.Zero;
    static uint fgPid = 0;
    static string fgLast = null;
    static string Foreground(long ownHwnd) {
        IntPtr hwnd = GetForegroundWindow();
        if (hwnd == IntPtr.Zero) return null;
        uint pid;
        GetWindowThreadProcessId(hwnd, out pid);
        if (hwnd == fgHwnd && pid == fgPid && fgLast != null) return fgLast;
        string res = ForegroundOf(hwnd, pid);
        if (res != null) { fgHwnd = hwnd; fgPid = pid; fgLast = res; }
        return res;
    }
    static string ForegroundOf(IntPtr hwnd, uint pid) {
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

    // Sicaklik (3.83). Kaynaklar sirayla:
    // 1) LibreHardwareMonitor / OpenHardwareMonitor aciksa WMI sensorleri. Islemci = Identifier'i "cpu" iceren
    //    (/intelcpu/0/temperature/0, /amdcpu/...) sensorler; "Distance to TjMax" sicaklik degil sinira uzaklik, atlanir.
    //    Once Package / Tctl/Tdie / Core Max, yoksa cekirdeklerin en yuksegi. Ekran karti = Identifier'i "gpu" iceren,
    //    once "GPU Core". Eskiden adinda "Core" gecen her sey aliniyordu: "GPU Core" ve "Distance to TjMax" da giriyordu.
    // 2) Windows isi bolgesi (ACPI). Bircok bilgisayarda hic degismeyen sabit bir sayi ya da anakart sicakligi verir;
    //    adinda CPU gecen bolge tercih edilir, sabit kalma denetimi Node tarafinda (store.tempTrust).
    // Ekran karti ayrica D3DKMT ile (Gorev Yoneticisi'nin kullandigi yol): yonetici izni gerekmez, NVIDIA/AMD/Intel.
    static double? cpuSensor, gpuSensor;
    static void Sensors(string scope) {
        cpuSensor = null; gpuSensor = null;
        try {
            using (var s = new ManagementObjectSearcher(scope, "SELECT Name,Value,Identifier FROM Sensor WHERE SensorType='Temperature'")) {
                double? cpuBest = null, cpuCore = null, gpuCore = null, gpuAny = null;
                foreach (ManagementBaseObject o in s.Get()) {
                    string name = Convert.ToString(o["Name"]) ?? "";
                    string id = (Convert.ToString(o["Identifier"]) ?? "").ToLowerInvariant();
                    double v = Convert.ToDouble(o["Value"]);
                    if (v <= 0 || v > 125) continue;
                    if (Has(name, "Distance") || Has(name, "TjMax")) continue;
                    if (id.Contains("cpu")) {
                        if (Has(name, "Package") || Has(name, "Tctl") || Has(name, "Tdie") || Has(name, "Core Max")) { if (!cpuBest.HasValue || v > cpuBest.Value) cpuBest = v; }
                        else if (Has(name, "Core") || Has(name, "CCD")) { if (!cpuCore.HasValue || v > cpuCore.Value) cpuCore = v; }
                    } else if (id.Contains("gpu")) {
                        if (Has(name, "GPU Core")) { if (!gpuCore.HasValue || v > gpuCore.Value) gpuCore = v; }
                        else if (!Has(name, "Memory") && (!gpuAny.HasValue || v > gpuAny.Value)) gpuAny = v;
                    }
                }
                cpuSensor = cpuBest ?? cpuCore;
                gpuSensor = gpuCore ?? gpuAny;
            }
        } catch { }
    }
    static bool Has(string s, string part) { return s.IndexOf(part, StringComparison.OrdinalIgnoreCase) >= 0; }

    static string zoneName;
    static double? Zone() {
        zoneName = null;
        try {
            using (var s = new ManagementObjectSearcher(@"root\cimv2", "SELECT Name,HighPrecisionTemperature FROM Win32_PerfFormattedData_Counters_ThermalZoneInformation")) {
                double? best = null, cpu = null; string bestName = null, cpuName = null;
                foreach (ManagementBaseObject o in s.Get()) {
                    double raw = Convert.ToDouble(o["HighPrecisionTemperature"]);
                    if (raw <= 0) continue;
                    double c = raw / 10 - 273.15;
                    if (c < 15 || c > 115) continue;
                    string name = Convert.ToString(o["Name"]) ?? "";
                    if (Has(name, "CPU") && (!cpu.HasValue || c > cpu.Value)) { cpu = c; cpuName = name; }
                    if (!best.HasValue || c > best.Value) { best = c; bestName = name; }
                }
                if (cpu.HasValue) { zoneName = cpuName; return cpu; }
                zoneName = bestName;
                if (best.HasValue) return best;
            }
        } catch { }
        try {
            using (var s = new ManagementObjectSearcher(@"root\wmi", "SELECT InstanceName,CurrentTemperature FROM MSAcpi_ThermalZoneTemperature")) {
                double? best = null;
                foreach (ManagementBaseObject o in s.Get()) {
                    double raw = Convert.ToDouble(o["CurrentTemperature"]);
                    double c = raw / 10 - 273.15;
                    if (raw <= 0 || c < 15 || c > 115) continue;
                    if (!best.HasValue || c > best.Value) { best = c; zoneName = Convert.ToString(o["InstanceName"]); }
                }
                return best;
            }
        } catch { return null; }
    }

    [StructLayout(LayoutKind.Sequential)] struct KmtAdapterInfo { public uint hAdapter; public uint LuidLow; public int LuidHigh; public uint NumOfSources; public int Precise; }
    [StructLayout(LayoutKind.Sequential)] struct KmtEnumAdapters2 { public uint NumAdapters; public IntPtr pAdapters; }
    [StructLayout(LayoutKind.Sequential)] struct KmtQueryAdapterInfo { public uint hAdapter; public int Type; public IntPtr pData; public uint DataSize; }
    [StructLayout(LayoutKind.Sequential)] struct KmtCloseAdapter { public uint hAdapter; }
    [DllImport("gdi32.dll")] static extern int D3DKMTEnumAdapters2(ref KmtEnumAdapters2 p);
    [DllImport("gdi32.dll")] static extern int D3DKMTQueryAdapterInfo(ref KmtQueryAdapterInfo p);
    [DllImport("gdi32.dll")] static extern int D3DKMTCloseAdapter(ref KmtCloseAdapter p);
    static bool kmtMissing;
    // D3DKMT_ADAPTER_PERFDATA (KMTQAITYPE_ADAPTERPERFDATA = 62): 64 bayt, Temperature (0,1 °C) 56. baytta. WDDM 2.4+.
    static double? GpuKmt() {
        if (kmtMissing) return null;
        try {
            var e = new KmtEnumAdapters2();
            if (D3DKMTEnumAdapters2(ref e) != 0 || e.NumAdapters == 0) return null;
            int size = Marshal.SizeOf(typeof(KmtAdapterInfo));
            e.pAdapters = Marshal.AllocHGlobal(size * (int)e.NumAdapters);
            double? best = null;
            try {
                if (D3DKMTEnumAdapters2(ref e) != 0) return null;
                IntPtr buf = Marshal.AllocHGlobal(64);
                try {
                    for (int i = 0; i < e.NumAdapters; i++) {
                        var a = (KmtAdapterInfo)Marshal.PtrToStructure(new IntPtr(e.pAdapters.ToInt64() + (long)i * size), typeof(KmtAdapterInfo));
                        for (int k = 0; k < 64; k++) Marshal.WriteByte(buf, k, 0);
                        var q = new KmtQueryAdapterInfo { hAdapter = a.hAdapter, Type = 62, pData = buf, DataSize = 64 };
                        if (D3DKMTQueryAdapterInfo(ref q) == 0) {
                            double c = (uint)Marshal.ReadInt32(buf, 56) / 10.0;
                            if (c > 5 && c < 120 && (!best.HasValue || c > best.Value)) best = c;
                        }
                        var cl = new KmtCloseAdapter { hAdapter = a.hAdapter };
                        D3DKMTCloseAdapter(ref cl);
                    }
                } finally { Marshal.FreeHGlobal(buf); }
            } finally { Marshal.FreeHGlobal(e.pAdapters); }
            return best;
        } catch (EntryPointNotFoundException) { kmtMissing = true; return null; }
        catch { return null; }
    }

    static string Temperature() {
        Sensors(@"root\LibreHardwareMonitor");
        if (!cpuSensor.HasValue && !gpuSensor.HasValue) Sensors(@"root\OpenHardwareMonitor");
        var b = new StringBuilder("{");
        if (cpuSensor.HasValue) b.Append("\"value\":").Append(Num(cpuSensor.Value)).Append(",\"source\":\"sensor\"");
        else {
            double? z = Zone();
            if (z.HasValue) b.Append("\"value\":").Append(Num(z.Value)).Append(",\"source\":\"zone\",\"zone\":").Append(Str(zoneName ?? ""));
            else b.Append("\"value\":null");
        }
        double? g = gpuSensor;
        string gs = "sensor";
        if (!g.HasValue) { g = GpuKmt(); gs = "d3d"; }
        if (g.HasValue) b.Append(",\"gpu\":").Append(Num(g.Value)).Append(",\"gpuSource\":\"").Append(gs).Append("\"");
        return b.Append("}").ToString();
    }

    // Ust surec bir kez acilir; sonra yalniz tutamaci yoklanir (GetProcessById her seferinde butun surecleri tarar).
    static Process parent;
    static readonly object parentLock = new object();
    public static bool ParentAlive(long pid) {
        if (pid <= 0) return true;
        try {
            lock (parentLock) {
                if (parent == null) parent = Process.GetProcessById((int)pid);
                return !parent.HasExited;
            }
        } catch { return false; }
    }

    // Toplam islemci yuzdesi: surec listesi taranmadan (sistem karti gorunmezken de sicaklik uyarisi icin).
    [StructLayout(LayoutKind.Sequential)] struct FILETIME { public uint Low, High; }
    [DllImport("kernel32.dll")] static extern bool GetSystemTimes(out FILETIME idle, out FILETIME kernel, out FILETIME user);
    static ulong Ft(FILETIME f) { return ((ulong)f.High << 32) | f.Low; }
    static ulong lastIdle, lastBusyTotal;
    static double SystemCpu() {
        FILETIME i, k, u;
        if (!GetSystemTimes(out i, out k, out u)) return 0;
        ulong idle = Ft(i), total = Ft(k) + Ft(u);
        double res = 0;
        if (lastBusyTotal != 0 && total > lastBusyTotal) res = 100.0 * (1 - (double)(idle - lastIdle) / (total - lastBusyTotal));
        lastIdle = idle; lastBusyTotal = total;
        return Math.Max(0, Math.Min(100, res));
    }

    // Internet: 10 sn'de bir tek ICMP (ping.exe acilmaz). {"ping": ms} ya da {"ping": null}.
    static void PingLoop(long parentPid) {
        var ping = new System.Net.NetworkInformation.Ping();
        while (ParentAlive(parentPid)) {
            string v = "null";
            try {
                var r = ping.Send("1.1.1.1", 2000);
                if (r.Status == System.Net.NetworkInformation.IPStatus.Success) v = r.RoundtripTime.ToString(CultureInfo.InvariantCulture);
            } catch { }
            Line("{\"ping\":" + v + "}");
            Thread.Sleep(10000);
        }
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
            string wall = CurrentWallpaper();
            Line("{\"wallpaper\":" + Str(wall) + "}");
            if (pin == 1 && (hwnd != 0 || !string.IsNullOrEmpty(hwndFile))) {
                var keeper = new Thread(delegate() { AttachToDesktop(new IntPtr(hwnd), hwndFile, parentPid); });
                keeper.IsBackground = true;
                keeper.Start();
            }
            var pinger = new Thread(delegate() { PingLoop(parentPid); });
            pinger.IsBackground = true;
            pinger.Start();
            if (!string.IsNullOrEmpty(target)) {
                var watcher = new Thread(delegate() { WatchTarget(target); });
                watcher.IsBackground = true;
                watcher.Start();
            }
            for (int tick = 0; ParentAlive(parentPid); tick++) {
                var line = new StringBuilder("{");
                line.Append("\"fg\":").Append(Foreground(0) ?? "null");
                line.Append(",\"busy\":").Append(Busy());
                // Surec listesi yalniz sistem karti gorunurken; yoksa toplam islemci GetSystemTimes'tan.
                // Sicaklik (WMI) kart gorunurken 10 sn'de, degilse yalniz isi uyarisi icin 30 sn'de bir.
                if (tick % 2 == 0) {
                    double total;
                    if (WantTop) {
                        string top = Top(out total);
                        line.Append(",\"top\":").Append(top);
                    } else {
                        lastCpuAt = DateTime.MinValue;
                        total = SystemCpu();
                    }
                    line.Append(",\"cpuTotal\":").Append(Num(total));
                }
                if (tick % (WantTop ? 5 : 15) == 0) line.Append(",\"temp\":").Append(Temperature());
                line.Append("}");
                Line(line.ToString());
                // Duvar kagidi degisti mi (Masa'nin kendi resmi ya da kullanicinin koydugu): 4 sn'de bir, yalniz degisince.
                if (tick % 2 == 1) {
                    string now = CurrentWallpaper();
                    if (now != wall) { wall = now; Line("{\"wallpaper\":" + Str(wall) + "}"); }
                }
                Thread.Sleep(2000);
            }
        } catch (System.IO.IOException) { }
        // Masa kapaninca (ya da coker) dock icin gizlenen gorev cubugu geri gelir, eski duvar kagidi geri konur.
        MasaSistem.RestoreTaskbar();
        try {
            if (!string.IsNullOrEmpty(restore) && System.IO.File.Exists(restore)) ApplyFrom(restore);
        } catch { }
    }
}

// Masaustu simgeleri kartlarin altinda kalmasin: kartlarla cakisan simge en yakin bos izgara yerine tasinir.
// Simgelere Windows'un kabuk arayuzuyle (IShellWindows -> masaustu gorunumu -> IFolderView) ulasilir; Explorer'in
// bellegine yazilmaz (eskiden LVM_* + WriteProcessMemory idi, antivirusler bunu kod enjeksiyonu sanip exe'yi
// engelliyordu). "Otomatik duzenle" aciksa Explorer simgeleri kendi dizer, dokunulmaz.
public static class DesktopIcons {
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string cls, string title);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string title);
    [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr hWnd, uint msg, IntPtr w, IntPtr l);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongW")] static extern int GetWindowLong(IntPtr hWnd, int index);
    [DllImport("user32.dll")] static extern int MapWindowPoints(IntPtr from, IntPtr to, ref MasaSampler.RECT r, int n);
    [DllImport("user32.dll")] static extern bool SystemParametersInfo(uint action, uint param, ref MasaSampler.RECT r, uint flags);

    const uint LVM_GETITEMSPACING = 0x1033;
    const int LVS_AUTOARRANGE = 0x100;

    [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }

    [ComImport, Guid("6D5140C1-7436-11CE-8034-00AA006009FA"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IServiceProvider {
        [PreserveSig] int QueryService(ref Guid service, ref Guid riid, [MarshalAs(UnmanagedType.Interface)] out object obj);
    }

    // Yalniz QueryActiveShellView cagrilir; oncekiler vtable sirasi icin yer tutar.
    [ComImport, Guid("000214E2-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellBrowser {
        void GetWindow(); void ContextSensitiveHelp(); void InsertMenusSB(); void SetMenuSB(); void RemoveMenusSB();
        void SetStatusTextSB(); void EnableModelessSB(); void TranslateAcceleratorSB(); void BrowseObject();
        void GetViewStateStream(); void GetControlWindow(); void SendControlMsg();
        [PreserveSig] int QueryActiveShellView([MarshalAs(UnmanagedType.Interface)] out object view);
    }

    [ComImport, Guid("cde725b0-ccc9-4519-917e-325d72fab4ce"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IFolderView {
        void GetCurrentViewMode(); void SetCurrentViewMode(); void GetFolder();
        [PreserveSig] int Item(int index, out IntPtr pidl);
        [PreserveSig] int ItemCount(uint flags, out int count);
        void Items(); void GetSelectionMarkedItem(); void GetFocusedItem();
        [PreserveSig] int GetItemPosition(IntPtr pidl, out POINT pt);
        [PreserveSig] int GetSpacing(ref POINT pt);
        void GetDefaultSpacing();
        [PreserveSig] int GetAutoArrange();
        void SelectItem();
        [PreserveSig] int SelectAndPositionItems(uint count, [In] IntPtr[] pidls, [In] POINT[] pts, uint flags);
    }

    const int SWC_DESKTOP = 8, SWFO_NEEDDISPATCH = 1;
    const uint SVGIO_ALLVIEW = 2, SVSI_POSITIONITEM = 0x80;
    static readonly Guid SID_STopLevelBrowser = new Guid("4C96BE40-915C-11CF-99D3-00AA004AE837");
    static readonly Guid IID_IShellBrowser = new Guid("000214E2-0000-0000-C000-000000000046");

    public static IntPtr ListView() {
        IntPtr pm = FindWindow("Progman", null);
        IntPtr view = pm == IntPtr.Zero ? IntPtr.Zero : FindWindowEx(pm, IntPtr.Zero, "SHELLDLL_DefView", null);
        IntPtr w = IntPtr.Zero;
        while (view == IntPtr.Zero && (w = FindWindowEx(IntPtr.Zero, w, "WorkerW", null)) != IntPtr.Zero)
            view = FindWindowEx(w, IntPtr.Zero, "SHELLDLL_DefView", null);
        return view == IntPtr.Zero ? IntPtr.Zero : FindWindowEx(view, IntPtr.Zero, "SysListView32", null);
    }

    // Masaustunun IFolderView'u (Raymond Chen'in "masaustu simgelerini programla yonetmek" yolu).
    static IFolderView DesktopView() {
        Type t = Type.GetTypeFromCLSID(new Guid("9BA05972-F6A8-11CF-A442-00A0C90A8F39"));
        object windows = Activator.CreateInstance(t);
        try {
            object[] args = { null, null, SWC_DESKTOP, 0, SWFO_NEEDDISPATCH };
            var mods = new System.Reflection.ParameterModifier(5);
            mods[3] = true; // phwnd: out
            object disp = t.InvokeMember("FindWindowSW", System.Reflection.BindingFlags.InvokeMethod, null, windows, args,
                new[] { mods }, null, null);
            if (disp == null) return null;
            var sp = (IServiceProvider)disp;
            Guid sid = SID_STopLevelBrowser, iid = IID_IShellBrowser;
            object browser;
            if (sp.QueryService(ref sid, ref iid, out browser) != 0 || browser == null) return null;
            object view;
            if (((IShellBrowser)browser).QueryActiveShellView(out view) != 0 || view == null) return null;
            return view as IFolderView;
        } finally { Marshal.ReleaseComObject(windows); }
    }

    static bool Hit(MasaSampler.RECT a, List<MasaSampler.RECT> list) {
        foreach (var b in list) if (a.Left < b.Right && b.Left < a.Right && a.Top < b.Bottom && b.Top < a.Bottom) return true;
        return false;
    }

    // Olcum dongusunden: dongu beklemez (kabuga ulasmak saniyeler surebilir, duvar kagidi komutlari gecikmesin).
    // Onceki tasima bitmediyse bu tur atlanir; 10 sn sonra yine denenir.
    static int busy;
    public static void ClearAsync(List<MasaSampler.RECT> cards) {
        if (Interlocked.CompareExchange(ref busy, 1, 0) != 0) return;
        var th = new Thread(() => {
            try { ClearSta(cards, false); } catch { } finally { Interlocked.Exchange(ref busy, 0); }
        });
        th.IsBackground = true;
        th.SetApartmentState(ApartmentState.STA);
        th.Start();
    }

    // Kabuk nesneleri tek daireli (STA) is parcacigi ister; olcum dongusu oyle degil, is ayri bir STA'da yapilir.
    public static string Clear(List<MasaSampler.RECT> cards, bool dryRun) {
        string result = "zaman asimi";
        var th = new Thread(() => {
            try { result = ClearSta(cards, dryRun); } catch (Exception e) { result = "hata: " + e.Message; }
        });
        th.IsBackground = true;
        th.SetApartmentState(ApartmentState.STA);
        th.Start();
        th.Join(5000);
        return result;
    }

    static string ClearSta(List<MasaSampler.RECT> cards, bool dryRun) {
        IntPtr lv = ListView();
        if (lv == IntPtr.Zero) return "liste yok";
        if ((GetWindowLong(lv, -16) & LVS_AUTOARRANGE) != 0) return "otomatik duzen";
        int sp = SendMessage(lv, LVM_GETITEMSPACING, IntPtr.Zero, IntPtr.Zero).ToInt32();
        int sx = sp & 0xFFFF, sy = (sp >> 16) & 0xFFFF;
        if (sx < 16 || sy < 16) return "aralik yok";
        IFolderView fv = DesktopView();
        if (fv == null) return "gorunum yok";
        var pidls = new List<IntPtr>();
        var log = new StringBuilder();
        try {
            if (fv.GetAutoArrange() == 0) return "otomatik duzen";
            int count;
            if (fv.ItemCount(SVGIO_ALLVIEW, out count) != 0 || count <= 0 || count > 2000) return "simge yok";
            // Kart alanlari ve calisma alani liste gorunumunun koordinatlarina cevrilir (IFolderView konumlari da oyle).
            var local = new List<MasaSampler.RECT>();
            foreach (var c in cards) { var r = c; MapWindowPoints(IntPtr.Zero, lv, ref r, 2); local.Add(r); }
            var work = new MasaSampler.RECT();
            SystemParametersInfo(0x30, 0, ref work, 0); // SPI_GETWORKAREA: ana ekran, gorev cubugu haric
            MapWindowPoints(IntPtr.Zero, lv, ref work, 2);

            // Her simgenin alani: konumundan baslayan bir izgara hucresi (sx x sy).
            var pos = new List<POINT>();
            var box = new List<MasaSampler.RECT>();
            for (int i = 0; i < count; i++) {
                IntPtr pidl;
                if (fv.Item(i, out pidl) != 0 || pidl == IntPtr.Zero) continue;
                POINT pt;
                if (fv.GetItemPosition(pidl, out pt) != 0) { Marshal.FreeCoTaskMem(pidl); continue; }
                pidls.Add(pidl); pos.Add(pt);
                box.Add(new MasaSampler.RECT { Left = pt.X, Top = pt.Y, Right = pt.X + sx, Bottom = pt.Y + sy });
            }
            int n = pidls.Count;
            if (n == 0) return "simge yok";
            // Izgara: simgelerin konumu sx/sy adimlariyla dizilir; baslangic en soldaki/ustteki simgeden.
            int gx = int.MaxValue, gy = int.MaxValue;
            for (int i = 0; i < n; i++) { gx = Math.Min(gx, pos[i].X); gy = Math.Min(gy, pos[i].Y); }
            gx = ((gx % sx) + sx) % sx; gy = ((gy % sy) + sy) % sy;
            var taken = new List<MasaSampler.RECT>();
            var bad = new List<int>();
            for (int i = 0; i < n; i++) { if (Hit(box[i], local)) bad.Add(i); else taken.Add(box[i]); }
            log.Append("simge ").Append(n).Append(" aralik ").Append(sx).Append('x').Append(sy).Append(" kart altinda ").Append(bad.Count);
            foreach (int i in bad) {
                bool done = false;
                // Windows'un dizisi gibi: soldan saga sutun sutun, her sutunda yukaridan asagi.
                for (int x = gx; x + sx <= work.Right + 2 && !done; x += sx) {
                    for (int y = gy; y + sy <= work.Bottom + 2 && !done; y += sy) {
                        var r = new MasaSampler.RECT { Left = x, Top = y, Right = x + sx, Bottom = y + sy };
                        if (r.Left < work.Left - 2 || r.Top < work.Top - 2 || Hit(r, local) || Hit(r, taken)) continue;
                        if (!dryRun) {
                            var to = new POINT { X = x, Y = y };
                            fv.SelectAndPositionItems(1, new[] { pidls[i] }, new[] { to }, SVSI_POSITIONITEM);
                            Console.Error.WriteLine("simge kartin altindan cekildi: " + pos[i].X + "," + pos[i].Y + " -> " + x + "," + y);
                        }
                        taken.Add(r);
                        log.Append(" | ").Append(i).Append(": ").Append(pos[i].X).Append(',').Append(pos[i].Y).Append(" -> ").Append(x).Append(',').Append(y);
                        done = true;
                    }
                }
            }
            return log.ToString();
        } finally {
            foreach (IntPtr p in pidls) Marshal.FreeCoTaskMem(p);
            Marshal.ReleaseComObject(fv);
        }
    }

    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr ctx);
    // Deneme: tek kart alaniyla (ekran pikseli) tasimadan ne olacagini yazar.
    public static string Try(int l, int t, int r, int b) {
        SetThreadDpiAwarenessContext(new IntPtr(-4));
        var list = new List<MasaSampler.RECT>();
        list.Add(new MasaSampler.RECT { Left = l, Top = t, Right = r, Bottom = b });
        return Clear(list, true);
    }
}
