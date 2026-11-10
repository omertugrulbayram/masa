// Kartlar sayfası, uçtan uca: günün şiiri görünür ve ↻ ile değişir; odak başlayınca kartlar çekilir, büyük sayaç
// çıkar, bitince geri gelir; "şimdi yap" gün sonu kartpostalını PNG olarak veri klasörüne yazar.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('şiir kartı, odak sahnesi, kartpostal', { timeout: 120000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-e2e-'));
  fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify({ v: 3, onboarded: true, settings: {} }));
  const app = await electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir, MASA_FINDER_ROOTS: dir } });
  try {
    let scene = null;
    for (let i = 0; i < 80 && !scene; i++) { scene = app.windows().find((w) => w.url().includes('scene.html')); if (!scene) await sleep(250); }
    assert.ok(scene, 'kartlar sayfası açılmadı');
    const opts = { polling: 100, timeout: 15000 };

    // Günün şiiri: dört dize ve şair; ↻ başka bir dörtlüğe geçer.
    await scene.waitForFunction(() => !document.getElementById('poem').hidden && document.querySelectorAll('#poemLines p').length === 4, null, opts);
    assert.ok((await scene.textContent('#poemBy')).trim().length > 2, 'şair adı');
    const first = await scene.textContent('#poemLines');
    await scene.evaluate(() => window.masa.poemNext());
    await scene.waitForFunction((t) => document.getElementById('poemLines').textContent !== t, first, opts);
    const data = JSON.parse(fs.readFileSync(path.join(dir, 'veri.json'), 'utf8'));
    assert.equal(data.poem.offset, 1);
    // Tema: varsayılan Masa camı; ◐ sırayla değiştirir, ayardan da seçilir; bilinmeyen tema reddedilir.
    assert.equal(await scene.getAttribute('#poem', 'data-theme'), 'masa');
    await scene.evaluate(() => document.getElementById('poemTheme').click());
    await scene.waitForFunction(() => document.getElementById('poem').dataset.theme === 'parsomen', null, opts);
    await scene.evaluate(() => window.masa.setSetting('poemTheme', 'gece'));
    await scene.waitForFunction(() => document.getElementById('poem').dataset.theme === 'gece', null, opts);
    assert.equal((await scene.evaluate(() => window.masa.setSetting('poemTheme', 'neon'))).ok, false);

    // Odak sahnesi: odak başlayınca kartlar çekilir ve tıklama almaz, oda ile büyük sayaç kalır.
    await scene.evaluate(() => window.masa.focus('start'));
    await scene.waitForFunction(() => document.body.classList.contains('focus-scene'), null, opts);
    await scene.waitForFunction(() => /^\d\d:\d\d$/.test(document.getElementById('fbLeft').textContent), null, opts);
    assert.equal(await scene.evaluate(() => window.getComputedStyle(document.getElementById('focusBig')).pointerEvents), 'auto');
    assert.equal(await scene.evaluate(() => window.getComputedStyle(document.getElementById('poem')).pointerEvents), 'none', 'çekilen kart tıklama almaz');
    await scene.evaluate(() => window.masa.focus('stop'));
    await scene.waitForFunction(() => !document.body.classList.contains('focus-scene'), null, opts);

    // Kartpostal: şimdi yap → veri klasöründe bugünün PNG'si (1600×1000).
    const res = await scene.evaluate(() => window.masa.postcardNow());
    assert.equal(res.ok, true);
    const d = new Date();
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const file = path.join(dir, 'kartpostallar', `${day}.png`);
    for (let i = 0; i < 60 && !fs.existsSync(file); i++) await sleep(250);
    assert.ok(fs.existsSync(file), 'kartpostal yazılmadı');
    const png = fs.readFileSync(file);
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1600, 1000]);
    for (let i = 0; i < 20 && JSON.parse(fs.readFileSync(path.join(dir, 'veri.json'), 'utf8')).postcard?.last !== day; i++) await sleep(250);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'veri.json'), 'utf8')).postcard.last, day);
  } finally {
    await app.evaluate(({ app: a }) => a.quit()).catch(() => {});
    await app.close().catch(() => {});
    await sleep(500);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  }
});
