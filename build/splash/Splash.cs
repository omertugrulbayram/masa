// Masa kurulum penceresi (masa-kurulum.exe). NSIS kurulumu sessize alınır, onun yerine bu pencere görünür:
// çerçevesiz, yarı saydam cam kart; maskot kartları dizer, altta ilerleme. Kurulum bitince "Masan hazır",
// Masa başlatılır ve pencere kaybolur. Derleme: tools/installer/build.js (Windows'taki .NET Framework csc.exe).
//
// Argümanlar: --pid <kurulum süreci> --dir <kurulum klasörü> --kb <beklenen boy, KB> --ready <dosya>
//             --exe <Masa.exe> [--lang tr|en] [--demo <sn>]
// --ready: pencere ekrana gelince bu dosya yazılır; NSIS ancak o zaman kendini sessize alır (bu pencere hiç
// açılamazsa kurulum eski hâliyle görünür kalır). --demo: kurulum olmadan önizleme (sn sonra "bitti").
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.Globalization;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

namespace MasaKurulum
{
    static class Program
    {
        [DllImport("shcore.dll")] static extern int SetProcessDpiAwareness(int v);
        [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

        [STAThread]
        static int Main(string[] args)
        {
            try { SetProcessDpiAwareness(2); } catch { try { SetProcessDPIAware(); } catch { } }
            var o = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            for (int i = 0; i + 1 < args.Length; i += 2) if (args[i].StartsWith("--")) o[args[i].Substring(2)] = args[i + 1];
            Application.EnableVisualStyles();
            var f = new Splash(o);
            Application.Run(f);
            return f.Result;
        }
    }

    class Splash : Form
    {
        // ── Ayarlar ───────────────────────────────────────────────────────────────────────────────────────────
        const int W = 440, H = 340, M = 28; // kart boyu ve gölge payı (mantıksal piksel)
        readonly float s;                   // DPI ölçeği
        readonly bool en;
        readonly int pid;
        readonly string dir, ready, exe;
        readonly long expected;
        readonly double demo;
        readonly string shot;   // --shot <dosya>: kareleri ekrana bakmadan kaydet (test); --shot-at "1.5,4.2" sn
        readonly List<double> shotAt = new List<double>();
        public int Result;

        // ── Durum ─────────────────────────────────────────────────────────────────────────────────────────────
        readonly Stopwatch clock = Stopwatch.StartNew();
        readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
        double shown;            // gösterilen ilerleme 0..1
        double target;           // ölçülen ilerleme
        long startBytes = -1;    // açılışta klasörde olan (yeniden kurulum)
        volatile int state;      // 0 kuruluyor, 1 bitti, 2 hata
        double doneAt = -1, leaveAt = -1;
        double nextBlink = 2.2, blinkAt = -10;
        bool readyWritten, launched;
        readonly Random rnd = new Random();
        readonly PrivateFontCollection fonts = new PrivateFontCollection();
        FontFamily fam;
        readonly List<Spark> sparks = new List<Spark>();

        struct Spark { public float x, y, vx, vy, life, max, size; public Color c; }

        // Renkler (Masa'nın lila paleti).
        static readonly Color Ink = Color.FromArgb(21, 23, 42);
        static readonly Color Lav = Color.FromArgb(180, 190, 254);
        static readonly Color Mauve = Color.FromArgb(203, 166, 247);
        static readonly Color Text1 = Color.FromArgb(236, 238, 250);
        static readonly Color Text2 = Color.FromArgb(150, 156, 184);

        string[] Phrases { get {
            return en
                ? new[] { "Laying out your cards…", "Painting your pixel room…", "Setting the clock…", "Filling the cat bowl…", "Picking a wallpaper…", "Tuning the music card…" }
                : new[] { "Kartlar diziliyor…", "Pixel odan boyanıyor…", "Saat kuruluyor…", "Kedinin maması konuyor…", "Duvar kağıdı seçiliyor…", "Müzik kartı akort ediliyor…" };
        } }

