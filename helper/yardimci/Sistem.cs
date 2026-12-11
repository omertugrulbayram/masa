// Cetik ve dock icin sistem komutlari (Nectar'in Rust tarafinin karsiligi, yalniz masa-yardimci.exe):
//   radios                     -> {"radios":{"wifi":true|false|null,"bt":...}}   radio <wifi|bt> <0|1>
//   bright                     -> {"bright":0..100|null}                       setbright <0..100>
//   btdevs                     -> {"btdevs":[{"id","name","connected"}]}         eslesmis Bluetooth aygitlari
//   dockwin                    -> {"dockwin":[{h,title,app,path,pid,min,fg}]} gorev cubugundaki pencereler
//   focus <hwnd> / minimize <hwnd> / close <hwnd>                          pencere islemleri
//   taskbar <0|1>              Windows gorev cubugunu gizle (dock acik) / geri getir
//   wifi                       -> {"wifi":{"on","ssid","nets":[{ssid,signal,secured,connected,known}]}} (tarar)
//   wifistatus                 -> {"wifistatus":{"on","ssid"}}   wificonnect <ssid> [parola]   wifidisconnect
//   btunpair <aygit kimligi>
// Gorev cubugu gizlenince isaret dosyasi yazilir; Masa kapaninca (ya da coker de yardimci kapaninca) geri getirilir.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Management;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using Windows.Devices.Enumeration;
using Windows.Devices.Radios;
using Windows.Devices.WiFi;
using Windows.Foundation;
using Windows.Networking.Connectivity;
using Windows.Security.Credentials;

