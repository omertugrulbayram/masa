// Pencereler: görünmez duvar kağıdı penceresi, masaüstü kartları (panels), ayar penceresi (control), tepsi simgesi.
// Paneller gerçek pencere olarak çizilir: ekran ölçeğinde nettir, değerleri canlıdır.
// Ayar penceresi kartların solunda büyük bir ekran olarak açılır; kartlar yerinde kalır, değişiklik hemen görünür.
const { BrowserWindow, Menu, Tray, nativeImage, screen, app, shell } = require('electron');
const fs = require('fs');
const os = require('os');
const vm = require('vm');
const { issueUrl } = require('./sources');

const MATCH_EM = 19.5; // sütunun solundaki maç kartı (17.5em) + boşluk
// Gizli ayar/klasör penceresinin belleği bu kadar sonra boşaltılır (hafif modda daha çabuk).
const IDLE_CLOSE_MS = Number(process.env.MASA_IDLE_MS) || 2 * 60000;
const IDLE_CLOSE_LITE_MS = Number(process.env.MASA_IDLE_MS) || 20000;
// Geçişler: pencere gizlenmeden önce sayfanın çıkış animasyonu oynar (CSS'teki süreyle aynı ya da biraz uzun).
const CONTROL_OUT_MS = 260;
const FINDER_OUT_MS = 150;
// Ekran olayları (çözünürlük, ölçek, ekran tak/çıkar, görev çubuğu) çoğu zaman art arda gelir: son olaydan bu kadar
// sonra bir kez bakılır.
const DISPLAY_SETTLE_MS = Number(process.env.MASA_DISPLAY_MS) || 700;

// Duvar kağıdı ekranın piksel boyutuna, kartlar ayrıca çalışma alanına (görev çubuğu hariç) bağlıdır.
const wallKey = (d) => JSON.stringify([d.bounds.width, d.bounds.height, d.scaleFactor]);
const panelKey = (d, wide) => JSON.stringify([d.id, d.bounds, d.workArea, d.scaleFactor, wide]);