        public Splash(Dictionary<string, string> o)
        {
            string v;
            pid = o.TryGetValue("pid", out v) ? ParseInt(v) : 0;
            dir = o.TryGetValue("dir", out v) ? v : null;
            ready = o.TryGetValue("ready", out v) ? v : null;
            exe = o.TryGetValue("exe", out v) ? v : null;
            expected = (o.TryGetValue("kb", out v) ? ParseInt(v) : 0) * 1024L;
            if (expected < 50L * 1024 * 1024) expected = 340L * 1024 * 1024;
            demo = o.TryGetValue("demo", out v) ? ParseInt(v) : 0;
            shot = o.TryGetValue("shot", out v) ? v : null;
            if (o.TryGetValue("shot-at", out v))
                foreach (var x in v.Split(',')) { double d; if (double.TryParse(x, NumberStyles.Float, CultureInfo.InvariantCulture, out d)) shotAt.Add(d); }
            en = o.TryGetValue("lang", out v) ? v == "en" : CultureInfo.CurrentUICulture.TwoLetterISOLanguageName != "tr";

            using (var g = Graphics.FromHwnd(IntPtr.Zero)) s = g.DpiX / 96f;
            LoadFonts();
            LoadImages();

            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = true;
            StartPosition = FormStartPosition.Manual;
            Text = en ? "Installing Masa" : "Masa kuruluyor";
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
            var wa = Screen.PrimaryScreen.WorkingArea;
            int bw = (int)Math.Ceiling((W + 2 * M) * s), bh = (int)Math.Ceiling((H + 2 * M) * s);
            Bounds = new Rectangle(wa.X + (wa.Width - bw) / 2, wa.Y + (wa.Height - bh) / 2, bw, bh);

            timer.Interval = 15;
            timer.Tick += (a, b) => Tick();
            if (demo <= 0) StartWatchers();
        }

        static int ParseInt(string v) { int n; return int.TryParse(v, out n) ? n : 0; }

        protected override CreateParams CreateParams
        {
            get { var cp = base.CreateParams; cp.ExStyle |= 0x80000 /* WS_EX_LAYERED */; return cp; }
        }

        protected override void OnShown(EventArgs e) { base.OnShown(e); Tick(); timer.Start(); }

        // Kart sürüklenebilir.
        [DllImport("user32.dll")] static extern bool ReleaseCapture();
        [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h, int m, IntPtr w, IntPtr l);
        protected override void OnMouseDown(MouseEventArgs e)
        {
            base.OnMouseDown(e);
            if (state == 2) { Leave(); return; }
            if (e.Button == MouseButtons.Left) { ReleaseCapture(); SendMessage(Handle, 0xA1, (IntPtr)2, IntPtr.Zero); }
        }

        // Maskot görselleri (tools/maskot/hazirla.py → build/splash/maskot-*.png, exe'ye gömülü). Yoksa kodla çizilir.
        readonly Dictionary<string, Bitmap> pics = new Dictionary<string, Bitmap>();
        void LoadImages()
        {
            foreach (var name in new[] { "carry", "cheer", "sad", "idle", "blink" })
            {
                try
                {
                    var st = Assembly.GetExecutingAssembly().GetManifestResourceStream("maskot-" + name + ".png");
                    if (st != null) pics[name] = new Bitmap(st);
                }
                catch { }
            }
        }

