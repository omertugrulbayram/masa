// Çentik (Nectar): ekranın üst ortasında yaylı animasyonlu ada. Arayüz kua8/Nectar'dan (GPL-3.0, nectar/src),
// ui/nectar/'a derlenir (tools/nectar/build.js). Nectar Tauri + Rust ile yazılmış; Rust tarafının işini burada
// Masa yapar: komutlar (invoke) Masa'nın modüllerine bağlanır (müzik, ses, sistem, Claude Code, ayarlar), olaylar
// pencereye gönderilir. Masa'da karşılığı olmayan komut sessizce varsayılan döner (NOOP/DEFAULTS).
//
// Pencere ekranın üst kenarı boyunca saydamdır; tıklamalar yalnız adanın üstündeyken alınır, geri kalanı alttaki
// pencerelere geçer (Nectar'ın services.rs hit_test döngüsünün karşılığı: imleç 30 Hz izlenir).
const { BrowserWindow, screen, shell, powerMonitor } = require('electron');
const os = require('os');

const WIN_H = 420;
const EDGE_BAND = 8; // ekranın üst kenarı (px): imleç burada durunca ada açılır
const EDGE_DWELL = 200; // Nectar TOP_EDGE_DWELL_MS
const PAD_X = 20, PAD_Y = 5, EDGE_PAD = 60;

// Nectar ayarlarının Masa'daki varsayılanları (Nectar'ın settings.json'u yerine veri.json → nectar).
const DEFAULTS = {
  'nectar-notch-mode': 'smart', // tam ekranda (oyun, video, sunum) gizlenir; üst kenara gelince açılır
  'nectar-dock-enabled': 'false',
  'nectar-tour-seen': '1',
  'nectar-language': 'tr',
  'nectar-time-format-24h': 'true',
};

// Masa'da karşılığı olmayan (ya da dock/ayar penceresine ait) komutların dönüşü.
const NOOP = {
  get_autostart: false, get_battery_saver_state: false, get_bluetooth_state: false, get_brightness: 100,
  get_lan_status: { connected: false }, get_update_state: { available: false }, get_dock_mode_for_window: 'hidden',
  get_wallpaper_backdrop: null, is_backdrop_covered: false, caldav_get_cache: [], todo_list: [], get_app_media_sessions: [],
  bluetooth_devices: [], wifi_scan: [], wifi_needs_sign_in: false, get_attention_windows: [], agent_sound_data: null,
  get_audio_devices: [], shelf_prune: [],
};

// Claude Code kartının listesi (store.ccView, önce seni bekleyenler) → Nectar'ın ajan durumu (AgentActivity).
const AGENT_STATE = { calisiyor: 'working', soru: 'needs_input', onay: 'needs_input', bitti: 'done' };
function agentActivity(view) {
  const top = (Array.isArray(view) ? view : []).find((v) => AGENT_STATE[v?.state]);
  return top ? { state: AGENT_STATE[top.state], name: 'Claude Code', project: top.project, detail: top.text } : null;
}