// Duvar kağıdı penceresi yalnız çizerken açıktır (~40 MB'lık bir sayfa süreci). Çizim gerekip gerekmediğine ana süreç
// sayfanın kendi hesabıyla (ui/flow.js viewFrom/keyOf, vm içinde) karar verir: görünüm anahtarı en sık 15 dakikada
// bir değişir. Yalnız ısı değiştiyse en fazla 5 dakikada bir (ui/wall.js ile aynı kural).
const WALL_HEAT_EVERY_MS = 5 * 60000;
const WALL_CLOSE_MS = Number(process.env.MASA_WALL_CLOSE_MS) || 3000; // kaydettikten sonra
const WALL_GIVE_UP_MS = 90000; // fotoğraf yüklenemedi vb.: çizmeden bu kadar açık kalırsa kapanır
function loadFlow(file) {
  try {
    const sandbox = { window: {} };
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: 'flow.js' });
    return sandbox.window.Flow || null;
  } catch { return null; }
}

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
      timer = setTimeout(() => { if (!win.isDestroyed() && !win.isVisible() && ctx.data.onboarded) win.destroy(); }, ctx.lite() ? IDLE_CLOSE_LITE_MS : IDLE_CLOSE_MS);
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
  const flow = loadFlow(ctx.file('ui', 'flow.js'));
  const wallDrawn = { key: null, base: null, at: 0 };
  let lastState = null;
  let wallOpenedAt = 0, wallCloseTimer = null, wallGiveUp = null;
  const wallOpen = () => !!ctx.win.wall && !ctx.win.wall.isDestroyed();
  function closeWall() {
    clearTimeout(wallCloseTimer); clearTimeout(wallGiveUp);
    const w = ctx.win.wall;
    if (!w || w.isDestroyed()) return;
    planned.add(w);
    w.destroy();
    ctx.win.wall = null;
  }
  // Durum her güncellendiğinde: duvar kağıdı değişecekse pencere açılır, çizer, kaydeder, kapanır.
  function wallKeys(state) {
    try {
      const view = flow.viewFrom(state);
      return { key: flow.keyOf(view), base: flow.keyOf({ ...view, heat: 0 }) };
    } catch { return null; }
  }
  function wallTick(state) {
    lastState = state;
    if (!flow || !ctx.wantsScene() || wallOpen()) return;
    const k = wallKeys(state);
    if (!k) return;
    const { key, base } = k;
    if (key === wallDrawn.key) return;
    if (base === wallDrawn.base && Date.now() - wallDrawn.at < WALL_HEAT_EVERY_MS) return;
    if (Date.now() - wallOpenedAt < 60000) return; // son açılış çizmeden kapandıysa hemen yeniden deneme
    createWall();
  }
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
    if (!flow) return; // anahtar hesaplanamıyorsa eskisi gibi hep açık kalır
    wallOpenedAt = Date.now();
    clearTimeout(wallGiveUp);
    wallGiveUp = setTimeout(() => { if (ctx.win.wall === win) closeWall(); }, WALL_GIVE_UP_MS);
    win.on('closed', () => { if (ctx.win.wall === win) ctx.win.wall = null; });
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
    if (flow) {
      const k = lastState && wallKeys(lastState);
      if (k) Object.assign(wallDrawn, k, { at: Date.now() });
      wallOpenedAt = 0;
      clearTimeout(wallCloseTimer);
      wallCloseTimer = setTimeout(closeWall, WALL_CLOSE_MS);
    }
  }

  function panelBounds() {
    const d = screen.getPrimaryDisplay();
    const a = d.workArea;
    const u = Math.max(10.5, Math.min(24, Math.min(d.bounds.width * 0.0086, a.height * 0.0136)));
    // Pencere sütunun soluna maç kartı kadar geniştir; boş kısımlar tıklamayı masaüstüne geçirir.
    const stackW = Math.ceil(u * 34) + 48;
    // Pixel kart ekranın yarısına ya da tamamına uzanacaksa pencere de o kadar geniştir (sayfa kartı sola 14 px'e açar).
    const wide = panelWide();
    const width = Math.max(stackW + Math.ceil(u * MATCH_EM), wide === 'tam' ? a.width : wide === 'yari' ? Math.ceil(a.width / 2) : 0);
    return { display: d, u, stackX: a.x + a.width - stackW, x: a.x + a.width - width, y: a.y, width, height: a.height };
  }

  function panelWide() {
    const s = ctx.data.settings;
    return s.pixel !== false && (s.pixelWidth === 'yari' || s.pixelWidth === 'tam') ? s.pixelWidth : '';
  }

  function createPanels() {
    const { display, u, stackX: _stackX, ...b } = panelBounds();
    builtPanels = panelKey(display, panelWide());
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
        intro: ctx.intro?.pending() ? '1' : '0',
      },
    });
    win.webContents.on('did-finish-load', () => ctx.mixer?.resend()); // ses kartı: son durum ve simgeler
    win.webContents.once('did-finish-load', () => {
      ctx.sampler.attach(); // yardımcı çalışıyorsa yalnız yeni pencereyi masaüstüne bağlar
      if (away) ctx.send('panels', 'scene:away', true); // odak sürerken yeniden kurulduysa
      ctx.intro?.panelsReady(); // açılış animasyonu (main/intro.js)
    });
  }

  // Odak turu çalışırken kartlar sağa kayıp gider; duraklatınca, molada ya da tur bitince geri gelir (scene.css body.away).
  // Ayarlar açılınca kartlar yerinde kalır: ayar penceresi kartların solunda açılır.
  function setFocusAway(on) {
    on = !!on;
    if (away === on) return;
    away = on;
    ctx.send('panels', 'scene:away', on);
    pushCards();
    if (on && catching && ctx.win.panels && !ctx.win.panels.isDestroyed()) { catching = false; ctx.win.panels.setIgnoreMouseEvents(true); }
  }

  // İmleç kartın üstündeyse pencere tıklama alır, değilse tıklama masaüstüne geçer.
  // Dönüş: imleç kartlara yakın mı (main.js yakındayken sık, uzaktayken seyrek bakar).
  function trackCursor() {
    const win = ctx.win.panels;
    if (!win || win.isDestroyed() || editing) return false;
    const p = screen.getCursorScreenPoint();
    const b = win.getBounds();
    const x = p.x - b.x, y = p.y - b.y;
    const inside = !away && rects.some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
    if (inside !== catching) {
      catching = inside;
      win.setIgnoreMouseEvents(!inside);
      ctx.send('panels', 'scene:hover', inside);
    }
    const m = 120;
    return !away && rects.some((r) => x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m);
  }
  // Kartlar görünmez olunca tıklama masaüstüne geçer (imleç takibi durur).
  function releaseCursor() {
    const win = ctx.win.panels;
    if (!catching || editing || !win || win.isDestroyed()) return;
    catching = false;
    win.setIgnoreMouseEvents(true);
    ctx.send('panels', 'scene:hover', false);
  }

  // Düzen modu: ayarlar kapanır, panel tıklamayı geçirmeyi bırakır ve odağı alır (Esc, sürükleme). Odak turu
  // sürerken açılmaz.
  function setEditing(on) {
    const win = ctx.win.panels;
    if (!win || win.isDestroyed()) return;
    if (on && ctx.focus.locked()) return ctx.focus.nudge();
    if (on === editing) return;
    editing = on;
    ctx.sampler.setPanel({ edit: on }); // yardımcı Düzen modunda pencereyi alta itmez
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
    pushCards();
  }

  // Kart alanları ekran pikseliyle yardımcıya gider: masaüstü simgeleri kartların altında kalmasın (sampler.ps1).
  // Ayardan kapatılabilir; geliştirme kopyası gerçek masaüstüne dokunmaz (MASA_ICON_GUARD=1 ile açılır).
  const guardOn = () => ctx.data.settings.iconGuard !== false && process.platform === 'win32' && (!ctx.dev || process.env.MASA_ICON_GUARD === '1');
  function pushCards() {
    const win = ctx.win.panels;
    if (!win || win.isDestroyed()) return;
    // Alanlar her zaman gider: yardımcı kartların örtülüp örtülmediğine de bunlarla bakar (Sampler.cs Covered).
    // Odak turunda kartlar çekilmiştir, alan yoktur.
    let cards = [];
    if (!away) {
      const b = win.getBounds();
      const pad = 6;
      cards = rects.filter((r) => r.right - r.left > 4 && r.bottom - r.top > 4).slice(0, 40).map((r) => {
        const s = screen.dipToScreenRect(win, { x: Math.floor(b.x + r.left - pad), y: Math.floor(b.y + r.top - pad), width: Math.ceil(r.right - r.left + 2 * pad), height: Math.ceil(r.bottom - r.top + 2 * pad) });
        return [s.x, s.y, s.x + s.width, s.y + s.height].map(Math.round);
      });
    }
    const s = ctx.data.settings;
    const sysShown = !(s.hidden || []).includes('sys');
    ctx.sampler.setPanel({
      cards, icons: guardOn(), lite: ctx.lite(),
      top: sysShown && !away && (ctx.visibility ? ctx.visibility.visible() : true),
      quiet: away || (ctx.visibility ? !ctx.visibility.visible() : false),
    });
  }

  // Ekran değişince yalnız etkilenen pencere baştan kurulur: ekran boyutu/ölçeği değiştiyse duvar kağıdı da,
  // yalnız çalışma alanı (görev çubuğu) değiştiyse sadece kartlar. Başka bir ekrandaki değişiklik bir şey yapmaz.
  function rebuild() {
    const d = screen.getPrimaryDisplay();
    // Duvar kağıdı penceresi çizimler arasında kapalıdır: yalnız ekran boyutu/ölçeği değiştiyse yeniden çizilir.
    const wall = wallKey(d) !== builtWall || (!flow && !wallOpen());
    const panels = panelKey(d, panelWide()) !== builtPanels || !ctx.win.panels || ctx.win.panels.isDestroyed();
    if (!wall && !panels) return false;
    ctx.log(`ekran değişti (${d.bounds.width}x${d.bounds.height} @${d.scaleFactor}), yeniden kuruluyor: ${[wall && 'duvar kağıdı', panels && 'kartlar'].filter(Boolean).join(', ')}`);
    const old = [wall && ctx.win.wall, panels && ctx.win.panels].filter((w) => w && !w.isDestroyed());
    for (const w of old) { planned.add(w); w.destroy(); }
    if (wall) { wallDrawn.key = null; wallOpenedAt = 0; createWall(); }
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

  // Ayar penceresi sıradan bir pencere gibi davranır: başlığından (üst şerit) tutulup taşınır, başka uygulamaya
  // geçince onun arkasında kalır (eskiden hep üstteydi), görev çubuğunda görünür. Taşınan yer Masa açık kaldıkça
  // hatırlanır; ekran değişip yer dışarıda kalırsa varsayılana döner.
  let controlPos = null;
  let placing = false;
  function placeControl(win) {
    const b = controlBounds();
    if (controlPos) {
      const a = screen.getDisplayNearestPoint({ x: controlPos.x + 40, y: controlPos.y + 20 }).workArea;
      const inside = controlPos.x + 80 > a.x && controlPos.x + 80 < a.x + a.width && controlPos.y >= a.y - 4 && controlPos.y + 40 < a.y + a.height;
      if (inside) { b.x = controlPos.x; b.y = controlPos.y; } else controlPos = null;
    }
    placing = true;
    win.setBounds(b);
    placing = false;
  }

  function createControl() {
    const win = new BrowserWindow({
      ...controlBounds(),
      frame: false, transparent: true, resizable: false, movable: true, maximizable: false, minimizable: false,
      skipTaskbar: false, show: false, hasShadow: false, alwaysOnTop: false, icon: ctx.iconPath(), title: 'Masa',
      webPreferences: webPreferences(),
    });
    win.on('moved', () => { if (!placing && !win.isDestroyed()) { const [x, y] = win.getPosition(); controlPos = { x, y }; } });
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
  // then(win): pencerenin sayfası hazır olunca (bölüm seçildikten sonra) çalışır: görünüm bağlantısı.
  function showControl(inactive = false, cat = '', then = null) {
    if (ctx.focus.locked()) return ctx.focus.nudge();
    ctx.send('panels', 'scene:restore'); // kartlar gizliyse ayar açılınca geri gelir
    whenReady('control', createControl, (win) => {
      const wasLeaving = !!controlLeaving;
      clearTimeout(controlLeaving);
      controlLeaving = null;
      if (cat) ctx.send('control', 'control:cat', cat);
      if (then) then(win);
      if (win.isVisible() && !wasLeaving) { if (!inactive) win.focus(); return; }
      if (!wasLeaving) placeControl(win); // ekran ya da görev çubuğu değişmiş olabilir
      if (inactive) win.showInactive();
      else { win.show(); win.focus(); }
      ctx.send('control', 'control:in');
    });
  }
  // Doğrudan bir bölüme gitmek (tepsiden Görünüm; kartlardaki "buradan ekle" bağlantıları): "bölüm" ya da
  // "bölüm#öğe" (öğe vurgulanır, yazı kutusuysa odaklanır).
  const openControl = (cat, then) => showControl(false, typeof cat === 'string' && /^[a-z]{2,12}(#[A-Za-z][A-Za-z0-9_-]{0,40})?$/.test(cat) ? cat : '', typeof then === 'function' ? then : null);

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
    ctx.finder?.wideWarm?.(); // geniş liste yazarken hazır olsun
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
  // "Şimdi güncelle": pencere açıksa çizer; kapalıysa açılır (yeni sayfa ilk durumda zaten çizer).
  function redrawWall() {
    if (wallOpen()) { ctx.send('wall', 'redraw'); return; }
    wallDrawn.key = null;
    wallOpenedAt = 0;
    if (ctx.wantsScene()) createWall();
  }

  // Tepsi simgesi: 16 px ve yüksek DPI için 32 px (büyükten küçültmek bulanık oluyordu).
  function trayImage() {
    const img = nativeImage.createFromPath(ctx.iconPath(16));
    img.addRepresentation({ scaleFactor: 2, buffer: fs.readFileSync(ctx.iconPath(32)) });
    return img;
  }
  // Logo değişti (Ayarlar → Logo): tepsi, açık pencereler (görev çubuğu) ve Masa kısayolları hemen yeni simgeyi alır.
  function applyLogo() {
    if (tray) tray.setImage(trayImage());
    for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.setIcon(ctx.iconPath());
    ctx.logoIcon?.apply();
  }

  // Tepsi menüsü; indirilmiş bir güncelleme varsa en üstte "Yeniden başlat ve güncelle".
  function refreshTray() {
    if (!tray) return;
    const ready = ctx.updater?.ready();
    tray.setToolTip(`${ctx.dev ? 'Masa (geliştirme)' : 'Masa'} ${app.getVersion()}${ready ? ` · ${ready} hazır` : ''}`);
    const t = ctx.t, sp = t('Boşluk');
    tray.setContextMenu(Menu.buildFromTemplate([
      ...(ready ? [{ label: `${t('Yeniden başlat ve güncelle')} (${ready})`, click: () => ctx.updater.installNow() }, { type: 'separator' }] : []),
      // Bütün ayarlar ayar penceresinde; tepside yalnız oraya kısa yollar var (alt menüde ayar yok).
      { label: `${t('Ayarlar')} (${ctx.dev ? 'Ctrl+Alt+Shift+M' : 'Ctrl+Alt+M'})`, click: () => openControl() },
      { label: t('Görünüm'), click: () => openControl('looks') },
      { label: `${t('Klasör aç')} (${ctx.dev ? `Ctrl+Alt+Shift+${sp}` : `Ctrl+Alt+${sp}`})`, click: toggleFinder },
      { label: `${t('Pencereleri yerleştir')} (${ctx.dev ? 'Ctrl+Alt+Shift+Y' : 'Ctrl+Alt+Y'})`, click: () => ctx.arrange.toggle() },
      { label: t('Masaüstünü şimdi güncelle'), click: redrawWall },
      { type: 'separator' },
      { label: t('Çıkış'), click: () => app.quit() },
    ]));
  }

  function createTray() {
    tray = new Tray(trayImage());
    refreshTray();
    tray.on('click', toggleControl);
  }

  // Ayar penceresinin Genel bölümündeki düğmeler: yardım, güncelleme, çıkış.
  function appAction(what) {
    if (what === 'report') shell.openExternal(issueUrl(app.getVersion(), os.release()));
    else if (what === 'recaps') { fs.mkdirSync(ctx.userFile('ozetler'), { recursive: true }); shell.openPath(ctx.userFile('ozetler')); }
    else if (what === 'log') shell.showItemInFolder(ctx.userFile('yardimci.log'));
    else if (what === 'redraw') redrawWall();
    else if (what === 'update') ctx.updater.installNow();
    else if (what === 'quit') app.quit();
  }

  return {
    webPreferences, harden, wallFile, saveWall, createWall, createPanels, createTray, appAction,
    trackCursor, releaseCursor, setRects, refreshCards: pushCards, rebuild, onDisplayChange, wallTick, setFocusAway, setEditing, toggleControl, openControl, hideControl, toggleFinder, hideFinder, redrawWall, refreshTray, applyLogo,
  };
}

module.exports = { createWindows };
