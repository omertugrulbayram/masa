// Dock (Nectar Dock.tsx): görev çubuğunun yerine ekranın altında yaylı animasyonlu uygulama çubuğu. Arayüz
// ui/nectar/dock.html (nectar/src/dock-main.tsx), komutlar burada. Windows görev çubuğu dock açıkken gizlenir
// (yardımcı Sistem.cs "taskbar"); Masa kapanınca ya da çökünce yardımcı onu geri getirir.
//
// Sabitlenmiş uygulamalar ilk açılışta Windows görev çubuğunun sabitlerinden (User Pinned\TaskBar *.lnk) alınır,
// sonra veri.json → dockPins'te tutulur (dock'ta sürükleyip sıralanır, sağ tıkla sabitlenir/çıkarılır).
// Açık pencereler yardımcının "dockwin" listesinden (1 sn'de bir, dock görünürken); değişince windows-changed.
const { app, BrowserWindow, desktopCapturer, dialog, nativeImage, screen, shell } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const WIN_H = 600;
const DOCK_AVAILABLE = false;
const EDGE_BAND = 3;
const EDGE_DWELL = 150;
const PAD = 12;
const HOSTS = /\\(msedge|chrome|brave|applicationframehost)\.exe$/i;

const DEFAULTS = {
  'nectar-dock-mode': 'fixed', // 3.90.1: hep görünür (akıllı mod kendi kendine açılıp kapanıyordu)
  'nectar-dock-tray-enabled': 'true', // gizli görev çubuğunu bir an gösterir (yardımcı traypeek)
  'nectar-dock-calendar-enabled': 'true',
  'nectar-dock-search-enabled': 'true',
};

// Windows'un görev çubuğu sabitleri (kısayollar). Sırası Explorer'ın kayıt defterinde; burada dosya adına göre.
function windowsPins() {
  const dir = path.join(process.env.APPDATA || '', 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'TaskBar');
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.lnk')); } catch { return []; }
  const out = [];
  for (const f of files) {
    try {
      const l = shell.readShortcutLink(path.join(dir, f));
      if (!l.target || /explorer\.exe$/i.test(l.target) && !l.args) {
        if (/explorer\.exe$/i.test(l.target || '')) out.push({ name: path.basename(f, '.lnk'), path: l.target, icon: null, is_running: false });
        continue;
      }
      out.push({ name: path.basename(f, '.lnk'), path: l.target, args: l.args || undefined, icon: null, is_running: false });
    } catch {}
  }
  return out;
}

// Başlat menüsündeki programlar (dock'a uygulama ekle listesi).
function startMenuApps() {
  const roots = [path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
    path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs')];
  const seen = new Set();
  const out = [];
  const walk = (dir, depth) => {
    let list = [];
    try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of list) {
      const p = path.join(dir, e.name);
      if (e.isDirectory() && depth < 3) walk(p, depth + 1);
      else if (e.isFile() && e.name.toLowerCase().endsWith('.lnk')) {
        try {
          const l = shell.readShortcutLink(p);
          if (!l.target || !/\.exe$/i.test(l.target) || /uninst|setup|kaldır/i.test(e.name)) continue;
          const name = path.basename(e.name, '.lnk');
          if (seen.has(name.toLowerCase())) continue;
          seen.add(name.toLowerCase());
          out.push({ name, path: l.target, args: l.args || undefined, icon: null, is_running: false });
        } catch {}
      }
    }
  };
  roots.forEach((r) => walk(r, 0));
  return out.sort((a, b) => a.name.localeCompare(b.name, 'tr')).slice(0, 400);
}

// Dosya açıklamasındaki iç adlar ("WhatsApp.Root", "Windows Terminal Host") → görünen ad.
const NAMES = { 'windows terminal host': 'Terminal', 'windows gezgini': 'Dosya Gezgini', 'windows explorer': 'File Explorer' };
const niceName = (n) => NAMES[String(n).toLowerCase()] || String(n).replace(/\.Root$/i, '');

