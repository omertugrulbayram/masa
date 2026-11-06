const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, powerMonitor, screen, nativeImage, net, globalShortcut, dialog, shell } = require('electron');
const { spawn, execFile } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const store = require('./store');

const IDLE_LIMIT = 300;
const CONTROL = { width: 340, height: 600 };

// Duvar kağıdı görünmeyen pencerede çizilir, ekran kartı gerekmez.
app.disableHardwareAcceleration();
app.setAppUserModelId('com.omerbayram.masa');
// Kaynaktan çalışınca (npm start) ayrı veri klasörü kullanılır; duvar kağıdına, kilit ekranına ve
// Windows başlangıcına dokunulmaz. Böylece kurulu Masa açıkken yanında denenebilir.
const DEV = !app.isPackaged;
const PROD_DATA = app.getPath('userData');
if (DEV) app.setPath('userData', `${PROD_DATA}-dev`);
if (!app.requestSingleInstanceLock()) app.quit();

let wall, panels, control, tray, data, dataFile, helper;
let helperFails = 0;
let wallNo = 0;
let panelRects = [];
let panelCatch = false;
let weather = null;
let sys = { ram: 0, disk: 0, uptime: 0 };
// Odak zamanlayıcısı: çalışırken bitiş anı, duraklatılmışken kalan süre tutulur.
let focus = { phase: 'idle', running: false, endsAt: 0, left: 0, total: 0 };
let claude = null;
let netInfo = { online: true, ms: null, since: Date.now() };
let netFails = 0;
let netGrace = 0;
let rates = null;
// Çalan müzik: yardımcı betikten gelir; kapak ayrı kanalda, yalnızca değişince gönderilir.
let media = null;
let mediaArt = '';
let artId = 0;
let mediaHelper = null;
let mediaFails = 0;
const icons = new Map();
let quitting = false;
let locked = false;
let lastCount = Date.now();
// Kilit saati: tam ekran pencere ve yardımcıdan gelen "biri ekranı açık tutuyor mu / tam ekran uygulama var mı" bilgisi.
let clockWin = null;
let clockShownAt = 0;
let clockPreview = false;
let clockLocking = false;
let busy = { exec: 0, quns: 0 };
let lockImgNo = 0;
let lockImgAt = 0;
const live = { top: [], cpuTotal: 0, temp: null, gpuTemp: null, status: 'starting' };
const heat = store.heatWatcher();
const restCheck = store.breakWatcher();

const logFile = () => path.join(app.getPath('userData'), 'yardimci.log');
const log = (t) => { try { fs.appendFileSync(logFile(), `${new Date().toISOString()} ${t}\n`); } catch {} };
const iconPath = () => path.join(__dirname, 'assets', 'icon.png');
const wantsScene = () => data.settings.mode === 'scene';
const userFile = (name) => path.join(app.getPath('userData'), name);

function persist() {
  try { store.save(dataFile, data); } catch (e) { log(`kayıt hatası: ${e.message}`); }
}

// Ders kartı + hafta bitti: kutlama (party) haftada bir kez, kullanıcı bilgisayarın başındayken.
function classesState() {
  const c = store.classNow(data.schedule, new Date(), data.scheduleTerm);
  if (c.weekEnd) {
    const seen = !!data.notified?.[`week:${c.weekEnd.key}`];
    c.weekEnd.party = !seen && !locked && !clockWin && powerMonitor.getSystemIdleTime() < 120;
  }
  return c;
}

// Notlar: programdaki her ders (kısa ada göre tekil) için girilen vize/final ve hesap.
function courseNames() {
  return [...new Set((data.schedule || []).map((c) => c.short || c.name))].sort((a, b) => a.localeCompare(b, 'tr'));
}
function gradesState() {
  const names = courseNames();
  const g = data.grades || {};
  return {
    courses: names.map((n) => ({ name: n, ...(g[n] || {}), view: store.gradeView(g[n]) })),
    average: store.termAverage(g, names),
  };
}

function pushState() {
  const state = {
    today: store.today(data),
    week: store.week(data),
    days: store.lastDays(data),
    dates: store.datesView(data),
    todos: data.todos,
    note: data.note,
    schedule: data.schedule || [],
    classes: classesState(),
    academic: store.academicView(),
    scheduleTerm: data.scheduleTerm,
    grades: gradesState(),
    shortcuts: data.shortcuts.map((s) => ({ id: s.id, name: s.name, kind: s.kind, icon: icons.get(s.id) || '' })),
    net: netInfo,
    media: media ? { ...media, artId } : null,
    rates,
    focus: { ...focus, today: store.focusToday(data), week: store.focusWeek(data) },
    cat: data.cat,
    weather,
    sys,
    claude,
    claudeLinked: !!data.settings.claudeLinked,
    live,
    settings: data.settings,
  };
  for (const w of [wall, panels, control, clockWin]) if (w && !w.isDestroyed()) w.webContents.send('state', state);
}

function notify(title, body) {
  if (Notification.isSupported()) new Notification({ title, body, icon: iconPath() }).show();
}

function onSample(s) {
  if ('wallpaper' in s) {
    // Masa'nın kendi resmi değilse kullanıcının duvar kağıdıdır, kapanışta geri konur.
    if (!/masa-duvar/i.test(s.wallpaper)) {
      data.originalWallpaper = s.wallpaper;
      writeRestore();
      persist();
    }
    return;
  }
  const now = Date.now();
  const secs = Math.min((now - lastCount) / 1000, 10);
  lastCount = now;
  live.status = 'ok';
  helperFails = 0;
  if (s.busy) busy = s.busy;
  if (s.fg && s.fg.exe !== 'Masa' && !locked && powerMonitor.getSystemIdleTime() < IDLE_LIMIT) {
    store.addUsage(data, s.fg.name, secs);
  }
  if (s.top) { live.top = s.top; live.cpuTotal = s.cpuTotal; }
  if ('temp' in s) { live.temp = s.temp; checkHeat(); }
  pushState();
}

function checkHeat() {
  const readings = [live.temp?.value, live.gpuTemp].filter((v) => v != null);
  const max = readings.length ? Math.max(...readings) : null;
  if (heat(max, data.settings.tempLimit, Date.now())) {
    notify('Bilgisayar çok ısındı', `Sıcaklık ${Math.round(max)}°C. Ağır uygulamaları kapatıp soğumasını bekle.`);
  }
}

function writeRestore() {
  try { fs.writeFileSync(userFile('geri.txt'), data.originalWallpaper || ''); } catch (e) { log(`geri yazılamadı: ${e.message}`); }
}

function applyWallpaper(file) {
  fs.writeFileSync(userFile('hedef.txt'), file);
}

