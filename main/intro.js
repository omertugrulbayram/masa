// Açılış animasyonu: Masa açılınca ekranın ortasında logo belirir, zıplayıp küçülerek kart sütununun tepesine uçar;
// vardığı anda kartlar o noktadan sırayla yaylanarak yerine gelir (scene.js playIntro). Yalnız uygulama açılışında bir kez.
// Kapalı: ayardan (intro: false), kurulum bitmeden, Windows'ta animasyonlar kapalıyken, testlerde (MASA_INTRO=1 ile açılır).
const { BrowserWindow, screen, systemPreferences } = require('electron');

const SEND_AT = 1550; // logo sütuna varırken kartlar çıkmaya başlar (ui/intro.js ile aynı zamanlama)
const CLOSE_AT = 2000;

function createIntro(ctx) {
  let pending = false, started = false, sent = false, win = null;

  function wanted() {
    if (ctx.data.settings.intro === false || !ctx.data.onboarded) return false;
    if (process.env.MASA_INTRO === '1') return true; // test: animasyonları kapalı makinede de (GitHub Windows sunucusu)
    if (process.env.MASA_DATA_DIR) return false;
    try { if (systemPreferences.getAnimationSettings?.().shouldRenderRichAnimation === false) return false; } catch {}
    return true;
  }

  // Kartlar penceresi kurulmadan çağrılır: bekleyen açılış varsa sahne kartları gizli başlar.
  function prepare() { pending = wanted(); return pending; }

  function finish() {
    pending = false;
    if (!sent) { sent = true; ctx.send('panels', 'scene:intro'); }
    if (win && !win.isDestroyed()) win.destroy();
    win = null;
  }

  // Kartlar sayfası yüklenince logo penceresi açılır (sayfa hazır olmadan oynarsa kartlar geç kalır).
  function panelsReady() {
    if (!pending) return;
    if (started) { if (sent) ctx.send('panels', 'scene:intro'); return; } // pencere yeniden kurulduysa kartlar gizli kalmasın
    started = true;
    try {
      const d = screen.getPrimaryDisplay(), a = d.workArea;
      const u = Math.max(10.5, Math.min(24, Math.min(d.bounds.width * 0.0086, a.height * 0.0136)));
      const stackW = Math.ceil(u * 34) + 48;
      win = new BrowserWindow({
        ...a, frame: false, transparent: true, resizable: false, movable: false, maximizable: false, minimizable: false,
        fullscreenable: false, focusable: false, skipTaskbar: true, show: false, hasShadow: false, alwaysOnTop: true, title: 'Masa açılış',
        webPreferences: ctx.windows.webPreferences({ backgroundThrottling: false }),
      });
      win.setMenu(null);
      win.setIgnoreMouseEvents(true);
      ctx.windows.harden(win, 'açılış');
      win.once('ready-to-show', () => {
        if (!win || win.isDestroyed()) return;
        win.showInactive();
        setTimeout(() => { if (!sent) { sent = true; ctx.send('panels', 'scene:intro'); } }, SEND_AT);
        setTimeout(finish, CLOSE_AT);
      });
      win.loadFile(ctx.file('ui', 'intro.html'), {
        query: { logo: ctx.logoId(), tx: String(Math.round(a.width - stackW / 2)), ty: String(Math.round(u * 5)) },
      });
      setTimeout(() => { if (pending) finish(); }, 8000); // pencere hiç açılmazsa kartlar yine gelsin
    } catch (e) {
      ctx.log(`açılış animasyonu: ${e.message}`);
      finish();
    }
  }

  return { prepare, panelsReady, pending: () => pending };
}

module.exports = { createIntro };