// 3.91.2: Mağaza (paketli) uygulamaları — Terminal, WhatsApp… — WindowsApps'teki exe'leri doğrudan başlatılamaz
// ("Erişim engellendi"); paketin AppxManifest'inden uygulama kimliği bulunup shell:AppsFolder\<aile>!<kimlik> ile açılır.
function packagedAumid(p) {
  const m = /^(.*\\WindowsApps\\([^\\]+))\\(.+)$/i.exec(String(p || ''));
  if (!m) return null;
  const parts = m[2].split('_');
  if (parts.length < 3) return null;
  const family = `${parts[0]}_${parts[parts.length - 1]}`;
  let id = 'App';
  try {
    const xml = fs.readFileSync(path.join(m[1], 'AppxManifest.xml'), 'utf8');
    const rel = m[3].replace(/\//g, '\\').toLowerCase();
    for (const a of xml.matchAll(/<Application\b[^>]*>/g)) {
      const aid = /\bId="([^"]+)"/.exec(a[0])?.[1];
      const exe = /\bExecutable="([^"]+)"/.exec(a[0])?.[1];
      if (aid && exe && exe.replace(/\//g, '\\').toLowerCase() === rel) { id = aid; break; }
    }
  } catch {}
  return /^[\w.-]+_[\w]+![\w.-]+$/.test(`${family}!${id}`) ? `${family}!${id}` : null;
}

// Yardımcının pencere listesi → Nectar AppInfo (uygulama başına bir öğe, bütün pencereleriyle).
function groupWindows(list) {
  const groups = new Map();
  for (const w of list || []) {
    const p = String(w.path || '');
    const key = HOSTS.test(p) ? `${p}:${String(w.name).toLowerCase()}`.toLowerCase() : p.toLowerCase();
    const g = groups.get(key);
    if (g) g.all_hwnds.push([w.h, w.title]);
    else groups.set(key, { name: niceName(w.name || w.app), path: p, icon: null, is_running: true, hwnd: w.h, executable: `${w.app}.exe`, all_hwnds: [[w.h, w.title]] });
  }
  return [...groups.values()];
}

const overlaps = (r, d) => r && d && r[0] < d.x + d.width && r[2] > d.x && r[1] < d.y + d.height && r[3] > d.y;

