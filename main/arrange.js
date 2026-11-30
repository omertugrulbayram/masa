// Pencere yerleştirici (Ctrl+Alt+Y): öndeki pencereyi tek tıkla yarıya, üçte bire, çeyreğe ya da ortaya; ya da öndeki
// 2–4 pencereyi birlikte (yan yana, büyük + 2, üç sütun, dörtlü) dizer. Pencere listesi ve yerleştirme yardımcı exe'nin
// komut kanalından (helper/yardimci/Commands.cs: windows, place). Seçim penceresi ekranın ortasında açılır; seçince,
// Esc'le ya da dışına tıklayınca kapanır, odak eski pencereye döner.
const { BrowserWindow, screen } = require('electron');
const store = require('../store');

const SIZE = { width: 620, height: 575 };

function createArrange(ctx) {
  let windows = [];
  let leaving = null;

  function create() {
    const win = new BrowserWindow({
      ...SIZE, frame: false, transparent: true, resizable: false, movable: false, maximizable: false, minimizable: false,
      skipTaskbar: true, show: false, hasShadow: false, alwaysOnTop: true, icon: ctx.iconPath(), title: 'Masa · pencereleri yerleştir',
      webPreferences: ctx.windows.webPreferences(),
    });
    ctx.win.arrange = win;
    win.setMenu(null);
    win.loadFile(ctx.file('ui', 'arrange.html'));
    win.on('blur', () => hide());
    win.on('close', (e) => { if (!ctx.flags.quitting) { e.preventDefault(); hide(); } });
    win.on('closed', () => { if (ctx.win.arrange === win) ctx.win.arrange = null; });
    ctx.windows.harden(win, 'pencere yerleştirici');
    return win;
  }

  async function toggle() {
    const open = ctx.win.arrange;
    if (open && !open.isDestroyed() && open.isVisible() && !leaving) return hide();
    if (!ctx.sampler.canCommand()) {
      ctx.notify('Pencere yerleştirici çalışmıyor', 'Masa\'nın yardımcısı bu bilgisayarda komut alamıyor (antivirüs engellemiş olabilir).');
      return;
    }
    // Liste, seçim penceresi açılmadan alınır: öndeki pencere kullanıcının çalıştığı penceredir.
    windows = (await ctx.sampler.windowsList()) || [];
    const win = ctx.win.arrange && !ctx.win.arrange.isDestroyed() ? ctx.win.arrange : create();
    const show = () => {
      clearTimeout(leaving);
      leaving = null;
      const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
      win.setPosition(Math.round(a.x + (a.width - SIZE.width) / 2), Math.round(a.y + (a.height - SIZE.height) / 2));
      win.show();
      win.focus();
      ctx.send('arrange', 'arrange:show', {
        windows: windows.slice(0, 4).map((w) => ({ title: String(w.title || '').slice(0, 120), app: String(w.app || '').slice(0, 60) })),
        one: store.ARRANGE_ONE.map(([id, name, r]) => ({ id, name, r })),
        many: store.ARRANGE_MANY.map(([id, name, rs]) => ({ id, name, rs })),
      });
    };
    if (win.webContents.isLoading()) win.webContents.once('did-finish-load', show); else show();
  }

  function hide() {
    const win = ctx.win.arrange;
    if (!win || win.isDestroyed() || !win.isVisible() || leaving) return;
    ctx.send('arrange', 'arrange:out');
    leaving = setTimeout(() => { leaving = null; if (!win.isDestroyed()) win.hide(); }, 140);
  }

  // Seçim: önce pencere gizlenir (odak eski pencereye döner), sonra yerleştirilir. Çoklu düzende hepsi öndeki
  // pencerenin ekranına toplanır.
  function apply(id) {
    const plan = store.arrangePlan(String(id), windows);
    hide();
    if (!plan.length) return;
    const ref = plan[0].h;
    setTimeout(() => {
      for (const p of plan) ctx.sampler.command('place', p.h, ...p.r.map((v) => v.toFixed(4)), ref);
    }, 160);
  }

  return { toggle, hide, apply };
}

module.exports = { createArrange };
