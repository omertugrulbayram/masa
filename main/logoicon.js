// Seçilen logo Windows kısayollarına da işlenir: masaüstündeki, Başlat menüsündeki ve görev çubuğuna sabitlenmiş Masa
// kısayolu userData\logo-simge\<id>.ico'yu gösterir. Asıl logoda kısayollar exe'nin kendi simgesine döner.
// Kurulum/güncelleme kısayolları exe simgesiyle yeniden yazar: açılışta bir kez daha uygulanır.
// Yalnız kurulu sürümde (geliştirme kopyası gerçek kısayollara dokunmaz) ve yalnız hedefi bu Masa.exe olan kısayollar.
const fs = require('node:fs');
const path = require('node:path');
const { app, shell, nativeImage } = require('electron');
const { spawn } = require('node:child_process');
const store = require('../store');

const SIZES = [16, 24, 32, 48, 64, 256];
// nativeImage.toBitmap() alfası önceden çarpılmış BGRA verir; .ico çarpılmamış ister.
function unpremultiply(buf) {
  const out = Buffer.from(buf);
  for (let i = 0; i < out.length; i += 4) {
    const a = out[i + 3];
    if (a && a < 255) for (let k = 0; k < 3; k++) out[i + k] = Math.min(255, Math.round((out[i + k] * 255) / a));
  }
  return out;
}

function createLogoIcon(ctx) {
  const shortcutPaths = () => {
    if (process.env.MASA_SHORTCUT_DIR) return [path.join(process.env.MASA_SHORTCUT_DIR, 'Masa.lnk')]; // test
    const roaming = app.getPath('appData');
    return [
      path.join(app.getPath('desktop'), 'Masa.lnk'),
      path.join(roaming, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Masa.lnk'),
      path.join(roaming, 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'TaskBar', 'Masa.lnk'),
    ];
  };
  const enabled = () => process.platform === 'win32' && ((app.isPackaged && !ctx.dev) || !!process.env.MASA_SHORTCUT_DIR);

  // .ico: 256 px PNG olarak, küçük boylar klasik DIB (BGRA) olarak; 16/32 hazır dosyalardan, ara boylar 256'dan küçültülür.
  function icoFor(id) {
    const dir = ctx.userFile('logo-simge');
    // Ad sürümlü: Windows simgeyi dosya yoluna göre önbelleğe alır, yeni sürümde değişen simge eski adla görünmeyebilir.
    const name = `${id}-${app.getVersion()}.ico`, file = path.join(dir, name);
    fs.mkdirSync(dir, { recursive: true });
    for (const f of fs.readdirSync(dir)) if (f !== name && f.endsWith('.ico')) fs.rmSync(path.join(dir, f), { force: true });
    const big = nativeImage.createFromPath(ctx.iconPath());
    const images = SIZES.map((size) => {
      if (size === 256) return { size, png: fs.readFileSync(ctx.iconPath()) };
      const img = size === 32 || size === 16 ? nativeImage.createFromPath(ctx.iconPath(size)) : big.resize({ width: size, height: size, quality: 'best' });
      return { size, bgra: unpremultiply(img.toBitmap()) };
    });
    fs.writeFileSync(file, store.icoFromPngs(images));
    return file;
  }

  function apply() {
    if (!enabled()) return;
    try {
      const id = ctx.logoId();
      const icon = id === 'masa' ? process.execPath : icoFor(id);
      const exe = process.execPath.toLowerCase();
      let changed = 0;
      for (const p of shortcutPaths()) {
        if (!fs.existsSync(p)) continue;
        let link;
        try { link = shell.readShortcutLink(p); } catch { continue; }
        if (String(link.target || '').toLowerCase() !== exe) continue;
        if (String(link.icon || '').toLowerCase() === icon.toLowerCase()) continue;
        if (shell.writeShortcutLink(p, 'update', { icon, iconIndex: 0 })) changed++;
      }
      // Gezgin simge önbelleğini yeniler (yoksa eski simge bir süre kalır).
      if (changed && !process.env.MASA_SHORTCUT_DIR) spawn('ie4uinit.exe', ['-show'], { detached: true, stdio: 'ignore', windowsHide: true }).on('error', () => {}).unref();
      if (changed) ctx.log(`kısayol simgesi: ${id} (${changed} kısayol)`);
    } catch (e) {
      ctx.log(`kısayol simgesi değiştirilemedi: ${e.message}`);
    }
  }

  return { apply, icoFor };
}

module.exports = { createLogoIcon };
