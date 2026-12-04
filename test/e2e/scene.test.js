// Kartlar sayfası, uçtan uca: günün şiiri görünür ve ↻ ile değişir, parşömen kapalı rulo olarak durur ve tıklayınca
// açılır; odak başlayınca ekranın üstünden saat sarkar, saniyeler atlamaz, kartlar çekilir ve ayar ekranı kilitlenir,
// duraklatınca geri gelir; "şimdi yap" gün sonu kartpostalını PNG olarak veri klasörüne yazar.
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
  fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify({ v: 3, onboarded: true, settings: { hidden: ['limits'] } }));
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

    // Başlat: önce "nasıl odaklanalım?" sorulur. Tam ekran seçilince siyah ekran açılır; Esc sarkan saate geçirir.
    const winOf = (page) => app.windows().find((w) => w.url().includes(page));
    const waitWin = async (page, on = true) => { for (let i = 0; i < 60 && !!winOf(page) !== on; i++) await sleep(150); return winOf(page); };
    // Test odak çalmaz (seçim penceresi başka yere tıklanınca kapanır; testte odak başka pencerede olabilir).
    // Seçim penceresi odak kaybında kendini kapatır; GitHub'ın makinesinde odak başka pencereye kayınca test tıklamadan
    // kapanıyordu ("Target page … has been closed"). Testte o pencerenin blur dinleyicisi eklenmez.
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.prototype.show = BrowserWindow.prototype.showInactive;
      BrowserWindow.prototype.focus = () => {};
      const on = BrowserWindow.prototype.on;
      BrowserWindow.prototype.on = function (ev, fn) {
        if (ev === 'blur' && this.getTitle().includes('odak seçimi')) return this;
        return on.call(this, ev, fn);
      };
    });
    await scene.evaluate(() => window.masa.focus('start'));
    const chooser = await waitWin('chooser.html');
    assert.ok(chooser, 'odak seçimi açılmadı');
    await chooser.waitForFunction(() => document.querySelectorAll('.opt').length === 2, null, opts);
    await chooser.evaluate(() => document.querySelector('.opt[data-view="full"]').click());
    const full = await waitWin('full.html');
    assert.ok(full, 'tam ekran açılmadı');
    assert.ok(!(await waitWin('chooser.html', false)), 'seçim penceresi kapanmadı');
    await full.waitForFunction(() => /^\d\d:\d\d$/.test(document.getElementById('time').textContent), null, opts);
    // Bütün ekranı kaplar ve her şeyin üstündedir (çerçevesiz pencerede isFullScreen() false döner).
    const cover = await app.evaluate(({ BrowserWindow, screen }) => {
      const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('full.html'));
      return { same: JSON.stringify(w.getBounds()) === JSON.stringify(screen.getPrimaryDisplay().bounds), top: w.isAlwaysOnTop() };
    });
    assert.deepEqual(cover, { same: true, top: true });
    await full.evaluate(() => window.masa.focus('view:hang'));
    assert.ok(!(await waitWin('full.html', false)), 'tam ekran kapanmadı');

    // Sarkan saat: ayrı pencerede ekranın üstünden iner; Masa'nın kartları çekilir, tıklama almaz.
    const hangWin = () => app.windows().find((w) => w.url().includes('hang.html'));
    let hang = null;
    for (let i = 0; i < 60 && !hang; i++) { hang = hangWin(); if (!hang) await sleep(250); }
    assert.ok(hang, 'sarkan saat açılmadı');
    // GitHub'ın makinesinde sarkan saatin ilk çizimi 15 sn'yi geçebiliyor: daha uzun beklenir.
    const slow = { ...opts, timeout: 45000 };
    await hang.waitForFunction(() => /^\d\d:\d\d$/.test(document.getElementById('time').textContent), null, slow);
    await scene.waitForFunction(() => document.body.classList.contains('away'), null, slow);
    assert.equal(await scene.evaluate(() => window.getComputedStyle(document.getElementById('poem')).pointerEvents), 'none', 'odakta kartlar çekilir');
    // Saniyeler atlamadan ilerler: değişen her değer bir öncekinden tam 1 sn az.
    // Değerler sayfanın içinde 100 ms'de bir okunur: Playwright'ın her okuması yük altında 1 sn'yi geçebiliyor, o zaman
    // sayaç doğru çalışırken de "saniye atladı" görünüyordu.
    const ticks = await hang.evaluate(() => new Promise((done) => {
      const out = [];
      const t = setInterval(() => { out.push(document.getElementById('time').textContent); if (out.length >= 26) { clearInterval(t); done(out); } }, 100);
    }));
    const secs = ticks.filter((t, i) => t !== ticks[i - 1]).map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)));
    assert.ok(secs.length >= 2, `sayaç ilerlemedi: ${ticks.join(' ')}`);
    for (let i = 1; i < secs.length; i++) assert.equal(secs[i - 1] - secs[i], 1, `saniye atladı: ${ticks.join(' ')}`);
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
    // Duraklatınca kartlar geri gelir, ayar ekranı açılır.
    await scene.evaluate(() => window.masa.focus('pause'));
    await scene.waitForFunction(() => !document.body.classList.contains('away'), null, opts);
    await toggleControl();
    for (let i = 0; i < 50 && !(await controlShown()); i++) await sleep(100);
    assert.equal(await controlShown(), true, 'duraklatınca ayar ekranı açılmadı');
    await toggleControl();
    for (let i = 0; i < 30 && (await controlShown()); i++) await sleep(100);
    await hang.evaluate(() => document.getElementById('stop').click());
    for (let i = 0; i < 40 && hangWin(); i++) await sleep(100);
    assert.ok(!hangWin(), 'sarkan saat kapanmadı');

    // Düzen modu: panel bütün tıklamaları alır; kaydedilen düzen kartları taşır, rafa alınan kart gizlenir; Bitti normale döner.
    await scene.evaluate(() => window.masa.layoutEdit(true));
    await scene.waitForFunction(() => document.body.classList.contains('editing') && !document.getElementById('layoutBar').hidden, null, opts);
    assert.ok(await scene.evaluate(() => document.querySelectorAll('.ed-tools').length > 5), 'kart düğmeleri yok');
    const layout = { main: [{ id: 'pix', size: 'full' }, { id: 'weather', size: 'full' }], side: ['classes', 'poem'], hidden: ['fx'] };
    assert.equal((await scene.evaluate((l) => window.masa.setSetting('layout', l), layout)).ok, true);
    await scene.waitForFunction(() => document.querySelector('[data-slot="weather"]').parentElement.classList.contains('stack')
      && document.querySelector('[data-slot="weather"]').dataset.size === 'full'
      && document.getElementById('aside').firstElementChild.dataset.slot === 'classes'
      && document.querySelector('[data-slot="fx"]').classList.contains('off'), null, opts);
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'veri.json'), 'utf8')).settings;
    assert.deepEqual(saved.layout.main.slice(0, 2), [{ id: 'pix', size: 'full' }, { id: 'weather', size: 'full' }]);
    assert.deepEqual(saved.hidden, ['fx']);
    await scene.evaluate(() => window.masa.layoutEdit(false));
    await scene.waitForFunction(() => !document.body.classList.contains('editing') && !document.querySelector('.ed-tools, .glass.stand'), null, opts);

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
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }); } catch { /* Electron alt süreçleri geçici klasörü geç bırakabilir; temizlik testin konusu değil */ }
  }
});
