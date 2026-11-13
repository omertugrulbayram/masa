// Masaüstünü tek klasöre toplama ve masaüstü simgeleri (toplama klasörü + Geri Dönüşüm Kutusu).
// - Topla: masaüstündeki her şey (klasörün kendisi ve desktop.ini dışında) klasöre taşınır. Neyin nereye gittiği
//   masaustu-tasima.json'a yazılır; Geri al bu listeyle her şeyi eski yerine koyar. Kilitli dosyalar atlanır.
// - Simge: klasöre desktop.ini (IconResource), Geri Dönüşüm Kutusu'na HKCU DefaultIcon (empty/full/varsayılan).
//   Simge dosyaları asar'dan userData\simgeler'e kopyalanır (Gezgin asar içini okuyamaz); her tarzın dosya adı ayrı,
//   böylece Windows'un simge önbelleği eski resmi göstermez. "windows" tarzı her şeyi Windows'un kendi simgesine döndürür.
// Geliştirme kopyası ve testler gerçek masaüstüne dokunmaz: yalnız MASA_DESKTOP_DIR verilmişse o klasörde çalışır,
// o durumda da kayıt defteri, attrib ve Gezgin yenilemesi yapılmaz.
const fs = require('fs');
const path = require('path');
const { execFile, execFileSync } = require('child_process');

