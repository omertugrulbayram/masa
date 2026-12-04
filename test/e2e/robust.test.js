// Sağlamlık: Masa'nın gerçek hayatta karşılaşacağı aksilikler. Ekran değişir (görev çubuğu, ölçek, ikinci ekran),
// Explorer yeniden başlar ve kartlar penceresi kapanır, arka plan yardımcısı ölür, bilgisayar uyur/kilitlenir,
// veri dosyası bozulur, Masa çöker ve geride PowerShell kalmamalıdır. Hepsi geçici veri klasörüyle; kurulu Masa'ya,
// duvar kağıdına ve kilit ekranına dokunmaz. Birkaç saniye masaüstünde pencere görünür.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { _electron: electron } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const SETTLE = 200; // MASA_DISPLAY_MS
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const win32 = process.platform === 'win32';

async function until(what, fn, ms = 20000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`zaman aşımı: ${what}`);
    await sleep(150);
  }
}

const onWindow = (app, page, fn, arg) => app.evaluate(({ BrowserWindow }, [page, src, arg]) => {
  const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes(page));
  if (!w) return null;
  return new Function('w', 'arg', `return (${src})(w, arg)`)(w, arg);
}, [page, fn.toString(), arg]);

const cardCount = (app) => onWindow(app, 'scene.html', (w) => (w.webContents.isLoading() || w.webContents.isCrashed()
  ? 0 : w.webContents.executeJavaScript('document.querySelectorAll("[data-card]").length')));
const windowIds = (app, page) => app.evaluate(({ BrowserWindow }, page) => BrowserWindow.getAllWindows()
  .filter((w) => !w.isDestroyed() && w.webContents.getURL().includes(page)).map((w) => w.id), page);

// Masa'nın ölçüm yardımcısı süreçleri: [pid]. Normalde masa-yardimci.exe; exe yoksa yedek yol sampler.ps1.
function helpers(parent) {
  const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    `Get-CimInstance Win32_Process -Filter "Name='masa-yardimci.exe' OR Name='powershell.exe'" | Where-Object { ($_.Name -eq 'masa-yardimci.exe' -or $_.CommandLine -like '*helper*sampler.ps1*')${parent ? ` -and $_.ParentProcessId -eq ${parent}` : ''} } | ForEach-Object { $_.ProcessId }`,
  ], { encoding: 'utf8', windowsHide: true });
  return out.split(/\s+/).filter(Boolean).map(Number);
}
const helpersOf = (parent) => helpers(parent);
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

async function launch(dir, env = {}) {
  return electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir, MASA_DISPLAY_MS: String(SETTLE), MASA_WALL_CLOSE_MS: '600000', ...env } });
}

async function shut(app) {
  if (!app || shut.done.has(app)) return;
  shut.done.add(app);
  let proc = null;
  try { proc = app.process(); } catch { /* bağlantı kopmuş: süreç zaten ölü */ }
  await Promise.race([(async () => {
    await app.evaluate(({ app: a }) => a.quit()).catch(() => {});
    await app.close().catch(() => {});
  })(), sleep(5000)]);
  if (proc && proc.exitCode === null) { try { proc.kill(); } catch { /* kapanmış */ } }
  await sleep(500);
}
shut.done = new WeakSet();

// Ayar, kartlar sayfasının kendi köprüsünden (preload) değiştirilir: gerçek ayar penceresiyle aynı yol.
const setSetting = (app, key, value) => onWindow(app, 'scene.html', (w, [k, v]) => w.webContents.executeJavaScript(`window.masa.setSetting(${JSON.stringify(k)}, ${JSON.stringify(v)}).then(() => true)`), [key, value]);
const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'masa-e2e-'));
const readLog = (dir) => { try { return fs.readFileSync(path.join(dir, 'yardimci.log'), 'utf8'); } catch { return ''; } };
const onboarded = (dir) => fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify({ v: 3, onboarded: true, settings: { hidden: ['limits'] } }));

