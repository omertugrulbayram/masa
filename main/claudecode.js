// Claude Code canlı kartı: Claude Code'un oturum kayıtlarını (~/.claude/projects/<proje>/<oturum>.jsonl, ya da
// CLAUDE_CONFIG_DIR) izler; o an ne yaptığını (çalışıyor, hangi araç, onayını/cevabını bekliyor, bitti) Claude kartına
// ve gerekirse bildirime verir. Kurulum gerekmez, Claude Code'a hiçbir şey yazılmaz, internete bir şey gitmez.
// Dosyalar yalnız eklenen kısımları okunur (her dosyanın son okunan yeri tutulur); açılışta son 2 saatte değişenlerin
// yalnız son 512 KB'ı okunur. Ayrıştırma store.ccApply / store.ccView'da.
// İsteğe bağlı "onay uyarısı": Claude Code'un Notification kancasına küçük bir komut eklenir (Ayarlar → Kartlar →
// Claude); Claude Code izin isteyince yardımcı exe olayı bir dosyaya yazar, kart "onayını bekliyor" der.
const fs = require('fs');
const os = require('os');
const path = require('path');
const store = require('../store');

const RECENT_MS = 2 * 3600000;
const TAIL_BYTES = 512 * 1024;
const HOOK_TAG = 'masa-yardimci';
// Bu uygulamalar öndeyken bildirim gösterilmez: Claude Code zaten gözünün önünde.
const TERMINALS = /^(WindowsTerminal|cmd|powershell|pwsh|Code|Cursor|Windsurf|claude|Claude|wezterm-gui|alacritty|mintty|conhost|idea64|webstorm64|pycharm64|Zed|Warp)$/i;

