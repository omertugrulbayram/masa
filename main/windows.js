// Pencereler: görünmez duvar kağıdı penceresi, masaüstü kartları (panels), ayar penceresi (control), tepsi simgesi.
// Paneller gerçek pencere olarak çizilir: ekran ölçeğinde nettir, değerleri canlıdır.
// Ayar penceresi kartların solunda büyük bir ekran olarak açılır; kartlar yerinde kalır, değişiklik hemen görünür.
const { BrowserWindow, Menu, Tray, nativeImage, screen, app, shell } = require('electron');
const fs = require('fs');
const os = require('os');
const { issueUrl } = require('./sources');

const MATCH_EM = 19.5; // sütunun solundaki maç kartı (17.5em) + boşluk
const IDLE_CLOSE_MS = Number(process.env.MASA_IDLE_MS) || 5 * 60000; // gizli pencerenin belleği bu kadar sonra boşaltılır
// Geçişler: pencere gizlenmeden önce sayfanın çıkış animasyonu oynar (CSS'teki süreyle aynı ya da biraz uzun).
const CONTROL_OUT_MS = 260;
const FINDER_OUT_MS = 150;
// Ekran olayları (çözünürlük, ölçek, ekran tak/çıkar, görev çubuğu) çoğu zaman art arda gelir: son olaydan bu kadar
// sonra bir kez bakılır.
const DISPLAY_SETTLE_MS = Number(process.env.MASA_DISPLAY_MS) || 700;

// Duvar kağıdı ekranın piksel boyutuna, kartlar ayrıca çalışma alanına (görev çubuğu hariç) bağlıdır.
const wallKey = (d) => JSON.stringify([d.bounds.width, d.bounds.height, d.scaleFactor]);
const panelKey = (d) => JSON.stringify([d.id, d.bounds, d.workArea, d.scaleFactor]);

