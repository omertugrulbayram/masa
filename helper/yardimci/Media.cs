// Calan medya (media.ps1'in C# karsiligi, yalniz masa-yardimci.exe'de): Windows'un medya oturumlarindan (tarayici,
// YouTube Music, Spotify) sarki bilgisini okur. Her degisiklikte bir JSON satiri yazar; calarken saniyede 20 kez
// ses seviyesi ({"lv":..}). Komutlar (toggle / next / prev) komut dosyasindan okunur. Satirlar MasaSampler.Line'dan.
using System;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;
using System.Threading;
using Windows.Foundation;
using Windows.Media.Control;
using Windows.Storage.Streams;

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

// Aygit listeleyici CLSID ile olusturulur (Commands.cs de ayni nesneyi kullanir; bkz. orasi).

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
                var en = (IMMDeviceEnumerator)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")));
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

public static class MasaMedia {
    // System.Runtime.WindowsRuntime (AsTask) birlesik Windows.winmd ister; o yok, islem durumu yoklanir.
    static T Await<T>(IAsyncOperation<T> op) {
        DateTime end = DateTime.UtcNow.AddSeconds(4);
        while (op.Status == AsyncStatus.Started) {
            if (DateTime.UtcNow > end) { try { op.Cancel(); } catch { } throw new TimeoutException("zaman asimi"); }
            Thread.Sleep(5);
        }
        if (op.Status == AsyncStatus.Error) throw op.ErrorCode ?? new Exception("hata");
        if (op.Status == AsyncStatus.Canceled) throw new OperationCanceledException();
        return op.GetResults();
    }

    static void Err(string s) { Console.Error.WriteLine(s); }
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

    static GlobalSystemMediaTransportControlsSession Pick(GlobalSystemMediaTransportControlsSessionManager mgr) {
        foreach (var s in mgr.GetSessions()) {
            if (s.GetPlaybackInfo().PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing) return s;
        }
        return mgr.GetCurrentSession();
    }

    static string Art(GlobalSystemMediaTransportControlsSessionMediaProperties props) {
        try {
            if (props.Thumbnail == null) return "";
            var stream = Await(props.Thumbnail.OpenReadAsync());
            byte[] bytes;
            try { bytes = WinStream.ReadAll(stream); } finally { try { stream.Dispose(); } catch { } }
            if (bytes.Length < 16) return "";
            string type = bytes[0] == 0xFF && bytes[1] == 0xD8 ? "image/jpeg" : bytes[0] == 0x52 && bytes[1] == 0x49 ? "image/webp" : "image/png";
            return "data:" + type + ";base64," + Convert.ToBase64String(bytes);
        } catch (Exception e) {
            Err("kapak okunamadı: " + e.Message);
            return "";
        }
    }

    static bool Alive(long pid) { return MasaSampler.ParentAlive(pid); }

