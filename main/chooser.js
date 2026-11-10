// Odak başlarken "nasıl odaklanalım?" seçimi (ui/chooser.html): sarkan saat ya da tam ekran. Ekranın ortasında küçük,
// her zaman üstte bir pencere; seçilince tur başlar (focus 'start:hang' | 'start:full'), Esc ya da odak kaybı iptal eder.
const { BrowserWindow, screen } = require('electron');

const SIZE = { width: 560, height: 350 };

function createChooser(ctx) {
  function open() {
    const old = ctx.win.chooser;
    if (old && !old.isDestroyed()) { old.show(); old.focus(); return; }
    const a = screen.getPrimaryDisplay().workArea;
    const win = new BrowserWindow({
      ...SIZE, x: Math.round(a.x + (a.width - SIZE.width) / 2), y: Math.round(a.y + (a.height - SIZE.height) / 2.4),
      frame: false, transparent: true, resizable: false, movable: false, maximizable: false, minimizable: false,
      fullscreenable: false, skipTaskbar: true, show: false, hasShadow: false, backgroundColor: '#00000000', title: 'Masa · odak seçimi',
      webPreferences: ctx.windows.webPreferences(),
    });
    ctx.win.chooser = win;
    win.setMenu(null);
    win.setAlwaysOnTop(true, 'pop-up-menu'); // ayar penceresinin (her zaman üstte) de üstünde
    ctx.windows.harden(win, 'odak seçimi');
    win.once('ready-to-show', () => { win.show(); win.focus(); });
    // Başka yere tıklanınca vazgeçilmiş sayılır (seçim düğmesine basılırken odak kısa süre kayabilir: biraz bekle).
    // Yalnız pencere odak aldıktan sonra: Windows odak vermezse (başka uygulama öndeyken) hemen kapanmasın.
    let focused = false;
    win.on('focus', () => { focused = true; });
    win.on('blur', () => setTimeout(() => { if (focused && !win.isDestroyed() && !win.isFocused()) close(); }, 120));
    win.on('closed', () => { if (ctx.win.chooser === win) ctx.win.chooser = null; });
    win.webContents.once('did-finish-load', () => ctx.pushState());
    win.loadFile(ctx.file('ui', 'chooser.html'));
  }

  function close() {
    const win = ctx.win.chooser;
    if (win && !win.isDestroyed()) win.destroy();
  }

  return { open, close };
}

module.exports = { createChooser };
