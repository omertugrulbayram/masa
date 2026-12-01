// Çökme dayanıklılığı. Ana süreçte yakalanmayan hata Masa'yı kapatmaz (Electron'un hata kutusu da çıkmaz),
// günlüğe yazılır. Bir pencerenin sayfası çökerse ya da donarsa yeniden yüklenir; tekrar tekrar çökerse durur.
const { app } = require('electron');
const fs = require('fs');

const LOG_MAX = 1024 * 1024;
const CRASH_WINDOW_MS = 10 * 60000;
const CRASH_LIMIT = 5;
const HANG_MS = 15000;

// Günlük 1 MB'ı geçince bir önceki kopya olarak saklanır (yardimci.log.1), yenisi baştan başlar.
function rotateLog(ctx) {
  const file = ctx.userFile('yardimci.log');
  try { if (fs.statSync(file).size > LOG_MAX) fs.renameSync(file, `${file}.1`); } catch {}
}

function createGuard(ctx) {
  // Aynı hata saatte bir kez yazılır.
  const report = (kind, err) => ctx.logOnce(`${kind}: ${err?.stack || err?.message || String(err)}`);

  function install() {
    process.on('uncaughtException', (e) => report('yakalanmayan hata', e));
    process.on('unhandledRejection', (e) => report('yakalanmayan async hata', e));
    app.on('child-process-gone', (_e, d) => {
      if (d.reason !== 'clean-exit') ctx.log(`Electron alt süreci kapandı: ${d.type} ${d.reason} (${d.exitCode})`);
    });
  }

  // Pencere sayfası: çökerse yeniden yükle (kilit saati yeniden yüklenmez, kapanır), donarsa 15 sn sonra yeniden yükle,
  // sayfadaki JavaScript hatalarını günlüğe yaz.
  function watch(w, name, { onCrash } = {}) {
    const crashes = [];
    let hang = null;
    const wc = w.webContents;
    wc.on('render-process-gone', (_e, d) => {
      ctx.log(`${name} sayfası kapandı: ${d.reason} (${d.exitCode})`);
      if (d.reason === 'clean-exit' || ctx.flags.quitting || w.isDestroyed()) return;
      if (onCrash) return onCrash();
      const now = Date.now();
      crashes.push(now);
      while (crashes[0] < now - CRASH_WINDOW_MS) crashes.shift();
      if (crashes.length > CRASH_LIMIT) {
        ctx.log(`${name} sayfası 10 dakikada ${crashes.length} kez çöktü, yeniden yüklenmiyor`);
        ctx.notify('Masa sorun yaşıyor', 'Bir pencere tekrar tekrar çöktü. Tepsi simgesinden Masa\'yı kapatıp yeniden aç.');
        return;
      }
      setTimeout(() => { if (!w.isDestroyed()) wc.reload(); }, 1000 * crashes.length);
    });
    w.on('unresponsive', () => {
      ctx.log(`${name} sayfası yanıt vermiyor`);
      clearTimeout(hang);
      hang = setTimeout(() => {
        if (w.isDestroyed()) return;
        ctx.log(`${name} sayfası donmuştu, yeniden yükleniyor`);
        wc.forcefullyCrashRenderer();
        wc.reload();
      }, HANG_MS);
    });
    w.on('responsive', () => clearTimeout(hang));
    w.on('closed', () => clearTimeout(hang));
    wc.on('console-message', (e) => {
      if (e.level !== 'error') return;
      report(`${name} sayfasında hata`, `${e.message} (${String(e.sourceId || '').split('/').pop()}:${e.lineNumber})`);
    });
  }

  // Açılış sayacı (acilis.txt): her açılışta bir artar, 45 sn düzgün çalışınca ya da düzgün kapanınca sıfırlanır.
  // Dönüş: art arda kaç açılış erken ve düzgün kapanmadan bitti (main.js güvenli açılış).
  const BOOT_OK_MS = 45000;
  const bootFile = () => ctx.userFile('acilis.txt');
  const writeBoot = (n) => { try { fs.writeFileSync(bootFile(), String(n)); } catch {} };
  let bootTimer = null;
  function bootStart() {
    let n = 0;
    try { n = parseInt(fs.readFileSync(bootFile(), 'utf8'), 10) || 0; } catch {}
    writeBoot(n >= 2 ? 1 : n + 1); // sıfırlama yapılınca sayaç baştan başlar
    bootTimer = setTimeout(bootDone, BOOT_OK_MS);
    return n;
  }
  function bootDone() { clearTimeout(bootTimer); writeBoot(0); }

  return { install, watch, report, rotateLog: () => rotateLog(ctx), bootStart, bootDone };
}

module.exports = { createGuard };
