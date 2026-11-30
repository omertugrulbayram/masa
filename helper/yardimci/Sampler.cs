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
    public struct Panel { public IntPtr Hwnd; public bool Edit, Icons, Top, Quiet, Lite; public List<RECT> Cards; }
    public static Panel ReadPanel(string file, IntPtr fallback) {
        var p = new Panel { Hwnd = fallback, Cards = new List<RECT>() };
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
    [DllImport("user32.dll", EntryPoint = "GetWindowLongW")] static extern int GetWindowLong32(IntPtr hWnd, int index);
    static readonly AutoResetEvent wake = new AutoResetEvent(false);
    static WinEventProc hookProc; // cop toplayici silmesin

    // Pencere olaylari (on plana gecis, kucultme/geri getirme, tasima bitti, gorunme/gizlenme, sanal masaustu) kart
    // penceresi dongusunu hemen uyandirir: kartlar ortulunce ya da yeniden gorununce beklemeden haber verilir.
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

    // Kartlar baska pencerelerin altinda mi: her kartin 3x3 noktasi kart penceresinin ustundeki gorunur uygulama
    // pencerelerinden birinin icinde kaliyorsa ortulu sayilir. Tiklamayi gecirenler (WS_EX_TRANSPARENT: oyun ve ekran
    // karti katmanlari), kucultulmus, gizli (cloaked) pencereler ve Masa'nin kendi pencereleri sayilmaz.
    static readonly List<RECT> above = new List<RECT>();
    public static bool Covered(IntPtr own, List<RECT> cards, uint ownPid) {
        if (cards.Count == 0) return false;
        above.Clear();
        IntPtr w = own;
        for (int i = 0; i < 4000; i++) {
            w = GetWindow(w, 3); // GW_HWNDPREV: bir ustteki
            if (w == IntPtr.Zero) break;
            if (!IsWindowVisible(w) || IsIconic(w)) continue;
            if ((GetWindowLong32(w, -20) & 0x20) != 0) continue; // WS_EX_TRANSPARENT
            int cloaked = 0;
            DwmGetWindowAttribute(w, 14, out cloaked, 4);
            if (cloaked != 0) continue;
            uint pid;
            GetWindowThreadProcessId(w, out pid);
            if (pid == ownPid) continue;
            RECT r;
            if (!GetWindowRect(w, out r) || r.Right - r.Left < 40 || r.Bottom - r.Top < 40) continue;
            above.Add(r);
        }
        if (above.Count == 0) return false;
        foreach (RECT c in cards) {
            int cw = c.Right - c.Left, ch = c.Bottom - c.Top;
            for (int ix = 0; ix < 3; ix++) for (int iy = 0; iy < 3; iy++) {
                int x = c.Left + 6 + (cw - 12) * ix / 2, y = c.Top + 6 + (ch - 12) * iy / 2;
                bool hit = false;
                foreach (RECT a in above) if (x >= a.Left && x < a.Right && y >= a.Top && y < a.Bottom) { hit = true; break; }
                if (!hit) return false;
            }
        }
        return true;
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
        int cover = -1;
        uint ownPid = 0;
        for (int i = 0; ; i++) {
            try {
                // Dosya yalniz degisince okunur.
                DateTime t = string.IsNullOrEmpty(file) ? DateTime.MinValue : System.IO.File.GetLastWriteTimeUtc(file);
                if (t != seenAt) { seenAt = t; p = ReadPanel(file, first); }
                WantTop = p.Top; Quiet = p.Quiet; Lite = p.Lite;
                IntPtr own = p.Hwnd;
                if (own != last) { last = own; host = IntPtr.Zero; i = 0; ownPid = 0; }
                if (own != IntPtr.Zero && IsWindow(own)) {
                    if (ownPid == 0) GetWindowThreadProcessId(own, out ownPid);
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
                    // Simgeler: kart alanlari degisince hemen, yoksa 10 sn'de bir (Explorer'a capraz surec mesajlari).
                    var key = new StringBuilder();
                    foreach (RECT c in p.Cards) key.Append(c.Left).Append(',').Append(c.Top).Append(',').Append(c.Right).Append(',').Append(c.Bottom).Append(';');
                    string k = key.ToString();
                    if (p.Icons && !p.Edit && p.Cards.Count > 0 && (k != cardsKey || (DateTime.UtcNow - iconsAt).TotalSeconds >= 10)) {
                        cardsKey = k; iconsAt = DateTime.UtcNow;
                        DesktopIcons.Clear(p.Cards, false);
                    }
                    int now = !p.Edit && Covered(own, p.Cards, ownPid) ? 1 : 0;
                    if (now != cover) { cover = now; Line("{\"cover\":" + (now == 1 ? "true" : "false") + "}"); }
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
            Line("{\"wallpaper\":" + Str(CurrentWallpaper()) + "}");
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
                Thread.Sleep(2000);
            }
        } catch (System.IO.IOException) { }
        // Masa kapaninca eski duvar kagidini geri koyar.
        try {
            if (!string.IsNullOrEmpty(restore) && System.IO.File.Exists(restore)) ApplyFrom(restore);
        } catch { }
    }
}

// Masaustu simgeleri kartlarin altinda kalmasin: kartlarla cakisan simge en yakin bos izgara yerine tasinir.
// Simgeler Explorer'in liste gorunumundedir (SysListView32); konumlar onun bellegi uzerinden okunur. "Otomatik
// duzenle" aciksa Explorer simgeleri kendi dizer, dokunulmaz.
public static class DesktopIcons {
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string cls, string title);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string title);
    [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr hWnd, uint msg, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongW")] static extern int GetWindowLong(IntPtr hWnd, int index);
    [DllImport("user32.dll")] static extern int MapWindowPoints(IntPtr from, IntPtr to, ref MasaSampler.RECT r, int n);
    [DllImport("user32.dll")] static extern bool SystemParametersInfo(uint action, uint param, ref MasaSampler.RECT r, uint flags);
    [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll")] static extern IntPtr VirtualAllocEx(IntPtr proc, IntPtr addr, IntPtr size, uint type, uint protect);
    [DllImport("kernel32.dll")] static extern bool VirtualFreeEx(IntPtr proc, IntPtr addr, IntPtr size, uint type);
    [DllImport("kernel32.dll")] static extern bool ReadProcessMemory(IntPtr proc, IntPtr addr, byte[] buf, IntPtr size, out IntPtr read);
    [DllImport("kernel32.dll")] static extern bool WriteProcessMemory(IntPtr proc, IntPtr addr, byte[] buf, IntPtr size, out IntPtr written);

    const uint LVM_GETITEMCOUNT = 0x1004, LVM_GETITEMRECT = 0x100E, LVM_GETITEMPOSITION = 0x1010, LVM_SETITEMPOSITION32 = 0x1031, LVM_GETITEMSPACING = 0x1033;
    const int LVS_AUTOARRANGE = 0x100;

    public static IntPtr ListView() {
        IntPtr pm = FindWindow("Progman", null);
        IntPtr view = pm == IntPtr.Zero ? IntPtr.Zero : FindWindowEx(pm, IntPtr.Zero, "SHELLDLL_DefView", null);
        IntPtr w = IntPtr.Zero;
        while (view == IntPtr.Zero && (w = FindWindowEx(IntPtr.Zero, w, "WorkerW", null)) != IntPtr.Zero)
            view = FindWindowEx(w, IntPtr.Zero, "SHELLDLL_DefView", null);
        return view == IntPtr.Zero ? IntPtr.Zero : FindWindowEx(view, IntPtr.Zero, "SysListView32", null);
    }

    static bool Hit(MasaSampler.RECT a, List<MasaSampler.RECT> list) {
        foreach (var b in list) if (a.Left < b.Right && b.Left < a.Right && a.Top < b.Bottom && b.Top < a.Bottom) return true;
        return false;
    }

    // Kart alanlari ekran pikseliyle gelir. dryRun: tasimaz, ne olacagini yazar (deneme icin).
    public static string Clear(List<MasaSampler.RECT> cards, bool dryRun) {
        IntPtr lv = ListView();
        if (lv == IntPtr.Zero) return "liste yok";
        if ((GetWindowLong(lv, -16) & LVS_AUTOARRANGE) != 0) return "otomatik duzen";
        int count = SendMessage(lv, LVM_GETITEMCOUNT, IntPtr.Zero, IntPtr.Zero).ToInt32();
        if (count <= 0 || count > 2000) return "simge yok";
        // Kart alanlari ve calisma alani liste gorunumunun koordinatlarina cevrilir.
        var local = new List<MasaSampler.RECT>();
        foreach (var c in cards) { var r = c; MapWindowPoints(IntPtr.Zero, lv, ref r, 2); local.Add(r); }
        var work = new MasaSampler.RECT();
        SystemParametersInfo(0x30, 0, ref work, 0); // SPI_GETWORKAREA: ana ekran, gorev cubugu haric
        MapWindowPoints(IntPtr.Zero, lv, ref work, 2);

        uint pid;
        GetWindowThreadProcessId(lv, out pid);
        IntPtr proc = OpenProcess(0x0008 | 0x0010 | 0x0020 | 0x0400, false, pid);
        if (proc == IntPtr.Zero) return "erisim yok";
        IntPtr mem = VirtualAllocEx(proc, IntPtr.Zero, new IntPtr(64), 0x1000 | 0x2000, 0x04);
        var log = new StringBuilder();
        try {
            if (mem == IntPtr.Zero) return "bellek yok";
            var pos = new int[count, 2];
            var box = new MasaSampler.RECT[count];
            byte[] buf = new byte[16];
            IntPtr n;
            for (int i = 0; i < count; i++) {
                SendMessage(lv, LVM_GETITEMPOSITION, new IntPtr(i), mem);
                ReadProcessMemory(proc, mem, buf, new IntPtr(8), out n);
                pos[i, 0] = BitConverter.ToInt32(buf, 0); pos[i, 1] = BitConverter.ToInt32(buf, 4);
                byte[] init = new byte[16]; // RECT.left = LVIR_BOUNDS (0)
                WriteProcessMemory(proc, mem, init, new IntPtr(16), out n);
                SendMessage(lv, LVM_GETITEMRECT, new IntPtr(i), mem);
                ReadProcessMemory(proc, mem, buf, new IntPtr(16), out n);
                box[i] = new MasaSampler.RECT { Left = BitConverter.ToInt32(buf, 0), Top = BitConverter.ToInt32(buf, 4), Right = BitConverter.ToInt32(buf, 8), Bottom = BitConverter.ToInt32(buf, 12) };
            }
            int sp = SendMessage(lv, LVM_GETITEMSPACING, IntPtr.Zero, IntPtr.Zero).ToInt32();
            int sx = sp & 0xFFFF, sy = (sp >> 16) & 0xFFFF;
            if (sx < 16 || sy < 16) return "aralik yok";
            // Izgara: simgelerin konumu sx/sy adimlariyla dizilir; baslangic en soldaki/ustteki simgeden.
            int gx = int.MaxValue, gy = int.MaxValue;
            for (int i = 0; i < count; i++) { gx = Math.Min(gx, pos[i, 0]); gy = Math.Min(gy, pos[i, 1]); }
            gx = ((gx % sx) + sx) % sx; gy = ((gy % sy) + sy) % sy;
            var taken = new List<MasaSampler.RECT>();
            var bad = new List<int>();
            for (int i = 0; i < count; i++) { if (Hit(box[i], local)) bad.Add(i); else taken.Add(box[i]); }
            log.Append("simge ").Append(count).Append(" aralik ").Append(sx).Append('x').Append(sy).Append(" kart altinda ").Append(bad.Count);
            foreach (int i in bad) {
                int ox = box[i].Left - pos[i, 0], oy = box[i].Top - pos[i, 1], w = box[i].Right - box[i].Left, h = box[i].Bottom - box[i].Top;
                bool done = false;
                // Windows'un dizisi gibi: soldan saga sutun sutun, her sutunda yukaridan asagi.
                for (int x = gx; x + ox + w <= work.Right + 2 && !done; x += sx) {
                    for (int y = gy; y + oy + h <= work.Bottom + 2 && !done; y += sy) {
                        var r = new MasaSampler.RECT { Left = x + ox, Top = y + oy, Right = x + ox + w, Bottom = y + oy + h };
                        if (r.Left < work.Left - 2 || r.Top < work.Top - 2 || Hit(r, local) || Hit(r, taken)) continue;
                        if (!dryRun) {
                            // LVM_SETITEMPOSITION (lParam'da konum) Win11 masaustunde simgeyi oynatmiyor; 32 bitlik
                            // surum konumu Explorer'in bellegine yazilan POINT'ten okur ve calisiyor.
                            BitConverter.GetBytes(x).CopyTo(buf, 0);
                            BitConverter.GetBytes(y).CopyTo(buf, 4);
                            WriteProcessMemory(proc, mem, buf, new IntPtr(8), out n);
                            SendMessage(lv, LVM_SETITEMPOSITION32, new IntPtr(i), mem);
                            Console.Error.WriteLine("simge kartin altindan cekildi: " + pos[i, 0] + "," + pos[i, 1] + " -> " + x + "," + y);
                        }
                        taken.Add(r);
                        log.Append(" | ").Append(i).Append(": ").Append(pos[i, 0]).Append(',').Append(pos[i, 1]).Append(" -> ").Append(x).Append(',').Append(y);
                        done = true;
                    }
                }
            }
            return log.ToString();
        } finally {
            if (mem != IntPtr.Zero) VirtualFreeEx(proc, mem, IntPtr.Zero, 0x8000);
            CloseHandle(proc);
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
