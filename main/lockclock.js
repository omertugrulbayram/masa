// Kilit saati: prizdeyken bir süre dokunulmayınca tam ekran sade saat açılır. Dokunulunca önce Windows
// kilitlenir, pencere kilit ekranı geldikten sonra kapanır (masaüstü arada görünmesin). Video ya da
// tam ekran uygulama ekranı açık tutuyorsa hiç açılmaz.
// Ayrıca Win+L ekranının resmi: Masa'nın duvar kağıdı (helper/lockscreen.ps1).
const { BrowserWindow, nativeImage, powerMonitor, screen } = require('electron');
const { execFile } = require('child_process');
const fs = require('fs');

const QUIET_OK = [0, 5, 6]; // SHQueryUserNotificationState: 0 bilinmiyor, 5 normal, 6 kurulum sonrası sessiz saat
const PS = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden'];

function createLockClock(ctx) {
  let shownAt = 0;
  let preview = false;
  let locking = false;
  let imgNo = 0;
  let imgAt = 0;

  function wanted() {
    const s = ctx.data.settings;
    if (ctx.dev || s.lockClock === false || ctx.flags.locked || ctx.win.clock || process.platform !== 'win32') return false;
    if (powerMonitor.isOnBatteryPower()) return false;
    const busy = ctx.sampler.busy;
    if (busy.exec & 2) return false; // biri ekranı açık tutuyor (video)
    if (!QUIET_OK.includes(busy.quns)) return false; // tam ekran uygulama, oyun, sunum
    return powerMonitor.getSystemIdleTime() >= (s.lockClockMin || 10) * 60;
  }

  function background() {
    const own = ctx.wantsScene() ? ctx.windows.wallFile() : ctx.data.originalWallpaper;
    try {
      if (!own || !fs.existsSync(own)) return '';
      const img = nativeImage.createFromPath(own);
      if (img.isEmpty()) return '';
      return `data:image/jpeg;base64,${img.resize({ width: 960 }).toJPEG(82).toString('base64')}`;
    } catch { return ''; }
  }

  function close(why = '') {
    const w = ctx.win.clock;
    if (w && why) ctx.log(`kilit saati kapandı: ${why}`);
    if (w && !w.isDestroyed()) w.destroy();
    ctx.win.clock = null;
    locking = false;
  }

  function open(isPreview) {
    if (ctx.win.clock) return;
    const d = screen.getPrimaryDisplay();
    preview = !!isPreview;
    locking = false;
    const w = new BrowserWindow({
      ...d.bounds, frame: false, show: false, skipTaskbar: true, resizable: false, movable: false, minimizable: false,
      maximizable: false, hasShadow: false, alwaysOnTop: true, backgroundColor: '#07080c', title: 'Masa',
      // Gerçek tam ekran: görev çubuğu üstte kalmaz; thickFrame kapalı olunca Windows 11'in ince çerçevesi de çizilmez.
      fullscreen: true, fullscreenable: true, thickFrame: false,
      webPreferences: ctx.windows.webPreferences(),
    });
    ctx.win.clock = w;
    w.setAlwaysOnTop(true, 'screen-saver');
    w.setMenu(null);
    ctx.windows.harden(w, 'kilit saati', { onCrash: () => close('sayfa çöktü') });
    w.webContents.once('did-finish-load', () => {
      if (ctx.win.clock !== w) return;
      w.webContents.send('clock:bg', background());
      ctx.matches.resend();
      ctx.lyrics.send();
    });
    w.once('ready-to-show', () => {
      if (ctx.win.clock !== w) return;
      w.show();
      w.focus();
      shownAt = Date.now();
    });
    w.on('closed', () => { if (ctx.win.clock === w) ctx.win.clock = null; locking = false; });
    shownAt = Date.now();
    w.loadFile(ctx.file('ui', 'clock.html'));
    if (preview) setTimeout(() => { if (ctx.win.clock === w) close('önizleme süresi doldu'); }, 20000);
    ctx.log(preview ? 'kilit saati önizleme' : 'kilit saati açıldı');
  }

  function wake() {
    if (!ctx.win.clock || locking || Date.now() - shownAt < 1500) return;
    if (preview) return close('önizlemede dokunuldu');
    locking = true;
    execFile('rundll32.exe', ['user32.dll,LockWorkStation'], { windowsHide: true }, (err) => {
      if (err) { ctx.log(`kilitlenemedi: ${err.message}`); close('kilitlenemedi'); }
    });
    // Kilit ekranı gelince 'lock-screen' pencereyi kapatır; gelmezse (kilit kapalıysa) birkaç saniye sonra kapanır.
    setTimeout(() => { if (locking) close('kilit ekranı gelmedi'); }, 5000);
  }

  function check() {
    if (!ctx.data) return;
    if (ctx.win.clock) {
      if (powerMonitor.getSystemIdleTime() < 1) wake();
      return;
    }
    if (wanted()) open(false);
  }

  // Win+L ekranı: arka planı Masa'nın duvar kağıdı olur (2 saatte bir yenilenir). Spotlight kapatılır,
  // eski değerler kilit-geri-al.ps1'e yazılır; ayar kapatılınca o betik çalışır.
  function syncImage(force) {
    // İlk açılış sorusu cevaplanmadan Windows'un kilit ekranına ve Spotlight'a dokunulmaz.
    if (ctx.dev || !ctx.data.onboarded || ctx.data.settings.lockImage === false || process.platform !== 'win32' || !ctx.wantsScene()) return;
    if (!force && Date.now() - imgAt < 2 * 3600000) return;
    if (ctx.visibility?.suspended()) return; // uykuya girerken PowerShell yarıda kalıyordu; uyanınca yeniden denenir
    const src = ctx.windows.wallFile();
    if (!fs.existsSync(src)) return;
    imgAt = Date.now();
    imgNo = (imgNo + 1) % 2;
    const dst = ctx.userFile(`kilit-${imgNo}.jpg`);
    try { fs.writeFileSync(dst, nativeImage.createFromPath(src).toJPEG(92)); } catch (e) { return ctx.log(`kilit resmi yazılamadı: ${e.message}`); }
    execFile('powershell.exe', [...PS, '-File', ctx.helper('lockscreen.ps1'), '-Image', dst, '-Undo', ctx.userFile('kilit-geri-al.ps1')],
      { windowsHide: true, timeout: 60000 }, (err, _out, errOut) => {
        if (err) {
          imgAt = 0; // bir sonraki duvar kağıdında yeniden denenir
          if (ctx.visibility?.suspended()) return; // uyku sırasında kesildi, hata değil
          const why = String(errOut || '').trim() || (err.killed ? 'zaman aşımı' : `çıkış kodu ${err.code}`);
          ctx.log(`kilit ekranı resmi ayarlanamadı: ${why.slice(0, 300)}`);
        }
        else ctx.log('kilit ekranı resmi güncellendi');
      });
  }

  function undoImage() {
    const undo = ctx.userFile('kilit-geri-al.ps1');
    if (!fs.existsSync(undo)) return;
    execFile('powershell.exe', [...PS, '-File', undo], { windowsHide: true, timeout: 30000 }, (err) => {
      if (err) return ctx.log(`kilit ekranı geri alınamadı: ${err.message}`);
      fs.rmSync(undo, { force: true });
      ctx.log('kilit ekranı Spotlight\'a döndü');
    });
  }

  function onLock() {
    if (ctx.win.clock) setTimeout(() => close('kilitlendi'), 400);
  }

  return { open, close, wake, check, syncImage, undoImage, onLock };
}

module.exports = { createLockClock };