function startHelper() {
  stopHelper();
  if (process.platform !== 'win32') {
    helper = require('./mock')(onSample);
    return;
  }
  const hwnd = panels.getNativeWindowHandle().readBigUInt64LE(0).toString();
  const script = path.join(__dirname, 'helper', 'sampler.ps1');
  const child = spawn('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', script,
    '-ParentPid', String(process.pid), '-Target', DEV ? '' : userFile('hedef.txt'), '-Restore', DEV ? '' : userFile('geri.txt'),
    '-Hwnd', hwnd,
  ], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  helper = child;
  readline.createInterface({ input: child.stdout }).on('line', (line) => {
    try { onSample(JSON.parse(line)); } catch { log(`okunamayan satır: ${line.slice(0, 200)}`); }
  });
  child.stderr.on('data', (d) => log(String(d).trim()));
  child.on('error', (e) => log(`başlatılamadı: ${e.message}`));
  child.on('exit', (code) => {
    if (helper !== child || quitting) return;
    log(`yardımcı kapandı: ${code}`);
    helperFails++;
    if (helperFails >= 3) {
      live.status = 'failed';
      pushState();
      notify('Masa ölçüm yapamıyor', 'Arka plan yardımcısı başlamadı. Antivirüs engellemiş olabilir.');
    }
    setTimeout(() => { if (helper === child) startHelper(); }, Math.min(5000 * helperFails, 60000));
  });
}

function sendArt() {
  if (panels && !panels.isDestroyed()) panels.webContents.send('media:art', { id: artId, data: mediaArt });
}

function startMedia() {
  stopMedia();
  if (process.platform !== 'win32' || !data.settings.music) return;
  const child = spawn('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden',
    '-File', path.join(__dirname, 'helper', 'media.ps1'),
    '-ParentPid', String(process.pid), '-Command', userFile('medya-komut.txt'),
  ], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  mediaHelper = child;
  readline.createInterface({ input: child.stdout }).on('line', (line) => {
    if (!line.trim()) return;
    try {
      const j = JSON.parse(line);
      // Ses seviyesi saniyede 20 kez gelir: state'e girmez, doğrudan panele gider.
      if ('lv' in j) {
        if (panels && !panels.isDestroyed()) panels.webContents.send('media:level', j.lv);
        return;
      }
      mediaFails = 0;
      media = j.media || null;
      // Şarkı değişirken oturum bir anlığına kaybolabilir: kapak silinmez, yenisi gelince değişir.
      if ('art' in j) {
        mediaArt = j.art || '';
        artId++;
        sendArt();
      }
      pushState();
      checkLyrics();
    } catch { log(`müzik satırı okunamadı: ${line.slice(0, 120)}`); }
  });
  child.stderr.on('data', (d) => log(`müzik: ${String(d).trim()}`));
  child.on('error', (e) => log(`müzik yardımcısı başlatılamadı: ${e.message}`));
  child.on('exit', (code) => {
    if (mediaHelper !== child || quitting) return;
    mediaHelper = null;
    log(`müzik yardımcısı kapandı: ${code}`);
    mediaFails++;
    if (mediaFails <= 5) setTimeout(() => { if (!mediaHelper && data.settings.music) startMedia(); }, 5000 * mediaFails);
  });
}

function stopMedia() {
  const old = mediaHelper;
  mediaHelper = null;
  if (old) try { old.kill(); } catch {}
  media = null;
  mediaArt = '';
}

function mediaCommand(what) {
  if (!mediaHelper || !['toggle', 'next', 'prev'].includes(what)) return;
  try { fs.writeFileSync(userFile('medya-komut.txt'), what); } catch (e) { log(`müzik komutu yazılamadı: ${e.message}`); }
}

// Senkron şarkı sözleri: LRCLIB (anahtarsız, ücretsiz). Şarkı başına bir kez aranır; sonuç (bulunamadıysa
// o da) diskte saklanır, aynı şarkı tekrar çalınca internete çıkılmaz. Panele { key, lines } gider.
const LYRICS_MAX = 150;
const LYRICS_MISS_MS = 24 * 3600000;
let lyricsDisk = null;
let lyricsKey = '';
let lyricsMsg = null;
let lyricsWait = null;
const songKey = (m) => `${m.title}|${m.artist || ''}`;
const lyricsFile = () => userFile('sozler.json');

function lyricsStore() {
  if (lyricsDisk) return lyricsDisk;
  try { lyricsDisk = JSON.parse(fs.readFileSync(lyricsFile(), 'utf8')); } catch { lyricsDisk = {}; }
  return lyricsDisk;
}

function lyricsRemember(key, lines) {
  const db = lyricsStore();
  db[key] = { lines, at: Date.now() };
  const keys = Object.keys(db);
  if (keys.length > LYRICS_MAX) keys.sort((a, b) => db[a].at - db[b].at).slice(0, keys.length - LYRICS_MAX).forEach((k) => delete db[k]);
  try {
    fs.writeFileSync(`${lyricsFile()}.tmp`, JSON.stringify(db));
    fs.renameSync(`${lyricsFile()}.tmp`, lyricsFile());
  } catch (e) { log(`sözler kaydedilemedi: ${e.message}`); }
}