function createClaudeCode(ctx) {
  const root = () => process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
  const projectsDir = () => path.join(root(), 'projects');
  const eventsFile = () => ctx.userFile('claude-olay.jsonl');
  const files = new Map(); // dosya → { offset, rest, s: oturum }
  const timers = new Map();
  let watcher = null;
  let view = [];
  let viewKey = '[]';
  let eventsOffset = 0;
  const notified = new Map(); // oturum → son bildirilen durum anahtarı

  // Proje klasörü adı yerine oturumun kendi çalışma klasörü (cwd) kullanılır: "C--Users-x-masa" değil "masa".
  function sessionOf(file) {
    let f = files.get(file);
    if (!f) {
      const id = path.basename(file, '.jsonl');
      f = { offset: 0, rest: '', s: store.ccSession(id, path.basename(path.dirname(file)).split('-').filter(Boolean).pop() || 'Claude') };
      files.set(file, f);
    }
    return f;
  }

  function readNew(file, first = false) {
    let st;
    try { st = fs.statSync(file); } catch { files.delete(file); return; }
    const f = sessionOf(file);
    if (st.size < f.offset) { f.offset = 0; f.rest = ''; } // dosya baştan yazıldı
    if (first && st.size - f.offset > TAIL_BYTES) { f.offset = st.size - TAIL_BYTES; f.rest = ''; f.skipFirst = true; }
    if (st.size === f.offset) return;
    let text;
    try {
      const fd = fs.openSync(file, 'r');
      try {
        const buf = Buffer.alloc(st.size - f.offset);
        fs.readSync(fd, buf, 0, buf.length, f.offset);
        text = buf.toString('utf8');
      } finally { fs.closeSync(fd); }
    } catch { return; }
    f.offset = st.size;
    const lines = (f.rest + text).split('\n');
    f.rest = lines.pop();
    if (f.skipFirst) { lines.shift(); f.skipFirst = false; } // kesilen ilk satır
    for (const line of lines) {
      if (!line || line.length > 2e6) continue;
      let j;
      try { j = JSON.parse(line); } catch { continue; }
      if (j.cwd && typeof j.cwd === 'string') f.s.project = path.basename(j.cwd) || f.s.project;
      store.ccApply(f.s, j);
    }
  }

  // Onay uyarısı kancasının yazdığı olaylar: { session_id, message, hook_event_name }.
  function readEvents() {
    let st;
    try { st = fs.statSync(eventsFile()); } catch { return; }
    if (st.size < eventsOffset) eventsOffset = 0;
    if (st.size === eventsOffset) return;
    let text = '';
    try {
      const fd = fs.openSync(eventsFile(), 'r');
      try { const b = Buffer.alloc(st.size - eventsOffset); fs.readSync(fd, b, 0, b.length, eventsOffset); text = b.toString('utf8'); } finally { fs.closeSync(fd); }
    } catch { return; }
    eventsOffset = st.size;
    for (const line of text.split('\n')) {
      let j;
      try { j = JSON.parse(line); } catch { continue; }
      if (!/permission|izin/i.test(String(j.message || ''))) continue;
      for (const f of files.values()) if (f.s.id === j.session_id) f.s.waitAt = Date.now();
    }
    // Dosya büyümesin: 256 KB'ı geçince boşaltılır.
    if (st.size > 256 * 1024) { try { fs.writeFileSync(eventsFile(), ''); eventsOffset = 0; } catch { /* sonra */ } }
  }

  function refresh() {
    readEvents();
    const now = Date.now();
    const next = store.ccView([...files.values()].map((f) => f.s), now);
    const key = JSON.stringify(next);
    if (key !== viewKey) {
      view = next;
      viewKey = key;
      notify(next);
      ctx.notch?.onAgents(next);
      ctx.pushState();
    }
    // Uzun süredir yazılmayan dosyalar unutulur (bellek).
    for (const [file, f] of files) if (now - Math.max(f.s.lastAt, f.s.doneAt) > RECENT_MS && f.s.state !== 'calisiyor') files.delete(file);
  }

  // Bildirim: Claude cevabını ya da onayını beklemeye geçince, ya da 1 dakikadan uzun süren bir iş bitince.
  // Öndeki uygulama bir terminal/editörse gösterilmez.
  function notify(list) {
    if (ctx.data.settings.ccNotify === false) return;
    const fg = ctx.sampler.fgExe?.() || '';
    for (const v of list) {
      const key = `${v.state}|${v.since}`;
      if (notified.get(v.id) === key) continue;
      notified.set(v.id, key);
      if (TERMINALS.test(fg)) continue;
      if (v.state === 'onay' || v.state === 'soru') ctx.notify(`Claude seni bekliyor · ${v.project}`, v.text);
      else if (v.state === 'bitti' && v.took >= 60000 && Date.now() - v.since < 60000) ctx.notify(`Claude bitirdi · ${v.project}`, `${Math.round(v.took / 60000)} dk sürdü, ${v.tools} araç kullandı.`);
    }
    if (notified.size > 50) notified.clear();
  }

  function schedule(file) {
    clearTimeout(timers.get(file));
    timers.set(file, setTimeout(() => { timers.delete(file); readNew(file); refresh(); }, 250));
  }

  function scan(first = false) {
    const dir = projectsDir();
    let projects = [];
    try { projects = fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()); } catch { return false; }
    const now = Date.now();
    for (const p of projects) {
      let names = [];
      try { names = fs.readdirSync(path.join(dir, p.name)).filter((n) => n.endsWith('.jsonl')); } catch { continue; }
      for (const n of names) {
        const file = path.join(dir, p.name, n);
        try {
          const m = fs.statSync(file).mtimeMs;
          if (now - m > RECENT_MS && !files.has(file)) continue;
          readNew(file, first && !files.has(file));
        } catch { /* silindi */ }
      }
    }
    return true;
  }

  function watch() {
    if (watcher) return;
    try {
      watcher = fs.watch(projectsDir(), { recursive: true }, (_ev, name) => {
        if (!name || !String(name).endsWith('.jsonl')) return;
        // Yalnız oturum dosyaları (<proje>/<oturum>.jsonl); alt ajanların klasörlerindekiler sayılmaz.
        if (String(name).split(/[\\/]/).length !== 2) return;
        schedule(path.join(projectsDir(), String(name)));
      });
      watcher.on('error', () => { try { watcher.close(); } catch { /* kapalı */ } watcher = null; });
    } catch { watcher = null; }
  }

  let hookCache = { on: false, installed: false };
  function start() {
    hookCache = { on: hookOn(), installed: fs.existsSync(projectsDir()) };
    if (scan(true)) refresh();
    watch();
    // Yedek: izleme kurulamadıysa (Claude Code sonradan kuruldu) ya da kaçırılan olay için seyrek tarama; süre
    // sayaçları ve "bitti" kartının 15 dk sonra kalkması için de.
    setInterval(() => { if (!watcher) watch(); scan(); refresh(); }, 30000);
    try { fs.watchFile(eventsFile(), { interval: 2000 }, () => refresh()); } catch { /* yok */ }
  }

  // ── Onay uyarısı kancası (Claude Code ayarları, ~/.claude/settings.json → hooks.Notification) ──
  const settingsFile = () => path.join(root(), 'settings.json');
  function hookCommand() {
    const exe = ctx.helper('masa-yardimci.exe').replace(/\\/g, '/');
    return `"${exe}" -AppendStdin "${eventsFile().replace(/\\/g, '/')}"`;
  }
  function readSettings() {
    try { return JSON.parse(fs.readFileSync(settingsFile(), 'utf8').replace(/^\uFEFF/, '')); } catch (e) {
      if (e.code === 'ENOENT') return {};
      throw new Error('Claude Code ayar dosyası okunamadı (settings.json bozuk olabilir); dokunulmadı.');
    }
  }
  const isOurs = (h) => typeof h?.command === 'string' && h.command.includes(HOOK_TAG) && h.command.includes('-AppendStdin');
  function hookOn() {
    try {
      const s = readSettings();
      return (s.hooks?.Notification || []).some((g) => (g.hooks || []).some(isOurs));
    } catch { return false; }
  }
  function setHook(on) {
    if (process.platform !== 'win32') throw new Error('Yalnız Windows\'ta.');
    const s = readSettings();
    s.hooks = s.hooks && typeof s.hooks === 'object' ? s.hooks : {};
    const groups = (Array.isArray(s.hooks.Notification) ? s.hooks.Notification : [])
      .map((g) => ({ ...g, hooks: (g.hooks || []).filter((h) => !isOurs(h)) }))
      .filter((g) => g.hooks.length);
    if (on) groups.push({ matcher: '', hooks: [{ type: 'command', command: hookCommand(), timeout: 10 }] });
    if (groups.length) s.hooks.Notification = groups; else delete s.hooks.Notification;
    if (!Object.keys(s.hooks).length) delete s.hooks;
    fs.mkdirSync(root(), { recursive: true });
    const tmp = `${settingsFile()}.masa-tmp`;
    fs.writeFileSync(tmp, `${JSON.stringify(s, null, 2)}\n`);
    fs.renameSync(tmp, settingsFile());
    hookCache = { on, installed: true };
    ctx.log(`Claude Code onay uyarısı kancası ${on ? 'eklendi' : 'kaldırıldı'}`);
  }

  return {
    start,
    view: () => view,
    hook: () => hookCache,
    setHook,
  };
}

module.exports = { createClaudeCode };