function createWindows(ctx) {
  let wallNo = 0;
  let rects = [];
  let catching = false;
  let away = false; // kartlar ekranın dışına çekilmiş, tıklama almaz: odak turu sürerken
  let editing = false; // Düzen modu: panel bütün tıklamaları alır (kartlar sürüklenir)
  let tray = null;
  let builtWall = '', builtPanels = '';
  let displayTimer = null;
  const loaded = new WeakSet();
  const planned = new WeakSet(); // bilerek kapatılan pencereler (yeniden kurulmaz)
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
    builtWall = wallKey(display);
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
    builtPanels = panelKey(display);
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
    // Kartlar penceresinin sahibi masaüstüdür (sampler.ps1 AttachToDesktop). Explorer yeniden başlarken Windows sahipli
    // pencereyi de kapatabilir: beklenmedik kapanışta pencere kısa bir süre sonra yeniden kurulur.
    win.on('closed', () => {
      editing = false;
      if (ctx.win.panels !== win || ctx.flags.quitting || planned.has(win)) return;
      ctx.win.panels = null;
      ctx.log('kartlar penceresi beklenmedik şekilde kapandı, yeniden kuruluyor');
      setTimeout(() => { if (!ctx.flags.quitting && !ctx.win.panels) createPanels(); }, 1500);
    });
    win.loadFile(ctx.file('ui', 'scene.html'), {
      query: {
        u: u.toFixed(2),
        x: String(b.x - display.bounds.x), y: String(b.y - display.bounds.y),
        sw: String(display.bounds.width), sh: String(display.bounds.height),
      },
    });
    win.webContents.once('did-finish-load', () => {
      ctx.sampler.attach(); // yardımcı çalışıyorsa yalnız yeni pencereyi masaüstüne bağlar
      if (away) ctx.send('panels', 'scene:away', true); // odak sürerken yeniden kurulduysa
    });
  }

  // Odak turu çalışırken kartlar sağa kayıp gider; duraklatınca, molada ya da tur bitince geri gelir (scene.css body.away).
  // Ayarlar açılınca kartlar yerinde kalır: ayar penceresi kartların solunda açılır.
  function setFocusAway(on) {
    on = !!on;
    if (away === on) return;
    away = on;
    ctx.send('panels', 'scene:away', on);
    if (on && catching && ctx.win.panels && !ctx.win.panels.isDestroyed()) { catching = false; ctx.win.panels.setIgnoreMouseEvents(true); }
  }

  // İmleç kartın üstündeyse pencere tıklama alır, değilse tıklama masaüstüne geçer.
  function trackCursor() {
    const win = ctx.win.panels;
    if (!win || win.isDestroyed() || editing) return;
    const p = screen.getCursorScreenPoint();
    const b = win.getBounds();
    const x = p.x - b.x, y = p.y - b.y;
    const inside = !away && rects.some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
    if (inside !== catching) {
      catching = inside;
      win.setIgnoreMouseEvents(!inside);
      ctx.send('panels', 'scene:hover', inside);
    }
  }

  // Düzen modu: ayarlar kapanır, panel tıklamayı geçirmeyi bırakır ve odağı alır (Esc, sürükleme). Odak turu
  // sürerken açılmaz.
  function setEditing(on) {
    const win = ctx.win.panels;
    if (!win || win.isDestroyed()) return;
    if (on && ctx.focus.locked()) return ctx.focus.nudge();
    if (on === editing) return;
    editing = on;
    if (on) {
      hideControl();
      win.setIgnoreMouseEvents(false);
      catching = true;
      win.focus();
    } else {
      catching = false;
      win.setIgnoreMouseEvents(true);
    }
    ctx.send('panels', 'layout:edit', on);
  }

  function setRects(list) {
    rects = Array.isArray(list) ? list : [];
  }

  // Ekran değişince yalnız etkilenen pencere baştan kurulur: ekran boyutu/ölçeği değiştiyse duvar kağıdı da,
  // yalnız çalışma alanı (görev çubuğu) değiştiyse sadece kartlar. Başka bir ekrandaki değişiklik bir şey yapmaz.
  function rebuild() {
    const d = screen.getPrimaryDisplay();
    const wall = wallKey(d) !== builtWall || !ctx.win.wall || ctx.win.wall.isDestroyed();
    const panels = panelKey(d) !== builtPanels || !ctx.win.panels || ctx.win.panels.isDestroyed();
    if (!wall && !panels) return false;
    ctx.log(`ekran değişti (${d.bounds.width}x${d.bounds.height} @${d.scaleFactor}), yeniden kuruluyor: ${[wall && 'duvar kağıdı', panels && 'kartlar'].filter(Boolean).join(', ')}`);
    const old = [wall && ctx.win.wall, panels && ctx.win.panels].filter((w) => w && !w.isDestroyed());
    for (const w of old) { planned.add(w); w.destroy(); }
    if (wall) createWall();
    if (panels) createPanels();
    return true;
  }

  function onDisplayChange() {
    clearTimeout(displayTimer);
    displayTimer = setTimeout(() => {
      if (ctx.flags.quitting) return;
      try { rebuild(); } catch (e) { ctx.guard.report('ekran değişikliği', e); }
    }, DISPLAY_SETTLE_MS);
  }

  // Ayar penceresinin yeri: ekranın sol yarısı. Sağ kenar ekranın ortasında biter; masaüstündeki en soldaki kart
  // (yan sütun: maçlar, şiir, klasör aç…) daha soldaysa onun solunda. Kartların yeri sahne sayfasının bildirdiği
  // dikdörtgenlerden (setRects) okunur; gizli kartlar sıfır boyutlu gelir, sayılmaz. En az CONTROL_MIN_W genişlik.
  const CONTROL_MAX = { width: 1320, height: 940 };
  const CONTROL_MIN_W = 640;
  function cardsLeft(p) {
    const win = ctx.win.panels;
    const ox = win && !win.isDestroyed() ? win.getBounds().x : p.x;
    const lefts = rects.filter((r) => r.right - r.left > 4 && r.bottom - r.top > 4).map((r) => ox + r.left);
    return lefts.length ? Math.min(...lefts) : p.stackX;
  }
  function controlBounds() {
    const p = panelBounds();
    const a = p.display.workArea;
    const gap = 14;
    const left = a.x + gap;
    const edge = Math.min(a.x + a.width / 2, cardsLeft(p) - gap);
    const right = Math.min(a.x + a.width - gap, Math.max(left + CONTROL_MIN_W, edge));
    const width = Math.min(CONTROL_MAX.width, right - left);
    const height = Math.min(CONTROL_MAX.height, a.height - 2 * gap);
    return {
      x: Math.round(left + (right - left - width) / 2), y: Math.round(a.y + (a.height - height) / 2),
      width: Math.round(width), height: Math.round(height),
    };
  }

  function createControl() {
    const win = new BrowserWindow({
      ...controlBounds(),
      frame: false, transparent: true, resizable: false, movable: false, maximizable: false, minimizable: false,
      skipTaskbar: true, show: false, hasShadow: false, alwaysOnTop: true, icon: ctx.iconPath(), title: 'Masa',
      webPreferences: webPreferences(),
    });
    ctx.win.control = win;
    win.setMenu(null);
    win.loadFile(ctx.file('ui', 'index.html'));
    win.on('close', (e) => { if (!ctx.flags.quitting) { e.preventDefault(); hideControl(); } });
    harden(win, 'ayarlar');
    manage('control', win);
    return win;
  }

  // Açılış: ayar penceresi görünür olur ve sayfası içeri süzülür (style.css body.out); kartlar yerinde kalır.
  // Kapanış: sayfa dışarı süzülür, animasyon bitince pencere gizlenir.
  let controlLeaving = null;
  const controlShown = () => !!ctx.win.control?.isVisible() && !controlLeaving;

  // inactive: odağı almadan göster (kullanıcı o an başka yerde yazıyor olabilir).
  function toggleControl(inactive = false) {
    if (controlShown()) return hideControl();
    showControl(inactive === true);
  }

  // cat: açılacak bölüm (renderer.js CATS); verilmezse son açık bölüm kalır. Pencere açıksa yalnız bölüm değişir.
  function showControl(inactive = false, cat = '') {
    if (ctx.focus.locked()) return ctx.focus.nudge();
    whenReady('control', createControl, (win) => {
      const wasLeaving = !!controlLeaving;
      clearTimeout(controlLeaving);
      controlLeaving = null;
      if (cat) ctx.send('control', 'control:cat', cat);
      if (win.isVisible() && !wasLeaving) { if (!inactive) win.focus(); return; }
      if (!wasLeaving) win.setBounds(controlBounds()); // ekran ya da görev çubuğu değişmiş olabilir
      if (inactive) win.showInactive();
      else { win.show(); win.focus(); }
      ctx.send('control', 'control:in');
    });
  }
  // Tepsiden doğrudan bir bölüme gitmek (Görünüm).
  const openControl = (cat) => showControl(false, typeof cat === 'string' ? cat : '');

  function hideControl() {
    const win = ctx.win.control;
    if (!win || win.isDestroyed() || !win.isVisible() || controlLeaving) return;
    ctx.send('control', 'control:out');
    controlLeaving = setTimeout(() => {
      controlLeaving = null;
      if (!win.isDestroyed()) win.hide();
    }, CONTROL_OUT_MS);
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
    win.on('blur', () => hideFinder());
    win.on('close', (e) => { if (!ctx.flags.quitting) { e.preventDefault(); hideFinder(); } });
    harden(win, 'klasör bulucu');
    manage('finder', win);
    return win;
  }

  let finderLeaving = null;
  function toggleFinder() {
    if (ctx.win.finder?.isVisible() && !finderLeaving) return hideFinder();
    whenReady('finder', createFinder, (win) => {
      clearTimeout(finderLeaving);
      finderLeaving = null;
      const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
      win.setPosition(Math.round(a.x + (a.width - FINDER.width) / 2), Math.round(a.y + a.height * 0.18));
      win.show();
      win.focus();
      ctx.send('finder', 'finder:show');
    });
  }

  // Klasör penceresi de kısa bir çıkışla kapanır (finder.css body.out).
  function hideFinder() {
    const win = ctx.win.finder;
    if (!win || win.isDestroyed() || !win.isVisible() || finderLeaving) return;
    ctx.send('finder', 'finder:out');
    finderLeaving = setTimeout(() => {
      finderLeaving = null;
      if (!win.isDestroyed()) win.hide();
    }, FINDER_OUT_MS);
  }
  const redrawWall = () => ctx.send('wall', 'redraw');

  // Tepsi menüsü; indirilmiş bir güncelleme varsa en üstte "Yeniden başlat ve güncelle".
  function refreshTray() {
    if (!tray) return;
    const ready = ctx.updater?.ready();
    tray.setToolTip(`${ctx.dev ? 'Masa (geliştirme)' : 'Masa'} ${app.getVersion()}${ready ? ` · ${ready} hazır` : ''}`);
    tray.setContextMenu(Menu.buildFromTemplate([
      ...(ready ? [{ label: `Yeniden başlat ve güncelle (${ready})`, click: () => ctx.updater.installNow() }, { type: 'separator' }] : []),
      // Bütün ayarlar ayar penceresinde; tepside yalnız oraya kısa yollar var (alt menüde ayar yok).
      { label: `Ayarlar (${ctx.dev ? 'Ctrl+Alt+Shift+M' : 'Ctrl+Alt+M'})`, click: () => openControl() },
      { label: 'Görünüm', click: () => openControl('looks') },
      { label: `Klasör aç (${ctx.dev ? 'Ctrl+Alt+Shift+Boşluk' : 'Ctrl+Alt+Boşluk'})`, click: toggleFinder },
      { label: 'Masaüstünü şimdi güncelle', click: redrawWall },
      { type: 'separator' },
      { label: 'Çıkış', click: () => app.quit() },
    ]));
  }

  function createTray() {
    tray = new Tray(nativeImage.createFromPath(ctx.iconPath()).resize({ width: 16, height: 16 }));
    refreshTray();
    tray.on('click', toggleControl);
  }

  // Ayar penceresinin Genel bölümündeki düğmeler: yardım, güncelleme, çıkış.
  function appAction(what) {
    if (what === 'report') shell.openExternal(issueUrl(app.getVersion(), os.release()));
    else if (what === 'log') shell.showItemInFolder(ctx.userFile('yardimci.log'));
    else if (what === 'redraw') redrawWall();
    else if (what === 'update') ctx.updater.installNow();
    else if (what === 'quit') app.quit();
  }

  return {
    webPreferences, harden, wallFile, saveWall, createWall, createPanels, createTray, appAction,
    trackCursor, setRects, rebuild, onDisplayChange, setFocusAway, setEditing, toggleControl, openControl, hideControl, toggleFinder, hideFinder, redrawWall, refreshTray,
  };
}

module.exports = { createWindows };
