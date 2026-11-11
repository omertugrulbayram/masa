// Otomatik güncelleme: GitHub Releases'taki son sürüm (electron-updater). Açılışta ve 6 saatte bir bakılır,
// yeni sürüm arka planda iner; Masa kapanınca (ya da tepsiden "Yeniden başlat ve güncelle") kurulur.
// Yalnızca kurulum dosyasıyla kurulmuş Masa'da çalışır; geliştirme kopyasında ve testte kapalı.
const { app } = require('electron');

const EVERY_MS = 6 * 3600000;

function createUpdater(ctx) {
  let updater = null;
  let ready = null; // indirilmiş, kurulmayı bekleyen sürüm

  const enabled = () => app.isPackaged && !ctx.dev && process.platform === 'win32';

  function check() {
    if (!updater) return;
    updater.checkForUpdates().catch(() => {}); // hata 'error' olayında yazılır
  }

  function start() {
    if (!enabled()) return;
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
    updater.autoInstallOnAppQuit = true;
    updater.on('update-downloaded', (info) => {
      ready = info.version;
      ctx.log(`güncelleme indi: ${info.version}`);
      ctx.notify('Masa güncellemesi hazır', `${info.version} indirildi. Masa yeniden başlayınca kurulur; Ayarlar → Genel'den ya da tepsi simgesinden hemen de kurabilirsin.`);
      ctx.windows.refreshTray();
      ctx.pushState(); // ayar penceresinin Genel bölümünde "Şimdi kur" görünür
    });
    updater.on('error', (e) => ctx.logOnce(`güncelleme denetlenemedi: ${String(e?.message || e).split('\n')[0].trim()}`));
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