function createDock(ctx) {
  let win = null;
  let rect = null; // dock'un pencere içindeki dikdörtgeni (CSS px)
  let restTop = null; // açık, önizlemesiz dock'un üst kenarı (CSS px, pencere içinde) → ayrılmış alan
  let barSent = '';
  let hovered = false, dragging = false, menuOpen = false, menuRect = null;
  let ignoring = true, edgeEnter = 0, edgeArmed = false, hoverUntil = 0, edgeSent = null;
  let timer = null, pollTimer = null;
  let windows = [], running = [], runKey = '';
  let overlapSent = null, maxSent = null, fsSent = null;
  let taskbarHidden = false;
  let trayPeek = 0, trayAway = 0; // simge alanı için görev çubuğu bir an görünür
  const icons = new Map();

  // 3.91.3: dock şimdilik kullanıma kapalı (Ömer: "şuanlık kapat"); açmak için DOCK_AVAILABLE = true.
  const on = () => DOCK_AVAILABLE && ctx.data?.settings?.dock !== false;
  const alive = () => win && !win.isDestroyed();
  const emit = (event, payload) => { if (alive()) win.webContents.send('nectar:event', event, payload); };
  const prefs = () => ctx.notch.prefs();
  const setting = (k) => (k in prefs() ? prefs()[k] : DEFAULTS[k]);

  function setMode(mode) {
    if (!['fixed', 'smart', 'peek'].includes(mode)) return null;
    return ctx.notch.invoke('save_setting', { key: 'nectar-dock-mode', value: mode }); // settings-changed iki sayfaya
  }

  function pins() {
    if (!Array.isArray(ctx.data.dockPins)) { ctx.data.dockPins = windowsPins(); ctx.persist(); }
    return ctx.data.dockPins;
  }
  const cleanApp = (a) => ({ name: String(a?.name || '').slice(0, 120), path: String(a?.path || '').slice(0, 500), args: typeof a?.args === 'string' ? a.args.slice(0, 500) : undefined, icon: null, is_running: false });

  async function icon(p) {
    if (!p || p.length > 500) return null;
    const key = p.toLowerCase();
    if (icons.has(key)) return icons.get(key);
    let data = null;
    try { if (fs.existsSync(p)) data = (await app.getFileIcon(p, { size: 'large' })).toDataURL(); } catch {}
    if (icons.size > 300) icons.clear();
    icons.set(key, data);
    return data;
  }

  // Dock'taki uygulamaya ait mi (sayfadan gelen pencere tutamacı ya da yol yalnız bunlardan biriyse kullanılır).
  const knownHwnd = (h) => windows.some((w) => w.h === Number(h));
  const knownPath = (p) => typeof p === 'string' && (pins().some((a) => a.path.toLowerCase() === p.toLowerCase()) || running.some((a) => a.path.toLowerCase() === p.toLowerCase()) || startCache?.some((a) => a.path.toLowerCase() === p.toLowerCase()) || picked.has(p.toLowerCase()));
  let startCache = null;
  const picked = new Set();

  function launch(p, args) {
    if (!knownPath(p)) return;
    const aumid = packagedAumid(p);
    if (aumid) { spawn('explorer.exe', [`shell:AppsFolder\\${aumid}`], { detached: true, stdio: 'ignore' }).unref(); return; }
    try {
      const child = spawn(p, args ? [args] : [], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true, cwd: path.dirname(p) });
      child.on('error', () => shell.openPath(p));
      child.unref();
    } catch { shell.openPath(p); }
  }

  async function poll() {
    pollTimer = null;
    if (!alive()) return;
    const list = await ctx.sampler?.ask('dockwin', 2500, 'dockwin');
    if (Array.isArray(list)) {
      windows = list;
      running = groupWindows(list);
      const key = JSON.stringify(running.map((a) => [a.path, a.all_hwnds]));
      if (key !== runKey) { runKey = key; emit('windows-changed'); }
      const d = dockScreenRect();
      const visible = list.filter((w) => !w.min && w.r);
      const over = !!d && visible.some((w) => overlaps(w.r, d));
      if (over !== overlapSent) { overlapSent = over; emit('dock-overlap', over); }
      const max = visible.some((w) => w.max);
      if (max !== maxSent) { maxSent = max; emit('dock-maximized', max); }
    }
    if (alive()) { hideTaskbar(true); reserve(); pollTimer = setTimeout(poll, 1000); }
  }

  // Dock dikdörtgeni ekran pikselinde (yardımcının pencere konumları fiziksel piksel).
  function dockScreenRect() {
    if (!alive() || !rect) return null;
    const b = win.getBounds();
    const s = screen.getPrimaryDisplay().scaleFactor || 1;
    return { x: Math.round((b.x + rect.x) * s), y: Math.round((b.y + rect.y) * s), width: Math.round(rect.width * s), height: Math.round(rect.height * s) };
  }

  function onBusy(b) {
    const full = [2, 3, 4].includes(b?.quns);
    if (full !== fsSent) { fsSent = full; emit('dock-fullscreen', full); }
  }

  function tick() {
    timer = null;
    if (!alive() || !win.isVisible()) return;
    const p = screen.getCursorScreenPoint();
    const b = win.getBounds();
    const now = Date.now();
    const bottom = b.y + b.height;
    const inBand = !fsSent && p.y >= bottom - EDGE_BAND && p.x >= b.x && p.x <= b.x + b.width;
    if (!inBand) { edgeEnter = 0; edgeArmed = false; } else if (!edgeArmed) {
      if (!edgeEnter) edgeEnter = now; else if (now - edgeEnter >= EDGE_DWELL) edgeArmed = true;
    }
    if (edgeArmed || hovered || dragging) hoverUntil = now + 500;
    const hover = now < hoverUntil;
    if (hover !== edgeSent) { edgeSent = hover; emit('dock-edge-hover', hover); }
    const inRect = (r, pad) => r && p.x >= b.x + r.x - pad && p.x <= b.x + r.x + r.width + pad && p.y >= b.y + r.y - pad && p.y <= b.y + r.y + r.height + pad;
    const interactive = !fsSent && (menuOpen || dragging || inRect(rect, ignoring ? PAD : PAD + 10) || (menuRect && inRect(menuRect, 6)) || (inBand && hover));
    if (interactive === ignoring) { ignoring = !interactive; win.setIgnoreMouseEvents(ignoring, { forward: true }); }
    if (trayPeek) {
      // Fare alttaki 400 px'ten 1,5 sn uzak kalınca görev çubuğu yine gizlenir.
      const away = p.y < bottom - 400 && now - trayPeek > 1500;
      if (!away) trayAway = 0; else if (!trayAway) trayAway = now; else if (now - trayAway > 1500) { trayPeek = trayAway = 0; ctx.sampler?.command('traypeek', 0); }
    }
    const near = rect && p.y >= b.y + rect.y - 200;
    timer = setTimeout(tick, near || hover || menuOpen ? 33 : trayPeek ? 100 : 150);
  }

  // Gizleme her yoklamada yeniden istenir: yardımcı yeniden başlarsa (müzik aç/kapa) ya da Explorer çökerse görev
  // çubuğu geri gelmiş olur; yardımcı zaten gizliyse bir şey yapmaz.
  function hideTaskbar(hide) {
    if (ctx.dev && !process.env.MASA_DOCK_TASKBAR) return; // geliştirme/test kopyası görev çubuğuna dokunmaz
    if (!hide && !taskbarHidden) return;
    if (hide && trayPeek) return;
    if (ctx.sampler?.command('taskbar', hide ? 1 : 0)) taskbarHidden = hide;
  }

  // 3.91.1: Sabit dock'un şeridi Windows'a ayrılmış alan (appbar) olarak bildirilir; büyütülen pencereler (tarayıcı)
  // dock'un üstünde biter, alt kenardaki düğmeleri dock'un altında kalmaz. Akıllı/göz atma modunda ve tam ekranda kalkar.
  const nativeHwnd = () => { const b = win.getNativeWindowHandle(); return String(b.length >= 8 ? b.readBigUInt64LE(0) : b.readUInt32LE(0)); };
  function reserve(off = false) {
    if (ctx.dev && !process.env.MASA_DOCK_TASKBAR) return;
    let args = ['0'];
    if (!off && alive() && restTop != null && !fsSent && setting('nectar-dock-mode') === 'fixed') {
      const d = screen.getPrimaryDisplay();
      const s = d.scaleFactor || 1;
      const b = win.getBounds();
      const bottom = Math.round((d.bounds.y + d.bounds.height) * s);
      const top = Math.max(bottom - Math.round(160 * s), Math.round((b.y + restTop - 6) * s));
      if (top < bottom) args = [nativeHwnd(), Math.round(d.bounds.x * s), top, Math.round((d.bounds.x + d.bounds.width) * s), bottom];
    }
    const key = args.join(',');
    // Aynı şerit her saniye yine gönderilir (Explorer yeniden başlarsa yardımcı yeniden kaydeder); kaldırma bir kez.
    if (key === '0' && barSent === '0') return;
    if (ctx.sampler?.command('appbar', ...args)) barSent = key;
  }

  function bounds() {
    const d = screen.getPrimaryDisplay().bounds;
    return { x: d.x, y: d.y + d.height - WIN_H, width: d.width, height: WIN_H };
  }

  function create() {
    if (alive() || !on() || ctx.flags.quitting) return;
    win = new BrowserWindow({
      ...bounds(), frame: false, transparent: true, resizable: false, movable: false, maximizable: false, minimizable: false,
      fullscreenable: false, focusable: false, skipTaskbar: true, show: false, hasShadow: false, alwaysOnTop: true, title: 'Masa dock',
      webPreferences: { preload: ctx.file('preload-notch.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setMenu(null);
    win.setIgnoreMouseEvents(true, { forward: true });
    ignoring = true;
    ctx.win.dock = win;
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    ctx.guard?.watch(win, 'dock');
    win.once('ready-to-show', () => { win.showInactive(); tick(); poll(); hideTaskbar(true); });
    win.on('closed', () => {
      if (ctx.win.dock === win) ctx.win.dock = null;
      win = null;
      clearTimeout(timer); clearTimeout(pollTimer); timer = pollTimer = null;
      reserve(true);
      hideTaskbar(false);
    });
    win.loadFile(ctx.file('ui', 'nectar', 'dock.html'), { query: { label: 'dock' } });
  }
  function close() { reserve(true); if (alive()) win.destroy(); win = null; hideTaskbar(false); }
  function sync() { if (on()) create(); else close(); }
  function onDisplayChange() { if (alive()) win.setBounds(bounds()); }

  const COMMANDS = {
    get_dock_mode_for_window: () => setting('nectar-dock-mode'),
    // Başlat düğmesinde Masa'nın seçili logosu (kullanıcı Nectar'dan başka simge seçmediyse).
    load_settings: () => {
      const s = ctx.notch.invoke('load_settings');
      if (!s['nectar-start-icon']) { try { s['nectar-start-icon'] = `custom:${nativeImage.createFromPath(ctx.iconPath()).resize({ width: 64 }).toDataURL()}`; } catch {} }
      return s;
    },
    set_dock_mode_for_window: ({ mode }) => setMode(mode),
    change_dock_mode: ({ mode }) => setMode(mode),
    toggle_dock: ({ enable }) => { ctx.settings.set('dock', enable === undefined ? !on() : !!enable); return null; },
    init_dock: () => { if (!on()) ctx.settings.set('dock', true); return null; }, sync_appbar: () => null, set_live_thumbnails: () => [], clear_live_thumbnails: () => null,
    set_live_thumbnails_opacity: () => null, bring_window_forward: () => null, get_custom_icons: () => ({}),
    set_custom_icon: () => null, remove_custom_icon: () => null, clear_icon_cache: () => { icons.clear(); return null; },
    get_attention_windows: () => [], get_app_media_sessions: () => [],
    update_dock_rect: ({ rect: r, expanded }) => {
      if (!r || !Number.isFinite(r.x)) return null;
      rect = { x: r.x, y: r.y, width: r.width, height: r.height };
      if (expanded && !hovered && !dragging && !menuOpen) restTop = r.y;
      return null;
    },
    set_dock_hovered: ({ hovered: h }) => { hovered = !!h; return null; },
    set_dock_dragging: ({ dragging: d }) => { dragging = !!d; return null; },
    set_menu_open: ({ open, rect: r }) => { menuOpen = !!open; menuRect = r && Number.isFinite(r.x) ? r : null; return null; },
    load_pinned_apps: () => pins().map((a) => ({ ...a })),
    save_pinned_apps: ({ apps }) => { if (Array.isArray(apps)) { ctx.data.dockPins = apps.slice(0, 40).map(cleanApp).filter((a) => a.path); ctx.persist(); } return null; },
    get_active_windows: () => running,
    get_app_icon: ({ path: p }) => (typeof p === 'string' && (knownPath(p) || /\.exe$/i.test(p)) ? icon(p) : null),
    get_installed_apps: () => { startCache = startMenuApps(); return startCache; },
    pick_program: async () => {
      const r = await dialog.showOpenDialog({ title: 'Dock\'a program ekle', properties: ['openFile'], filters: [{ name: 'Program', extensions: ['exe', 'lnk'] }] });
      if (r.canceled || !r.filePaths[0]) return null;
      let p = r.filePaths[0], name = path.basename(p).replace(/\.(exe|lnk)$/i, '');
      if (/\.lnk$/i.test(p)) { try { p = shell.readShortcutLink(p).target || p; } catch {} }
      picked.add(p.toLowerCase());
      return [p, name];
    },
    open_app: ({ appName, args }) => {
      const n = String(appName || '');
      if (n === 'start' || n === 'search' || n === 'taskview') { ctx.sampler?.command('keys', n); return null; }
      if (n === 'taskmgr') { spawn('taskmgr.exe', [], { detached: true, stdio: 'ignore' }).unref(); return null; }
      launch(n, args);
      return null;
    },
    launch_new_instance: ({ appPath, args }) => { launch(String(appPath || ''), args); return null; },
    focus_window: ({ hwnd }) => {
      if (!knownHwnd(hwnd)) return null;
      const w = windows.find((x) => x.h === Number(hwnd));
      const minimize = !!(w?.fg && !w.min);
      ctx.sampler?.command(minimize ? 'minimize' : 'focus', Number(hwnd)); // öndeyken tıklayınca küçülür
      // Liste saniyede bir yenilenir; hızlı ikinci tıklama eski "önde" bilgisiyle yine küçültmesin.
      if (w) { for (const x of windows) x.fg = false; w.min = minimize; w.fg = !minimize; }
      return null;
    },
    focus_app_windows: ({ hwnds }) => {
      const list = (Array.isArray(hwnds) ? hwnds : []).map(Number).filter(knownHwnd);
      const fgOne = list.some((h) => windows.find((w) => w.h === h)?.fg);
      for (const h of fgOne ? list : list.slice().reverse()) ctx.sampler?.command(fgOne ? 'minimize' : 'focus', h);
      return null;
    },
    close_window: ({ hwnd }) => { if (knownHwnd(hwnd)) ctx.sampler?.command('close', Number(hwnd)); return null; },
    end_task: ({ hwnd, allHwnds }) => {
      const pid = windows.find((w) => w.h === Number(hwnd))?.pid;
      if (pid && pid !== process.pid) { try { process.kill(pid); } catch {} }
      for (const h of (Array.isArray(allHwnds) ? allHwnds : [])) if (knownHwnd(h)) ctx.sampler?.command('close', Number(h));
      return null;
    },
    show_desktop: () => { ctx.sampler?.command('keys', 'desktop'); return null; },
    // 3.91: dock'un durum köşesi (Wi-Fi/ses/pil → Windows hızlı ayarlar, saat → bildirim + takvim)
    open_quick_settings: () => { ctx.sampler?.command('keys', 'quick'); return null; },
    open_notification_center: () => { ctx.sampler?.command('keys', 'notify'); return null; },
    open_dock_extra: ({ target }) => {
      const t = String(target || '');
      if (t === 'recycle') shell.openExternal('shell:RecycleBinFolder');
      else if (/^[A-Za-z]$/.test(t)) shell.openPath(`${t.toUpperCase()}:\\`);
      return null;
    },
    open_tray_from_button: () => {
      if (!taskbarHidden) { ctx.sampler?.command('keys', 'tray'); return null; }
      ctx.sampler?.command('traypeek', 1);
      trayPeek = Date.now();
      return null;
    },
    capture_window_thumbnail: async ({ hwnd, maxWidth, maxHeight }) => {
      if (!knownHwnd(hwnd)) return null;
      const w = Math.max(80, Math.min(800, Number(maxWidth) || 320)), h = Math.max(60, Math.min(600, Number(maxHeight) || 200));
      try {
        const src = (await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: w, height: h } })).find((s) => s.id.startsWith(`window:${Number(hwnd)}:`));
        return src && !src.thumbnail.isEmpty() ? [src.thumbnail.toDataURL(), Date.now()] : null;
      } catch { return null; }
    },
    quit_nectar: () => { app.quit(); return null; },
  };

  function invoke(cmd, args) {
    const a = args && typeof args === 'object' ? args : {};
    if (Object.prototype.hasOwnProperty.call(COMMANDS, cmd)) return COMMANDS[cmd](a);
    if (['init_dock', 'toggle_dock', 'change_dock_mode'].includes(cmd)) return null;
    return ctx.notch.invoke(cmd, a); // ayarlar, takvim, ses… çentikle ortak
  }

  return { create, close, sync, invoke, emit, onBusy, onDisplayChange, alive: () => alive(), restoreTaskbar: () => hideTaskbar(false), DEFAULTS, available: DOCK_AVAILABLE, hostname: os.hostname };
}

module.exports = { createDock, groupWindows, windowsPins, packagedAumid };
