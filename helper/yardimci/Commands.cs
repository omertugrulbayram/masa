// Masa'dan gelen komutlar (yalniz masa-yardimci.exe; standart girdiden satir satir, sekmeyle ayrilmis):
//   audio                      -> {"audio":{...}} uygulama basina ses, ana ses, cikis aygitlari
//   vol <pid> <0..1>           uygulamanin sesi        mute <pid> <0|1>   uygulamayi sustur
//   master <0..1>              ana ses                 mastermute <0|1>
//   dev <aygit kimligi>        varsayilan cikis aygitini degistir (hoparlor / kulaklik)
//   windows                    -> {"windows":[...]} on plandan geriye uygulama pencereleri
//   place <hwnd> <x> <y> <w> <h> [ekran penceresi]   pencereyi (ya da verilen pencerenin) ekraninin calisma alaninda
//                              kesirle (0..1) yerlestir
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

// Aygit listeleyici CLSID ile olusturulur: Media.cs ayni CLSID icin baska bir ComImport sinifi tanimliyor; iki sinif
// ayni surecte olunca ikinci olusturulan "MMDeviceEnumeratorCom turundeki nesne MMDeviceEnumeratorA turune atilamadi" veriyordu.
[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumeratorA {
    [PreserveSig] int EnumAudioEndpoints(int dataFlow, int mask, out IMMDeviceCollectionA devices);
    [PreserveSig] int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDeviceA device);
}
[ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceCollectionA {
    [PreserveSig] int GetCount(out int n);
    [PreserveSig] int Item(int i, out IMMDeviceA device);
}
[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceA {
    [PreserveSig] int Activate(ref Guid iid, int clsCtx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o);
    [PreserveSig] int OpenPropertyStore(int access, out IPropertyStoreA store);
    [PreserveSig] int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
}
[StructLayout(LayoutKind.Sequential)] struct PropKey { public Guid Fmt; public int Pid; }
[StructLayout(LayoutKind.Explicit, Size = 24)] struct PropVar { [FieldOffset(0)] public ushort Vt; [FieldOffset(8)] public IntPtr P; }
[ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IPropertyStoreA {
    [PreserveSig] int GetCount(out int n);
    [PreserveSig] int GetAt(int i, out PropKey k);
    [PreserveSig] int GetValue(ref PropKey k, out PropVar v);
}
[ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionManager2A {
    [PreserveSig] int GetAudioSessionControl(IntPtr a, int b, out IntPtr c);
    [PreserveSig] int GetSimpleAudioVolume(IntPtr a, int b, out IntPtr c);
    [PreserveSig] int GetSessionEnumerator(out IAudioSessionEnumeratorA e);
}
[ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionEnumeratorA {
    [PreserveSig] int GetCount(out int n);
    [PreserveSig] int GetSession(int i, out IAudioSessionControl2A s);
}
[ComImport, Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionControl2A {
    [PreserveSig] int GetState(out int state);
    [PreserveSig] int GetDisplayName([MarshalAs(UnmanagedType.LPWStr)] out string s);
    [PreserveSig] int SetDisplayName(string s, ref Guid g);
    [PreserveSig] int GetIconPath([MarshalAs(UnmanagedType.LPWStr)] out string s);
    [PreserveSig] int SetIconPath(string s, ref Guid g);
    [PreserveSig] int GetGroupingParam(out Guid g);
    [PreserveSig] int SetGroupingParam(ref Guid g, ref Guid c);
    [PreserveSig] int RegisterAudioSessionNotification(IntPtr n);
    [PreserveSig] int UnregisterAudioSessionNotification(IntPtr n);
    [PreserveSig] int GetSessionIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string s);
    [PreserveSig] int GetSessionInstanceIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string s);
    [PreserveSig] int GetProcessId(out uint pid);
    [PreserveSig] int IsSystemSoundsSession();
}
[ComImport, Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface ISimpleAudioVolumeA {
    [PreserveSig] int SetMasterVolume(float v, ref Guid g);
    [PreserveSig] int GetMasterVolume(out float v);
    [PreserveSig] int SetMute(bool m, ref Guid g);
    [PreserveSig] int GetMute(out bool m);
}
[ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolumeA {
    [PreserveSig] int RegisterControlChangeNotify(IntPtr n);
    [PreserveSig] int UnregisterControlChangeNotify(IntPtr n);
    [PreserveSig] int GetChannelCount(out int n);
    [PreserveSig] int SetMasterVolumeLevel(float v, ref Guid g);
    [PreserveSig] int SetMasterVolumeLevelScalar(float v, ref Guid g);
    [PreserveSig] int GetMasterVolumeLevel(out float v);
    [PreserveSig] int GetMasterVolumeLevelScalar(out float v);
    [PreserveSig] int SetChannelVolumeLevel(int c, float v, ref Guid g);
    [PreserveSig] int SetChannelVolumeLevelScalar(int c, float v, ref Guid g);
    [PreserveSig] int GetChannelVolumeLevel(int c, out float v);
    [PreserveSig] int GetChannelVolumeLevelScalar(int c, out float v);
    [PreserveSig] int SetMute(bool m, ref Guid g);
    [PreserveSig] int GetMute(out bool m);
}
// Varsayilan aygiti degistirmek icin Windows'un belgelenmemis (ama Windows 7'den beri ayni) arayuzu.
[ComImport, Guid("870af99c-171d-4f9e-af0d-e63df40c2bc9")] class PolicyConfigA {}
[ComImport, Guid("f8679f50-850a-41cf-9c72-430f290290c8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IPolicyConfigA {
    [PreserveSig] int GetMixFormat(string id, IntPtr f);
    [PreserveSig] int GetDeviceFormat(string id, bool d, IntPtr f);
    [PreserveSig] int ResetDeviceFormat(string id);
    [PreserveSig] int SetDeviceFormat(string id, IntPtr a, IntPtr b);
    [PreserveSig] int GetProcessingPeriod(string id, bool d, IntPtr a, IntPtr b);
    [PreserveSig] int SetProcessingPeriod(string id, IntPtr a);
    [PreserveSig] int GetShareMode(string id, IntPtr m);
    [PreserveSig] int SetShareMode(string id, IntPtr m);
    [PreserveSig] int GetPropertyValue(string id, bool fx, IntPtr k, IntPtr v);
    [PreserveSig] int SetPropertyValue(string id, bool fx, IntPtr k, IntPtr v);
    [PreserveSig] int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, int role);
}

public static class MasaCommands {
    static Guid none = Guid.Empty;
    static string Num(double v) { return v.ToString("0.###", CultureInfo.InvariantCulture); }
    static string Str(string s) {
        var b = new StringBuilder("\"");
        foreach (char c in s ?? "") {
            if (c == '"' || c == '\\') b.Append('\\').Append(c);
            else if (c < 32) b.Append("\\u").Append(((int)c).ToString("x4"));
            else b.Append(c);
        }
        return b.Append('"').ToString();
    }
    static void Err(string s) { Console.Error.WriteLine(s); }

    // ── Ses ──
    [DllImport("ole32.dll")] static extern int PropVariantClear(ref PropVar v);
    static readonly Dictionary<uint, string[]> procs = new Dictionary<uint, string[]>(); // pid -> ad, yol
    static string[] ProcOf(uint pid) {
        string[] found;
        if (procs.TryGetValue(pid, out found)) return found;
        string name = "", path = "";
        try {
            var p = Process.GetProcessById((int)pid);
            name = p.ProcessName;
            try { path = p.MainModule.FileName; string d = p.MainModule.FileVersionInfo.FileDescription; if (!string.IsNullOrWhiteSpace(d)) name = d.Trim(); } catch { }
        } catch { }
        if (procs.Count > 300) procs.Clear();
        return procs[pid] = new string[] { name, path };
    }
    static IMMDeviceA DefaultDevice() {
        var en = (IMMDeviceEnumeratorA)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")));
        IMMDeviceA dev;
        return en.GetDefaultAudioEndpoint(0, 1, out dev) == 0 ? dev : null;
    }
    static T Activate<T>(IMMDeviceA dev) where T : class {
        Guid iid = typeof(T).GUID;
        object o;
        return dev.Activate(ref iid, 23, IntPtr.Zero, out o) == 0 ? o as T : null;
    }
    static string NameOf(IMMDeviceA dev) {
        try {
            IPropertyStoreA st;
            if (dev.OpenPropertyStore(0, out st) != 0) return "";
            var k = new PropKey { Fmt = new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"), Pid = 14 };
            PropVar v;
            if (st.GetValue(ref k, out v) != 0) return "";
            string s = v.Vt == 31 ? Marshal.PtrToStringUni(v.P) : "";
            PropVariantClear(ref v);
            return s ?? "";
        } catch { return ""; }
    }
    // Ayni uygulamanin birden cok oturumu (sekmeler) tek satirda: ses en buyugu, susturma hepsi susukken.
    class App { public uint Pid; public float V; public bool M = true; public bool Active; public List<ISimpleAudioVolumeA> Vols = new List<ISimpleAudioVolumeA>(); }
    static Dictionary<uint, App> Sessions() {
        var apps = new Dictionary<uint, App>();
        var dev = DefaultDevice();
        if (dev == null) return apps;
        var mgr = Activate<IAudioSessionManager2A>(dev);
        if (mgr == null) return apps;
        IAudioSessionEnumeratorA en;
        if (mgr.GetSessionEnumerator(out en) != 0) return apps;
        int n;
        en.GetCount(out n);
        for (int i = 0; i < n; i++) {
            IAudioSessionControl2A s;
            if (en.GetSession(i, out s) != 0 || s == null) continue;
            if (s.IsSystemSoundsSession() == 0) continue;
            int state; s.GetState(out state);
            if (state == 2) continue; // AudioSessionStateExpired
            uint pid; s.GetProcessId(out pid);
            if (pid == 0) continue;
            var vol = s as ISimpleAudioVolumeA;
            if (vol == null) continue;
            App a;
            if (!apps.TryGetValue(pid, out a)) { a = new App { Pid = pid }; apps[pid] = a; }
            float v; bool m;
            vol.GetMasterVolume(out v); vol.GetMute(out m);
            a.V = Math.Max(a.V, v); a.M = a.M && m; a.Active = a.Active || state == 1;
            a.Vols.Add(vol);
        }
        return apps;
    }
    static string Audio() {
        var b = new StringBuilder("{\"audio\":{");
        var dev = DefaultDevice();
        string defId = "";
        if (dev != null) {
            dev.GetId(out defId);
            var ep = Activate<IAudioEndpointVolumeA>(dev);
            float v = 0; bool m = false;
            if (ep != null) { ep.GetMasterVolumeLevelScalar(out v); ep.GetMute(out m); }
            b.Append("\"master\":").Append(Num(v)).Append(",\"mute\":").Append(m ? "true" : "false").Append(",\"dev\":").Append(Str(defId)).Append(',');
        }
        b.Append("\"devs\":[");
        try {
            var en = (IMMDeviceEnumeratorA)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")));
            IMMDeviceCollectionA col;
            if (en.EnumAudioEndpoints(0, 1, out col) == 0) {
                int n; col.GetCount(out n);
                for (int i = 0; i < n; i++) {
                    IMMDeviceA d; if (col.Item(i, out d) != 0) continue;
                    string id; d.GetId(out id);
                    if (i > 0) b.Append(',');
                    b.Append("{\"id\":").Append(Str(id)).Append(",\"name\":").Append(Str(NameOf(d))).Append('}');
                }
            }
        } catch (Exception e) { Err("ses aygitlari: " + e.Message); }
        b.Append("],\"apps\":[");
        bool first = true;
        foreach (var a in Sessions().Values) {
            var p = ProcOf(a.Pid);
            if (p[0].Length == 0) continue;
            if (!first) b.Append(',');
            first = false;
            b.Append("{\"pid\":").Append(a.Pid).Append(",\"name\":").Append(Str(p[0])).Append(",\"path\":").Append(Str(p[1]))
             .Append(",\"v\":").Append(Num(a.V)).Append(",\"m\":").Append(a.M ? "true" : "false").Append(",\"active\":").Append(a.Active ? "true" : "false").Append('}');
        }
        return b.Append("]}}").ToString();
    }
    static void SetApp(uint pid, float? v, bool? m) {
        App a;
        if (!Sessions().TryGetValue(pid, out a)) return;
        foreach (var vol in a.Vols) {
            if (v.HasValue) vol.SetMasterVolume(Math.Max(0, Math.Min(1, v.Value)), ref none);
            if (m.HasValue) vol.SetMute(m.Value, ref none);
        }
    }
    static void SetMaster(float? v, bool? m) {
        var dev = DefaultDevice();
        var ep = dev == null ? null : Activate<IAudioEndpointVolumeA>(dev);
        if (ep == null) return;
        if (v.HasValue) ep.SetMasterVolumeLevelScalar(Math.Max(0, Math.Min(1, v.Value)), ref none);
        if (m.HasValue) ep.SetMute(m.Value, ref none);
    }
    static void SetDevice(string id) {
        var pc = (IPolicyConfigA)new PolicyConfigA();
        for (int role = 0; role < 3; role++) pc.SetDefaultEndpoint(id, role);
    }

    // ── Pencereler ──
    [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
    [StructLayout(LayoutKind.Sequential)] struct MONITORINFO { public int Size; public RECT Mon, Work; public int Flags; }
    delegate bool EnumProc(IntPtr h, IntPtr l);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongW")] static extern int GetWindowLong(IntPtr h, int i);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint flags);
    [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO i);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, uint f);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int size);
    [DllImport("dwmapi.dll", EntryPoint = "DwmGetWindowAttribute")] static extern int DwmGetInt(IntPtr h, int a, out int v, int size);

    static string Windows(uint ownPid) {
        var b = new StringBuilder("{\"windows\":[");
        bool first = true;
        int count = 0;
        EnumWindows(delegate(IntPtr h, IntPtr l) {
            if (count >= 12) return false;
            if (!IsWindowVisible(h) || IsIconic(h) || GetWindow(h, 4) != IntPtr.Zero) return true; // sahipli (iletisim kutusu) degil
            int ex = GetWindowLong(h, -20);
            if ((ex & 0x80) != 0 || (ex & 0x20) != 0) return true; // TOOLWINDOW, TRANSPARENT
            int cloaked; DwmGetInt(h, 14, out cloaked, 4);
            if (cloaked != 0) return true;
            var t = new StringBuilder(256);
            if (GetWindowText(h, t, 256) == 0) return true;
            uint pid; GetWindowThreadProcessId(h, out pid);
            if (pid == ownPid) return true;
            var p = ProcOf(pid);
            if (p[0] == "Program Manager" || p[0].Length == 0) return true;
            RECT r; GetWindowRect(h, out r);
            if (r.R - r.L < 120 || r.B - r.T < 80) return true;
            if (!first) b.Append(',');
            first = false;
            count++;
            b.Append("{\"h\":").Append(h.ToInt64()).Append(",\"title\":").Append(Str(t.ToString())).Append(",\"app\":").Append(Str(p[0])).Append(",\"path\":").Append(Str(p[1])).Append('}');
            return true;
        }, IntPtr.Zero);
        return b.Append("]}").ToString();
    }

    // Kesirli yerlesim: calisma alaninin (gorev cubugu haric) icinde, pencereler arasinda ve kenarda 8 px bosluk.
    // Windows 10/11 pencerelerinin gorunmez kenarligi (DWM) hesaba katilir: gorunen kenar tam yerine oturur.
    static void Place(IntPtr h, double fx, double fy, double fw, double fh, IntPtr screenOf) {
        IntPtr mon = MonitorFromWindow(screenOf != IntPtr.Zero ? screenOf : h, 2);
        var mi = new MONITORINFO { Size = Marshal.SizeOf(typeof(MONITORINFO)) };
        if (!GetMonitorInfo(mon, ref mi)) return;
        if (IsZoomed(h) || IsIconic(h)) ShowWindow(h, 9);
        int gap = 8;
        int W = mi.Work.R - mi.Work.L, H = mi.Work.B - mi.Work.T;
        int x0 = mi.Work.L + (int)Math.Round(fx * W), x1 = mi.Work.L + (int)Math.Round((fx + fw) * W);
        int y0 = mi.Work.T + (int)Math.Round(fy * H), y1 = mi.Work.T + (int)Math.Round((fy + fh) * H);
        x0 += fx <= 0.001 ? gap : gap / 2; x1 -= fx + fw >= 0.999 ? gap : gap / 2;
        y0 += fy <= 0.001 ? gap : gap / 2; y1 -= fy + fh >= 0.999 ? gap : gap / 2;
        RECT outer, vis;
        GetWindowRect(h, out outer);
        int dl = 0, dt = 0, dr = 0, db = 0;
        if (DwmGetWindowAttribute(h, 9, out vis, Marshal.SizeOf(typeof(RECT))) == 0) {
            dl = vis.L - outer.L; dt = vis.T - outer.T; dr = outer.R - vis.R; db = outer.B - vis.B;
        }
        SetWindowPos(h, IntPtr.Zero, x0 - dl, y0 - dt, (x1 - x0) + dl + dr, (y1 - y0) + dt + db, 0x0004 | 0x0010); // NOZORDER, NOACTIVATE
    }

    static float? F(string s) { float v; return float.TryParse(s, NumberStyles.Float, CultureInfo.InvariantCulture, out v) ? v : (float?)null; }
    static double D(string s) { double v; return double.TryParse(s, NumberStyles.Float, CultureInfo.InvariantCulture, out v) ? v : 0; }

    public static void Start(long parentPid) {
        var t = new Thread(delegate() {
            try { SetThreadDpiAwarenessContext(new IntPtr(-4)); } catch { }
            string line;
            while ((line = Console.In.ReadLine()) != null) {
                string[] a = line.Split('\t');
                try {
                    switch (a[0]) {
                        case "audio": MasaSampler.Line(Audio()); break;
                        case "vol": SetApp(uint.Parse(a[1]), F(a[2]), null); break;
                        case "mute": SetApp(uint.Parse(a[1]), null, a[2] == "1"); break;
                        case "master": SetMaster(F(a[1]), null); break;
                        case "mastermute": SetMaster(null, a[1] == "1"); break;
                        case "dev": SetDevice(a[1]); MasaSampler.Line(Audio()); break;
                        case "windows": MasaSampler.Line(Windows((uint)parentPid)); break;
                        case "radios": MasaSampler.Line(MasaSistem.Radios()); break;
                        case "radiolist": MasaSampler.Line(MasaSistem.RadioList()); break;
                        case "radio": MasaSistem.SetRadio(a[1], a[2] == "1"); MasaSampler.Line(MasaSistem.Radios()); break;
                        case "bright": MasaSampler.Line(MasaSistem.Brightness()); break;
                        case "setbright": MasaSistem.SetBrightness(int.Parse(a[1])); break;
                        case "btdevs": MasaSampler.Line(MasaSistem.BtDevices()); break;
                        case "dockwin": MasaSampler.Line(MasaSistem.DockWindows((uint)parentPid)); break;
                        case "focus": MasaSistem.Focus(new IntPtr(long.Parse(a[1]))); break;
                        case "minimize": MasaSistem.Minimize(new IntPtr(long.Parse(a[1]))); break;
                        case "close": MasaSistem.Close(new IntPtr(long.Parse(a[1]))); break;
                        case "taskbar": MasaSistem.Taskbar(a[1] == "1"); break;
                        case "appbar": MasaSistem.AppBar(new IntPtr(long.Parse(a[1])), a.Length > 5 ? int.Parse(a[2]) : 0, a.Length > 5 ? int.Parse(a[3]) : 0, a.Length > 5 ? int.Parse(a[4]) : 0, a.Length > 5 ? int.Parse(a[5]) : 0); break;
                        case "keys": MasaSistem.Keys(a[1]); break;
                        case "traypeek": MasaSistem.TrayPeek(a[1] == "1"); break;
                        case "wifi": MasaSampler.Line(MasaSistem.Wifi()); break;
                        case "wifistatus": MasaSampler.Line(MasaSistem.WifiStatus()); break;
                        case "wificonnect": MasaSampler.Line(MasaSistem.WifiConnect(a[1], a.Length > 2 ? a[2] : null)); break;
                        case "wifidisconnect": MasaSistem.WifiDisconnect(); break;
                        case "btunpair": MasaSistem.BtUnpair(a[1]); MasaSampler.Line(MasaSistem.BtDevices()); break;
                        case "place": Place(new IntPtr(long.Parse(a[1])), D(a[2]), D(a[3]), D(a[4]), D(a[5]), a.Length > 6 ? new IntPtr(long.Parse(a[6])) : IntPtr.Zero); break;
                    }
                } catch (Exception e) { Err("komut (" + a[0] + "): " + e.Message); }
            }
        });
        t.IsBackground = true;
        // COM ses nesneleri cok is parcacikli dairede.
        t.SetApartmentState(ApartmentState.MTA);
        t.Start();
    }
}