public static class MasaSistem {
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
    delegate bool EnumProc(IntPtr h, IntPtr l);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongW")] static extern int GetWindowLong(IntPtr h, int i);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
    [StructLayout(LayoutKind.Sequential)] struct WRECT { public int L, T, R, B; }
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out WRECT r);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string cls, string title);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int size);
    [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr h, int flags, StringBuilder s, ref int size);
    [StructLayout(LayoutKind.Sequential)] struct APPBARDATA { public int cbSize; public IntPtr hWnd; public uint msg; public uint edge; public int l, t, r, b; public IntPtr lParam; }
    [DllImport("shell32.dll")] static extern IntPtr SHAppBarMessage(uint msg, ref APPBARDATA d);

    static void Err(string s) { Console.Error.WriteLine(s); }
    static string Str(string s) {
        var b = new StringBuilder("\"");
        foreach (char c in s ?? "") {
            if (c == '"' || c == '\\') b.Append('\\').Append(c);
            else if (c < 0x20) b.Append("\\u").Append(((int)c).ToString("x4"));
            else b.Append(c);
        }
        return b.Append('"').ToString();
    }
    // System.Runtime.WindowsRuntime (AsTask) yok: islem durumu yoklanir (Media.cs ile ayni).
    static T Await<T>(IAsyncOperation<T> op) {
        DateTime end = DateTime.UtcNow.AddSeconds(5);
        while (op.Status == AsyncStatus.Started) {
            if (DateTime.UtcNow > end) { try { op.Cancel(); } catch { } throw new TimeoutException("zaman asimi"); }
            Thread.Sleep(5);
        }
        if (op.Status == AsyncStatus.Error) throw op.ErrorCode ?? new Exception("hata");
        if (op.Status == AsyncStatus.Canceled) throw new OperationCanceledException();
        return op.GetResults();
    }

    // ── Wi-Fi / Bluetooth radyosu (Windows.Devices.Radios; yonetici gerekmez) ──
    // Ayni turden birden cok radyo olabilir (ornegin Bluetooth: dahili + USB ya da sanal): biri aciksa acik sayilir.
    static string State(RadioKind kind) {
        bool any = false, on = false;
        try {
            Await(Radio.RequestAccessAsync());
            foreach (Radio r in Await(Radio.GetRadiosAsync())) {
                if (r.Kind != kind) continue;
                any = true;
                if (r.State == RadioState.On) on = true;
            }
        } catch (Exception e) { Err("radyo: " + e.Message); }
        return !any ? "null" : on ? "true" : "false";
    }
    public static string Radios() { return "{\"radios\":{\"wifi\":" + State(RadioKind.WiFi) + ",\"bt\":" + State(RadioKind.Bluetooth) + "}}"; }
    public static void SetRadio(string kind, bool on) {
        RadioKind k = kind == "bt" ? RadioKind.Bluetooth : RadioKind.WiFi;
        Await(Radio.RequestAccessAsync());
        foreach (Radio r in Await(Radio.GetRadiosAsync())) if (r.Kind == k) { try { Await(r.SetStateAsync(on ? RadioState.On : RadioState.Off)); } catch (Exception e) { Err("radyo: " + e.Message); } }
    }
    public static string RadioList() {
        var b = new StringBuilder("{\"radiolist\":[");
        bool first = true;
        foreach (Radio r in Await(Radio.GetRadiosAsync())) { if (!first) b.Append(','); first = false; b.Append("{\"kind\":").Append(Str(r.Kind.ToString())).Append(",\"name\":").Append(Str(r.Name)).Append(",\"state\":").Append(Str(r.State.ToString())).Append('}'); }
        return b.Append("]}").ToString();
    }

    static void Wait(IAsyncAction op, int seconds) {
        DateTime end = DateTime.UtcNow.AddSeconds(seconds);
        while (op.Status == AsyncStatus.Started) {
            if (DateTime.UtcNow > end) { try { op.Cancel(); } catch { } throw new TimeoutException("zaman asimi"); }
            Thread.Sleep(10);
        }
        if (op.Status == AsyncStatus.Error) throw op.ErrorCode ?? new Exception("hata");
    }

    // ── Wi-Fi (Windows.Devices.WiFi; netsh ciktisi Turkce Windows'ta yerellesir, ayristirilmaz) ──
    static WiFiAdapter Adapter() {
        try {
            if (Await(WiFiAdapter.RequestAccessAsync()) != WiFiAccessStatus.Allowed) return null;
            var all = Await(WiFiAdapter.FindAllAdaptersAsync());
            return all.Count > 0 ? all[0] : null;
        } catch (Exception e) { Err("wi-fi: " + e.Message); return null; }
    }
    static string ConnectedSsid(WiFiAdapter a) {
        try {
            var p = Await(a.NetworkAdapter.GetConnectedProfileAsync());
            if (p == null || !p.IsWlanConnectionProfile) return null;
            return p.WlanConnectionProfileDetails.GetConnectedSsid();
        } catch { return null; }
    }
    public static string WifiStatus() {
        var a = Adapter();
        string ssid = a == null ? null : ConnectedSsid(a);
        return "{\"wifistatus\":{\"on\":" + State(RadioKind.WiFi) + ",\"ssid\":" + (ssid == null ? "null" : Str(ssid)) + "}}";
    }
    public static string Wifi() {
        var b = new StringBuilder("{\"wifi\":{\"on\":" + State(RadioKind.WiFi) + ",");
        var a = Adapter();
        string ssid = a == null ? null : ConnectedSsid(a);
        b.Append("\"ssid\":").Append(ssid == null ? "null" : Str(ssid)).Append(",\"nets\":[");
        if (a != null) {
            try { Wait(a.ScanAsync(), 8); } catch (Exception e) { Err("wi-fi tarama: " + e.Message); }
            var known = new HashSet<string>();
            try { foreach (ConnectionProfile p in NetworkInformation.GetConnectionProfiles()) if (p.IsWlanConnectionProfile) known.Add(p.ProfileName); } catch { }
            var seen = new HashSet<string>();
            bool first = true;
            foreach (WiFiAvailableNetwork n in a.NetworkReport.AvailableNetworks) {
                if (string.IsNullOrEmpty(n.Ssid) || !seen.Add(n.Ssid)) continue;
                bool secured = n.SecuritySettings.NetworkAuthenticationType != NetworkAuthenticationType.Open80211 && n.SecuritySettings.NetworkAuthenticationType != NetworkAuthenticationType.None;
                if (!first) b.Append(',');
                first = false;
                b.Append("{\"ssid\":").Append(Str(n.Ssid)).Append(",\"signal\":").Append(Math.Min(100, n.SignalBars * 25))
                 .Append(",\"secured\":").Append(secured ? "true" : "false").Append(",\"connected\":").Append(n.Ssid == ssid ? "true" : "false")
                 .Append(",\"known\":").Append(known.Contains(n.Ssid) ? "true" : "false").Append('}');
            }
        }
        return b.Append("]}}").ToString();
    }
    public static string WifiConnect(string ssid, string password) {
        var a = Adapter();
        if (a == null) return "{\"wificonnect\":\"yok\"}";
        WiFiAvailableNetwork net = null;
        foreach (WiFiAvailableNetwork n in a.NetworkReport.AvailableNetworks) if (n.Ssid == ssid) { net = n; break; }
        if (net == null) { try { Wait(a.ScanAsync(), 8); } catch { } foreach (WiFiAvailableNetwork n in a.NetworkReport.AvailableNetworks) if (n.Ssid == ssid) { net = n; break; } }
        if (net == null) return "{\"wificonnect\":\"bulunamadi\"}";
        WiFiConnectionResult r;
        if (string.IsNullOrEmpty(password)) r = Await(a.ConnectAsync(net, WiFiReconnectionKind.Automatic));
        else { var c = new PasswordCredential(); c.Password = password; r = Await(a.ConnectAsync(net, WiFiReconnectionKind.Automatic, c)); }
        return "{\"wificonnect\":" + Str(r.ConnectionStatus.ToString()) + "}";
    }
    public static void WifiDisconnect() { var a = Adapter(); if (a != null) a.Disconnect(); }
    public static void BtUnpair(string id) {
        var d = Await(DeviceInformation.CreateFromIdAsync(id));
        if (d != null && d.Pairing.IsPaired) Await(d.Pairing.UnpairAsync());
    }

    // ── Parlaklik (WMI; yalniz dizustu/dahili ekran, harici ekranda null) ──
    public static string Brightness() {
        try {
            using (var s = new ManagementObjectSearcher("root\\wmi", "SELECT CurrentBrightness FROM WmiMonitorBrightness"))
                foreach (ManagementObject o in s.Get()) return "{\"bright\":" + Convert.ToInt32(o["CurrentBrightness"]) + "}";
        } catch { }
        return "{\"bright\":null}";
    }
    public static void SetBrightness(int v) {
        v = Math.Max(0, Math.Min(100, v));
        using (var s = new ManagementObjectSearcher("root\\wmi", "SELECT * FROM WmiMonitorBrightnessMethods"))
            foreach (ManagementObject o in s.Get()) o.InvokeMethod("WmiSetBrightness", new object[] { (uint)1, (byte)v });
    }

    // ── Eslesmis Bluetooth aygitlari ──
    public static string BtDevices() {
        var b = new StringBuilder("{\"btdevs\":[");
        try {
            string sel = "System.Devices.Aep.ProtocolId:=\"{e0cbf06c-cd8b-4647-bb8a-263b43f0f974}\" OR System.Devices.Aep.ProtocolId:=\"{bb7bb05e-5972-42b5-94fc-76eaa7084d49}\"";
            sel = "(" + sel + ") AND System.Devices.Aep.IsPaired:=System.StructuredQueryType.Boolean#True";
            var props = new List<string> { "System.Devices.Aep.IsConnected" };
            var list = Await(DeviceInformation.FindAllAsync(sel, props, DeviceInformationKind.AssociationEndpoint));
            bool first = true;
            var seen = new HashSet<string>();
            foreach (DeviceInformation d in list) {
                if (string.IsNullOrEmpty(d.Name) || !seen.Add(d.Name)) continue;
                object c; d.Properties.TryGetValue("System.Devices.Aep.IsConnected", out c);
                if (!first) b.Append(',');
                first = false;
                b.Append("{\"id\":").Append(Str(d.Id)).Append(",\"name\":").Append(Str(d.Name)).Append(",\"connected\":").Append(c is bool && (bool)c ? "true" : "false").Append('}');
            }
        } catch (Exception e) { Err("bluetooth listesi: " + e.Message); }
        return b.Append("]}").ToString();
    }

    // ── Dock: gorev cubugunda gorunecek pencereler (kucultulmusler de) ──
    static string PathOf(uint pid) {
        IntPtr h = OpenProcess(0x1000, false, pid); // PROCESS_QUERY_LIMITED_INFORMATION
        if (h == IntPtr.Zero) return "";
        try { var s = new StringBuilder(1024); int n = s.Capacity; return QueryFullProcessImageName(h, 0, s, ref n) ? s.ToString() : ""; }
        finally { CloseHandle(h); }
    }
    // Uygulamanin gorunen adi (dosya aciklamasi; "brave" degil "Brave Browser"), yol basina bir kez okunur.
    static readonly Dictionary<string, string> names = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
    static string NameOf(string path, string exe) {
        string n;
        if (names.TryGetValue(path, out n)) return n;
        n = exe;
        try { var v = FileVersionInfo.GetVersionInfo(path); if (!string.IsNullOrWhiteSpace(v.FileDescription)) n = v.FileDescription.Trim(); else if (!string.IsNullOrWhiteSpace(v.ProductName)) n = v.ProductName.Trim(); } catch { }
        if (names.Count > 300) names.Clear();
        names[path] = n;
        return n;
    }
    public static string DockWindows(uint ownPid) {
        var b = new StringBuilder("{\"dockwin\":[");
        bool first = true;
        IntPtr fg = GetForegroundWindow();
        var paths = new Dictionary<uint, string>();
        EnumWindows(delegate(IntPtr h, IntPtr l) {
            if (!IsWindowVisible(h) || GetWindow(h, 4) != IntPtr.Zero) return true; // gorunmez ya da sahipli
            int ex = GetWindowLong(h, -20);
            if ((ex & 0x80) != 0 && (ex & 0x40000) == 0) return true; // TOOLWINDOW (APPWINDOW degilse)
            if ((ex & 0x08000000) != 0 && (ex & 0x40000) == 0) return true; // NOACTIVATE
            int cloaked; DwmGetWindowAttribute(h, 14, out cloaked, 4);
            if (cloaked != 0) return true;
            var t = new StringBuilder(256);
            if (GetWindowText(h, t, 256) == 0) return true;
            uint pid; GetWindowThreadProcessId(h, out pid);
            if (pid == ownPid) return true;
            string path;
            if (!paths.TryGetValue(pid, out path)) { path = PathOf(pid); paths[pid] = path; }
            string exe = System.IO.Path.GetFileNameWithoutExtension(path);
            if (exe.Length == 0 || exe.Equals("explorer", StringComparison.OrdinalIgnoreCase) && t.ToString() == "Program Manager") return true;
            if (!first) b.Append(',');
            first = false;
            b.Append("{\"h\":").Append(h.ToInt64()).Append(",\"title\":").Append(Str(t.ToString())).Append(",\"app\":").Append(Str(exe))
             .Append(",\"path\":").Append(Str(path)).Append(",\"pid\":").Append(pid).Append(",\"min\":").Append(IsIconic(h) ? "true" : "false")
             .Append(",\"fg\":").Append(h == fg ? "true" : "false").Append(",\"max\":").Append(IsZoomed(h) ? "true" : "false")
             .Append(",\"name\":").Append(Str(NameOf(path, exe)));
            WRECT r;
            if (GetWindowRect(h, out r)) b.Append(",\"r\":[").Append(r.L).Append(',').Append(r.T).Append(',').Append(r.R).Append(',').Append(r.B).Append(']');
            b.Append('}');
            return true;
        }, IntPtr.Zero);
        return b.Append("]}").ToString();
    }
    public static void Focus(IntPtr h) {
        if (!IsWindow(h)) return;
        if (IsIconic(h)) ShowWindow(h, 9); // SW_RESTORE
        keybd_event(0x12, 0, 0, UIntPtr.Zero); // Alt: Windows on plana gecirmeye izin versin
        keybd_event(0x12, 0, 2, UIntPtr.Zero);
        BringWindowToTop(h);
        SetForegroundWindow(h);
    }
    // Kabuk tuslari: start (Baslat menusu), search (Win+S), taskview (Win+Tab), desktop (Win+D), quick (Win+A hizli ayarlar), notify (Win+N bildirim + takvim).
    public static void Keys(string what) {
        byte k = what == "search" ? (byte)0x53 : what == "taskview" ? (byte)0x09 : what == "desktop" ? (byte)0x44 : what == "tray" ? (byte)0x42 : what == "quick" ? (byte)0x41 : what == "notify" ? (byte)0x4E : (byte)0;
        keybd_event(0x5B, 0, 0, UIntPtr.Zero); // sol Windows
        if (k != 0) { keybd_event(k, 0, 0, UIntPtr.Zero); keybd_event(k, 0, 2, UIntPtr.Zero); }
        keybd_event(0x5B, 0, 2, UIntPtr.Zero);
    }
    public static void Minimize(IntPtr h) { if (IsWindow(h)) ShowWindow(h, 6); }
    public static void Close(IntPtr h) { if (IsWindow(h)) PostMessage(h, 0x0010, IntPtr.Zero, IntPtr.Zero); } // WM_CLOSE

    // ── Gorev cubugu ──
    static int originalState = -1;
    public static bool TaskbarHidden;
    public static void Taskbar(bool hide) {
        var d = new APPBARDATA { cbSize = Marshal.SizeOf(typeof(APPBARDATA)) };
        if (originalState < 0) originalState = (int)SHAppBarMessage(4, ref d); // ABM_GETSTATE
        IntPtr tray = FindWindow("Shell_TrayWnd", null);
        // Dock her saniye yeniden ister: zaten gizliyse hicbir sey yapma (Explorer yeniden baslarsa yine gizler).
        if (hide && TaskbarHidden && (tray == IntPtr.Zero || !IsWindowVisible(tray))) return;
        // Gizlerken otomatik gizle (calisma alani ekranin altina kadar uzar) + pencereyi gizle; geri getirirken eski durum.
        d.lParam = new IntPtr(hide ? 1 : originalState);
        SHAppBarMessage(10, ref d); // ABM_SETSTATE
        if (tray != IntPtr.Zero) ShowWindow(tray, hide ? 0 : 5);
        TaskbarHidden = hide;
    }
    // Dock'un simge alani dugmesi: gizli gorev cubugunu (otomatik gizlede) bir an gosterip Win+B ile bildirim alanina odaklar.
    public static void TrayPeek(bool show) {
        if (!TaskbarHidden) return;
        IntPtr tray = FindWindow("Shell_TrayWnd", null);
        if (tray == IntPtr.Zero) return;
        ShowWindow(tray, show ? 5 : 0);
        if (show) {
            keybd_event(0x5B, 0, 0, UIntPtr.Zero); keybd_event(0x42, 0, 0, UIntPtr.Zero);
            keybd_event(0x42, 0, 2, UIntPtr.Zero); keybd_event(0x5B, 0, 2, UIntPtr.Zero);
        }
    }
    // Masa kapanirken (yardimci kapanmadan once) cagrilir.
    public static void RestoreTaskbar() { try { AppBar(IntPtr.Zero, 0, 0, 0, 0); } catch { } if (TaskbarHidden) { try { Taskbar(false); } catch { } } }

    // ── Dock icin ayrilmis alan (3.91.1) ──
    // Sabit dock'un seridi Windows'a appbar olarak bildirilir: buyutulen pencereler dock'un ustunde biter, alttaki
    // dugmeleri dock'un altinda kalmaz. Masa her saniye yeniden ister; ayni serit zaten ayrilmissa hicbir sey yapilmaz
    // (Explorer yeniden baslarsa calisma alani sifirlanir -> yeniden kaydedilir). h=0 ya da top>=bottom: kaldir.
    [DllImport("user32.dll")] static extern bool SystemParametersInfo(uint a, uint b, ref WRECT r, uint c);
    static IntPtr barHwnd = IntPtr.Zero;
    static int barL, barT, barR, barB;
    public static void AppBar(IntPtr h, int l, int t, int r, int b) {
        var d = new APPBARDATA { cbSize = Marshal.SizeOf(typeof(APPBARDATA)) };
        if (h == IntPtr.Zero || t >= b || !IsWindow(h)) {
            if (barHwnd != IntPtr.Zero) { d.hWnd = barHwnd; SHAppBarMessage(1, ref d); } // ABM_REMOVE
            barHwnd = IntPtr.Zero;
            return;
        }
        if (h == barHwnd && l == barL && t == barT && r == barR && b == barB) {
            var wa = new WRECT();
            // Calisma alaninin alti zaten seridin ustundeyse kayit yerinde.
            if (SystemParametersInfo(0x0030, 0, ref wa, 0) && wa.B <= t) return; // SPI_GETWORKAREA
        }
        if (barHwnd != IntPtr.Zero) { var old = d; old.hWnd = barHwnd; SHAppBarMessage(1, ref old); }
        d.hWnd = h;
        SHAppBarMessage(0, ref d); // ABM_NEW
        d.edge = 3; // ABE_BOTTOM
        d.l = l; d.t = t; d.r = r; d.b = b;
        SHAppBarMessage(3, ref d); // ABM_SETPOS (QUERYPOS yok: gizli gorev cubugunun ustune kaydirmasin)
        barHwnd = h; barL = l; barT = t; barR = r; barB = b;
    }
}