        void LoadFonts()
        {
            foreach (var name in new[] { "outfit-400.ttf", "outfit-600.ttf" })
            {
                try
                {
                    using (var st = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
                    {
                        if (st == null) continue;
                        var data = new byte[st.Length];
                        st.Read(data, 0, data.Length);
                        IntPtr p = Marshal.AllocCoTaskMem(data.Length); // süreç boyunca tutulur
                        Marshal.Copy(data, 0, p, data.Length);
                        fonts.AddMemoryFont(p, data.Length);
                    }
                }
                catch { }
            }
            fam = fonts.Families.Length > 0 ? fonts.Families[0] : new FontFamily("Segoe UI");
        }

        // ── Kurulumu izleme ───────────────────────────────────────────────────────────────────────────────────
        void StartWatchers()
        {
            // Kurulum süreci bitince çıkış koduna bakılır.
            new Thread(() =>
            {
                int code = 0;
                try
                {
                    using (var p = Process.GetProcessById(pid)) { p.WaitForExit(); try { code = p.ExitCode; } catch { code = 0; } }
                }
                catch { code = 0; }
                bool ok = code == 0 && (exe == null || File.Exists(exe));
                state = ok ? 1 : 2;
            }) { IsBackground = true }.Start();

            // Klasörün boyu ilerlemeyi verir (yeniden kurulumda zamana göre tahmin).
            new Thread(() =>
            {
                while (state == 0)
                {
                    long n = DirSize(dir);
                    if (startBytes < 0) startBytes = n;
                    if (startBytes > expected / 2) target = Math.Max(target, 1 - Math.Exp(-clock.Elapsed.TotalSeconds / 7.0));
                    else target = Math.Max(target, Math.Min(1, n / (double)expected));
                    Thread.Sleep(250);
                }
            }) { IsBackground = true }.Start();
        }

        static long DirSize(string d)
        {
            long n = 0;
            if (string.IsNullOrEmpty(d) || !Directory.Exists(d)) return 0;
            try
            {
                foreach (var f in Directory.EnumerateFiles(d, "*", SearchOption.AllDirectories))
                {
                    try { n += new FileInfo(f).Length; } catch { }
                }
            }
            catch { }
            return n;
        }

        // ── Döngü ─────────────────────────────────────────────────────────────────────────────────────────────
        void Tick()
        {
            double t = clock.Elapsed.TotalSeconds;
            if (demo > 0)
            {
                target = Math.Min(1, t / demo);
                if (t >= demo && state == 0) state = 1;
            }
            if (state == 1 && doneAt < 0) { doneAt = t; Burst(); }
            if (state == 2 && doneAt < 0) doneAt = t;

            // İlerleme yumuşak akar; kurulum bitmeden %96'yı geçmez. Hiç ölçülemese de yavaşça ilerler.
            double cap = state == 1 ? 1 : 0.96;
            double floor = 0.9 * (1 - Math.Exp(-t / 25.0));
            double want = Math.Min(cap, Math.Max(target, floor));
            if (state == 1) want = 1;
            shown += (want - shown) * (state == 1 ? 0.14 : 0.06);

            if (t > nextBlink) { blinkAt = t; nextBlink = t + 2.4 + rnd.NextDouble() * 2.8; }

            if (state == 1 && t - doneAt > 1.6 && !launched)
            {
                launched = true;
                if (demo <= 0) Launch();
                leaveAt = t;
            }
            if (state == 2 && t - doneAt > 7 && leaveAt < 0) leaveAt = t;

            for (int i = sparks.Count - 1; i >= 0; i--)
            {
                var p = sparks[i];
                p.x += p.vx; p.y += p.vy; p.vy += 0.05f; p.life -= 1;
                if (p.life <= 0) sparks.RemoveAt(i); else sparks[i] = p;
            }

            double alpha = Math.Min(1, t / 0.35);
            if (leaveAt >= 0) alpha = Math.Max(0, 1 - (t - leaveAt) / 0.4);
            Render(t, alpha);

            if (!readyWritten && ready != null)
            {
                readyWritten = true;
                try { File.WriteAllText(ready, "1"); } catch { }
            }
            if (leaveAt >= 0 && t - leaveAt > 0.42) { timer.Stop(); CleanUp(); Close(); }
        }

        void Leave() { if (leaveAt < 0) leaveAt = clock.Elapsed.TotalSeconds; }

        void Launch()
        {
            try
            {
                if (exe != null && File.Exists(exe))
                    Process.Start(new ProcessStartInfo(exe) { UseShellExecute = true, WorkingDirectory = Path.GetDirectoryName(exe) });
            }
            catch { }
        }

        // Kendi kopyası (%TEMP%) birkaç saniye sonra silinir.
        void CleanUp()
        {
            Result = state == 2 ? 1 : 0;
            if (demo > 0) return;
            try
            {
                string me = Application.ExecutablePath;
                if (me.StartsWith(Path.GetTempPath(), StringComparison.OrdinalIgnoreCase))
                    Process.Start(new ProcessStartInfo("cmd.exe", "/c ping -n 3 127.0.0.1 >nul & del /f /q \"" + me + "\"")
                    { CreateNoWindow = true, UseShellExecute = false, WindowStyle = ProcessWindowStyle.Hidden });
            }
            catch { }
        }

        void Burst()
        {
            float cx = M + W / 2f, cy = M + 112;
            Color[] cs = { Lav, Mauve, Color.FromArgb(249, 226, 175), Color.FromArgb(166, 227, 161), Color.White };
            for (int i = 0; i < 26; i++)
            {
                double a = rnd.NextDouble() * Math.PI * 2, v = 1.6 + rnd.NextDouble() * 2.6;
                int life = 40 + rnd.Next(30);
                sparks.Add(new Spark { x = cx, y = cy, vx = (float)(Math.Cos(a) * v), vy = (float)(Math.Sin(a) * v - 1.5), life = life, max = life, size = 3 + (float)rnd.NextDouble() * 4, c = cs[rnd.Next(cs.Length)] });
            }
        }

        // ── Çizim ─────────────────────────────────────────────────────────────────────────────────────────────
        static double OutBack(double x) { x = Math.Max(0, Math.Min(1, x)); const double c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.Pow(x - 1, 3) + c1 * Math.Pow(x - 1, 2); }
        static double OutCubic(double x) { x = Math.Max(0, Math.Min(1, x)); return 1 - Math.Pow(1 - x, 3); }

        static GraphicsPath Round(RectangleF r, float rad)
        {
            var p = new GraphicsPath();
            float d = Math.Min(rad * 2, Math.Min(r.Width, r.Height));
            p.AddArc(r.X, r.Y, d, d, 180, 90);
            p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
            p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
            p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
            p.CloseFigure();
            return p;
        }

        static Color A(Color c, double a) { return Color.FromArgb(Math.Max(0, Math.Min(255, (int)(a * 255))), c); }

        void Render(double t, double alpha)
        {
            int bw = Width, bh = Height;
            using (var bmp = new Bitmap(bw, bh, PixelFormat.Format32bppPArgb))
            {
                using (var g = Graphics.FromImage(bmp))
                {
                    g.SmoothingMode = SmoothingMode.AntiAlias;
                    g.PixelOffsetMode = PixelOffsetMode.HighQuality;
                    g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
                    g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                    g.Clear(Color.Transparent);
                    g.ScaleTransform(s, s);

                    // Açılış: kart hafifçe büyüyerek gelir.
                    double intro = OutBack(t / 0.55);
                    float sc = (float)(0.92 + 0.08 * intro);
                    g.TranslateTransform(M + W / 2f, M + H / 2f);
                    g.ScaleTransform(sc, sc);
                    g.TranslateTransform(-(M + W / 2f), -(M + H / 2f));

                    var card = new RectangleF(M, M, W, H);
                    // Yumuşak gölge.
                    for (int i = 0; i < 14; i++)
                    {
                        using (var p = Round(new RectangleF(card.X - i + 2, card.Y - i + 8, card.Width + 2 * i - 4, card.Height + 2 * i - 4), 24 + i))
                        using (var b = new SolidBrush(Color.FromArgb(7, 0, 0, 0))) g.FillPath(b, p);
                    }
                    using (var p = Round(card, 24))
                    {
                        using (var b = new LinearGradientBrush(card, Color.FromArgb(250, 26, 29, 46), Color.FromArgb(250, 15, 17, 28), 90f)) g.FillPath(b, p);
                        // Üstte lila bir ışık lekesi (kartın içinde kalır).
                        var old = g.Clip;
                        g.SetClip(p);
                        using (var gp = new GraphicsPath())
                        {
                            gp.AddEllipse(card.X + W / 2f - 210, card.Y - 150, 420, 330);
                            using (var pb = new PathGradientBrush(gp) { CenterColor = Color.FromArgb(46, 150, 140, 255), SurroundColors = new[] { Color.FromArgb(0, 150, 140, 255) } })
                                g.FillPath(pb, gp);
                        }
                        g.Clip = old;
                        using (var pen = new Pen(Color.FromArgb(30, 255, 255, 255), 1f)) g.DrawPath(pen, p);
                    }

                    DrawMascot(g, t);
                    DrawMiniCards(g, t);
                    DrawTexts(g, t);
                    DrawBar(g, t);

                    foreach (var p in sparks)
                    {
                        float k = p.life / p.max;
                        DrawStar(g, p.x, p.y, p.size * (0.4f + 0.6f * k), A(p.c, k));
                    }
                }
                Present(bmp, (byte)(alpha * 255));
                if (shot != null && shotAt.Count > 0 && t >= shotAt[0])
                {
                    try { bmp.Save(shot.Replace(".png", "-" + shotAt[0].ToString("0.0", CultureInfo.InvariantCulture) + ".png"), ImageFormat.Png); } catch { }
                    shotAt.RemoveAt(0);
                }
            }
        }

        // Maskot (geçici: logodaki cam kart karakteri kodla çizilir; maskot görselleri gelince yerini alır).
        void DrawMascot(Graphics g, double t)
        {
            float cx = M + W / 2f, cy = M + 104;
            double done = doneAt >= 0 && state == 1 ? t - doneAt : -1;
            float bob = (float)(Math.Sin(t * 2.6) * 3.5);
            float jump = 0, squash = (float)(Math.Sin(t * 5.2) * 0.015);
            if (done >= 0 && done < 1.4)
            {
                double ph = done / 0.7; // iki zıplama
                double k = ph - Math.Floor(ph);
                jump = (float)(-Math.Sin(k * Math.PI) * (ph < 1 ? 26 : 14));
                squash = k < 0.12 || k > 0.88 ? 0.08f : -0.04f;
            }
            double intro = OutBack((t - 0.1) / 0.6);
            float size = 84f * (float)intro;
            if (size < 1) return;

            // Görsel: kurulurken kart yığını taşır, bitince sevinir, hata olursa üzülür.
            Bitmap pic;
            string want = state == 2 ? "sad" : done >= 0 ? "cheer" : "carry";
            if (!pics.TryGetValue(want, out pic)) pics.TryGetValue("idle", out pic);
            if (pic != null)
            {
                float shp = 1 - Math.Min(1, Math.Abs(jump) / 40f) * 0.5f;
                using (var b = new SolidBrush(Color.FromArgb((int)(60 * shp), 0, 0, 0))) g.FillEllipse(b, cx - 36 * shp, cy + 52, 72 * shp, 10);
                var sp = g.Save();
                float D = 132f * (float)intro;
                g.TranslateTransform(cx, cy + 57 + bob + jump);
                g.ScaleTransform(1 + squash, 1 - squash);
                g.RotateTransform((float)(Math.Sin(t * 1.3) * 1.6));
                g.DrawImage(pic, -D / 2, -D * 0.985f, D, D);
                g.Restore(sp);
                return;
            }

            // Zemin gölgesi.
            float sh = 1 - Math.Min(1, Math.Abs(jump) / 40f) * 0.5f;
            using (var b = new SolidBrush(Color.FromArgb((int)(60 * sh), 0, 0, 0))) g.FillEllipse(b, cx - 38 * sh, cy + 52, 76 * sh, 10);

            var st = g.Save();
            g.TranslateTransform(cx, cy + bob + jump + 46);
            g.ScaleTransform(1 + squash, 1 - squash);
            g.TranslateTransform(0, -46);
            // Hafif yalpalama.
            g.RotateTransform((float)(Math.Sin(t * 1.3) * 2.2));

            float hs = size / 2;
            // Arkadaki kart.
            var back = new RectangleF(-hs - 12, -hs - 10, size, size);
            using (var p = Round(back, size * 0.26f))
            using (var b = new LinearGradientBrush(back, Color.FromArgb(150, 152, 232), Color.FromArgb(108, 110, 200), 90f)) g.FillPath(b, p);
            // Öndeki kart.
            var front = new RectangleF(-hs, -hs, size, size);
            using (var p = Round(front, size * 0.26f))
            {
                using (var b = new LinearGradientBrush(front, Color.FromArgb(214, 218, 255), Color.FromArgb(170, 176, 246), 90f)) g.FillPath(b, p);
                var gloss = new RectangleF(front.X + size * 0.08f, front.Y + size * 0.06f, size * 0.84f, size * 0.34f);
                using (var gp = Round(gloss, size * 0.18f))
                using (var gb = new LinearGradientBrush(gloss, Color.FromArgb(110, 255, 255, 255), Color.FromArgb(0, 255, 255, 255), 90f)) g.FillPath(gb, gp);
                using (var pen = new Pen(Color.FromArgb(90, 255, 255, 255), 1.2f)) g.DrawPath(pen, p);
            }

            // Gözler: son eklenen mini karta bakar, ara sıra kırpar.
            float lookX = 0, lookY = 0;
            int lit = LitCards();
            if (state == 0 && lit > 0 && t - litAt < 1.2) { lookX = (float)((lit - 3) * 1.6); lookY = 3; }
            else { lookX = (float)(Math.Sin(t * 0.7) * 2.2); lookY = (float)(Math.Sin(t * 0.45) * 1.2); }
            double bl = t - blinkAt;
            float open = bl < 0.16 ? (float)Math.Abs(Math.Cos(bl / 0.16 * Math.PI)) : 1f;
            if (done >= 0 && done < 1.6) open = 0.15f; // sevinçten gözler kısık (^^)
            float ew = size * 0.19f, eh = size * 0.27f * Math.Max(0.12f, open);
            foreach (float ex in new[] { -size * 0.17f, size * 0.17f })
            {
                float x = ex + lookX - ew / 2, y = -size * 0.04f + lookY - eh / 2;
                if (open <= 0.2f && done >= 0)
                {
                    using (var pen = new Pen(Ink, 3f) { StartCap = LineCap.Round, EndCap = LineCap.Round })
                        g.DrawArc(pen, ex + lookX - ew / 2, -size * 0.06f, ew, ew * 0.8f, 200, 140);
                    continue;
                }
                using (var b = new SolidBrush(Ink)) g.FillEllipse(b, x, y, ew, eh);
                if (open > 0.5f)
                    using (var b = new SolidBrush(Color.White))
                    {
                        g.FillEllipse(b, x + ew * 0.5f, y + eh * 0.14f, ew * 0.32f, ew * 0.32f);
                        g.FillEllipse(b, x + ew * 0.22f, y + eh * 0.62f, ew * 0.14f, ew * 0.14f);
                    }
            }
            // Ağız (logodaki gibi sağa kayık gülümseme; hata olursa düz/üzgün).
            using (var pen = new Pen(Ink, size * 0.04f) { StartCap = LineCap.Round, EndCap = LineCap.Round })
            {
                if (state == 2) g.DrawArc(pen, size * 0.02f, size * 0.26f, size * 0.2f, size * 0.12f, 200, 140);
                else if (done >= 0) g.DrawArc(pen, -size * 0.1f, size * 0.12f, size * 0.24f, size * 0.18f, 10, 160);
                else g.DrawArc(pen, size * 0.06f, size * 0.12f, size * 0.18f, size * 0.12f, 20, 120);
            }
            g.Restore(st);
        }

        // Beş mini kart (saat, hava, müzik, sayaç, pixel oda) ilerledikçe sırayla belirir.
        static readonly double[] Steps = { 0.08, 0.28, 0.48, 0.68, 0.88 };
        readonly double[] litTimes = { -1, -1, -1, -1, -1 };
        double litAt = -10;
        int LitCards() { int n = 0; foreach (var x in litTimes) if (x >= 0) n++; return n; }

        void DrawMiniCards(Graphics g, double t)
        {
            const float cw = 50, ch = 38, gap = 10;
            float x0 = M + (W - (5 * cw + 4 * gap)) / 2f, y0 = M + 172;
            for (int i = 0; i < 5; i++)
            {
                if (litTimes[i] < 0 && shown >= Steps[i]) { litTimes[i] = t; litAt = t; }
                var r = new RectangleF(x0 + i * (cw + gap), y0, cw, ch);
                // Boş yuva.
                using (var p = Round(r, 10))
                using (var pen = new Pen(Color.FromArgb(34, 255, 255, 255), 1f) { DashStyle = DashStyle.Dash }) g.DrawPath(pen, p);
                if (litTimes[i] < 0) continue;
                double k = OutBack((t - litTimes[i]) / 0.45);
                float sc = (float)k, dy = (float)((1 - OutCubic((t - litTimes[i]) / 0.45)) * -18);
                var st = g.Save();
                g.TranslateTransform(r.X + cw / 2, r.Y + ch / 2 + dy);
                g.ScaleTransform(sc, sc);
                var rr = new RectangleF(-cw / 2, -ch / 2, cw, ch);
                using (var p = Round(rr, 10))
                {
                    using (var b = new LinearGradientBrush(rr, Color.FromArgb(255, 44, 48, 72), Color.FromArgb(255, 32, 35, 54), 90f)) g.FillPath(b, p);
                    using (var pen = new Pen(Color.FromArgb(60, 255, 255, 255), 1f)) g.DrawPath(pen, p);
                }
                DrawGlyph(g, i, t);
                g.Restore(st);
            }
        }

        void DrawGlyph(Graphics g, int i, double t)
        {
            using (var pen = new Pen(Lav, 2f) { StartCap = LineCap.Round, EndCap = LineCap.Round })
            using (var fill = new SolidBrush(Lav))
            {
                switch (i)
                {
                    case 0: // saat
                        g.DrawEllipse(pen, -9, -9, 18, 18);
                        double a = t * 1.5;
                        g.DrawLine(pen, 0, 0, (float)(Math.Sin(a) * 6), (float)(-Math.Cos(a) * 6));
                        g.DrawLine(pen, 0, 0, 0, -4);
                        break;
                    case 1: // hava: güneş + bulut
                        using (var sun = new SolidBrush(Color.FromArgb(249, 226, 175))) g.FillEllipse(sun, -9, -9, 11, 11);
                        using (var cl = new SolidBrush(Color.FromArgb(220, 224, 245)))
                        {
                            g.FillEllipse(cl, -6, -2, 10, 9); g.FillEllipse(cl, -1, -6, 11, 12); g.FillEllipse(cl, 5, -1, 8, 8);
                            g.FillRectangle(cl, -3, 2, 13, 5);
                        }
                        break;
                    case 2: // müzik: eşitleyici çubukları
                        for (int k = 0; k < 4; k++)
                        {
                            float h = (float)(5 + 6 * (0.5 + 0.5 * Math.Sin(t * 6 + k * 1.7)));
                            using (var b = new SolidBrush(k % 2 == 0 ? Lav : Mauve)) g.FillRectangle(b, -9 + k * 5, 7 - h, 3, h);
                        }
                        break;
                    case 3: // geri sayım
                        using (var f = new Font(fam, 15f, FontStyle.Bold, GraphicsUnit.Pixel))
                        using (var sf = new StringFormat { Alignment = StringAlignment.Center, LineAlignment = StringAlignment.Center })
                            g.DrawString("3", f, fill, new RectangleF(-14, -11, 28, 22), sf);
                        break;
                    case 4: // pixel oda: minik ev
                        var c1 = Color.FromArgb(243, 139, 168); var c2 = Color.FromArgb(249, 226, 175);
                        using (var b1 = new SolidBrush(c1)) using (var b2 = new SolidBrush(c2)) using (var b3 = new SolidBrush(Lav))
                        {
                            float u = 3;
                            int[,] px = { { 0, 1, 1, 1, 0 }, { 1, 1, 1, 1, 1 }, { 2, 2, 2, 2, 2 }, { 2, 3, 2, 3, 2 }, { 2, 2, 2, 2, 2 } };
                            for (int y = 0; y < 5; y++) for (int x = 0; x < 5; x++)
                            {
                                int v = px[y, x]; if (v == 0) continue;
                                g.FillRectangle(v == 1 ? b1 : v == 3 ? b2 : b3, -7.5f + x * u, -8 + y * u, u, u);
                            }
                        }
                        break;
                }
            }
        }

        void DrawTexts(Graphics g, double t)
        {
            string title, sub;
            if (state == 1) { title = en ? "Your Masa is ready!" : "Masan hazır!"; sub = en ? "Opening…" : "Açılıyor…"; }
            else if (state == 2) { title = en ? "Installation didn't finish" : "Kurulum tamamlanamadı"; sub = en ? "Try running the installer again." : "Kurulum dosyasını yeniden çalıştırmayı dene."; }
            else { title = en ? "Installing Masa" : "Masa kuruluyor"; sub = null; }

            using (var sf = new StringFormat { Alignment = StringAlignment.Center })
            {
                using (var f = new Font(fam, 23f, FontStyle.Bold, GraphicsUnit.Pixel))
                using (var b = new SolidBrush(Text1)) g.DrawString(title, f, b, new RectangleF(M, M + 226, W, 32), sf);

                using (var f = new Font(fam, 14f, FontStyle.Regular, GraphicsUnit.Pixel))
                {
                    if (sub != null)
                    {
                        using (var b = new SolidBrush(Text2)) g.DrawString(sub, f, b, new RectangleF(M, M + 260, W, 22), sf);
                    }
                    else
                    {
                        // Değişen cümleler: yukarı kayarak geçer.
                        var ph = Phrases;
                        double per = 2.3, k = t / per;
                        int i = (int)Math.Floor(k) % ph.Length;
                        double f2 = k - Math.Floor(k);
                        double a = f2 < 0.12 ? f2 / 0.12 : f2 > 0.88 ? (1 - f2) / 0.12 : 1;
                        float dy = (float)(f2 < 0.12 ? (1 - f2 / 0.12) * 6 : f2 > 0.88 ? -(f2 - 0.88) / 0.12 * 6 : 0);
                        using (var b = new SolidBrush(A(Text2, a))) g.DrawString(ph[i], f, b, new RectangleF(M, M + 260 + dy, W, 22), sf);
                    }
                }
            }
        }

        void DrawBar(Graphics g, double t)
        {
            float x = M + 56, y = M + 298, w = W - 112, h = 6;
            var r = new RectangleF(x, y, w, h);
            using (var p = Round(r, 3))
            using (var b = new SolidBrush(Color.FromArgb(28, 255, 255, 255))) g.FillPath(b, p);
            float fw = (float)(w * Math.Max(0, Math.Min(1, shown)));
            if (fw > 1)
            {
                var fr = new RectangleF(x, y, fw, h);
                using (var p = Round(fr, 3))
                using (var b = new LinearGradientBrush(new RectangleF(x, y, w, h), state == 2 ? Color.FromArgb(243, 139, 168) : Lav, state == 2 ? Color.FromArgb(235, 160, 172) : Mauve, 0f))
                    g.FillPath(b, p);
                // Akan parlama.
                if (state == 0)
                {
                    float sx = (float)(x + ((t * 120) % (w + 60)) - 60);
                    var old = g.Clip;
                    using (var cp = Round(fr, 3)) g.SetClip(cp);
                    using (var b = new LinearGradientBrush(new RectangleF(sx, y, 60, h), Color.FromArgb(0, 255, 255, 255), Color.FromArgb(0, 255, 255, 255), 0f))
                    {
                        var bl = new ColorBlend { Positions = new[] { 0f, 0.5f, 1f }, Colors = new[] { Color.FromArgb(0, 255, 255, 255), Color.FromArgb(120, 255, 255, 255), Color.FromArgb(0, 255, 255, 255) } };
                        b.InterpolationColors = bl;
                        g.FillRectangle(b, sx, y, 60, h);
                    }
                    g.Clip = old;
                }
            }
            using (var f = new Font(fam, 11f, FontStyle.Regular, GraphicsUnit.Pixel))
            using (var b = new SolidBrush(Text2))
            using (var sf = new StringFormat { Alignment = StringAlignment.Center })
                g.DrawString(((int)Math.Round(shown * 100)).ToString() + "%", f, b, new RectangleF(M, y + 11, W, 16), sf);
        }

        static void DrawStar(Graphics g, float x, float y, float r, Color c)
        {
            var pts = new PointF[8];
            for (int i = 0; i < 8; i++)
            {
                double a = i * Math.PI / 4;
                float rr = i % 2 == 0 ? r : r * 0.35f;
                pts[i] = new PointF(x + (float)(Math.Cos(a) * rr), y + (float)(Math.Sin(a) * rr));
            }
            using (var b = new SolidBrush(c)) g.FillPolygon(b, pts);
        }

        // ── Katmanlı pencereye bas ────────────────────────────────────────────────────────────────────────────
        [StructLayout(LayoutKind.Sequential)] struct PT { public int x, y; }
        [StructLayout(LayoutKind.Sequential)] struct SZ { public int cx, cy; }
        [StructLayout(LayoutKind.Sequential, Pack = 1)] struct BLEND { public byte op, flags, alpha, format; }
        [DllImport("user32.dll")] static extern bool UpdateLayeredWindow(IntPtr h, IntPtr dst, ref PT pos, ref SZ size, IntPtr src, ref PT srcPos, int key, ref BLEND bl, int flags);
        [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr h);
        [DllImport("user32.dll")] static extern int ReleaseDC(IntPtr h, IntPtr dc);
        [DllImport("gdi32.dll")] static extern IntPtr CreateCompatibleDC(IntPtr dc);
        [DllImport("gdi32.dll")] static extern bool DeleteDC(IntPtr dc);
        [DllImport("gdi32.dll")] static extern IntPtr SelectObject(IntPtr dc, IntPtr o);
        [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr o);

        void Present(Bitmap bmp, byte alpha)
        {
            IntPtr screen = GetDC(IntPtr.Zero), mem = CreateCompatibleDC(screen), hb = IntPtr.Zero, old = IntPtr.Zero;
            try
            {
                hb = bmp.GetHbitmap(Color.FromArgb(0));
                old = SelectObject(mem, hb);
                var size = new SZ { cx = bmp.Width, cy = bmp.Height };
                var src = new PT();
                var pos = new PT { x = Left, y = Top };
                var bl = new BLEND { op = 0, flags = 0, alpha = alpha, format = 1 /* AC_SRC_ALPHA */ };
                UpdateLayeredWindow(Handle, screen, ref pos, ref size, mem, ref src, 0, ref bl, 2 /* ULW_ALPHA */);
            }
            finally
            {
                if (hb != IntPtr.Zero) { SelectObject(mem, old); DeleteObject(hb); }
                DeleteDC(mem);
                ReleaseDC(IntPtr.Zero, screen);
            }
        }
    }
}
