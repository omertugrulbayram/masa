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

const cardCount = (app) => onWindow(app, 'scene.html', (w) => (w.webContents.isLoading() || w.webContents.isCrashed()
  ? 0 : w.webContents.executeJavaScript('document.querySelectorAll("[data-card]").length')));

test('Masa açılır, kartlar çizilir, çöken sayfa kendini toparlar', { timeout: 90000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-e2e-'));
  const log = () => { try { return fs.readFileSync(path.join(dir, 'yardimci.log'), 'utf8'); } catch { return ''; } };
  const app = await electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir } });
  try {
    // Kartlar sayfası yüklendi, kartlar DOM'da.
    const cards = await until('kartlar', () => cardCount(app));
    assert.ok(cards >= 10, `kart sayısı: ${cards}`);
    // Ayar penceresi ve görünmez duvar kağıdı penceresi de açık.
    const urls = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.webContents.getURL().split('/').pop().split('?')[0]));
    for (const page of ['scene.html', 'index.html', 'wall.html']) assert.ok(urls.includes(page), `${page} yok: ${urls}`);
    // İlk durum kaydedildi (veri dosyası varsayılanlarla oluştu).
    await until('veri.json', () => fs.existsSync(path.join(dir, 'veri.json')));

    // Sayfa çöker → günlüğe yazılır → yeniden yüklenir → kartlar geri gelir.
    await onWindow(app, 'scene.html', (w) => { w.webContents.forcefullyCrashRenderer(); return true; });
    await until('çökme günlüğü', () => /kartlar sayfası kapandı/.test(log()));
    const again = await until('yeniden yüklenen kartlar', () => cardCount(app));
    assert.equal(again, cards);

    // Sayfalarda JavaScript hatası yok.
    assert.doesNotMatch(log(), /sayfasında hata|yakalanmayan/, log());
    // Sayfadaki hata günlüğe düşer.
    await onWindow(app, 'scene.html', (w) => w.webContents.executeJavaScript('console.error("e2e-deneme-hatası"); true'));
    await until('sayfa hatası günlüğü', () => /kartlar sayfasında hata: e2e-deneme-hatası/.test(log()));
  } finally {
    await app.evaluate(({ app: a }) => a.quit()).catch(() => {});
    await app.close().catch(() => {});
    await sleep(500);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  }
});
