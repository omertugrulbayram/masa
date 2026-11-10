// Sarkan saat: odak turu başlayınca ekranın üst ortasına iki ince ipten sarkan bir kapsül iner (ui/hang.html).
// Tur bitince saat "bitir / devam / mola" diye sorar; o an diğer pencerelerin üstüne çıkar ki görülsün.
// Pencere saydamdır: imleç saatin üstünde değilse tıklama alttaki pencereye geçer (sayfa saatin kutusunu bildirir).
const { BrowserWindow, screen } = require('electron');

const SIZE = { width: 320, height: 260 };
const OUT_MS = 650; // sayfadaki yukarı çekilme animasyonu (hang.css) bitsin, sonra pencere kapansın

function createHang(ctx) {
  let rect = null;
  let catching = false;
  let leaving = null;
  let track = null;
  let top = false;

  const wanted = () => {
    const f = ctx.focus.state();
    return f.phase !== 'idle' && ctx.data.settings.focusScene !== false;
  };

  function create() {
    const a = screen.getPrimaryDisplay().workArea;
    const win = new BrowserWindow({
      ...SIZE, x: Math.round(a.x + (a.width - SIZE.width) / 2), y: a.y,
      frame: false, transparent: true, resizable: false, movable: false, maximizable: false, minimizable: false,
      // focusable: false olursa Windows tıklamayı yutar (bkz. panel penceresi).
      fullscreenable: false, focusable: true, skipTaskbar: true, show: false, hasShadow: false, title: 'Masa · odak',
      backgroundColor: '#00000000',
      webPreferences: ctx.windows.webPreferences({ backgroundThrottling: false }),
    });
    ctx.win.hang = win;
    win.setMenu(null);
    win.setIgnoreMouseEvents(true);
    catching = false;
    top = false;
    ctx.windows.harden(win, 'sarkan saat');
    // Donanım hızlandırma kapalıyken saydam pencerenin ilk karesi bazen opak gri kalıyor (başka pencereye geçince
    // düzeliyordu). Gösterdikten hemen sonra boyu 1 px oynatılıp geri alınır: Windows katmanı yeniden kurar.
    win.once('ready-to-show', () => {
      win.showInactive();
      for (const ms of [60, 400]) {
        setTimeout(() => {
          if (win.isDestroyed()) return;
          const b = win.getBounds();
          win.setBounds({ ...b, height: b.height + 1 });
          setTimeout(() => { if (!win.isDestroyed()) win.setBounds(b); }, 40);
        }, ms);
      }
    });
    win.on('closed', () => {
      if (ctx.win.hang === win) ctx.win.hang = null;
      clearInterval(track);
      track = null;
      rect = null;
    });
    win.webContents.once('did-finish-load', () => ctx.pushState());
    win.loadFile(ctx.file('ui', 'hang.html'));
    clearInterval(track);
    track = setInterval(trackCursor, 80);
    return win;
  }

  function trackCursor() {
    const win = ctx.win.hang;
    if (!win || win.isDestroyed() || !rect) return;
    const p = screen.getCursorScreenPoint();
    const b = win.getBounds();
    const x = p.x - b.x, y = p.y - b.y;
    const inside = !leaving && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
    if (inside !== catching) {
      catching = inside;
      win.setIgnoreMouseEvents(!inside);
    }
  }

  // Her durum gönderiminde çağrılır: tur varsa pencere açılır, yoksa saat yukarı çekilip pencere kapanır.
  function sync() {
    const win = ctx.win.hang;
    if (wanted()) {
      if (leaving) { clearTimeout(leaving); leaving = null; if (win && !win.isDestroyed()) ctx.send('hang', 'hang:in'); }
      if (!win || win.isDestroyed()) create();
      // Tur bitip soru sorulurken saat öne çıkar; cevaplanınca masaüstü seviyesine döner.
      const ask = ctx.focus.state().phase === 'done';
      const w = ctx.win.hang;
      if (w && !w.isDestroyed() && ask !== top) { top = ask; w.setAlwaysOnTop(ask, 'floating'); }
      return;
    }
    if (!win || win.isDestroyed() || leaving) return;
    ctx.send('hang', 'hang:out');
    win.setIgnoreMouseEvents(true);
    catching = false;
    leaving = setTimeout(() => {
      leaving = null;
      if (!win.isDestroyed() && !wanted()) win.destroy();
    }, OUT_MS);
  }

  function setRect(r) {
    rect = r && Number.isFinite(r.left) ? r : null;
  }

  return { sync, setRect };
}

module.exports = { createHang };