    static void Loop(long parentPid, string command) {
        var mgr = Await(GlobalSystemMediaTransportControlsSessionManager.RequestAsync());
        string last = null, lastTrack = "", lastStatus = "";
        double? lastPos = null;
        long lastAt = 0;
        bool gotArt = false;
        int artTries = 0;
        double lastLv = -1;
        // Zamanlar turdan bagimsiz: calarken ve kartlar gorunurken 50 ms'lik turlar (ses seviyesi; hafif modda 100 ms),
        // yoksa 250 ms (yalniz komut dosyasi). Oturum calarken saniyede bir, duraklatilmis/bos iken 2 sn'de bir okunur.
        DateTime nextPoll = DateTime.MinValue, nextAlive = DateTime.UtcNow.AddSeconds(2), nextCmd = DateTime.MinValue;
        for (long tick = 1; ; tick++) {
            DateTime now = DateTime.UtcNow;
            bool metering = lastStatus == "Playing" && !MasaSampler.Quiet;
            if (metering) {
                float v = Meter.Peak();
                if (v >= 0) {
                    double lv = Math.Round(v, 3);
                    if (lv != lastLv) { MasaSampler.Line("{\"lv\":" + Num(lv) + "}"); lastLv = lv; }
                }
            } else if (lastLv > 0) { MasaSampler.Line("{\"lv\":0}"); lastLv = 0; }
            if (now >= nextAlive) { nextAlive = now.AddSeconds(2); if (!Alive(parentPid)) return; }

            bool force = false;
            if (now >= nextCmd && !string.IsNullOrEmpty(command) && File.Exists(command)) {
                string cmd = null;
                try { cmd = File.ReadAllText(command).Trim(); File.Delete(command); } catch { cmd = null; }
                if (!string.IsNullOrEmpty(cmd)) {
                    try {
                        var s = Pick(mgr);
                        if (s != null) {
                            if (cmd == "toggle") Await(s.TryTogglePlayPauseAsync());
                            else if (cmd == "next") Await(s.TrySkipNextAsync());
                            else if (cmd == "prev") Await(s.TrySkipPreviousAsync());
                        }
                    } catch (Exception e) { Err("medya komutu: " + e.Message); }
                    force = true;
                }
            }

            if (now >= nextCmd) nextCmd = now.AddMilliseconds(240);
            if (force || now >= nextPoll) {
                nextPoll = now.AddMilliseconds(lastStatus == "Playing" ? 1000 : 2000);
                try {
                    var s = Pick(mgr);
                    if (s == null) {
                        if (last != "none") { MasaSampler.Line("{\"media\":null}"); last = "none"; lastTrack = ""; lastStatus = ""; lastPos = null; }
                    } else {
                        var p = Await(s.TryGetMediaPropertiesAsync());
                        string status = s.GetPlaybackInfo().PlaybackStatus.ToString();
                        var tl = s.GetTimelineProperties();
                        double dur = Math.Round((tl.EndTime - tl.StartTime).TotalSeconds, 1);
                        double pos = tl.Position.TotalSeconds;
                        DateTime updated = tl.LastUpdatedTime.UtcDateTime;
                        if (status == "Playing" && updated.Year > 2000) pos += (DateTime.UtcNow - updated).TotalSeconds;
                        if (dur > 0) pos = Math.Min(pos, dur);
                        string app = s.SourceAppUserModelId;
                        string track = app + "|" + p.Title + "|" + p.Artist;
                        string art = null;
                        if (track != lastTrack) { lastTrack = track; artTries = 0; gotArt = false; }
                        // Tarayici kapagi sarki adindan biraz sonra verebilir: birkac kez yeniden dener.
                        if (!gotArt && artTries < 6) {
                            artTries++;
                            string a = Art(p);
                            if (a.Length > 0) { art = a; gotArt = true; } else if (artTries >= 6) art = "";
                        }
                        long nowMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                        string key = track + "|" + status + "|" + Num(dur);
                        // Konum beklenenden 1 sn fazla saparsa (ileri sarma, takilma) yeniden gonderilir.
                        double? expected = lastPos.HasValue && status == "Playing" ? lastPos + (nowMs - lastAt) / 1000.0 : lastPos;
                        if (key != last || art != null || !expected.HasValue || Math.Abs(pos - expected.Value) > 1.0) {
                            var b = new StringBuilder("{\"media\":{");
                            b.Append("\"app\":").Append(Str(app)).Append(",\"title\":").Append(Str(p.Title)).Append(",\"artist\":").Append(Str(p.Artist))
                             .Append(",\"album\":").Append(Str(p.AlbumTitle)).Append(",\"status\":").Append(Str(status))
                             .Append(",\"pos\":").Append(Num(Math.Round(pos, 1))).Append(",\"dur\":").Append(Num(dur)).Append(",\"at\":").Append(nowMs).Append('}');
                            if (art != null) b.Append(",\"art\":").Append(Str(art));
                            b.Append('}');
                            MasaSampler.Line(b.ToString());
                            last = key; lastPos = pos; lastAt = nowMs;
                        }
                        if (status != "Playing" && lastStatus == "Playing") { MasaSampler.Line("{\"lv\":0}"); lastLv = 0; }
                        lastStatus = status;
                    }
                } catch (Exception e) { Err("medya okunamadı: " + e.Message); }
            }
            Thread.Sleep(lastStatus == "Playing" && !MasaSampler.Quiet ? (MasaSampler.Lite ? 100 : 50) : 250);
        }
    }

    // Arka plan is parcacigi: durursa (WinRT hatasi vb.) artan aralikla 6 kez yeniden baslar; Masa kapaninca biter.
    public static void Start(long parentPid, string command) {
        var t = new Thread(delegate() {
            for (int i = 1; i <= 6; i++) {
                try { Loop(parentPid, command); } catch (Exception e) { Err("müzik: " + e.Message); }
                if (!Alive(parentPid)) return;
                Err("müzik yardımcısı durdu, " + (5 * i) + " sn sonra yeniden başlıyor");
                Thread.Sleep(5000 * i);
            }
            Err("müzik yardımcısı 6 kez durdu, bırakıldı");
        });
        t.IsBackground = true;
        // WinRT medya nesneleri cok is parcacikli dairede sorunsuz calisir.
        t.SetApartmentState(ApartmentState.MTA);
        t.Start();
    }
}