test('ekran değişir, pencere kapanır, yardımcı ölür, bilgisayar uyur: Masa toparlanır', { timeout: 150000 }, async (t) => {
  const dir = tempDir();
  onboarded(dir);
  const log = () => readLog(dir);
  const rebuilds = () => (log().match(/ekran değişti/g) || []).length;
  const app = await launch(dir);
  t.after(() => shut(app));
  try {
    const cards = await until('kartlar', () => cardCount(app));
    const parent = await app.evaluate(() => process.pid);

    // Tek yardımcı: müzik ölçüm yardımcısının içinde okunur; arkada PowerShell betiği kalmaz.
    let helper = 0;
    if (win32) {
      const list = await until('yardımcı', () => { const l = helpersOf(parent); return l.length ? l : null; });
      assert.equal(list.length, 1, `tek yardımcı olmalı: ${list}`);
      helper = list[0];
      const all = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
        `@(Get-CimInstance Win32_Process -Filter "ParentProcessId=${parent} AND Name='powershell.exe'" | Where-Object { $_.CommandLine -like '*.ps1*' -and $_.CommandLine -notlike '*lockscreen*' }).Count`,
      ], { encoding: 'utf8', windowsHide: true }).trim();
      assert.equal(all, process.env.MASA_PS_HELPER ? '1' : '0', 'ayrı bir müzik PowerShell süreci kalmamalı');
    }
    const hwndFile = path.join(dir, 'pencere.txt');
    // 1. satır tutamaç; sonrakiler Düzen modu ve kart alanları (sampler.js writeHwnd).
    const fileHwnd = () => fs.readFileSync(hwndFile, 'utf8').split(/\r?\n/)[0];
    const panelHwnd = () => onWindow(app, 'scene.html', (w) => w.getNativeWindowHandle().readBigUInt64LE(0).toString());
    if (win32) assert.equal(fileHwnd(), await panelHwnd());

    // Ana ekranı taklit eder: görev çubuğu büyüdü (yalnız çalışma alanı) ya da ölçek değişti.
    const fakeDisplay = (change) => app.evaluate(({ screen }, change) => {
      globalThis.__realPrimary ||= screen.getPrimaryDisplay.bind(screen);
      const real = globalThis.__realPrimary;
      screen.getPrimaryDisplay = () => {
        const d = real();
        if (change === 'taskbar') return { ...d, workArea: { ...d.workArea, height: d.workArea.height - 120 } };
        if (change === 'scale') return { ...d, scaleFactor: d.scaleFactor + 0.25 };
        return d;
      };
      return true;
    }, change);
    const emit = (ev, times = 1) => app.evaluate(({ screen }, [ev, times]) => {
      for (let i = 0; i < times; i++) screen.emit(ev, {}, screen.getPrimaryDisplay(), ['workArea']);
      return true;
    }, [ev, times]);
    const settle = () => sleep(SETTLE + 600);

    // Kartlar penceresinin çalışma alanına göre yeri (ölçekli ekranda Windows birkaç piksel yuvarlayabilir).
    const fit = () => app.evaluate(({ BrowserWindow, screen }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes('scene.html'));
      const b = w.getBounds();
      const a = screen.getPrimaryDisplay().workArea;
      return { top: b.y - a.y, bottom: a.y + a.height - (b.y + b.height), right: a.x + a.width - (b.x + b.width) };
    });
    const fitStart = await fit();

    // 1) Başka bir ekran takıldı, ana ekran aynı: hiçbir şey yeniden kurulmaz.
    const wallBefore = await windowIds(app, 'wall.html');
    const panelsBefore = await windowIds(app, 'scene.html');
    await emit('display-added');
    await settle();
    assert.equal(rebuilds(), 0, 'ana ekran değişmediyse yeniden kurulmamalı');
    assert.deepEqual(await windowIds(app, 'scene.html'), panelsBefore);

    // 2) Görev çubuğu: art arda 6 olay → tek yeniden kurulum, yalnız kartlar; duvar kağıdı yerinde.
    await fakeDisplay('taskbar');
    await emit('display-metrics-changed', 6);
    await until('kartlar yeniden kuruldu', () => rebuilds() === 1);
    await settle();
    assert.equal(rebuilds(), 1, 'art arda olaylar tek kurulum olmalı');
    assert.match(log(), /yeniden kuruluyor: kartlar\n/);
    assert.deepEqual(await windowIds(app, 'wall.html'), wallBefore, 'duvar kağıdı yeniden kurulmamalı');
    await until('kartlar geri geldi', async () => (await cardCount(app)) === cards);
    const now = await fit();
    // Kart genişliği çalışma alanının yüksekliğinden hesaplanır: sağ kenar ölçekli ekranda 1-2 piksel kayabilir.
    assert.ok(now.top === fitStart.top && now.bottom === fitStart.bottom && Math.abs(now.right - fitStart.right) <= 2,
      `kartlar yeni çalışma alanına açılıştaki gibi oturmalı: ${JSON.stringify({ now, fitStart })}`);

    // 3) Ölçek değişti: duvar kağıdı da yeniden çizilir.
    await fakeDisplay('scale');
    await emit('display-metrics-changed', 3);
    await until('ölçek değişikliği', () => rebuilds() === 2);
    assert.match(log(), /yeniden kuruluyor: duvar kağıdı, kartlar/);
    assert.notDeepEqual(await windowIds(app, 'wall.html'), wallBefore);
    await until('kartlar geri geldi (ölçek)', async () => (await cardCount(app)) === cards);

    // 4) Ekran eski hâline döndü.
    await fakeDisplay(null);
    await emit('display-removed');
    await until('eski ekran', () => rebuilds() === 3);
    await until('kartlar geri geldi (eski ekran)', async () => (await cardCount(app)) === cards);

    // Yardımcı bu sürede yeniden başlatılmadı, yeni kartlar penceresini bağladı.
    if (win32) {
      assert.deepEqual(helpersOf(parent), [helper], 'ekran değişince yardımcı yeniden başlamamalı');
      await until('yeni pencere tutamacı', async () => fileHwnd() === await panelHwnd());
    }

    // 5) Explorer yeniden başladı, Windows kartlar penceresini kapattı: kendiliğinden yeniden kurulur.
    await onWindow(app, 'scene.html', (w) => { w.destroy(); return true; });
    await until('beklenmedik kapanış günlüğü', () => /kartlar penceresi beklenmedik şekilde kapandı/.test(log()));
    await until('kartlar yeniden kuruldu (explorer)', async () => (await cardCount(app)) === cards);
    if (win32) {
      await until('yeni pencere tutamacı (explorer)', async () => fileHwnd() === await panelHwnd());
      assert.deepEqual(helpersOf(parent), [helper]);
    }

    // 6) Yardımcı öldü (antivirüs, görev yöneticisi): günlüğe yazılır, yenisi başlar, ölçüm sürer.
    if (win32) {
      process.kill(helper);
      await until('yardımcı kapandı günlüğü', () => /yardımcı kapandı/.test(log()));
      const next = await until('yeni yardımcı', () => { const l = helpersOf(parent); return l.length === 1 && l[0] !== helper ? l[0] : null; });
      assert.ok(alive(next));
      helper = next;
      // Yeni yardımcı ayakta kalıyor (yeniden başlama döngüsüne girmedi).
      await sleep(3000);
      assert.deepEqual(helpersOf(parent), [helper], 'yeni yardımcı kalıcı olmalı');
    }

    // 7) Uyku, uyanma, kilit: hata yok, kartlar yerinde.
    await app.evaluate(({ powerMonitor }) => {
      for (const ev of ['suspend', 'resume', 'lock-screen', 'unlock-screen']) powerMonitor.emit(ev);
      return true;
    });
    await sleep(1000);
    assert.equal(await cardCount(app), cards);

    // 8) Müzik kapatılıp açılır: yardımcı müzik betiğiyle/onsuz yeniden başlar, yine tek süreç kalır.
    if (win32) {
      for (const on of [false, true]) {
        await setSetting(app, 'music', on);
        const next = await until(`müzik ${on ? 'açık' : 'kapalı'} yardımcı`, () => {
          const l = helpersOf(parent);
          return l.length === 1 && l[0] !== helper ? l[0] : null;
        });
        helper = next;
        const cmd = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
          `(Get-CimInstance Win32_Process -Filter "ProcessId=${helper}").CommandLine`], { encoding: 'utf8', windowsHide: true });
        assert.equal(/-Media(Script)?\s/.test(cmd), on, `müzik ${on}: ${cmd}`);
      }
    }

    assert.doesNotMatch(log(), /sayfasında hata|yakalanmayan|ekran değişikliği:|işlenemedi|okunamayan satır/, log());
  } finally {
    await shut(app);
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }); } catch { /* Electron alt süreçleri geçici klasörü geç bırakabilir; temizlik testin konusu değil */ }
  }
});

