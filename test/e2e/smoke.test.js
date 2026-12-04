// Uçtan uca duman testi: `npm run test:e2e`. Masa'yı kaynaktan, boş ve geçici bir veri klasörüyle açar
// (kurulu Masa'ya, duvar kağıdına, kilit ekranına dokunmaz). Birkaç saniye masaüstünde pencere görünür.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function until(what, fn, ms = 20000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`zaman aşımı: ${what}`);
    await sleep(250);
  }
}

// Ana süreçte, adresi verilen sayfanın penceresi üzerinde çalışır.
const onWindow = (app, page, fn, arg) => app.evaluate(({ BrowserWindow }, [page, src, arg]) => {
  const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes(page));
  if (!w) return null;
  return new Function('w', 'arg', `return (${src})(w, arg)`)(w, arg);
}, [page, fn.toString(), arg]);

// Pencerelerin sayfası, süreç numarası, çökmüş mü, yükleniyor mu: hata ayıklamak için tek satır.
const windowsInfo = (app) => app.evaluate(({ BrowserWindow }) => JSON.stringify(BrowserWindow.getAllWindows().map((w) => ({
  page: w.webContents.getURL().split('/').pop().split('?')[0], pid: w.webContents.getOSProcessId(),
  crashed: w.webContents.isCrashed(), loading: w.webContents.isLoading(), visible: w.isVisible(),
}))));

const cardCount = (app) => onWindow(app, 'scene.html', (w) => (w.webContents.isLoading() || w.webContents.isCrashed()
  ? 0 : w.webContents.executeJavaScript('document.querySelectorAll("[data-card]").length')));

test('Masa açılır, kartlar çizilir, çöken sayfa kendini toparlar', { timeout: 90000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-e2e-'));
  const log = () => { try { return fs.readFileSync(path.join(dir, 'yardimci.log'), 'utf8'); } catch { return ''; } };
  const app = await electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir } });
  t.after(() => shut(app)); // test zaman aşımına uğrarsa finally çalışmaz; uygulama yine kapansın
  try {
    // Kartlar sayfası yüklendi, kartlar DOM'da.
    const cards = await until('kartlar', () => cardCount(app));
    assert.ok(cards >= 10, `kart sayısı: ${cards}`);
    // Görünmez duvar kağıdı penceresi de açık.
    const urls = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.webContents.getURL().split('/').pop().split('?')[0]));
    for (const page of ['scene.html', 'wall.html']) assert.ok(urls.includes(page), `${page} yok: ${urls}`);
    // İlk durum kaydedildi (veri dosyası varsayılanlarla oluştu).
    await until('veri.json', () => fs.existsSync(path.join(dir, 'veri.json')));

    // Sayfa çöker → günlüğe yazılır → yeniden yüklenir → kartlar geri gelir.
    const before = await windowsInfo(app);
    const pid = JSON.parse(before).find((w) => w.page === 'scene.html').pid;
    await onWindow(app, 'scene.html', (w) => { w.webContents.forcefullyCrashRenderer(); return true; });
    // forcefullyCrashRenderer 3 sn içinde çökertmezse süreç doğrudan öldürülür (yaşıyorsa).
    const fast = await until('çökme', () => /kartlar sayfası kapandı/.test(log()), 3000).catch(() => false);
    if (!fast) await app.evaluate((_e, p) => { try { process.kill(p); } catch { /* kapanmış */ } return true; }, pid);
    const crashed = await until('çökme günlüğü', () => /kartlar sayfası kapandı/.test(log())).catch(() => false);
    if (!crashed) {
      const after = await windowsInfo(app).catch((x) => x.message);
      const sameProcess = JSON.parse(after).find((w) => w.page === 'scene.html')?.pid === pid;
      // Bazen iki yöntem de süreci kapatmıyor (aynı pid, crashed: false): GitHub'ın Windows makinesinde her zaman, kendi
      // makinede testler paralel koşarken ara sıra. Süreç kapandı ama günlük yazılmadıysa hata. Süreç hiç kapanmadıysa
      // Masa'nın toparlanması yine sınanır: Chromium'un çökme olayı taklit edilir (guard.js aynı yoldan yeniden yükler).
      if (!sameProcess) assert.fail(`zaman aşımı: çökme günlüğü\nönce: ${before}\nsonra: ${after}\ngünlük:\n${log().split('\n').slice(-25).join('\n')}`);
      t.diagnostic(`kartlar süreci kapatılamadı, çökme olayı taklit ediliyor (önce ${before}, sonra ${after})`);
      await onWindow(app, 'scene.html', (w) => w.webContents.executeJavaScript('window.__e2eEski = 1'));
      await onWindow(app, 'scene.html', (w) => { w.webContents.emit('render-process-gone', {}, { reason: 'crashed', exitCode: -1 }); return true; });
      await until('çökme günlüğü (taklit)', () => /kartlar sayfası kapandı: crashed/.test(log()));
      await until('sayfa yeniden yüklendi', () => onWindow(app, 'scene.html', (w) => (w.webContents.isLoading() ? false
        : w.webContents.executeJavaScript('window.__e2eEski === undefined'))));
    }
    const again = await until('yeniden yüklenen kartlar', () => cardCount(app));
    assert.equal(again, cards);

    // Sayfalarda JavaScript hatası yok.
    assert.doesNotMatch(log(), /sayfasında hata|yakalanmayan/, log());
    // Sayfadaki hata günlüğe düşer.
    await onWindow(app, 'scene.html', (w) => w.webContents.executeJavaScript('console.error("e2e-deneme-hatası"); true'));
    await until('sayfa hatası günlüğü', () => /kartlar sayfasında hata: e2e-deneme-hatası/.test(log()));
  } finally {
    await shut(app);
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }); } catch { /* Electron alt süreçleri geçici klasörü geç bırakabilir; temizlik testin konusu değil */ }
  }
});

// Uygulamayı kapatır; kapanmazsa (çökme denemesinden sonra CI'da olabiliyor) en çok 5 sn sonra süreci öldürür.
// Kapanmayan Electron yüzünden test süreci bitmiyor, CI işi 6 saat asılı kalıyordu.
async function shut(app) {
  if (!app || shut.done.has(app)) return;
  shut.done.add(app);
  const proc = app.process();
  await Promise.race([
    (async () => {
      await app.evaluate(({ app: a }) => a.quit()).catch(() => {});
      await app.close().catch(() => {});
    })(),
    sleep(5000),
  ]);
  if (proc.exitCode === null) { try { proc.kill(); } catch { /* kapanmış */ } }
  await sleep(500);
}
shut.done = new WeakSet();
