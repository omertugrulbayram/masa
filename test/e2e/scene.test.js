// Kartlar sayfası, uçtan uca: günün şiiri görünür ve ↻ ile değişir, parşömen kapalı rulo olarak durur ve tıklayınca
// açılır; odak başlayınca ekranın üstünden saat sarkar ve saniyeler atlamaz, bitirince kapanır; "şimdi yap" gün sonu
// kartpostalını PNG olarak veri klasörüne yazar.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('şiir kartı, sarkan saat, kartpostal', { timeout: 120000 }, async () => {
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
    // Parşömen (varsayılan) kapalı rulo: tıklayınca açılır ve uzar, yine tıklayınca kapanır.
    assert.equal(await scene.getAttribute('#poem', 'data-theme'), 'parsomen');
    const rolled = (open) => scene.waitForFunction((o) => {
      const c = document.getElementById('poem');
      return c.classList.contains('open') === o && !c.classList.contains('rolling');
    }, open, opts);
    const height = () => scene.evaluate(() => document.getElementById('poem').getBoundingClientRect().height);
    const shut = await height();
    await scene.evaluate(() => document.getElementById('poem').click());
    await rolled(true);
    const open = await height();
    assert.ok(open > shut * 2, `rulo açılmadı: ${shut} → ${open}`);
    await scene.evaluate(() => document.getElementById('poem').click());
    await rolled(false);
    // Tema: ◐ sırayla değiştirir, ayardan da seçilir; bilinmeyen tema reddedilir.
    await scene.evaluate(() => document.getElementById('poemTheme').click());
    await scene.waitForFunction(() => document.getElementById('poem').dataset.theme === 'masa', null, opts);
    await scene.evaluate(() => window.masa.setSetting('poemTheme', 'gece'));
    await scene.waitForFunction(() => document.getElementById('poem').dataset.theme === 'gece', null, opts);
    assert.equal((await scene.evaluate(() => window.masa.setSetting('poemTheme', 'neon'))).ok, false);

    // Sarkan saat: odak başlayınca ayrı pencerede ekranın üstünden iner, kartlar yerinde kalır; bitirince kapanır.
    await scene.evaluate(() => window.masa.focus('start'));
    const hangWin = () => app.windows().find((w) => w.url().includes('hang.html'));
    let hang = null;
    for (let i = 0; i < 60 && !hang; i++) { hang = hangWin(); if (!hang) await sleep(250); }
    assert.ok(hang, 'sarkan saat açılmadı');
    await hang.waitForFunction(() => /^\d\d:\d\d$/.test(document.getElementById('time').textContent), null, opts);
    assert.equal(await scene.evaluate(() => window.getComputedStyle(document.getElementById('poem')).pointerEvents), 'auto', 'kartlar çekilmez');
    // Saniyeler atlamadan ilerler: değişen her değer bir öncekinden tam 1 sn az.
    const ticks = [];
    for (let i = 0; i < 26; i++) { ticks.push(await hang.textContent('#time')); await sleep(100); }
    const secs = ticks.filter((t, i) => t !== ticks[i - 1]).map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)));
    assert.ok(secs.length >= 2, `sayaç ilerlemedi: ${ticks.join(' ')}`);
    for (let i = 1; i < secs.length; i++) assert.equal(secs[i - 1] - secs[i], 1, `saniye atladı: ${ticks.join(' ')}`);
    // Odak arkadaşı (ejderhalı çocuk): üst şeritte her zaman üstte duran, tıklama ve odak almayan pencere.
    const petWin = () => app.windows().find((w) => w.url().includes('pet.html'));
    for (let i = 0; i < 40 && !petWin(); i++) await sleep(100);
    assert.ok(petWin(), 'odak arkadaşı gelmedi');
    const pet = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.getTitle() === 'Masa · arkadaş').map((w) => ({ top: w.isAlwaysOnTop(), focusable: w.isFocusable() }))[0]);
    assert.deepEqual(pet, { top: true, focusable: false });
    // Kilit: odak sürerken ayar ekranı açılmaz; duraklatınca açılır. Test odağı almaz.
    const toggleControl = () => app.evaluate(({ BrowserWindow, ipcMain }) => {
      BrowserWindow.prototype.show = BrowserWindow.prototype.showInactive;
      BrowserWindow.prototype.focus = () => {};
      ipcMain.emit('control:toggle', {});
    });
    const controlShown = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.webContents.getURL().includes('index.html') && w.isVisible()));
    await toggleControl();
    await sleep(1500);
    assert.equal(await controlShown(), false, 'odak sürerken ayar ekranı açıldı');
    await hang.waitForFunction(() => document.body.classList.contains('nudge'), null, opts);
    await scene.evaluate(() => window.masa.focus('pause'));
    await toggleControl();
    for (let i = 0; i < 50 && !(await controlShown()); i++) await sleep(100);
    assert.equal(await controlShown(), true, 'duraklatınca ayar ekranı açılmadı');
    await toggleControl();
    for (let i = 0; i < 30 && (await controlShown()); i++) await sleep(100);
    await hang.evaluate(() => document.getElementById('stop').click());
    for (let i = 0; i < 40 && hangWin(); i++) await sleep(100);
    assert.ok(!hangWin(), 'sarkan saat kapanmadı');
    for (let i = 0; i < 50 && petWin(); i++) await sleep(100);
    assert.ok(!petWin(), 'odak arkadaşı gitmedi');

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
