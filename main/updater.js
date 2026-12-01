// Otomatik güncelleme: GitHub Releases'taki son sürüm (electron-updater). Açılışta ve 6 saatte bir bakılır,
// yeni sürüm arka planda iner; Masa kapanınca (ya da tepsiden "Yeniden başlat ve güncelle") kurulur.
// Yalnızca kurulum dosyasıyla kurulmuş Masa'da çalışır; geliştirme kopyasında ve testte kapalı.
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const EVERY_MS = 6 * 3600000;

function createUpdater(ctx) {
  let updater = null;
  let ready = null; // indirilmiş, kurulmayı bekleyen sürüm
  let downloading = false;

  const enabled = () => app.isPackaged && !ctx.dev && process.platform === 'win32';

  function check() {
    if (!updater) return;
    updater.checkForUpdates().catch(() => {}); // hata 'error' olayında yazılır
  }

  // Önceki güncellemelerden kalan kurulum dosyaları (%LOCALAPPDATA%\masa-updater\pending): yeni sürüm açılınca, denetim
  // başlamadan silinir (indirme sürmüyorken). Eski sürümün kendisi kurulumda yerinde kaldırılır (aynı klasör, tek kayıt).
  function cleanCache() {
    const dir = path.join(process.env.LOCALAPPDATA || '', 'masa-updater', 'pending');
    if (!process.env.LOCALAPPDATA || !fs.existsSync(dir)) return;
    let n = 0;
    for (const f of fs.readdirSync(dir)) {
      try { fs.rmSync(path.join(dir, f), { recursive: true, force: true }); n++; } catch {}
    }
    if (n) ctx.log(`eski güncelleme dosyaları silindi: ${n}`);
  }
  // Güncellemeden hemen sonra kurulum programı dosyayı birkaç saniye daha tutabiliyor: 2 dk sonra bir kez daha
  // (o sırada yeni bir indirme yoksa).
  const cleanLater = () => setTimeout(() => { if (!downloading && !ready) cleanCache(); }, 2 * 60000);

  function start() {
    if (!enabled()) return;
    cleanCache();
    cleanLater();
    try {
      ({ autoUpdater: updater } = require('electron-updater'));
    } catch (e) { return ctx.log(`güncelleyici yüklenemedi: ${e.message}`); }
    updater.logger = {
      info: () => {},
      debug: () => {},
      warn: (m) => ctx.logOnce(`güncelleme: ${String(m).split('\n')[0]}`),
      error: () => {}, // 'error' olayı aynı hatayı aşağıda tek satır yazar
    };
    updater.autoDownload = true;
    updater.disableWebInstaller = true; // yalnız tam kurulum dosyası kullanılır
    updater.autoInstallOnAppQuit = true;
    updater.on('update-available', (info) => { downloading = true; ctx.log(`yeni sürüm bulundu, iniyor: ${info.version}`); });
    updater.on('update-downloaded', (info) => {
      ready = info.version;
      downloading = false;
      ctx.log(`güncelleme indi: ${info.version}`);
      // Bildirime tıklayınca hemen kurulur ve Masa yeniden açılır; tıklanmazsa Masa kapanınca kendiliğinden kurulur.
      ctx.notify('Masa güncellemesi hazır', `${info.version} indirildi. Kurmak için tıkla; tıklamazsan Masa yeniden başlayınca kurulur.`, installNow);
      ctx.windows.refreshTray();
      ctx.pushState(); // ayar penceresinin Genel bölümünde "Şimdi kur" görünür
    });
    updater.on('error', (e) => { downloading = false; ctx.logOnce(`güncelleme denetlenemedi: ${String(e?.message || e).split('\n')[0].trim()}`); });
    check();
    setInterval(check, EVERY_MS);
  }

  // Sessiz kur ve Masa'yı yeniden aç.
  function installNow() {
    if (!updater || !ready) return;
    ctx.flags.quitting = true;
    updater.quitAndInstall(true, true);
  }

  return { start, check, installNow, ready: () => ready };
}

module.exports = { createUpdater };
