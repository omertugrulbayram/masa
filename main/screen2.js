// İkinci ekran (3.64): Ayarlar → Kartlar → Pixel oda → İkinci ekran. Birden çok ekran takılıyken ana ekran dışındaki
// ilk ekranın sağ altına pixel sahne + büyük saat kartı (ui/screen2.html). Kartlar penceresi gibi masaüstüne bağlanır
// (yardımcı, pencere.txt'teki "x <tutamaç>" satırı): uygulamaların arkasında kalır, Win+D ile görünür. Tıklama almaz.
const { BrowserWindow, screen } = require('electron');

function createScreen2(ctx) {
  let built = '';
  let timer = null;
  const count = () => { try { return screen.getAllDisplays().length; } catch { return 1; } };
  const target = () => {
    const primary = screen.getPrimaryDisplay();
    // MASA_SCREEN2_ANY=1 (yalnız test/hata ayıklayıcı): tek ekranda da ana ekrana açılır.
    return screen.getAllDisplays().find((d) => d.id !== primary.id) || (ctx.dev && process.env.MASA_SCREEN2_ANY === '1' ? primary : null);
  };
  const wanted = () => ctx.data?.settings?.screen2 === 'oda' && ctx.wantsScene();

  function bounds(d) {
    const a = d.workArea;
    const width = Math.round(Math.max(420, Math.min(a.width * 0.4, 860)));
    const height = Math.round(width * 0.56);
    const m = Math.round(Math.max(16, a.width * 0.014));
    return { x: a.x + a.width - width - m, y: a.y + a.height - height - m, width, height };
  }

  function close() {
    const w = ctx.win.screen2;
    built = '';
    ctx.win.screen2 = null;
    if (w && !w.isDestroyed()) w.destroy();
    ctx.sampler.setExtra?.([]);
  }

  function sync() {
    const d = wanted() ? target() : null;
    if (!d) return close();
    const b = bounds(d);
    const key = JSON.stringify([d.id, b, d.scaleFactor]);
    const cur = ctx.win.screen2;
    if (cur && !cur.isDestroyed() && key === built) return;
    if (cur && !cur.isDestroyed()) { cur.setBounds(b); built = key; return; }
    built = key;
    const win = new BrowserWindow({
      ...b, frame: false, transparent: true, resizable: false, movable: false, maximizable: false, minimizable: false,
      fullscreenable: false, focusable: false, skipTaskbar: true, show: false, hasShadow: false, title: 'Masa · ikinci ekran',
      webPreferences: ctx.windows.webPreferences({ backgroundThrottling: false }),
    });
    ctx.win.screen2 = win;
    win.setMenu(null);
    win.setIgnoreMouseEvents(true);
    ctx.windows.harden(win, 'ikinci ekran');
    win.once('ready-to-show', () => win.showInactive());
    win.on('closed', () => { if (ctx.win.screen2 === win) { ctx.win.screen2 = null; built = ''; ctx.sampler.setExtra?.([]); } });
    win.loadFile(ctx.file('ui', 'screen2.html'));
    win.webContents.once('did-finish-load', () => {
      ctx.sampler.setExtra?.([win]);
      ctx.pushState();
      sleep(!!ctx.flags.locked);
    });
  }

  // Ekran takıldı/çıkarıldı/çözünürlük: olaylar art arda gelir, son olaydan sonra bir kez bakılır.
  function onDisplayChange() {
    clearTimeout(timer);
    timer = setTimeout(() => { if (!ctx.flags.quitting) { try { sync(); } catch (e) { ctx.guard.report('ikinci ekran', e); } ctx.pushState(); } }, 900);
  }
  // Ekran kilitli ya da uykudayken sahne durur.
  const sleep = (on) => ctx.send('screen2', 'scene:visible', !on);

  return { sync, count, onDisplayChange, sleep };
}

module.exports = { createScreen2 };
