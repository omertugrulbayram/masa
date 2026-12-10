// Arka plan ölçüm yardımcısı (helper/masa-yardimci.exe, kaynağı helper/yardimci/*.cs): öndeki uygulama (ekran
// süresi), işlemci, sıcaklık, "biri ekranı açık tutuyor mu" bilgisi. Ayrıca Masa'nın duvar kağıdını uygular,
// kapanışta eskisini geri koyar, kartlar penceresini masaüstüne bağlar. Müzik açıksa çalan müzik de aynı süreçte
// okunur; satırları media.js'e gider. Exe ~20 MB tutar (PowerShell yardımcısı ~100 MB). Exe yoksa ya da üst üste
// açılamazsa (antivirüs vb.) yedek yol: aynı C# kodunu derleyen sampler.ps1 + media.ps1.
const { powerMonitor } = require('electron');
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const readline = require('readline');
const store = require('../store');

const IDLE_LIMIT = 300;

function createSampler(ctx) {
  let helper = null;
  let fails = 0;
  let lastWall = null; // yardımcının son bildirdiği duvar kağıdı (kullanıcı değiştirdi mi, anlamak için)
  let exeFails = 0; // exe üst üste başlayamadıysa PowerShell yoluna geçilir
  let started = 0;
  let lastCount = Date.now();
  let busy = { exec: 0, quns: 0 };
  const live = { top: [], cpuTotal: 0, temp: null, gpuTemp: null, status: 'starting' };
  const heat = store.heatWatcher();
  const trust = store.tempTrust();
  let helperGpu = false; // yardımcı ekran kartı sıcaklığını D3DKMT/sensörden veriyorsa nvidia-smi çalıştırılmaz

  function writeRestore() {
    try { fs.writeFileSync(ctx.userFile('geri.txt'), ctx.data.originalWallpaper || ''); } catch (e) { ctx.log(`geri yazılamadı: ${e.message}`); }
  }

  function applyWallpaper(file) {
    fs.writeFileSync(ctx.userFile('hedef.txt'), file);
  }
  // Hedef dosyası silinir: yardımcı açılışta dosyayı her gördüğünde içindekini uyguluyor. Masa arka planı kapalıyken
  // eski hedef (Masa'nın resmi) kalırsa her açılışta kullanıcının duvar kağıdı eziliyordu.
  function clearTarget() {
    try { fs.rmSync(ctx.userFile('hedef.txt'), { force: true }); } catch (e) { ctx.log(`hedef silinemedi: ${e.message}`); }
  }
  const sameFile = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  function backgroundOff(reason, wallpaper) {
    ctx.data.settings.mode = 'text';
    clearTarget();
    ctx.log(`${reason}, Masa arka planı kapandı: ${wallpaper}`);
    ctx.notify('Duvar kağıdın korunuyor', 'Kendi duvar kağıdını koyduğun için Masa kendi arka planını kapattı. Geri açmak için: Ayarlar → Masaüstü arka planı.');
    ctx.pushState();
  }

  function checkHeat() {
    const readings = [live.temp?.value, live.gpuTemp].filter((v) => v != null);
    const max = readings.length ? Math.max(...readings) : null;
    if (heat(max, ctx.data.settings.tempLimit, Date.now())) {
      ctx.notify('Bilgisayar çok ısındı', `Sıcaklık ${Math.round(max)}°C. Ağır uygulamaları kapatıp soğumasını bekle.`);
    }
  }

  function onSample(s) {
    const { data } = ctx;
    if ('wallpaper' in s) {
      // Masa'nın kendi resmi değilse kullanıcının duvar kağıdıdır, kapanışta geri konur.
      const own = /masa-duvar/i.test(s.wallpaper || '');
      const first = lastWall == null;
      const wasOwn = !first && /masa-duvar/i.test(lastWall);
      lastWall = s.wallpaper || '';
      if (!own) {
        const saved = data.originalWallpaper;
        data.originalWallpaper = s.wallpaper;
        writeRestore();
        if (ctx.wantsScene()) {
          // Masa'nın resmi dururken kullanıcı kendi duvar kağıdını koydu: Masa kendi arka planını kapatır, onunkini ezmez.
          if (wasOwn) backgroundOff('kullanıcı duvar kağıdını değiştirdi', s.wallpaper);
          // Masa kapalıyken değiştirdi: kapanışta geri konan resim (geri.txt) yerinde değil.
          else if (first && saved != null && !ctx.dev && !sameFile(saved, s.wallpaper)) backgroundOff('Masa kapalıyken duvar kağıdı değişmiş', s.wallpaper);
        }
        ctx.persist();
      } else if (!ctx.wantsScene() && !ctx.dev && data.originalWallpaper != null) {
        // Arka plan kapalı ama Masa'nın resmi duruyor (eski hedef dosyasından kalma): kullanıcının resmi geri konur.
        ctx.log(`Masa arka planı kapalıyken Masa resmi duruyordu, eski duvar kağıdı geri konuyor: ${data.originalWallpaper}`);
        applyWallpaper(data.originalWallpaper);
      }
      return;
    }
    const now = Date.now();
    const secs = Math.min((now - lastCount) / 1000, 10);
    lastCount = now;
    live.status = 'ok';
    fails = 0;
    if (s.busy) { busy = s.busy; ctx.notch?.onBusy(busy); ctx.dock?.onBusy(busy); }
    if (s.fg) { fgExe = s.fg.exe || ''; fgName = s.fg.name || ''; }
    if (s.fg && s.fg.exe !== 'Masa' && !ctx.flags.locked && powerMonitor.getSystemIdleTime() < IDLE_LIMIT) {
      store.addUsage(data, s.fg.name, secs);
    }
    if (s.top) live.top = s.top;
    if ('cpuTotal' in s) live.cpuTotal = s.cpuTotal;
    if ('temp' in s) {
      // { value, source: sensor|zone, zone, gpu, gpuSource } (Sampler.cs Temperature); eski yardımcı yalnız value/source.
      const t = s.temp || {};
      // Sabit/sahte ısı bölgesi (store.tempTrust) hiçbir yere gitmez: live.temp boş, live.tempStuck true.
      const ok = trust(t, live.cpuTotal, Date.now());
      live.temp = t.value == null || !ok ? null : { value: t.value, source: t.source, zone: t.zone };
      live.tempStuck = t.value != null && !ok;
      if (t.gpu != null) { helperGpu = true; live.gpuTemp = Math.round(t.gpu); live.gpuSource = t.gpuSource; } else if (helperGpu) live.gpuTemp = null;
      checkHeat();
    }
    // Durum yalnız kartlarda görünen bir şey değiştiyse dağıtılır: ekran süresi dakikası, sistem kartı açıksa işlemci
    // ve en çok güç kullanan uygulama, sıcaklık (derece). Eskiden her ölçümde (2 sn) bütün pencerelere gidiyordu.
    const usage = Math.floor(store.today(data).reduce((a, r) => a + r.secs, 0) / 60);
    const sig = JSON.stringify([usage, live.status, panel.top ? [Math.round(live.cpuTotal), live.top[0]?.name, Math.round(live.top[0]?.cpu || 0)] : 0,
      Math.round(live.temp?.value ?? -1), !!live.tempStuck, live.gpuTemp]);
    if (sig !== lastSig) { lastSig = sig; ctx.pushState(); }
  }
  let lastSig = '';
  let fgName = ''; // öndeki uygulamanın ekran süresindeki adı (çentiğin Şu an sayfası)
  let fgExe = ''; // öndeki uygulamanın exe adı (Claude Code bildirimi: terminal öndeyse gösterilmez)

  // Kartlar penceresinin tutamacı dosyayla verilir: pencere yeniden kurulunca yardımcı yeniden başlatılmaz.
  // 2. satır Düzen modu ("edit": pencere öne gelebilir), sonraki satırlar kart alanları (ekran pikseli, "sol üst sağ
  // alt"): yardımcı masaüstü simgelerini bu alanların altından çeker (sampler.ps1 DesktopIcons).
  const hwndFile = () => ctx.userFile('pencere.txt');
  // Bayraklar (Sampler.cs ReadPanel): edit Düzen modu, icons simgeleri kartların altından çek, top sistem kartı
  // görünüyor (süreç listesi + sık sıcaklık), quiet kartlar görünmüyor (ses seviyesi ölçülmez), lite hafif mod.
  const panel = { edit: false, icons: false, top: true, quiet: false, lite: false, cards: [] };
  let written = '';
  let hwndRetry = null;
  function writeHwnd() {
    const win = ctx.win.panels;
    if (!win || win.isDestroyed()) return;
    const flags = ['edit', 'icons', 'top', 'quiet', 'lite'].filter((k) => panel[k]).join(' ');
    const text = [win.getNativeWindowHandle().readBigUInt64LE(0).toString(), flags,
      ...panel.cards.map((r) => r.join(' ')),
      ...extra.filter((w) => !w.isDestroyed()).map((w) => `x ${w.getNativeWindowHandle().readBigUInt64LE(0)}`)].join('\n');
    if (text === written) return;
    // Önce geçici dosya, sonra yer değiştirme: yardımcı (ve testler) yarım yazılmış dosyayı okumasın.
    try {
      const tmp = `${hwndFile()}.tmp`;
      fs.writeFileSync(tmp, text);
      try { fs.renameSync(tmp, hwndFile()); } catch { fs.writeFileSync(hwndFile(), text); } // okunurken yer değişemezse
      written = text;
    } catch (e) {
      // Yardımcı o an dosyayı okuyorsa (EBUSY) kısa süre sonra yeniden denenir; günlüğe yalnız başka hatalar yazılır.
      if (e.code === 'EBUSY' || e.code === 'EPERM') { clearTimeout(hwndRetry); hwndRetry = setTimeout(writeHwnd, 300); } else ctx.log(`pencere tutamacı yazılamadı: ${e.message}`);
    }
  }
  // Masaüstüne bağlanacak başka pencereler (ikinci ekran, main/screen2.js): "x <tutamaç>" satırları.
  let extra = [];
  function setExtra(list) { extra = Array.isArray(list) ? list : []; writeHwnd(); }
  function setPanel(info) {
    for (const k of ['edit', 'icons', 'top', 'quiet', 'lite']) if (k in info) panel[k] = !!info[k];
    if (Array.isArray(info.cards)) panel.cards = info.cards;
    writeHwnd();
  }

  // Kartlar penceresi (yeniden) yüklendi: yardımcı çalışıyorsa yalnız yeni pencereyi bağlar, değilse başlar.
  function attach() {
    writeHwnd();
    if (!helper) start();
  }

  function onLine(j) {
    if ('media' in j || 'lv' in j) ctx.media.onLine(j);
    else if ('ping' in j) { pings = Date.now(); ctx.feeds.onPing(j.ping); } else if ('audio' in j) ctx.mixer?.onAudio(j.audio);
    else if ('windows' in j) { const w = waiters.shift(); if (w) w(j.windows); } else if (!answer(j)) onSample(j);
  }
  // Komut kanalı (yalnız exe; PowerShell yedeğinde yok): satır satır, sekmeyle ayrılmış (Commands.cs).
  const canCommand = () => !!helper?.native && !!helper.stdin?.writable;
  function command(...parts) {
    if (!canCommand()) return false;
    try { helper.stdin.write(`${parts.map((p) => String(p).replace(/[\t\r\n]/g, ' ')).join('\t')}\n`); return true; } catch { return false; }
  }
  // Pencere listesi: cevap gelene kadar en çok 1,5 sn beklenir.
  const waiters = [];
  function windowsList() {
    return new Promise((resolve) => {
      if (!command('windows')) return resolve(null);
      let done = false;
      const fn = (list) => { if (!done) { done = true; resolve(list); } };
      waiters.push(fn);
      setTimeout(() => { const i = waiters.indexOf(fn); if (i >= 0) waiters.splice(i, 1); fn(null); }, 1500);
    });
  }
  // Çentik/dock komutları (Sistem.cs): cevap satırının anahtarı beklenir ({"radios":…}, {"wifi":…}…). Yardımcı yoksa
  // ya da süre dolarsa null döner.
  const ASK_KEYS = ['radios', 'bright', 'btdevs', 'dockwin', 'wifi', 'wifistatus', 'wificonnect'];
  const asks = new Map(); // anahtar → [resolve]
  function ask(key, ms, ...parts) {
    return new Promise((resolve) => {
      if (!ASK_KEYS.includes(key) || !command(...parts)) return resolve(null);
      let done = false;
      const fn = (v) => { if (!done) { done = true; resolve(v); } };
      if (!asks.has(key)) asks.set(key, []);
      asks.get(key).push(fn);
      setTimeout(() => { const l = asks.get(key) || []; const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); fn(null); }, ms);
    });
  }
  function answer(j) {
    for (const k of ASK_KEYS) {
      if (!(k in j)) continue;
      const l = asks.get(k) || [];
      asks.set(k, []);
      for (const fn of l) fn(j[k]);
      return true;
    }
    return false;
  }
  let pings = 0; // yardımcı ping gönderiyorsa (exe ve yeni sampler.ps1) main.js ping.exe açmaz
  const pingFresh = () => Date.now() - pings < 25000;

  function stop() {
    const old = helper;
    helper = null;
    if (old) try { old.kill(); } catch {}
  }

  function start() {
    stop();
    if (process.platform !== 'win32') {
      helper = require('../mock')(onSample);
      return;
    }
    writeHwnd();
    lastWall = null;
    if (!ctx.dev && !ctx.wantsScene()) clearTarget();
    const music = !!ctx.data.settings.music;
    // Geliştirme kopyasında hedef/geri dosyası verilmez: yardımcı duvar kağıdına hiç dokunmaz.
    const common = ['-ParentPid', String(process.pid), '-Target', ctx.dev ? '' : ctx.userFile('hedef.txt'),
      '-Restore', ctx.dev ? '' : ctx.userFile('geri.txt'), '-HwndFile', hwndFile()];
    const exe = ctx.helper('masa-yardimci.exe');
    const native = exeFails < 2 && !process.env.MASA_PS_HELPER && fs.existsSync(exe);
    const child = native
      ? spawn(exe, [...common, ...(music ? ['-Media', '-MediaCommand', ctx.media.commandFile()] : [])],
        { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }) // girdi: Masa'nın komutları (Commands.cs)
      : spawn('powershell.exe', [
        '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', ctx.helper('sampler.ps1'), ...common,
        ...(music ? ['-MediaScript', ctx.helper('media.ps1'), '-MediaCommand', ctx.media.commandFile()] : []),
      ], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    child.native = native;
    if (native) child.stdin.on('error', () => {}); // süreç kapanırken yazılan komut hata vermesin
    started = Date.now();
    helper = child;
    ctx.media.reset();
    readline.createInterface({ input: child.stdout }).on('line', (line) => {
      if (!line.trim()) return;
      let j;
      try { j = JSON.parse(line); } catch { ctx.log(`okunamayan satır: ${line.slice(0, 200)}`); return; }
      try { onLine(j); } catch (e) { ctx.guard.report('yardımcı satırı işlenemedi', e); }
    });
    child.stderr.on('data', (d) => ctx.log(String(d).trim()));
    // Exe hiç açılamadı ya da ilk 20 saniyede kapandıysa (antivirüs engeli vb.) sayılır; iki kezden sonra PowerShell.
    const exeFailed = () => {
      if (!child.native || Date.now() - started > 20000) return;
      exeFails++;
      if (exeFails === 2) ctx.log('yardımcı exe çalışmadı, PowerShell yardımcısına geçiliyor');
    };
    child.on('error', (e) => {
      ctx.log(`başlatılamadı: ${e.message}`);
      exeFailed();
      // Açılamayan süreçte 'exit' gelmeyebilir: yeniden deneme buradan (exe iki kez açılamadıysa PowerShell'le).
      if (helper === child && !ctx.flags.quitting) { helper = null; setTimeout(() => { if (!helper) start(); }, 1000); }
    });
    child.on('exit', (code) => {
      if (helper !== child || ctx.flags.quitting) return;
      ctx.log(`yardımcı kapandı: ${code}`);
      exeFailed();
      fails++;
      if (fails >= 3) {
        live.status = 'failed';
        ctx.pushState();
        ctx.notify('Masa ölçüm yapamıyor', 'Arka plan yardımcısı başlamadı. Antivirüs engellemiş olabilir.');
      }
      setTimeout(() => { if (helper === child) start(); }, Math.min(5000 * fails, 60000));
    });
  }

  // Ekran kartı sıcaklığı (nvidia-smi): her sorgu ayrı bir süreç açar ve uyuyan harici ekran kartını uyandırabilir.
  // Yalnız sistem kartı görünürken ya da bilgisayar yükteyken (işlemci %25+, tam ekran uygulama: ısınma uyarısı
  // için) 30 sn'de bir; pilde ve hafif modda yükte değilse hiç.
  let gpuMissing = false;
  function gpuWanted() {
    if (gpuMissing || helperGpu || ctx.flags.locked) return false;
    const loaded = (live.cpuTotal || 0) >= 25 || [2, 3, 4].includes(busy.quns);
    if (loaded) return true;
    if (ctx.lite() || powerMonitor.isOnBatteryPower()) return false;
    return panel.top && !panel.quiet;
  }
  function pollGpu() {
    if (process.platform !== 'win32') return;
    const timer = setInterval(() => {
      if (!gpuWanted()) { if (!panel.top) live.gpuTemp = null; return; }
      execFile('nvidia-smi', ['--query-gpu=temperature.gpu', '--format=csv,noheader,nounits'], { windowsHide: true, timeout: 3000 }, (err, out) => {
        if (err) {
          if (err.code === 'ENOENT') { gpuMissing = true; clearInterval(timer); }
          return;
        }
        const v = Number.parseInt(out, 10);
        if (Number.isFinite(v)) { live.gpuTemp = v; checkHeat(); }
      });
    }, 30000);
  }

  return {
    live,
    ask,
    get busy() { return busy; },
    start,
    stop,
    attach,
    setPanel,
    setExtra,
    restart: () => { if (helper) start(); },
    running: () => !!helper,
    native: () => !!helper?.native,
    pid: () => helper?.pid || 0,
    pollGpu,
    pingFresh,
    command,
    canCommand,
    windowsList,
    fgExe: () => fgExe,
    fgName: () => fgName,
    writeRestore,
    applyWallpaper,
    onSample, // testler için
    resetCount: () => { lastCount = Date.now(); },
  };
}

module.exports = { createSampler };
