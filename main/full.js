// Tam ekran odak (ui/full.html): dümdüz siyah ekran, ortada geri sayan süre. Odak turu 'full' görünümündeyken açık;
// görev çubuğunun da üstünde (kilit saati gibi gerçek tam ekran). Esc ya da "Sarkan saate geç" görünümü değiştirir,
// tur bitince ya da durunca ekran kararak kapanır.
const { BrowserWindow, screen } = require('electron');

const OUT_MS = 380; // sayfadaki kararma (full.css) bitsin, sonra pencere kapansın

function createFull(ctx) {
  let leaving = null;

  const wanted = () => {
    const f = ctx.focus.state();
    return f.phase !== 'idle' && f.view === 'full';
  };

  function create() {
    const d = screen.getPrimaryDisplay();
    const win = new BrowserWindow({
      ...d.bounds, frame: false, show: false, skipTaskbar: true, resizable: false, movable: false, minimizable: false,
      maximizable: false, hasShadow: false, alwaysOnTop: true, backgroundColor: '#000000', title: 'Masa · tam ekran odak',
      fullscreen: true, fullscreenable: true, thickFrame: false,
      webPreferences: ctx.windows.webPreferences({ backgroundThrottling: false }),
    });
    ctx.win.full = win;
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setMenu(null);
    ctx.windows.harden(win, 'tam ekran odak');
    // Çerçevesiz pencerede isFullScreen() false döner ama pencere bütün ekranı (görev çubuğu dahil) kaplar.
    win.once('ready-to-show', () => { if (!win.isDestroyed()) { win.show(); win.focus(); } });
    win.on('closed', () => { if (ctx.win.full === win) ctx.win.full = null; });
    win.webContents.once('did-finish-load', () => ctx.pushState());
    win.loadFile(ctx.file('ui', 'full.html'));
  }

  function sync() {
    const win = ctx.win.full;
    if (wanted()) {
      if (leaving) { clearTimeout(leaving); leaving = null; if (win && !win.isDestroyed()) ctx.send('full', 'full:in'); }
      if (!win || win.isDestroyed()) create();
      return;
    }
    if (!win || win.isDestroyed() || leaving) return;
    ctx.send('full', 'full:out');
    leaving = setTimeout(() => {
      leaving = null;
      if (!win.isDestroyed() && !wanted()) win.destroy();
    }, OUT_MS);
  }

  return { sync };
}

module.exports = { createFull };
