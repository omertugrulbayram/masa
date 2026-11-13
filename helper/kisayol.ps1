param([string]$Mode = 'icons', [string]$List = '', [string]$Out = '', [int]$Size = 96, [string]$Start = '')
# Kisayollar icin iki is:
#  -Mode icons: List (JSON [{id, path}]) icindeki her yolun Gezgin'deki simgesini Out\<id>.png olarak yazar. Windows'un
#    kendi simge fabrikasi (IShellItemImageFactory) kullanilir: .lnk hedefin simgesini, .url (Epic/Steam oyunlari)
#    IconFile'daki oyun simgesini, Microsoft Store uygulamalari (shell:AppsFolder\...) kendi simgesini verir.
#  -Mode pick: kisayollari hedefe cevirmeyen (DereferenceLinks = false) dosya secme penceresi; secilen yol Out
#    dosyasina UTF-8 yazilir. Electron'un penceresi .lnk'yi hedef exe'ye cevirdigi icin Chrome site kisayolunun
#    adresi ve oyun kisayolunun simgesi kayboluyordu.
$ErrorActionPreference = 'Stop'

if ($Mode -eq 'pick') {
  Add-Type -AssemblyName System.Windows.Forms
  [Windows.Forms.Application]::EnableVisualStyles()
  $owner = New-Object Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false; Opacity = 0; StartPosition = 'CenterScreen'; Width = 1; Height = 1 }
  $owner.Show(); $owner.Activate()
  $dlg = New-Object Windows.Forms.OpenFileDialog -Property @{
    Title = 'Kisayol icin uygulama, oyun ya da dosya sec'; DereferenceLinks = $false; Multiselect = $false; CheckFileExists = $true
    Filter = 'Uygulama, oyun ve kisayollar|*.lnk;*.url;*.exe;*.bat;*.cmd;*.appref-ms|Butun dosyalar|*.*'; FilterIndex = 2
  }
  if ($Start -and (Test-Path -LiteralPath $Start)) { $dlg.InitialDirectory = $Start }
  $res = $dlg.ShowDialog($owner)
  $owner.Close()
  $text = if ($res -eq [Windows.Forms.DialogResult]::OK) { $dlg.FileName } else { '' }
  [IO.File]::WriteAllText($Out, $text, (New-Object Text.UTF8Encoding($false)))
  exit 0
}

Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class MasaIcon {
    [ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellItemImageFactory { [PreserveSig] int GetImage(SIZE size, int flags, out IntPtr phbm); }
    [StructLayout(LayoutKind.Sequential)] struct SIZE { public int cx; public int cy; }
    [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
    static extern void SHCreateItemFromParsingName(string path, IntPtr pbc, [MarshalAs(UnmanagedType.LPStruct)] Guid riid,
        [MarshalAs(UnmanagedType.Interface)] out IShellItemImageFactory ppv);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr h);

    const int BIGGER_OK = 0x1, ICON_ONLY = 0x4;

    // HBITMAP 32 bit ve alfa kanalli (on carpimli) gelir; Image.FromHbitmap alfayi atar, bitler ayrica okunur.
    static Bitmap ToBitmap(IntPtr hbm) {
        Bitmap src = Image.FromHbitmap(hbm);
        if (Image.GetPixelFormatSize(src.PixelFormat) < 32) return src;
        var r = new Rectangle(0, 0, src.Width, src.Height);
        BitmapData d = src.LockBits(r, ImageLockMode.ReadOnly, src.PixelFormat);
        try {
            // Alt-ust DIB'de adim (stride) eksidir; Scan0 ilk (ustteki) satiri gosterir.
            int stride = Math.Abs(d.Stride);
            IntPtr first = d.Stride < 0 ? new IntPtr(d.Scan0.ToInt64() + (long)d.Stride * (d.Height - 1)) : d.Scan0;
            byte[] bytes = new byte[stride * d.Height];
            Marshal.Copy(first, bytes, 0, bytes.Length);
            bool alpha = false;
            for (int i = 3; i < bytes.Length; i += 4) if (bytes[i] != 0) { alpha = true; break; }
            if (!alpha) return new Bitmap(src);
            using (var view = new Bitmap(d.Width, d.Height, d.Stride, PixelFormat.Format32bppPArgb, d.Scan0)) {
                var outBmp = new Bitmap(d.Width, d.Height, PixelFormat.Format32bppArgb);
                using (var g = Graphics.FromImage(outBmp)) g.DrawImage(view, 0, 0, d.Width, d.Height);
                return outBmp;
            }
        } finally { src.UnlockBits(d); src.Dispose(); }
    }

    public static string Save(string path, string file, int size) {
        try {
            IShellItemImageFactory f;
            SHCreateItemFromParsingName(path, IntPtr.Zero, typeof(IShellItemImageFactory).GUID, out f);
            IntPtr hbm;
            int hr = f.GetImage(new SIZE { cx = size, cy = size }, ICON_ONLY | BIGGER_OK, out hbm);
            Marshal.ReleaseComObject(f);
            if (hr != 0 || hbm == IntPtr.Zero) return "hata " + hr.ToString("x");
            try { using (Bitmap b = ToBitmap(hbm)) b.Save(file, ImageFormat.Png); }
            finally { DeleteObject(hbm); }
            return "";
        } catch (Exception e) { return e.Message; }
    }
}
'@

$items = [IO.File]::ReadAllText($List, [Text.Encoding]::UTF8) | ConvertFrom-Json
foreach ($it in @($items)) {
  if (-not ($it.id -match '^[A-Za-z0-9-]{1,64}$')) { continue }
  $err = [MasaIcon]::Save([string]$it.path, (Join-Path $Out ($it.id + '.png')), $Size)
  if ($err) { [Console]::Out.WriteLine("$($it.id) $err") }
}