function createNotch(ctx) {
  let win = null;
  let rect = null; // adanın pencere içindeki dikdörtgeni (CSS px), Nectar update_notch_rect
  let hovered = false, hidden = false, ignoring = true;
  let edgeEnter = 0, edgeArmed = false, hoverUntil = 0, edgeSent = null;
  let timer = null;
  let lastAudio = null;
  let lastAgentKey = '';
  let display = null;
  let fullscreen = false; // öndeki uygulama tam ekran (Windows QUNS: 2 meşgul, 3 D3D tam ekran, 4 sunum)

  const on = () => ctx.data?.settings?.notch !== false;
  const store = () => {
    if (!ctx.data.nectar || typeof ctx.data.nectar !== 'object') ctx.data.nectar = {};
    return ctx.data.nectar;
  };
  const setting = (k) => (k in store() ? store()[k] : DEFAULTS[k]);
  const alive = () => win && !win.isDestroyed();
  const emit = (event, payload) => { if (alive()) win.webContents.send('nectar:event', event, payload); };

  // ── Müzik: Masa'nın medya satırları (helper Media.cs) Nectar'ın MediaInfo biçimine. ──
  function mediaInfo() {
    const m = ctx.media?.current();
    const art = ctx.media?.art?.() || '';
    if (!m) return { title: '', artist: '', is_playing: false, has_media: false, artwork: null, position_ms: 0, duration_ms: 0, seek_enabled: false, position_updated_at: Date.now(), source_id: '' };
    return {
      title: m.title || '', artist: m.artist || '', is_playing: m.status === 'Playing', has_media: true,
      artwork: art ? [art] : null, position_ms: Math.round((m.pos || 0) * 1000), duration_ms: Math.round((m.dur || 0) * 1000),
      seek_enabled: false, position_updated_at: m.at || Date.now(), source_id: m.app || '',
    };
  }
  function onMedia() {
    emit('media-update', mediaInfo());
  }
  // Ses seviyesi (tek sayı) → görselleştirici çubukları (Nectar frekans dizisi bekler).
  let lvAt = 0;
  function onLevel(lv) {
    const now = Date.now();
    if (!alive() || now - lvAt < 45) return;
    lvAt = now;
    const v = Math.max(0, Math.min(1, Number(lv) || 0));
    const bars = Array.from({ length: 6 }, (_, i) => Math.max(0.18, Math.min(1, v * (0.75 + 0.5 * Math.abs(Math.sin(now / 160 + i * 1.7))))));
    emit('audio-visualization', { frequencies: bars });
  }

  // ── Ses: Masa'nın ses komutları (Commands.cs) ──
  function onAudio(a) {
    lastAudio = a;
    if (a && typeof a.master === 'number') emit('volume-change', { volume: a.master, is_muted: !!a.mute });
  }
  const audioSessions = () => (lastAudio?.apps || []).map((x) => ({ pid: x.pid, name: x.name, process_path: x.path || null, volume: x.v ?? x.vol ?? 1, is_muted: !!(x.m ?? x.mute) }));

  // ── Claude Code: Masa'nın Claude Code izleyicisi (claudecode.js) → Nectar ajan durumu. ──
  function onAgents(view) {
    const next = agentActivity(view);
    const key = next ? `${next.state}|${next.project}|${next.detail}` : '';
    if (key === lastAgentKey) return;
    lastAgentKey = key;
    emit('agent-activity', next);
  }

  function onBusy(b) {
    const fs = [2, 3, 4].includes(b?.quns);
    if (fs === fullscreen) return;
    fullscreen = fs;
    emit('notch-fullscreen', fs);
  }

  function metrics() {
    const live = ctx.sampler?.live || {};
    return { cpu: Math.round(live.cpuTotal || 0), ram: Math.round((1 - os.freemem() / os.totalmem()) * 1000) / 10, disk_free_gb: 0, net_up: 0, net_down: 0 };
  }

  // ── Komutlar ──
  const COMMANDS = {
    nectar_version: () => '1.12.1',
    load_settings: () => {
      // Hava durumu Masa'nın şehriyle (Nectar IP'den konum aramasın).
      const c = ctx.data.settings.city;
      const city = c && Number.isFinite(c.lat) ? { 'nectar-weather-city': c.name, 'nectar-weather-lat': String(c.lat), 'nectar-weather-lon': String(c.lon) } : {};
      return { ...DEFAULTS, 'nectar-language': ctx.data.settings.lang === 'en' ? 'en' : 'tr', ...city, ...store() };
    },
    save_setting: ({ key, value }) => {
      if (typeof key !== 'string' || !/^[\w.-]{1,80}$/.test(key) || ['__proto__', 'constructor', 'prototype'].includes(key)) return null;
      if (value == null) delete store()[key]; else store()[key] = value;
      ctx.persist();
      emit('settings-changed', { key, value });
      return null;
    },
    reset_settings: () => { ctx.data.nectar = {}; ctx.persist(); return null; },
    get_notch_mode_for_window: () => setting('nectar-notch-mode'),
    set_notch_mode_for_window: ({ mode }) => COMMANDS.save_setting({ key: 'nectar-notch-mode', value: String(mode) }),
    change_notch_mode: ({ mode }) => COMMANDS.save_setting({ key: 'nectar-notch-mode', value: String(mode) }),
    update_notch_rect: ({ rect: r }) => { if (r && Number.isFinite(r.x)) { if (process.env.MASA_NOTCH_DEBUG) ctx.log(`çentik rect ${JSON.stringify(r)} pencere ${JSON.stringify(alive() ? win.getBounds() : null)}`); rect = { x: r.x, y: r.y, width: r.width, height: r.height }; } return null; },
    set_notch_hovered: ({ hovered: h }) => { hovered = !!h; return null; },
    set_notch_hidden: ({ hidden: h }) => { hidden = !!h; return null; },
    pointer_over_notch: () => overNotch(screen.getCursorScreenPoint(), 0),
    set_window_height: ({ height }) => {
      if (alive() && display) { const h = Math.max(120, Math.min(1000, Math.round(Number(height) || WIN_H))); win.setBounds({ ...win.getBounds(), height: h }); }
      return null;
    },
    set_window_keyboard_focus: ({ enabled }) => { if (alive()) { win.setFocusable(!!enabled); if (enabled) win.focus(); } return null; },
    get_media_info: () => mediaInfo(),
    media_play_pause: () => { ctx.media?.command('toggle'); return null; },
    media_next: () => { ctx.media?.command('next'); return null; },
    media_previous: () => { ctx.media?.command('prev'); return null; },
    get_volume_state: () => {
      ctx.sampler?.command('audio');
      return { volume: lastAudio?.master ?? 0.5, is_muted: !!lastAudio?.mute };
    },
    set_volume: ({ volume }) => { ctx.mixer?.set({ kind: 'master', v: Number(volume) }); return null; },
    get_audio_sessions: () => audioSessions(),
    set_app_volume: ({ pid, volume }) => { ctx.mixer?.set({ kind: 'app', pid: Number(pid), v: Number(volume) }); return null; },
    set_app_mute: ({ pid, muted }) => { ctx.mixer?.set({ kind: 'app', pid: Number(pid), m: !!muted }); return null; },
    get_system_metrics: () => metrics(),
    get_ping_ms: () => null,
    has_battery: () => { try { return powerMonitor.isOnBatteryPower() || false; } catch { return false; } },
    get_wifi_status: () => ({ enabled: true, connected: true }),
    get_system_accent_color: () => '#8b7cf6',
    open_settings_window: () => { ctx.windows.openControl('general#notchBox'); return null; },
    open_sound_settings: () => { shell.openExternal('ms-settings:sound'); return null; },
    open_wifi_settings: () => { shell.openExternal('ms-settings:network-wifi'); return null; },
    open_bluetooth_settings: () => { shell.openExternal('ms-settings:bluetooth'); return null; },
    open_ethernet_settings: () => { shell.openExternal('ms-settings:network-ethernet'); return null; },
    open_battery_saver_settings: () => { shell.openExternal('ms-settings:batterysaver'); return null; },
    open_notification_center: () => { shell.openExternal('ms-actioncenter:'); return null; },
    restart_nectar: () => { rebuild(); return null; },
  };

  function invoke(cmd, args) {
    const a = args && typeof args === 'object' ? args : {};
    if (Object.prototype.hasOwnProperty.call(COMMANDS, cmd)) return COMMANDS[cmd](a);
    if (Object.prototype.hasOwnProperty.call(NOOP, cmd)) return NOOP[cmd];
    ctx.logOnce?.(`çentik: Masa'da karşılığı olmayan komut: ${cmd}`);
    return null;
  }

  // ── Tıklama geçirgenliği ve kenar ile açma ──
  function overNotch(p, hyst) {
    if (!alive() || !rect) return false;
    const b = win.getBounds();
    const x0 = b.x + rect.x - PAD_X - hyst, x1 = b.x + rect.x + rect.width + PAD_X + hyst;
    return p.x >= x0 && p.x <= x1 && p.y >= b.y && p.y <= b.y + rect.height + PAD_Y + hyst;
  }
  function tick() {
    timer = null;
    if (!alive() || !win.isVisible()) return;
    const p = screen.getCursorScreenPoint();
    const b = win.getBounds();
    const now = Date.now();
    const inBand = !fullscreen && p.y <= b.y + EDGE_BAND && p.x >= b.x && p.x <= b.x + b.width;
    const fixed = setting('nectar-notch-mode') === 'fixed';
    if (!inBand || fixed) { edgeEnter = 0; edgeArmed = false; } else if (!edgeArmed) {
      if (!edgeEnter) edgeEnter = now; else if (now - edgeEnter >= EDGE_DWELL) edgeArmed = true;
    }
    if (edgeArmed || (hovered && !fullscreen)) hoverUntil = now + 500;
    const hover = now < hoverUntil;
    if (hover !== edgeSent) { edgeSent = hover; emit('notch-edge-hover', hover); }
    let interactive = !fullscreen && (!hidden || hover) && overNotch(p, ignoring ? 0 : 10);
    if (!interactive && rect && inBand && (!hidden || hover)) {
      const x0 = b.x + rect.x - PAD_X - EDGE_PAD, x1 = b.x + rect.x + rect.width + PAD_X + EDGE_PAD;
      interactive = p.x >= x0 && p.x <= x1;
    }
    if (interactive === ignoring) {
      ignoring = !interactive;
      win.setIgnoreMouseEvents(ignoring, { forward: true });
    }
    const near = rect && p.y <= b.y + rect.height + 140;
    timer = setTimeout(tick, near || hover ? 33 : 120);
  }

  function bounds() {
    display = screen.getPrimaryDisplay();
    const { x, y, width } = display.bounds;
    return { x, y, width, height: WIN_H };
  }

  function create() {
    if (alive() || !on() || ctx.flags.quitting) return;
    win = new BrowserWindow({
      ...bounds(), frame: false, transparent: true, resizable: false, movable: false, maximizable: false, minimizable: false,
      fullscreenable: false, focusable: false, skipTaskbar: true, show: false, hasShadow: false, alwaysOnTop: true, title: 'Masa çentik',
      webPreferences: { preload: ctx.file('preload-notch.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setMenu(null);
    win.setIgnoreMouseEvents(true, { forward: true });
    ignoring = true;
    ctx.win.notch = win;
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    ctx.guard?.watch(win, 'çentik');
    win.once('ready-to-show', () => { win.showInactive(); tick(); });
    // Nectar'ın açılış ekranı yok: sayfa yüklenince çentik hemen açılış animasyonuna başlar.
    win.webContents.on('did-finish-load', () => setTimeout(() => {
      emit('splash-done');
      if (fullscreen) emit('notch-fullscreen', true);
      // Sayfa (yeniden) açıldı: o an süren Claude Code oturumu hemen görünsün (yalnız değişince gönderiliyordu).
      lastAgentKey = null;
      onAgents(ctx.claudeCode?.view());
    }, 150));
    win.on('closed', () => { if (ctx.win.notch === win) ctx.win.notch = null; win = null; clearTimeout(timer); timer = null; });
    win.loadFile(ctx.file('ui', 'nectar', 'notch.html'));
  }
  function close() {
    clearTimeout(timer); timer = null;
    if (alive()) win.destroy();
    win = null;
  }
  function rebuild() { close(); create(); }
  function sync() { if (on()) create(); else close(); }
  function onDisplayChange() { if (alive()) win.setBounds(bounds()); }

  return { create, close, sync, rebuild, invoke, onMedia, onLevel, onAudio, onAgents, onBusy, onDisplayChange, emit, alive: () => alive() };
}

module.exports = { createNotch, agentActivity, DEFAULTS };