const SKIP = new Set(['desktop.ini', 'thumbs.db']);
const BAD_NAME = /[<>:"/\\|?*]/;
const FILES = { folder: 'klasor.ico', empty: 'cop-bos.ico', full: 'cop-dolu.ico' };
// fs.rmSync Windows'ta desktop.ini'yi bazen hata vermeden silmiyor; unlinkSync siliyor.
const unlink = (f) => { try { fs.unlinkSync(f); } catch { /* yok say */ } };

function cleanName(name) {
  const n = String(name ?? '').trim().replace(/[. ]+$/, '');
  if (!n) throw new Error('Klasöre bir ad ver.');
  if (n.length > 60) throw new Error('Klasör adı en çok 60 harf olabilir.');
  if (BAD_NAME.test(n) || [...n].some((c) => c.charCodeAt(0) < 32) || n === '.' || n === '..') throw new Error('Klasör adında \\ / : * ? " < > | olamaz.');
  return n;
}

// opts: { desktopDir: () => yol, userDir: () => yol, assetsDir, system: bool, log(text), powershell(script, env) }
function createDesktopCore(opts) {
  const manifestFile = () => path.join(opts.userDir(), 'masaustu-tasima.json');
  const readMan = () => { try { return JSON.parse(fs.readFileSync(manifestFile(), 'utf8')); } catch { return null; } };
  const writeMan = (m) => fs.writeFileSync(manifestFile(), JSON.stringify(m, null, 2));
  const attrib = (...args) => { if (opts.system) { try { execFileSync('attrib', args, { windowsHide: true }); } catch { /* yok say */ } } };

  function freeName(dir, name) {
    if (!fs.existsSync(path.join(dir, name))) return name;
    const ext = path.extname(name), base = name.slice(0, name.length - ext.length);
    for (let i = 2; i < 1000; i++) { const n = `${base} (${i})${ext}`; if (!fs.existsSync(path.join(dir, n))) return n; }
    throw new Error(`${name} için boş ad bulunamadı.`);
  }

  // Masaüstünde klasör dışında kalanlar (gizli sistem dosyaları hariç).
  function loose(name) {
    const dir = opts.desktopDir();
    return fs.readdirSync(dir).filter((n) => n !== name && !SKIP.has(n.toLowerCase()) && !n.startsWith('~$'));
  }

  function gather(rawName) {
    const name = cleanName(rawName);
    const dir = opts.desktopDir();
    const folder = path.join(dir, name);
    let created = false;
    if (fs.existsSync(folder)) {
      if (!fs.statSync(folder).isDirectory()) throw new Error(`Masaüstünde "${name}" adında bir dosya var; başka bir ad seç.`);
    } else { fs.mkdirSync(folder); created = true; }
    const man = readMan() || { folder: name, created, moved: [] };
    if (man.folder !== name) { man.folder = name; man.created = created; }
    if (created) man.created = true;
    const moved = [], failed = [];
    for (const n of loose(name)) {
      const from = path.join(dir, n), to = path.join(folder, freeName(folder, n));
      try { fs.renameSync(from, to); moved.push({ from, to }); } catch (e) { failed.push(n); opts.log(`masaüstü: ${n} taşınamadı (${e.code || e.message})`); }
    }
    man.moved.push(...moved);
    man.at = new Date().toISOString();
    writeMan(man);
    opts.log(`masaüstü toplandı: ${moved.length} öğe "${name}" klasörüne, ${failed.length} atlandı`);
    return { moved: moved.length, failed, folder: name };
  }

  function undo() {
    const man = readMan();
    if (!man || !man.moved?.length) throw new Error('Geri alınacak bir taşıma yok.');
    let restored = 0;
    const failed = [], keep = [];
    for (const m of man.moved) {
      if (!fs.existsSync(m.to)) continue; // kullanıcı silmiş ya da taşımış
      const back = fs.existsSync(m.from) ? path.join(path.dirname(m.from), freeName(path.dirname(m.from), path.basename(m.from))) : m.from;
      try { fs.renameSync(m.to, back); restored++; } catch (e) { failed.push(path.basename(m.to)); keep.push(m); opts.log(`masaüstü: ${path.basename(m.to)} geri konamadı (${e.code || e.message})`); }
    }
    const folder = path.join(opts.desktopDir(), man.folder);
    // Klasörü biz açtıysak ve içinde başka bir şey kalmadıysa kaldırılır.
    if (man.created && fs.existsSync(folder)) {
      const rest = fs.readdirSync(folder).filter((n) => !SKIP.has(n.toLowerCase()));
      if (!rest.length) {
        const ini = path.join(folder, 'desktop.ini');
        attrib('-r', folder);
        if (fs.existsSync(ini)) { attrib('-s', '-h', ini); unlink(ini); }
        try { fs.rmdirSync(folder); } catch { /* yok say */ }
      }
    }
    if (keep.length) writeMan({ ...man, moved: keep }); else unlink(manifestFile());
    opts.log(`masaüstü geri alındı: ${restored} öğe, ${failed.length} kaldı`);
    return { restored, failed };
  }

  // Simge dosyası: tarzın kendi adıyla userData\simgeler'e kopyalanır (asar içinden de okunur).
  function iconPath(style, part) {
    const dst = path.join(opts.userDir(), 'simgeler', `${style}-${FILES[part]}`);
    if (!fs.existsSync(dst)) {
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.writeFileSync(dst, fs.readFileSync(path.join(opts.assetsDir, 'simgeler', style, FILES[part])));
    }
    return dst;
  }

  function setIcons(style, rawName) {
    const name = cleanName(rawName);
    const folder = path.join(opts.desktopDir(), name);
    const ini = path.join(folder, 'desktop.ini');
    const hasFolder = fs.existsSync(folder) && fs.statSync(folder).isDirectory();
    let empty = '', full = '';
    if (hasFolder && fs.existsSync(ini)) attrib('-s', '-h', ini);
    if (style === 'windows') {
      if (hasFolder && fs.existsSync(ini)) unlink(ini);
      if (hasFolder) attrib('-r', folder);
    } else {
      if (!fs.existsSync(path.join(opts.assetsDir, 'simgeler', style))) throw new Error('Bilinmeyen simge tarzı.');
      if (hasFolder) {
        // desktop.ini UTF-16 (BOM'lu) olmalı: Türkçe harfli yollar ancak böyle okunur.
        const text = `[.ShellClassInfo]\r\nIconResource=${iconPath(style, 'folder')},0\r\n`;
        fs.writeFileSync(ini, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')]));
        attrib('+s', '+h', ini);
        attrib('+r', folder);
      }
      empty = `${iconPath(style, 'empty')},0`;
      full = `${iconPath(style, 'full')},0`;
    }
    if (opts.system) {
      opts.powershell(REFRESH, {
        MASA_BIN_EMPTY: empty || 'windows', MASA_BIN_FULL: full || 'windows',
        MASA_DESK_FOLDER: hasFolder ? folder : '', MASA_DESK_ICON: hasFolder && style !== 'windows' ? iconPath(style, 'folder') : '',
      });
    }
    opts.log(`masaüstü simgeleri: ${style}${hasFolder ? '' : ' (klasör yok, yalnız Geri Dönüşüm Kutusu)'}`);
    return { folder: hasFolder };
  }

  function status(rawName) {
    let name;
    try { name = cleanName(rawName); } catch { name = 'masaüstü'; }
    const dir = opts.desktopDir();
    const folder = path.join(dir, name);
    const exists = fs.existsSync(folder) && fs.statSync(folder).isDirectory();
    const man = readMan();
    let inside = 0, rest = 0;
    try { if (exists) inside = fs.readdirSync(folder).filter((n) => !SKIP.has(n.toLowerCase())).length; } catch { /* yok say */ }
    try { rest = loose(name).length; } catch { /* yok say */ }
    return { folder: name, exists, inside, loose: rest, undo: man?.moved?.length || 0 };
  }

  return { gather, undo, setIcons, status, cleanName };
}

// Geri Dönüşüm Kutusu simgesi + toplama klasörünün simgesi + Gezgin'e "simgeler değişti" haberi. Yollar ortam
// değişkeniyle gelir (Türkçe harfli kullanıcı adlarında komut satırı kodlaması bozulmasın).
// Klasör: yalnız desktop.ini yazmak yetmiyordu (Gezgin önbellekteki eski simgeyi gösteriyordu, çöp kutusu değişip
// klasör değişmiyordu). Windows'un klasör ayarı API'si (SHGetSetFolderCustomSettings, FCS_FORCEWRITE) desktop.ini'yi
// ve klasör niteliğini kendisi yazar ve Gezgin'e haber verir; ardından klasör ve masaüstü için ayrıca "öğe değişti".
const REFRESH = `
$k = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\CLSID\\{645FF040-5081-101B-9F08-00AA002F954E}\\DefaultIcon'
$e = $env:MASA_BIN_EMPTY; $f = $env:MASA_BIN_FULL
if ($e -eq 'windows') { $e = "$env:SystemRoot\\System32\\imageres.dll,-55"; $f = "$env:SystemRoot\\System32\\imageres.dll,-54" }
if (-not (Test-Path $k)) { New-Item -Path $k -Force | Out-Null }
$n = 0
try { $n = (New-Object -ComObject Shell.Application).NameSpace(10).Items().Count } catch {}
Set-ItemProperty -Path $k -Name 'empty' -Value $e
Set-ItemProperty -Path $k -Name 'full' -Value $f
Set-ItemProperty -Path $k -Name '(default)' -Value $(if ($n -gt 0) { $f } else { $e })
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class MasaDeskShell {
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct FCS {
        public uint dwSize; public uint dwMask; public IntPtr pvid; public string pszWebViewTemplate; public uint cchWebViewTemplate;
        public string pszWebViewTemplateVersion; public string pszInfoTip; public uint cchInfoTip; public IntPtr pclsid; public uint dwFlags;
        public string pszIconFile; public uint cchIconFile; public int iIconIndex; public string pszLogo; public uint cchLogo;
    }
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern int SHGetSetFolderCustomSettings(ref FCS fcs, string path, uint rw);
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern void SHChangeNotify(int e, uint f, string a, IntPtr b);
    [DllImport("shell32.dll")] static extern void SHChangeNotify(int e, uint f, IntPtr a, IntPtr b);
    public static int SetFolderIcon(string folder, string icon) {
        var f = new FCS();
        f.dwSize = (uint)Marshal.SizeOf(typeof(FCS));
        f.dwMask = 0x10; // FCSM_ICONFILE
        f.pszIconFile = icon; f.cchIconFile = 0; f.iIconIndex = 0;
        return SHGetSetFolderCustomSettings(ref f, folder, 0x2); // FCS_FORCEWRITE
    }
    public static void Changed(string path) {
        SHChangeNotify(0x00002000, 0x0005, path, IntPtr.Zero); // SHCNE_UPDATEITEM, SHCNF_PATHW
        SHChangeNotify(0x00001000, 0x0005, System.IO.Path.GetDirectoryName(path), IntPtr.Zero); // SHCNE_UPDATEDIR
    }
    public static void Assoc() { SHChangeNotify(0x08000000, 0, IntPtr.Zero, IntPtr.Zero); }
}
'@
$d = $env:MASA_DESK_FOLDER; $i = $env:MASA_DESK_ICON
if ($d -and (Test-Path -LiteralPath $d)) {
  if ($i) { $r = [MasaDeskShell]::SetFolderIcon($d, $i); if ($r -ne 0) { [Console]::Error.WriteLine("klasor simgesi: $r") } }
  [MasaDeskShell]::Changed($d)
}
[MasaDeskShell]::Assoc()
Start-Process -WindowStyle Hidden ie4uinit.exe -ArgumentList '-show'
`;

const PS = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden'];

function createDesktop(ctx) {
  const { app } = require('electron');
  const testDir = process.env.MASA_DESKTOP_DIR || '';
  // Gerçek masaüstü yalnız kurulu Masa'da; geliştirme kopyası ve testler MASA_DESKTOP_DIR olmadan hiçbir şey yapmaz.
  const allowed = () => !!testDir || (!ctx.dev && process.platform === 'win32');
  const core = createDesktopCore({
    desktopDir: () => testDir || app.getPath('desktop'),
    userDir: () => app.getPath('userData'),
    assetsDir: path.join(__dirname, '..', 'assets'),
    system: !testDir && !ctx.dev && process.platform === 'win32',
    log: ctx.log,
    powershell: (script, env) => {
      const encoded = Buffer.from(script, 'utf16le').toString('base64');
      execFile('powershell.exe', [...PS, '-EncodedCommand', encoded], { windowsHide: true, timeout: 60000, env: { ...process.env, ...env } }, (err, _o, errOut) => {
        if (err) ctx.log(`masaüstü simgeleri yenilenemedi: ${String(errOut || err.message).trim().slice(0, 300)}`);
      });
    },
  });
  let cache = null, cacheAt = 0;
  const guard = () => { if (!allowed()) throw new Error('Geliştirme kopyası gerçek masaüstüne dokunmaz.'); };
  const name = () => ctx.data.settings.deskFolder || 'masaüstü';
  return {
    gather(n, style) {
      guard();
      const folder = core.cleanName(n ?? name());
      const res = core.gather(folder);
      ctx.data.settings.deskFolder = folder;
      if (style) { ctx.data.settings.deskIcons = style; core.setIcons(style, folder); }
      cache = null;
      return res;
    },
    undo() { guard(); const res = core.undo(); cache = null; return res; },
    // Ad verilirse (ayarlardaki kutudaki ad) ve masaüstünde o adda klasör varsa simge ona uygulanır ve o ad hatırlanır:
    // klasörü elle açmış/adını değiştirmiş biri de simgeyi kendi klasörüne alabilsin.
    setIcons(style, n) {
      guard();
      let folder = name();
      if (n != null) {
        const clean = core.cleanName(n);
        const p = path.join(testDir || app.getPath('desktop'), clean);
        if (fs.existsSync(p) && fs.statSync(p).isDirectory()) { folder = clean; ctx.data.settings.deskFolder = clean; }
      }
      const res = core.setIcons(style, folder);
      ctx.data.settings.deskIcons = style;
      cache = null;
      return { ...res, name: folder };
    },
    // Durum (pushState saniyede birkaç kez çağırır): 20 sn önbellek.
    status() {
      if (!allowed()) return { allowed: false };
      if (!cache || Date.now() - cacheAt > 20000) {
        try { cache = { allowed: true, ...core.status(name()) }; } catch { cache = { allowed: true, folder: name(), exists: false, inside: 0, loose: 0, undo: 0 }; }
        cacheAt = Date.now();
      }
      return cache;
    },
  };
}

module.exports = { createDesktop, createDesktopCore, cleanName, REFRESH };
