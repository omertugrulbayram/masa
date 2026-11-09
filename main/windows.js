// Pencereler: görünmez duvar kağıdı penceresi, masaüstü kartları (panels), ayar penceresi (control), tepsi simgesi.
// Paneller gerçek pencere olarak çizilir: ekran ölçeğinde nettir, değerleri canlıdır.
const { BrowserWindow, Menu, Tray, nativeImage, screen, app, shell } = require('electron');
const fs = require('fs');
const os = require('os');
const store = require('../store');
const { issueUrl } = require('./sources');

const CONTROL = { width: 340, height: 600 };
const MATCH_EM = 19.5; // sütunun solundaki maç kartı (17.5em) + boşluk
const IDLE_CLOSE_MS = Number(process.env.MASA_IDLE_MS) || 5 * 60000; // gizli pencerenin belleği bu kadar sonra boşaltılır

function createWindows(ctx) {
  let wallNo = 0;
  let rects = [];
  let catching = false;
  let tray = null;
  const loaded = new WeakSet();
  const waiting = new WeakMap();

  // Ayar ve klasör pencereleri çoğu zaman gizlidir: gerektiğinde kurulur, bir süre gizli kalınca kapatılır.
  // Sihirbaz bitmeden kapatılmaz (yarım kalan seçimler kaybolmasın).
  function manage(name, win) {
    let timer = null;
    win.webContents.on('did-finish-load', () => {
      loaded.add(win);
      const fn = waiting.get(win);
      waiting.delete(win);
      if (fn) fn(win);
    });
    win.on('show', () => clearTimeout(timer));
    win.on('hide', () => {
      clearTimeout(timer);
      timer = setTimeout(() => { if (!win.isDestroyed() && !win.isVisible() && ctx.data.onboarded) win.destroy(); }, IDLE_CLOSE_MS);
    });
    win.on('closed', () => {
      clearTimeout(timer);
      if (ctx.win[name] === win) ctx.win[name] = null;
    });
  }

  // Pencere yoksa kurar, sayfası yüklenince fn çalışır. Yüklenirken ikinci kez çağrılırsa son istek geçerlidir.
  function whenReady(name, create, fn) {
    const win = ctx.win[name] || create();
    if (loaded.has(win)) fn(win); else waiting.set(win, fn);
  }

  const webPreferences = (extra = {}) => ({
    preload: ctx.file('preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, ...extra,
  });

  // Pencere başka sayfaya gidemez, yeni pencere açamaz; sayfa çökerse ya da donarsa toparlanır (guard.js).
  function harden(w, name, opts) {
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    w.webContents.on('will-navigate', (e) => e.preventDefault());
    ctx.guard.watch(w, name, opts);
  }

  const wallFile = () => ctx.userFile(`masa-duvar-${wallNo}.png`);

  // Arka plan görünmeyen pencerede ekranın gerçek piksel boyutunda üretilir.
  function createWall() {
    const display = screen.getPrimaryDisplay();
    const f = display.scaleFactor;
    const w = Math.round(display.bounds.width * f);
    const h = Math.round(display.bounds.height * f);
    const win = new BrowserWindow({
      width: 400, height: 300, show: false, frame: false, skipTaskbar: true,
      webPreferences: webPreferences({ backgroundThrottling: false }),
    });
    ctx.win.wall = win;
    harden(win, 'duvar kağıdı');
    win.loadFile(ctx.file('ui', 'wall.html'), { query: { w: String(w), h: String(h) } });
  }

  // Duvar kağıdı penceresi resmi çizdi: iki dosya dönüşümlü yazılır (Windows aynı adı önbellekten gösterir).
  function saveWall(bytes) {
    if (!ctx.wantsScene()) return;
    wallNo = (wallNo + 1) % 2;
    const file = wallFile();
    try {
      fs.writeFileSync(file, Buffer.from(bytes));
      ctx.sampler.applyWallpaper(file);
      ctx.log(`duvar kağıdı güncellendi: ${bytes.byteLength} bayt`);
      ctx.lockClock.syncImage(false);
    } catch (e) { ctx.log(`duvar kağıdı yazılamadı: ${e.message}`); }
  }

  function panelBounds() {
    const d = screen.getPrimaryDisplay();
    const a = d.workArea;
    const u = Math.max(10.5, Math.min(24, Math.min(d.bounds.width * 0.0086, a.height * 0.0136)));
    // Pencere sütunun soluna maç kartı kadar geniştir; boş kısımlar tıklamayı masaüstüne geçirir.
    const stackW = Math.ceil(u * 34) + 48;
    const width = stackW + Math.ceil(u * MATCH_EM);
    return { display: d, u, stackX: a.x + a.width - stackW, x: a.x + a.width - width, y: a.y, width, height: a.height };
  }

  function createPanels() {
    const { display, u, stackX: _stackX, ...b } = panelBounds();
    const win = new BrowserWindow({
      ...b, frame: false, transparent: true, resizable: false, movable: false, maximizable: false, minimizable: false,
      // focusable: false olursa Windows panele gelen tıklamayı yutar, ayar düğmesi çalışmaz.
      fullscreenable: false, focusable: true, skipTaskbar: true, show: false, hasShadow: false, title: 'Masa',
      webPreferences: webPreferences({ backgroundThrottling: false }),
    });
    ctx.win.panels = win;
    win.setMenu(null);
    win.setIgnoreMouseEvents(true);
    catching = false;
    harden(win, 'kartlar');
    win.once('ready-to-show', () => win.showInactive());
    win.on('close', (e) => { if (!ctx.flags.quitting) e.preventDefault(); });
    win.loadFile(ctx.file('ui', 'scene.html'), {
      query: {
        u: u.toFixed(2),
        x: String(b.x - display.bounds.x), y: String(b.y - display.bounds.y),
        sw: String(display.bounds.width), sh: String(display.bounds.height),
      },
    });
    win.webContents.once('did-finish-load', () => ctx.sampler.start());
  }

  // İmleç kartın üstündeyse pencere tıklama alır, değilse tıklama masaüstüne geçer.
  function trackCursor() {
    const win = ctx.win.panels;
    if (!win || win.isDestroyed()) return;
    const p = screen.getCursorScreenPoint();
    const b = win.getBounds();
    const x = p.x - b.x, y = p.y - b.y;
    const inside = rects.some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
    if (inside !== catching) {
      catching = inside;
      win.setIgnoreMouseEvents(!inside);
    }
  }

  function setRects(list) {
    rects = Array.isArray(list) ? list : [];
  }

  // Ekran çözünürlüğü/ölçeği değişince duvar kağıdı ve paneller baştan kurulur.
  function rebuild() {
    ctx.sampler.stop();
    for (const w of [ctx.win.wall, ctx.win.panels]) if (w && !w.isDestroyed()) w.destroy();
    createWall();
    createPanels();
  }

  function createControl() {
    const a = screen.getPrimaryDisplay().workArea;
    const win = new BrowserWindow({
      ...CONTROL, x: a.x + a.width - CONTROL.width - 8, y: a.y + a.height - CONTROL.height - 8,
      frame: false, transparent: true, resizable: false, movable: false, maximizable: false, minimizable: false,
      skipTaskbar: true, show: false, hasShadow: false, alwaysOnTop: true, icon: ctx.iconPath(), title: 'Masa',
      webPreferences: webPreferences(),
    });
    ctx.win.control = win;
    win.setMenu(null);
    win.loadFile(ctx.file('ui', 'index.html'), { query: { side: 'right' } });
    win.on('close', (e) => { if (!ctx.flags.quitting) { e.preventDefault(); win.hide(); } });
    harden(win, 'ayarlar');
    manage('control', win);
    return win;
  }

  // inactive: odağı almadan göster (kullanıcı o an başka yerde yazıyor olabilir).
  function toggleControl(inactive = false) {
    if (ctx.win.control?.isVisible()) return ctx.win.control.hide();
    whenReady('control', createControl, (win) => {
      const p = panelBounds();
      win.setPosition(p.stackX - CONTROL.width + 8, p.y + 12);
      if (inactive === true) return win.showInactive();
      win.show();
      win.focus();
    });
  }

  // Klasör bulucu penceresi (Ctrl+Alt+Boşluk): ekranın üst üçte birinde, odağı kaybedince ya da Esc'le kapanır.
  const FINDER = { width: 600, height: 420 };
  function createFinder() {
    const win = new BrowserWindow({
      ...FINDER, frame: false, transparent: true, resizable: false, movable: false, maximizable: false, minimizable: false,
      skipTaskbar: true, show: false, hasShadow: false, alwaysOnTop: true, icon: ctx.iconPath(), title: 'Masa · klasör aç',
      webPreferences: webPreferences(),
    });
    ctx.win.finder = win;
    win.setMenu(null);
    win.loadFile(ctx.file('ui', 'finder.html'));
    win.on('blur', () => win.hide());
    win.on('close', (e) => { if (!ctx.flags.quitting) { e.preventDefault(); win.hide(); } });
    harden(win, 'klasör bulucu');
    manage('finder', win);
    return win;
  }

  function toggleFinder() {
    if (ctx.win.finder?.isVisible()) return ctx.win.finder.hide();
    whenReady('finder', createFinder, (win) => {
      const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
      win.setPosition(Math.round(a.x + (a.width - FINDER.width) / 2), Math.round(a.y + a.height * 0.18));
      win.show();
      win.focus();
      ctx.send('finder', 'finder:show');
    });
  }

  const hideFinder = () => ctx.win.finder?.hide();
  const hideControl = () => ctx.win.control?.hide();
  const redrawWall = () => ctx.send('wall', 'redraw');

  // Tepsi menüsü; indirilmiş bir güncelleme varsa en üstte "Yeniden başlat ve güncelle".
  function refreshTray() {
    if (!tray) return;
    const ready = ctx.updater?.ready();
    tray.setToolTip(`${ctx.dev ? 'Masa (geliştirme)' : 'Masa'} ${app.getVersion()}${ready ? ` · ${ready} hazır` : ''}`);
    tray.setContextMenu(Menu.buildFromTemplate([
      ...(ready ? [{ label: `Yeniden başlat ve güncelle (${ready})`, click: () => ctx.updater.installNow() }, { type: 'separator' }] : []),
      { label: 'Tarihler ve ayarlar', click: toggleControl },
      { label: `Klasör aç (${ctx.dev ? 'Ctrl+Alt+Shift+Boşluk' : 'Ctrl+Alt+Boşluk'})`, click: toggleFinder },
      {
        label: 'Tema',
        submenu: store.THEMES.map((id) => ({
          label: store.THEME_NAMES[id], type: 'radio', checked: (ctx.data.settings.theme || 'dark') === id,
          click: () => ctx.settings.set('theme', id),
        })),
      },
      { label: 'Masaüstünü şimdi güncelle', click: redrawWall },
      {
        label: 'Yardım',
        submenu: [
          { label: 'Hata bildir', click: () => shell.openExternal(issueUrl(app.getVersion(), os.release())) },
          { label: 'Günlük dosyasını göster', click: () => shell.showItemInFolder(ctx.userFile('yardimci.log')) },
        ],
      },
      { type: 'separator' },
      { label: 'Çıkış', click: () => app.quit() },
    ]));
  }

  function createTray() {
    tray = new Tray(nativeImage.createFromPath(ctx.iconPath()).resize({ width: 16, height: 16 }));
    refreshTray();
    tray.on('click', toggleControl);
  }

  return {
    webPreferences, harden, wallFile, saveWall, createWall, createPanels, createTray,
    trackCursor, setRects, rebuild, toggleControl, hideControl, toggleFinder, hideFinder, redrawWall, refreshTray,
  };
}

module.exports = { createWindows };