test('bozuk veri dosyasıyla açılır, eskisini saklar', { timeout: 60000 }, async (t) => {
  const dir = tempDir();
  fs.writeFileSync(path.join(dir, 'veri.json'), '{"v":3,"onboarded":true,"todos":[{"te');
  const app = await launch(dir);
  t.after(() => shut(app));
  try {
    assert.ok(await until('kartlar', () => cardCount(app)) >= 10);
    assert.equal(fs.readFileSync(path.join(dir, 'veri.json.bozuk'), 'utf8'), '{"v":3,"onboarded":true,"todos":[{"te');
    // Yeni dosya geçerli JSON olarak yazılır.
    await setSetting(app, 'theme', 'ocean');
    await until('yeni veri yazıldı', () => {
      try { return JSON.parse(fs.readFileSync(path.join(dir, 'veri.json'), 'utf8')).settings.theme === 'ocean'; } catch { return false; }
    });
    assert.doesNotMatch(readLog(dir), /yakalanmayan/);
  } finally {
    await shut(app);
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }); } catch { /* Electron alt süreçleri geçici klasörü geç bırakabilir; temizlik testin konusu değil */ }
  }
});

// 3.81.7 adayında açılış çöküşü: önbellek modül kurulurken (kullanıcı verisi yüklenmeden) okunuyordu ve yalnız
// önbellek dosyası VARKEN patlıyordu (boş test klasöründe görünmedi). İnternet yokken kartlar önbellekten dolmalı.
test('önbellek doluyken ve internet yokken açılır, kartlar eldeki veriyle dolar', { timeout: 60000 }, async (t) => {
  const dir = tempDir();
  onboarded(dir);
  const now = Date.now();
  const day = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const later = new Date(now + 5 * 86400000);
  const put = (name, data) => {
    fs.mkdirSync(path.join(dir, 'onbellek'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'onbellek', `${name}.json`), JSON.stringify({ at: now, data }));
  };
  put('hava', { city: 'İstanbul', day: day(new Date()), weather: { city: 'İstanbul', temp: 7, code: 2, isDay: true, max: 9, min: 4, sunrise: '', sunset: '', days: [] } });
  put('kur', { usd: { v: 51, ch: 0.1 }, eur: { v: 55, ch: 0.1 }, gold: { v: 6000, ch: 0.1 }, at: now });
  put('firsatlar', { epic: [{ id: 'epic:test', title: 'Önbellek Oyunu', url: 'https://store.epicgames.com/tr/p/x', imgUrl: '', start: now - 86400000, end: now + 86400000, was: 100 }], steam: [] });
  put('etkinlikler', [{ id: 9001, title: 'Önbellek Etkinliği', start_date: day(later), end_date: day(later), city: 'İstanbul', cat: '', deadline: '', slug: 'onbellek', ucret: 'ücretsiz', katilim: 'yüz yüze' }]);
  // Ölü proxy: Chromium istekleri (net.fetch) hiçbir yere çıkamaz.
  const app = await electron.launch({ args: ['.', '--proxy-server=127.0.0.1:9'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir, MASA_DISPLAY_MS: String(SETTLE), MASA_WALL_CLOSE_MS: '600000' } });
  t.after(() => shut(app));
  try {
    assert.ok(await until('kartlar', () => cardCount(app)) >= 10);
    const text = (sel) => onWindow(app, 'scene.html', (w, s) => w.webContents.executeJavaScript(`document.querySelector(${JSON.stringify(s)})?.textContent || ''`), sel);
    await until('fırsatlar önbellekten', async () => (await text('#deals')).includes('Önbellek Oyunu'));
    await until('etkinlikler önbellekten', async () => (await text('#etkinlik')).includes('Önbellek Etkinliği'));
    assert.doesNotMatch(readLog(dir), /yakalanmayan/);
  } finally {
    await shut(app);
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }); } catch { /* Electron alt süreçleri geçici klasörü geç bırakabilir; temizlik testin konusu değil */ }
  }
});

test('Masa çökerse arka planda PowerShell kalmaz', { timeout: 60000, skip: !win32 && 'yalnız Windows' }, async (t) => {
  const dir = tempDir();
  onboarded(dir);
  const app = await launch(dir);
  t.after(() => shut(app));
  try {
    await until('kartlar', () => cardCount(app));
    const parent = await app.evaluate(() => process.pid);
    const [helper] = await until('yardımcı', () => { const l = helpersOf(parent); return l.length ? l : null; });
    // Ana süreç kapanma fırsatı bulmadan ölür (görev yöneticisinden sonlandırma gibi).
    process.kill(parent, 'SIGKILL');
    await until('yardımcı kendiliğinden çıktı', () => !alive(helper), 15000);
  } finally {
    await shut(app);
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }); } catch { /* Electron alt süreçleri geçici klasörü geç bırakabilir; temizlik testin konusu değil */ }
  }
});
