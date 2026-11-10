// Odak arkadaşı: odak turu varken elinde küçük bir ejderha tutan çocuk ekranın üst kenarında (sekme satırının
// üstünde) bir uçtan öbürüne dolaşır, imlece döner (ui/pet.html). Pencere ekranın üst şeridi boyunca uzanır, her zaman
// üstte ama tıklama almaz: tıklamalar altındaki pencereye geçer. Tam ekran uygulama, oyun ya da sunum sırasında ve
// ekran kilitliyken gizlenir. Tur bitince çocuk sağdan yürüyüp çıkar.
const { BrowserWindow, screen } = require('electron');

const HEIGHT = 64; // çocuğun ayakları üstten ~40 px'te (tarayıcı sekme satırının altı), üstünde baloncuk payı
const OUT_MS = 3000; // ejderha çocuğu yukarı taşıyıp ekrandan çıkarsın (pet.js), sonra pencere kapansın
const QUIET_OK = [0, 5, 6]; // SHQueryUserNotificationState: 2/3/4/7 tam ekran uygulama, oyun, sunum

function createPet(ctx) {
  let leaving = null;
  let cursorTimer = null;
  let lastCursor = '';

  const wanted = () => {
    const f = ctx.focus.state();
    if (f.phase === 'idle' || ctx.data.settings.focusPet === false || ctx.flags.locked) return false;
    return QUIET_OK.includes(ctx.sampler.busy.quns);
  };

  function bounds() {
    const a = screen.getPrimaryDisplay().workArea;
    return { x: a.x, y: a.y, width: a.width, height: HEIGHT };
  }

  function create() {
    const win = new BrowserWindow({
      ...bounds(), frame: false, transparent: true, resizable: false, movable: false, maximizable: false, minimizable: false,
      fullscreenable: false, focusable: false, skipTaskbar: true, show: false, hasShadow: false, title: 'Masa · arkadaş',
      backgroundColor: '#00000000', alwaysOnTop: true,
      webPreferences: ctx.windows.webPreferences({ backgroundThrottling: false }),
    });
    ctx.win.pet = win;
    win.setMenu(null);
    win.setIgnoreMouseEvents(true);
    win.setAlwaysOnTop(true, 'floating');
    ctx.windows.harden(win, 'odak arkadaşı');
    // Saydam pencerenin ilk karesi ara sıra opak gri kalıyor (bkz. hang.js): boyu 1 px oynatıp geri al.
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
      if (ctx.win.pet === win) ctx.win.pet = null;
      clearInterval(cursorTimer);
      cursorTimer = null;
    });
    win.webContents.once('did-finish-load', () => ctx.pushState());
    win.loadFile(ctx.file('ui', 'pet.html'));
    // İmlecin pencereye göre yeri (çocuk ona döner); yalnız değişince gönderilir.
    lastCursor = '';
    clearInterval(cursorTimer);
    cursorTimer = setInterval(() => {
      if (win.isDestroyed()) return;
      const p = screen.getCursorScreenPoint();
      const b = win.getBounds();
      const text = `${p.x - b.x},${p.y - b.y}`;
      if (text === lastCursor) return;
      lastCursor = text;
      ctx.send('pet', 'pet:cursor', { x: p.x - b.x, y: p.y - b.y });
    }, 100);
    return win;
  }

  // Her durum gönderiminde çağrılır: tur varsa çocuk gelir, yoksa (ya da tam ekransa) yürüyüp gider.
  function sync() {
    const win = ctx.win.pet;
    if (wanted()) {
      if (leaving) { clearTimeout(leaving); leaving = null; if (win && !win.isDestroyed()) ctx.send('pet', 'pet:in'); }
      if (!win || win.isDestroyed()) create();
      return;
    }
    if (!win || win.isDestroyed() || leaving) return;
    ctx.send('pet', 'pet:out');
    leaving = setTimeout(() => {
      leaving = null;
      if (!win.isDestroyed() && !wanted()) win.destroy();
    }, OUT_MS);
  }

  return { sync };
}

module.exports = { createPet };