async function lrclib(params) {
  const url = `https://lrclib.net/api/search?${new URLSearchParams(params)}`;
  const res = await net.fetch(url, { headers: { 'User-Agent': `Masa/${app.getVersion()}` }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function findLyrics(m) {
  const dur = m.dur > 0 ? m.dur : 0;
  const tries = store.songQuery(m);
  for (const q of tries) {
    const hit = store.pickLyrics(await lrclib(q.artist ? { track_name: q.track, artist_name: q.artist } : { track_name: q.track }), dur);
    if (hit) return store.parseLrc(hit.syncedLyrics);
  }
  if (tries[0]) {
    const hit = store.pickLyrics(await lrclib({ q: `${tries[0].artist} ${tries[0].track}`.trim() }), dur);
    if (hit) return store.parseLrc(hit.syncedLyrics);
  }
  return null;
}

function sendLyrics() {
  if (panels && !panels.isDestroyed()) panels.webContents.send('media:lyrics', lyricsMsg);
}

function checkLyrics() {
  const m = media;
  if (!m || !m.title || data.settings.lyrics === false) return;
  const key = songKey(m);
  if (key === lyricsKey) return;
  // Süre şarkı adından biraz sonra gelebilir: doğru kaydı seçmek için en fazla 3 sn beklenir.
  if (!(m.dur > 0)) {
    if (!lyricsWait || lyricsWait.key !== key) {
      clearTimeout(lyricsWait?.timer);
      lyricsWait = { key, timer: setTimeout(() => { if (lyricsWait?.key === key) { lyricsWait.force = true; checkLyrics(); } }, 3000) };
    }
    if (!lyricsWait.force) return;
  }
  clearTimeout(lyricsWait?.timer);
  lyricsWait = null;
  lyricsKey = key;
  const known = lyricsStore()[key];
  if (known && (known.lines || Date.now() - known.at < LYRICS_MISS_MS)) {
    lyricsMsg = { key, lines: known.lines };
    sendLyrics();
    return;
  }
  findLyrics(m).then((lines) => {
    lyricsRemember(key, lines && lines.length ? lines : null);
    if (lyricsKey !== key) return;
    lyricsMsg = { key, lines: lines && lines.length ? lines : null };
    sendLyrics();
  }).catch((e) => {
    log(`sözler alınamadı: ${e.message}`);
    // Ağ hatası kalıcı "yok" sayılmaz: şarkı tekrar gelince yeniden denenir.
    if (lyricsKey === key) { lyricsKey = ''; lyricsMsg = { key, lines: null }; sendLyrics(); }
  });
}

// 4 büyüklerin bugünkü maçları: ESPN'in açık (anahtarsız) verisi. Takım takvimlerinden bugünün maçları bulunur;
// maç saati yaklaşınca lig skor tablosundan skor ve dakika 1 dk'da bir yenilenir. Logolar bir kez indirilip saklanır.
// Panele ayrı kanaldan ve yalnızca değişince gider (logolar her saniyelik state'e girmesin).
const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
let matches = [];
let matchDay = '';
let matchSent = '';
let matchBusy = false;
const logos = new Map();
const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');

async function logoOf(id) {
  if (!/^\d+$/.test(id)) return '';
  if (logos.has(id)) return logos.get(id);
  const dir = userFile('logolar');
  const file = path.join(dir, `${id}.png`);
  try {
    const url = `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;
    logos.set(id, url);
    return url;
  } catch {}
  try {
    const res = await net.fetch(`https://a.espncdn.com/combiner/i?img=/i/teamlogos/soccer/500/${id}.png&h=96&w=96`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const bytes = Buffer.from(await res.arrayBuffer());
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, bytes);
    const url = `data:image/png;base64,${bytes.toString('base64')}`;
    logos.set(id, url);
    return url;
  } catch (e) { log(`logo alınamadı (${id}): ${e.message}`); return ''; }
}

async function sendMatches() {
  const list = data.settings.matches === false ? [] : matches;
  const out = [];
  for (const m of list) out.push({ ...m, home: { ...m.home, logo: await logoOf(m.home.id) }, away: { ...m.away, logo: await logoOf(m.away.id) } });
  const text = JSON.stringify(out);
  if (clockWin && !clockWin.isDestroyed()) clockWin.webContents.send('matches', out);
  if (text === matchSent) return;
  matchSent = text;
  if (panels && !panels.isDestroyed()) panels.webContents.send('matches', out);
}

function mergeMatch(m) {
  const i = matches.findIndex((x) => x.id === m.id);
  if (i < 0) return false;
  const old = matches[i];
  const endedAt = old.endedAt || (old.state !== 'post' && m.state === 'post' ? Date.now() : undefined);
  matches[i] = { ...old, ...m, league: m.league || old.league, comp: m.comp || old.comp, endedAt };
  return true;
}

// Başlamak üzere ya da oynanan maçlar: lig skor tablosundan güncel skor ve dakika.
async function liveMatches() {
  const now = Date.now();
  const due = matches.filter((m) => m.state !== 'post' && now >= m.at - 10 * 60000 && /^[a-z0-9._]+$/.test(m.league));
  for (const board of new Set(due.map((m) => `${m.league}|${utcDay(m.at)}`))) {
    const [slug, day] = board.split('|');
    try {
      const j = await fetchJson(`${ESPN}/${slug}/scoreboard?dates=${day}`);
      for (const e of j.events || []) { const m = store.parseMatch(e, slug); if (m) mergeMatch(m); }
    } catch (e) { log(`canlı skor alınamadı (${slug}): ${e.message}`); }
  }
}

async function findMatches() {
  if (matchBusy) return;
  matchBusy = true;
  try {
    if (data.settings.matches === false) { matches = []; return; }
    const today = store.dayKey();
    const now = Date.now();
    const found = new Map();
    let ok = 0;
    // Önce fikstür, sonra sonuçlar: bitmiş maçın skorlu hâli üstüne yazılır.
    for (const id of store.BIG_IDS) for (const q of ['?fixture=true', '']) {
      try {
        const j = await fetchJson(`${ESPN}/all/teams/${id}/schedule${q}`);
        ok++;
        for (const e of j.events || []) {
          const m = store.parseMatch(e);
          if (m && store.matchShown(m, now)) found.set(m.id, { ...found.get(m.id), ...m });
        }
      } catch (e) { log(`maç takvimi alınamadı (${id}): ${e.message}`); }
    }
    if (!ok) return; // İnternet yoksa eldeki liste kalır.
    const old = new Map(matches.map((m) => [m.id, m]));
    matches = [...found.values()].map((m) => {
      const o = old.get(m.id);
      if (!o) return m;
      if (o.state !== 'pre' && m.state === 'pre') return o;
      return { ...m, endedAt: o.endedAt || (o.state !== 'post' && m.state === 'post' ? now : undefined) };
    }).filter((m) => store.matchShown(m, now)).sort((a, b) => a.at - b.at);
    matchDay = today;
    await liveMatches();
  } finally {
    matchBusy = false;
    await sendMatches();
  }
}

async function tickMatches() {
  if (data.settings.matches === false || matchBusy) return;
  if (store.dayKey() !== matchDay) return findMatches();
  const now = Date.now();
  // Gece yarısını geçen maç bitip süresi dolunca karttan düşer (30 dk'lık takvim yenilemesini beklemeden).
  const kept = matches.filter((m) => store.matchShown(m, now));
  if (kept.length !== matches.length) { matches = kept; await sendMatches(); }
  if (!matches.some((m) => m.state !== 'post' && now >= m.at - 10 * 60000)) return;
  matchBusy = true;
  try { await liveMatches(); } finally { matchBusy = false; }
  await sendMatches();
}

// Oyun fırsatları: Epic'in haftalık bedava oyunları + Steam'in öne çıkan büyük indirimleri (ikisi de anahtarsız).
// 3 saatte bir ve Epic'in teklif değişim anında yenilenir; yeni bedava oyun çıkınca bir kez bildirim gelir.
// Kapaklar küçültülüp dataURL olarak, liste ayrı kanaldan ve yalnızca değişince panele gider.
let deals = null;
let dealsSent = '';
let dealsTimer = null;
const dealImgs = new Map();

async function imgData(url) {
  if (!/^https:\/\/[a-z0-9.-]+\.(?:epicgames\.com|unrealengine\.com|steamstatic\.com|akamaihd\.net)\//i.test(url)) return '';
  if (dealImgs.has(url)) return dealImgs.get(url);
  try {
    const epic = /epicgames\.com|unrealengine\.com/i.test(url);
    const res = await net.fetch(epic ? `${url}${url.includes('?') ? '&' : '?'}resize=1&w=320&h=180&quality=medium` : url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const type = (res.headers.get('content-type') || 'image/jpeg').split(';')[0];
    const bytes = Buffer.from(await res.arrayBuffer());
    if (!/^image\//.test(type) || bytes.length > 600 * 1024) throw new Error(`uygun değil: ${type} ${bytes.length}`);
    const data = `data:${type};base64,${bytes.toString('base64')}`;
    if (dealImgs.size > 40) dealImgs.delete(dealImgs.keys().next().value);
    dealImgs.set(url, data);
    return data;
  } catch (e) { log(`oyun kapağı alınamadı: ${e.message}`); return ''; }
}

async function sendDeals() {
  const d = data.settings.deals === false ? null : deals;
  let out = null;
  if (d) {
    const withImg = async (x) => ({ ...x, img: await imgData(x.imgUrl), imgUrl: undefined, url: undefined });
    out = { epic: await Promise.all(d.epic.map(withImg)), steam: await Promise.all(d.steam.map(withImg)) };
  }
  const text = JSON.stringify(out);
  if (text === dealsSent) return;
  dealsSent = text;
  if (panels && !panels.isDestroyed()) panels.webContents.send('deals', out);
}

async function updateDeals() {
  clearTimeout(dealsTimer);
  if (data.settings.deals === false) { deals = null; return sendDeals(); }
  const next = { epic: deals?.epic || [], steam: deals?.steam || [] };
  try {
    next.epic = store.parseEpic(await fetchJson('https://store-site-backend-static-ipv4.ak.epicgames.com/freeGamesPromotions?locale=tr&country=TR&allowCountries=TR'));
  } catch (e) { log(`Epic alınamadı: ${e.message}`); }
  try {
    next.steam = store.parseSteam(await fetchJson('https://store.steampowered.com/api/featuredcategories?cc=tr&l=turkish'));
  } catch (e) { log(`Steam alınamadı: ${e.message}`); }
  deals = next;
  const now = Date.now();
  for (const g of deals.epic) {
    const key = `deal:${g.id}:${g.start}`;
    if (g.start <= now && now < g.end && !data.notified[key]) {
      data.notified[key] = true;
      const until = new Date(g.end).toLocaleString('tr-TR', { weekday: 'long', hour: '2-digit', minute: '2-digit' });
      notify('Epic\'te bedava oyun', `${g.title} ücretsiz. Son gün: ${until}. Masaüstündeki karta tıklayıp alabilirsin.`);
    }
  }
  persist();
  // Epic'in teklifi değişince (genelde Perşembe 19:00) bir dakika sonra yeniden bakılır.
  const flips = deals.epic.flatMap((g) => [g.start, g.end]).filter((t) => t > now).sort((a, b) => a - b);
  if (flips[0]) dealsTimer = setTimeout(updateDeals, Math.min(flips[0] - now + 60000, 2 ** 31 - 1));
  await sendDeals();
}

function openDeal(id) {
  const all = [...(deals?.epic || []), ...(deals?.steam || [])];
  const g = all.find((x) => x.id === id);
  if (g && /^https:\/\/store\.(?:epicgames\.com|steampowered\.com)\//.test(g.url)) shell.openExternal(g.url);
}

function stopHelper() {
  const old = helper;
  helper = null;
  if (old) try { old.kill(); } catch {}
}

function pollGpu() {
  if (process.platform !== 'win32') return;
  const timer = setInterval(() => {
    execFile('nvidia-smi', ['--query-gpu=temperature.gpu', '--format=csv,noheader,nounits'], { windowsHide: true, timeout: 3000 }, (err, out) => {
      if (err) {
        if (err.code === 'ENOENT') clearInterval(timer);
        return;
      }
      const v = Number.parseInt(out, 10);
      if (Number.isFinite(v)) { live.gpuTemp = v; checkHeat(); }
    });
  }, 10000);
}

async function fetchJson(url) {
  const res = await net.fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function updateWeather() {
  const { lat, lon, name } = data.settings.city;
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&timezone=auto&forecast_days=4`;
    const j = await fetchJson(url);
    weather = {
      city: name,
      temp: Math.round(j.current.temperature_2m),
      code: j.current.weather_code,
      isDay: !!j.current.is_day,
      max: Math.round(j.daily.temperature_2m_max[0]),
      min: Math.round(j.daily.temperature_2m_min[0]),
      sunrise: j.daily.sunrise?.[0] || '',
      sunset: j.daily.sunset?.[0] || '',
      days: j.daily.time.slice(1, 4).map((t, i) => ({
        date: t,
        code: j.daily.weather_code[i + 1],
        max: Math.round(j.daily.temperature_2m_max[i + 1]),
        min: Math.round(j.daily.temperature_2m_min[i + 1]),
      })),
    };
    pushState();
  } catch (e) { log(`hava durumu alınamadı: ${e.message}`); }
}

// İnternet: önce ping, ping engelliyse sayfa isteğiyle bağlantı denenir.
function pingOnce() {
  return new Promise((resolve) => {
    execFile('ping', ['-n', '1', '-w', '2000', '1.1.1.1'], { windowsHide: true, timeout: 4000 }, (err, out) => {
      resolve(err ? null : store.parsePing(out));
    });
  });
}

async function reachable() {
  try {
    const res = await net.fetch('https://www.google.com/generate_204', { method: 'HEAD', signal: AbortSignal.timeout(4000) });
    return res.status < 500;
  } catch { return false; }
}

async function pollNet() {
  const ms = process.platform === 'win32' ? await pingOnce() : null;
  const ok = ms != null || await reachable();
  if (ok) {
    netFails = 0;
    if (!netInfo.online) {
      const mins = Math.round((Date.now() - netInfo.since) / 60000);
      notify('İnternet geri geldi', mins >= 1 ? `${mins} dakika kesikti.` : 'Bağlantı yeniden kuruldu.');
      netInfo = { online: true, ms, since: Date.now() };
      updateWeather();
      updateRates();
      findMatches();
    } else netInfo = { ...netInfo, ms };
  } else if (++netFails >= 2 && netInfo.online && Date.now() > netGrace) {
    netInfo = { online: false, ms: null, since: Date.now() };
    notify('İnternet koptu', 'Bağlantı gelince haber vereceğim.');
  }
  pushState();
}

async function updateRates() {
  try {
    rates = { ...store.parseRates(await fetchJson('https://finans.truncgil.com/v4/today.json')), at: Date.now() };
    pushState();
  } catch (e) { log(`kur alınamadı: ${e.message}`); }
}

async function loadIcon(s) {
  try {
    const img = await app.getFileIcon(s.target, { size: 'large' });
    if (!img.isEmpty()) icons.set(s.id, img.toDataURL());
  } catch (e) { log(`simge alınamadı: ${e.message}`); }
}

async function pickShortcut(kind) {
  const res = await dialog.showOpenDialog({
    title: kind === 'folder' ? 'Kısayol için klasör seç' : 'Kısayol için uygulama ya da dosya seç',
    defaultPath: app.getPath('desktop'),
    properties: [kind === 'folder' ? 'openDirectory' : 'openFile'],
  });
  if (res.canceled || !res.filePaths[0]) return;
  try {
    const item = store.addShortcut(data, res.filePaths[0], kind, crypto.randomUUID());
    await loadIcon(item);
    persist();
    pushState();
  } catch (e) { notify('Kısayol eklenmedi', e.message); }
}

async function openShortcut(id) {
  const s = data.shortcuts.find((x) => x.id === id);
  if (!s) return;
  const err = await shell.openPath(s.target);
  if (err) notify('Açılamadı', `${s.name}: dosya taşınmış ya da silinmiş olabilir.`);
}

async function findCity(query) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=10&language=tr&format=json`;
  const j = await fetchJson(url);
  const list = j.results || [];
  const hit = list.find((r) => r.country_code === 'TR') || list[0];
  if (!hit) throw new Error('Bu şehir bulunamadı.');
  return { name: hit.name, lat: hit.latitude, lon: hit.longitude };
}

async function updateSys() {
  const ram = Math.round((1 - os.freemem() / os.totalmem()) * 100);
  let disk = sys.disk;
  try {
    const root = process.platform === 'win32' ? `${process.env.SystemDrive || 'C:'}\\` : '/';
    const st = await fs.promises.statfs(root);
    disk = Math.round((1 - st.bavail / st.blocks) * 100);
  } catch (e) { log(`disk okunamadı: ${e.message}`); }
  sys = { ram, disk, uptime: Math.round(os.uptime()) };
  pushState();
}

// Claude Code'un resmî durum çubuğu verisi: Masa giriş bilgilerine hiç dokunmaz.
const claudeDir = () => path.join(os.homedir(), '.claude');
const claudeSettings = () => path.join(claudeDir(), 'settings.json');
const limitFile = () => userFile('claude-limit.json');
const statusScript = () => userFile('claude-durum.ps1');

function writeStatusScript() {
  const target = limitFile().replace(/'/g, "''");
  const body = `$raw = [Console]::In.ReadToEnd()
try {
  $data = $raw | ConvertFrom-Json
  $limits = $data.rate_limits
  if ($limits) {
    $tmp = '${target}.tmp'
    $json = @{ limits = $limits; at = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() } | ConvertTo-Json -Depth 5 -Compress
    [IO.File]::WriteAllText($tmp, $json)
    Move-Item -LiteralPath $tmp -Destination '${target}' -Force
    $parts = @()
    if ($limits.five_hour) { $parts += '5s %' + [math]::Round($limits.five_hour.used_percentage) }
    if ($limits.seven_day) { $parts += '7g %' + [math]::Round($limits.seven_day.used_percentage) }
    Write-Output ($parts -join ' | ')
  }
} catch { }
`;
  fs.writeFileSync(statusScript(), `\ufeff${body}`);
}

function statusCommand() {
  return `powershell -NoProfile -ExecutionPolicy Bypass -File "${statusScript().replace(/\\/g, '/')}"`;
}

function readClaudeSettings() {
  try {
    return JSON.parse(fs.readFileSync(claudeSettings(), 'utf8').replace(/^\ufeff/, ''));
  } catch (e) {
    if (e.code === 'ENOENT') return {};
    throw new Error('Claude Code ayar dosyası okunamadı. Dosyaya dokunmadım.');
  }
}

function saveClaudeSettings(obj) {
  fs.mkdirSync(claudeDir(), { recursive: true });
  const file = claudeSettings();
  if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.masa-yedek`);
  fs.writeFileSync(file, `${JSON.stringify(obj, null, 2)}\n`);
}

function linkClaude() {
  const cfg = readClaudeSettings();
  const current = cfg.statusLine?.command || '';
  if (cfg.statusLine && !current.includes('claude-durum.ps1')) {
    throw new Error('Claude Code\'da zaten özel bir durum çubuğun var. Üzerine yazmadım.');
  }
  writeStatusScript();
  cfg.statusLine = { type: 'command', command: statusCommand() };
  saveClaudeSettings(cfg);
  data.settings.claudeLinked = true;
}

function unlinkClaude() {
  const cfg = readClaudeSettings();
  if ((cfg.statusLine?.command || '').includes('claude-durum.ps1')) {
    delete cfg.statusLine;
    saveClaudeSettings(cfg);
  }
  data.settings.claudeLinked = false;
}

function readLimits() {
  try {
    const j = JSON.parse(fs.readFileSync(limitFile(), 'utf8').replace(/^\ufeff/, ''));
    const next = JSON.stringify(j);
    if (next !== JSON.stringify(claude)) { claude = j; pushState(); }
  } catch (e) {
    if (e.code !== 'ENOENT') log(`Claude limiti okunamadı: ${e.message}`);
  }
}

function focusStart() {
  if (focus.running) return;
  if (focus.phase === 'idle') {
    const mins = data.settings.focusMin;
    focus = { phase: 'work', running: true, total: mins * 60, left: mins * 60, endsAt: 0 };
  }
  focus.running = true;
  focus.endsAt = Date.now() + focus.left * 1000;
}

function focusPause() {
  if (!focus.running) return;
  focus.left = Math.max(0, Math.round((focus.endsAt - Date.now()) / 1000));
  focus.running = false;
}

function focusStop() {
  focus = { phase: 'idle', running: false, endsAt: 0, left: 0, total: 0 };
}

function tickFocus() {
  if (!focus.running || Date.now() < focus.endsAt) return;
  if (focus.phase === 'work') {
    store.addFocus(data, Math.round(focus.total / 60));
    persist();
    const mins = data.settings.breakMin;
    notify('Odak bitti', `Güzel iş. ${mins} dakika mola ver.`);
    focus = { phase: 'break', running: true, total: mins * 60, left: mins * 60, endsAt: Date.now() + mins * 60000 };
  } else {
    notify('Mola bitti', 'Yeni bir odak turuna hazırsın.');
    focusStop();
  }
  pushState();
}

let lastRest = Date.now();
function checkRest() {
  const now = Date.now();
  const dt = Math.min((now - lastRest) / 1000, 30);
  lastRest = now;
  if (locked || focus.phase === 'break') return;
  if (restCheck(powerMonitor.getSystemIdleTime(), dt, data.settings.breakEvery)) {
    notify('Mola zamanı', `${data.settings.breakEvery} dakikadır ekran başındasın. Kalk, biraz uzağa bak.`);
  }
}

// Gece 01:00-05:00 arası hâlâ bilgisayar başındaysan kedi bir kez esner.
function checkBedtime() {
  const d = new Date();
  if (d.getHours() < 1 || d.getHours() >= 5 || locked || powerMonitor.getSystemIdleTime() > 120) return;
  const key = `bed:${store.dayKey(d)}`;
  if (data.notified[key]) return;
  data.notified[key] = true;
  persist();
  notify('Kedin esniyor', `Saat ${d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} oldu. Yatma vakti, yarın devam edersin.`);
}

function runReminders() {
  for (const r of store.dueReminders(data)) {
    notify(r.title, r.left === 0 ? 'Bugün.' : r.left === 1 ? 'Yarın.' : `${r.left} gün kaldı.`);
  }
  persist();
}

function applyStartup() {
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!data.settings.startup });
}

// Arka plan görünmeyen pencerede ekranın gerçek piksel boyutunda üretilir.
function createWall() {
  const display = screen.getPrimaryDisplay();
  const f = display.scaleFactor;
  const w = Math.round(display.bounds.width * f);
  const h = Math.round(display.bounds.height * f);
  wall = new BrowserWindow({
    width: 400, height: 300, show: false, frame: false, skipTaskbar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
  });
  wall.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  wall.webContents.on('will-navigate', (e) => e.preventDefault());
  wall.loadFile(path.join(__dirname, 'ui', 'wall.html'), { query: { w: String(w), h: String(h) } });
}

ipcMain.handle('wall:save', (_e, bytes) => {
  if (!wantsScene()) return;
  wallNo = (wallNo + 1) % 2;
  const file = userFile(`masa-duvar-${wallNo}.png`);
  try {
    fs.writeFileSync(file, Buffer.from(bytes));
    applyWallpaper(file);
    log(`duvar kağıdı güncellendi: ${bytes.byteLength} bayt`);
    syncLockImage(false);
  } catch (e) { log(`duvar kağıdı yazılamadı: ${e.message}`); }
});

// Kilit saati: prizdeyken bir süre dokunulmayınca tam ekran sade saat açılır. Dokunulunca önce Windows
// kilitlenir, pencere kilit ekranı geldikten sonra kapanır (masaüstü arada görünmesin). Video ya da
// tam ekran uygulama ekranı açık tutuyorsa hiç açılmaz.
const QUIET_OK = [0, 5, 6]; // 0 bilinmiyor, 5 normal, 6 kurulum sonrası sessiz saat
function wantsClock() {
  const s = data.settings;
  if (DEV || s.lockClock === false || locked || clockWin || process.platform !== 'win32') return false;
  if (powerMonitor.isOnBatteryPower()) return false;
  if (busy.exec & 2) return false;
  if (!QUIET_OK.includes(busy.quns)) return false;
  return powerMonitor.getSystemIdleTime() >= (s.lockClockMin || 10) * 60;
}

function clockBackground() {
  const own = wantsScene() ? userFile(`masa-duvar-${wallNo}.png`) : data.originalWallpaper;
  try {
    if (!own || !fs.existsSync(own)) return '';
    const img = nativeImage.createFromPath(own);
    if (img.isEmpty()) return '';
    return `data:image/jpeg;base64,${img.resize({ width: 960 }).toJPEG(82).toString('base64')}`;
  } catch { return ''; }
}

function openClock(preview) {
  if (clockWin) return;
  const d = screen.getPrimaryDisplay();
  clockPreview = !!preview;
  clockLocking = false;
  clockWin = new BrowserWindow({
    ...d.bounds, frame: false, show: false, skipTaskbar: true, resizable: false, movable: false, minimizable: false,
    maximizable: false, hasShadow: false, alwaysOnTop: true, backgroundColor: '#07080c', title: 'Masa',
    // Gerçek tam ekran: görev çubuğu üstte kalmaz; thickFrame kapalı olunca Windows 11'in ince çerçevesi de çizilmez.
    fullscreen: true, fullscreenable: true, thickFrame: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  clockWin.setAlwaysOnTop(true, 'screen-saver');
  clockWin.setMenu(null);
  clockWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  clockWin.webContents.on('will-navigate', (e) => e.preventDefault());
  clockWin.webContents.once('did-finish-load', () => {
    if (!clockWin) return;
    clockWin.webContents.send('clock:bg', clockBackground());
    matchSent = '';
    sendMatches();
  });
  clockWin.once('ready-to-show', () => {
    if (!clockWin) return;
    clockWin.show();
    clockWin.focus();
    clockShownAt = Date.now();
  });
  clockWin.on('closed', () => { clockWin = null; clockLocking = false; });
  clockShownAt = Date.now();
  clockWin.loadFile(path.join(__dirname, 'ui', 'clock.html'));
  if (preview) { const w = clockWin; setTimeout(() => { if (clockWin === w) closeClock('önizleme süresi doldu'); }, 20000); }
  log(preview ? 'kilit saati önizleme' : 'kilit saati açıldı');
}

function closeClock(why = '') {
  if (clockWin && why) log(`kilit saati kapandı: ${why}`);
  if (clockWin && !clockWin.isDestroyed()) clockWin.destroy();
  clockWin = null;
  clockLocking = false;
}

function wakeClock() {
  if (!clockWin || clockLocking || Date.now() - clockShownAt < 1500) return;
  if (clockPreview) return closeClock('önizlemede dokunuldu');
  clockLocking = true;
  execFile('rundll32.exe', ['user32.dll,LockWorkStation'], { windowsHide: true }, (err) => {
    if (err) { log(`kilitlenemedi: ${err.message}`); closeClock('kilitlenemedi'); }
  });
  // Kilit ekranı gelince 'lock-screen' pencereyi kapatır; gelmezse (kilit kapalıysa) birkaç saniye sonra kapanır.
  setTimeout(() => { if (clockLocking) { closeClock('kilit ekranı gelmedi'); } }, 5000);
}

function checkClock() {
  if (!data) return;
  if (clockWin) {
    if (powerMonitor.getSystemIdleTime() < 1) wakeClock();
    return;
  }
  if (wantsClock()) openClock(false);
}

// Win+L ekranı: arka planı Masa'nın duvar kağıdı olur (2 saatte bir yenilenir). Spotlight kapatılır,
// eski değerler kilit-geri-al.ps1'e yazılır; ayar kapatılınca o betik çalışır.
function syncLockImage(force) {
  if (DEV || data.settings.lockImage === false || process.platform !== 'win32' || !wantsScene()) return;
  if (!force && Date.now() - lockImgAt < 2 * 3600000) return;
  const src = userFile(`masa-duvar-${wallNo}.png`);
  if (!fs.existsSync(src)) return;
  lockImgAt = Date.now();
  lockImgNo = (lockImgNo + 1) % 2;
  const dst = userFile(`kilit-${lockImgNo}.jpg`);
  try { fs.writeFileSync(dst, nativeImage.createFromPath(src).toJPEG(92)); } catch (e) { return log(`kilit resmi yazılamadı: ${e.message}`); }
  execFile('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden',
    '-File', path.join(__dirname, 'helper', 'lockscreen.ps1'), '-Image', dst, '-Undo', userFile('kilit-geri-al.ps1'),
  ], { windowsHide: true, timeout: 60000 }, (err, _out, errOut) => {
    if (err) log(`kilit ekranı resmi ayarlanamadı: ${String(errOut || err.message).trim().slice(0, 300)}`);
    else log('kilit ekranı resmi güncellendi');
  });
}

function undoLockImage() {
  const undo = userFile('kilit-geri-al.ps1');
  if (!fs.existsSync(undo)) return;
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', undo],
    { windowsHide: true, timeout: 30000 }, (err) => {
      if (err) return log(`kilit ekranı geri alınamadı: ${err.message}`);
      fs.rmSync(undo, { force: true });
      log('kilit ekranı Spotlight\'a döndü');
    });
}

// Paneller gerçek pencere olarak çizilir: ekran ölçeğinde nettir, değerleri canlıdır.
// Pixel oda kart sütununun en üstünde tek blok; boyut ayarı yalnızca yüksekliğini değiştirir.
const ROOM_SIZES = ['s', 'm', 'l'];
const CARD_IDS = ['dates', 'usage', 'focus', 'weather', 'sys', 'fx', 'links', 'limits', 'classes', 'note', 'tasks'];
const MATCH_EM = 19.5; // sütunun solundaki maç kartı (17.5em) + boşluk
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
  const { display, u, stackX, ...b } = panelBounds();
  panels = new BrowserWindow({
    ...b, frame: false, transparent: true, resizable: false, movable: false, maximizable: false, minimizable: false,
    // focusable: false olursa Windows panele gelen tıklamayı yutar, ayar düğmesi çalışmaz.
    fullscreenable: false, focusable: true, skipTaskbar: true, show: false, hasShadow: false, title: 'Masa',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
  });
  panels.setMenu(null);
  panels.setIgnoreMouseEvents(true);
  panelCatch = false;
  panels.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  panels.webContents.on('will-navigate', (e) => e.preventDefault());
  panels.once('ready-to-show', () => panels.showInactive());
  panels.on('close', (e) => { if (!quitting) e.preventDefault(); });
  panels.loadFile(path.join(__dirname, 'ui', 'scene.html'), {
    query: {
      u: u.toFixed(2),
      x: String(b.x - display.bounds.x), y: String(b.y - display.bounds.y),
      sw: String(display.bounds.width), sh: String(display.bounds.height),
    },
  });
  panels.webContents.once('did-finish-load', startHelper);
}

// İmleç kartın üstündeyse pencere tıklama alır, değilse tıklama masaüstüne geçer.
function trackCursor() {
  if (!panels || panels.isDestroyed()) return;
  const p = screen.getCursorScreenPoint();
  const b = panels.getBounds();
  const x = p.x - b.x, y = p.y - b.y;
  const inside = panelRects.some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
  if (inside !== panelCatch) {
    panelCatch = inside;
    panels.setIgnoreMouseEvents(!inside);
  }
}

function rebuildWindows() {
  stopHelper();
  for (const w of [wall, panels]) if (w && !w.isDestroyed()) w.destroy();
  createWall();
  createPanels();
}

function createControl() {
  const a = screen.getPrimaryDisplay().workArea;
  control = new BrowserWindow({
    ...CONTROL, x: a.x + a.width - CONTROL.width - 8, y: a.y + a.height - CONTROL.height - 8,
    frame: false, transparent: true, resizable: false, movable: false, maximizable: false, minimizable: false,
    skipTaskbar: true, show: false, hasShadow: false, alwaysOnTop: true, icon: iconPath(), title: 'Masa',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  control.setMenu(null);
  control.loadFile(path.join(__dirname, 'ui', 'index.html'), { query: { side: 'right' } });
  control.on('close', (e) => { if (!quitting) { e.preventDefault(); control.hide(); } });
  control.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  control.webContents.on('will-navigate', (e) => e.preventDefault());
}

function toggleControl() {
  if (control.isVisible()) return control.hide();
  const p = panelBounds();
  control.setPosition(p.stackX - CONTROL.width + 8, p.y + 12);
  control.show();
  control.focus();
}

function createTray() {
  tray = new Tray(nativeImage.createFromPath(iconPath()).resize({ width: 16, height: 16 }));
  tray.setToolTip(DEV ? 'Masa (geliştirme)' : 'Masa');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Tarihler ve ayarlar', click: toggleControl },
    { label: 'Masaüstünü şimdi güncelle', click: () => wall.webContents.send('redraw') },
    { type: 'separator' },
    { label: 'Çıkış', click: () => app.quit() },
  ]));
  tray.on('click', toggleControl);
}

ipcMain.on('ready', () => { pushState(); sendArt(); sendLyrics(); matchSent = ''; sendMatches(); dealsSent = ''; sendDeals(); });
ipcMain.on('deal:open', (_e, id) => openDeal(String(id)));
ipcMain.on('media:do', (_e, what) => mediaCommand(String(what)));
ipcMain.on('control:toggle', toggleControl);
ipcMain.on('control:hide', () => control.hide());
ipcMain.on('clock:wake', wakeClock);
ipcMain.on('week:party', () => {
  const w = store.weekEnd(data.schedule, new Date(), data.scheduleTerm);
  if (!w) return;
  data.notified = { ...(data.notified || {}), [`week:${w.key}`]: Date.now() };
  persist();
  pushState();
});
// Not girişi: alan başına doğrulama; boş değer alanı siler.
ipcMain.handle('grades:set', (_e, name, field, value) => {
  name = String(name || '');
  if (!courseNames().includes(name)) return { ok: false, error: 'Bilinmeyen ders.' };
  const g = { ...((data.grades || {})[name] || {}) };
  const empty = value === '' || value == null;
  if (field === 'mid' || field === 'fin') {
    const n = Number(String(value).replace(',', '.'));
    if (empty) delete g[field];
    else if (!(n >= 0 && n <= 100)) return { ok: false, error: '0 ile 100 arasında bir not gir.' };
    else g[field] = Math.round(n * 100) / 100;
  } else if (field === 'w') {
    const n = Number(value);
    if (!store.VIZE_W.includes(n)) return { ok: false, error: 'Vize ağırlığı %40, %50 ya da %60 olabilir.' };
    g.w = n;
  } else if (field === 'ects') {
    const n = Number(value);
    if (empty) delete g.ects;
    else if (!(Number.isInteger(n) && n >= 1 && n <= 30)) return { ok: false, error: 'AKTS 1 ile 30 arasında tam sayı olmalı.' };
    else g.ects = n;
  } else return { ok: false, error: 'Bilinmeyen alan.' };
  data.grades = { ...(data.grades || {}), [name]: g };
  persist();
  pushState();
  return { ok: true };
});
ipcMain.on('clock:preview', () => { control.hide(); openClock(true); });
ipcMain.on('panel:rects', (_e, rects) => { panelRects = Array.isArray(rects) ? rects : []; });
ipcMain.handle('dates:add', (_e, title, date) => {
  try {
    store.addDate(data, title, date, crypto.randomUUID());
    runReminders();
    pushState();
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.handle('dates:remove', (_e, id) => {
  store.removeDate(data, String(id));
  persist();
  pushState();
});
const todoAction = (fn) => (_e, ...args) => {
  try {
    fn(...args);
    persist();
    pushState();
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; }
};
ipcMain.handle('todos:add', todoAction((text) => store.addTodo(data, text, crypto.randomUUID())));
ipcMain.handle('todos:toggle', todoAction((id) => store.toggleTodo(data, String(id))));
ipcMain.handle('todos:remove', todoAction((id) => store.removeTodo(data, String(id))));
ipcMain.on('shortcut:open', (_e, id) => openShortcut(String(id)));
ipcMain.on('shortcut:add', () => {
  Menu.buildFromTemplate([
    { label: 'Uygulama ya da dosya…', click: () => pickShortcut('file') },
    { label: 'Klasör…', click: () => pickShortcut('folder') },
  ]).popup({ window: panels });
});
ipcMain.on('shortcut:menu', (_e, id) => {
  const s = data.shortcuts.find((x) => x.id === String(id));
  if (!s) return;
  Menu.buildFromTemplate([
    { label: 'Aç', click: () => openShortcut(s.id) },
    { label: 'Bulunduğu klasörü göster', click: () => shell.showItemInFolder(s.target) },
    { type: 'separator' },
    { label: 'Kısayolu kaldır', click: () => { store.removeShortcut(data, s.id); icons.delete(s.id); persist(); pushState(); } },
  ]).popup({ window: panels });
});
ipcMain.on('cat:feed', () => {
  data.cat = { ...(data.cat || {}), fedAt: Date.now() };
  persist();
  pushState();
});
ipcMain.handle('note:set', todoAction((text) => store.setNote(data, text)));
ipcMain.handle('focus:do', (_e, what) => {
  if (what === 'start') focusStart();
  else if (what === 'pause') focusPause();
  else if (what === 'toggle') { if (focus.running) focusPause(); else focusStart(); }
  else if (what === 'stop') focusStop();
  pushState();
  return { ok: true };
});
ipcMain.handle('city:set', async (_e, query) => {
  try {
    data.settings.city = await findCity(String(query).trim().slice(0, 60));
    persist();
    await updateWeather();
    pushState();
    return { ok: true };
  } catch (e) { return { ok: false, error: 'Şehir bulunamadı. İnternet bağlantını kontrol et.' }; }
});
ipcMain.handle('claude:link', (_e, on) => {
  try {
    if (on) linkClaude(); else unlinkClaude();
    persist();
    pushState();
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.handle('settings:set', (_e, key, value) => {
  if (key === 'tempLimit') {
    const n = Math.round(Number(value));
    if (!(n >= 50 && n <= 105)) return { ok: false, error: '50 ile 105 arasında bir değer gir.' };
    data.settings.tempLimit = n;
  } else if (key === 'scene') {
    data.settings.mode = value ? 'scene' : 'text';
    if (value) wall.webContents.send('redraw');
    else applyWallpaper(data.originalWallpaper || '');
  } else if (key === 'pixelSize') {
    if (!ROOM_SIZES.includes(value)) return { ok: false, error: 'Bilinmeyen boyut.' };
    data.settings.pixelSize = value;
  } else if (key === 'pixel') {
    data.settings.pixel = !!value;
  } else if (key === 'wxWall') {
    data.settings[key] = !!value;
  } else if (key === 'card') {
    // Masaüstü kartını gizle / göster: gizlenenler listesi tutulur, yerleşimi panel kendisi yeniden kurar.
    const id = String(value?.id || '');
    if (!CARD_IDS.includes(id)) return { ok: false, error: 'Bilinmeyen kart.' };
    const off = new Set(Array.isArray(data.settings.hidden) ? data.settings.hidden : []);
    if (value.on) off.delete(id); else off.add(id);
    data.settings.hidden = [...off];
  } else if (key === 'deals') {
    data.settings.deals = !!value;
    updateDeals();
  } else if (key === 'matches') {
    data.settings.matches = !!value;
    if (value) findMatches(); else sendMatches();
  } else if (key === 'lyrics') {
    data.settings.lyrics = !!value;
    lyricsKey = '';
    lyricsMsg = null;
    sendLyrics();
    if (value) checkLyrics();
  } else if (key === 'music') {
    data.settings.music = !!value;
    if (value) { mediaFails = 0; startMedia(); } else { stopMedia(); artId++; sendArt(); }
  } else if (key === 'lockClock') {
    data.settings.lockClock = !!value;
  } else if (key === 'lockClockMin') {
    const n = Math.round(Number(value));
    if (!(n >= 1 && n <= 120)) return { ok: false, error: '1 ile 120 arasında bir değer gir.' };
    data.settings.lockClockMin = n;
  } else if (key === 'lockImage') {
    data.settings.lockImage = !!value;
    if (value) syncLockImage(true); else undoLockImage();
  } else if (key === 'theme') {
    data.settings.theme = value === 'flow' ? 'flow' : 'dark';
  } else if (key === 'focusMin' || key === 'breakMin' || key === 'breakEvery') {
    const n = Math.round(Number(value));
    const [lo, hi] = key === 'breakEvery' ? [0, 240] : [1, 180];
    if (!(n >= lo && n <= hi)) return { ok: false, error: `${lo} ile ${hi} arasında bir değer gir.` };
    data.settings[key] = n;
  } else if (key === 'startup') {
    data.settings.startup = !!value;
    applyStartup();
  } else {
    return { ok: false, error: 'Bilinmeyen ayar.' };
  }
  persist();
  pushState();
  return { ok: true };
});

app.on('second-instance', (_e, argv) => {
  if (argv.includes('--saat-onizle')) return data && openClock(true);
  if (control) toggleControl();
});
// Yardımcı burada öldürülmez: Masa kapanınca eski duvar kağıdını kendisi geri koyup çıkar.
app.on('before-quit', () => { quitting = true; persist(); });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', (e) => e?.preventDefault?.());

app.whenReady().then(() => {
  dataFile = path.join(app.getPath('userData'), 'veri.json');
  // Geliştirme kopyası ilk açılışta kurulu Masa'nın verisiyle başlar (sonra ayrı yaşar).
  if (DEV && !fs.existsSync(dataFile)) {
    try { fs.mkdirSync(path.dirname(dataFile), { recursive: true }); fs.copyFileSync(path.join(PROD_DATA, 'veri.json'), dataFile); } catch {}
  }
  data = store.load(dataFile);
  store.pruneUsage(data);
  store.pruneFocus(data);
  applyStartup();
  writeRestore();
  for (const f of fs.readdirSync(app.getPath('userData'))) {
    if (/^masa-duvar-\d\.jpg$/.test(f)) fs.rmSync(userFile(f), { force: true });
  }
  createWall();
  createControl();
  createTray();
  createPanels();
  pollGpu();
  updateWeather();
  updateSys();
  readLimits();
  setInterval(readLimits, 5000);
  setInterval(updateWeather, 1800000);
  setInterval(updateSys, 5000);
  setInterval(trackCursor, 80);
  setInterval(tickFocus, 1000);
  pollNet();
  setInterval(pollNet, 10000);
  startMedia();
  updateRates();
  setInterval(updateRates, 900000);
  findMatches();
  setInterval(findMatches, 1800000);
  setInterval(tickMatches, 60000);
  updateDeals();
  setInterval(updateDeals, 3 * 3600000);
  Promise.all(data.shortcuts.map(loadIcon)).then(pushState);
  setInterval(checkRest, 15000);
  setInterval(checkBedtime, 60000);
  globalShortcut.register(DEV ? 'Control+Alt+Shift+M' : 'Control+Alt+M', toggleControl);
  for (const ev of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on(ev, rebuildWindows);
  setInterval(checkClock, 1000);
  powerMonitor.on('lock-screen', () => { locked = true; if (clockWin) setTimeout(() => closeClock('kilitlendi'), 400); });
  powerMonitor.on('unlock-screen', () => { locked = false; lastCount = Date.now(); lastRest = Date.now(); closeClock('kilit açıldı'); });
  powerMonitor.on('suspend', () => closeClock('uyku'));
  powerMonitor.on('resume', () => { lastCount = Date.now(); netFails = 0; netGrace = Date.now() + 30000; updateWeather(); updateRates(); setTimeout(findMatches, 15000); });
  setTimeout(runReminders, 3000);
  setInterval(runReminders, 3600000);
  setInterval(persist, 30000);
});
