// 3.43.0 özellikleri, uçtan uca:
// - Masa özeti: Özet bölümünde kart çizilir, kaydedilir (ozetler\ozet-<dönem>.png).
// - Hata raporu: açıklama + kart görüntüsü İndirilenler yerine geçici klasörde (MASA_REPORT_DIR) .zip olur.
// - Kendi fotoğrafın: dosya seçme penceresi taklit edilir; fotoğraf saklanır, duvar kağıdı "foto" tarzına geçer.
// - Ambiyans: ayarı açınca kartlar sayfasında ses motoru çalar (genel ses 0: hoparlörden bir şey çıkmaz), kart düğmesi durdurur.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = async (fn, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(200); } return false; };

test('özet, hata raporu, fotoğraf, ambiyans', { timeout: 180000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-e2e-'));
  const reports = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-rapor-'));
  const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify({
    v: 3, onboarded: true,
    usage: { [day(0)]: { Code: 7200, Chrome: 3600 } },
    focusLog: { [day(0)]: { count: 1, mins: 25 } },
    songLog: { [day(0)]: { 'Gece Yarısı Treni|Kuzey Işıkları': 900 } },
    settings: { ambient: { on: false, master: 0, duck: false, focus: false, mix: {} } },
  }));
  const app = await electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir, MASA_REPORT_DIR: reports } });
  try {
    await app.evaluate(({ BrowserWindow }) => { BrowserWindow.prototype.show = BrowserWindow.prototype.showInactive; BrowserWindow.prototype.focus = () => {}; });
    let panels;
    for (let i = 0; i < 80 && !panels; i++) { panels = app.windows().find((w) => w.url().includes('scene.html')); await sleep(250); }
    await app.evaluate(({ ipcMain }) => ipcMain.emit('control:toggle', {}));
    let page;
    for (let i = 0; i < 80 && !page; i++) { page = app.windows().find((w) => w.url().includes('index.html')); await sleep(250); }
    await page.waitForSelector('.nav[data-cat="recap"]');

    // Özet: veri karta yansır, Kaydet dosya yazar.
    await page.click('.nav[data-cat="recap"]');
    const r = await page.evaluate(() => window.masa.recapGet('week'));
    assert.ok(r.screen >= 10800 && r.screen < 10900, 'açıkken sayılan birkaç saniye eklenebilir');
    assert.equal(r.persona, 'Code tutkunu');
    assert.equal(r.music.songs[0].title, 'Gece Yarısı Treni');
    await page.click('#rcpSave');
    await page.waitForFunction(() => /Kaydedildi/.test(document.getElementById('rcpMsg').textContent));
    const saved = fs.readdirSync(path.join(dir, 'ozetler'));
    assert.equal(saved.length, 1);
    assert.ok(fs.statSync(path.join(dir, 'ozetler', saved[0])).size > 50000, 'kart çizilmiş');

    // Hata raporu
    await page.click('.nav[data-cat="general"]');
    await page.fill('#repNote', 'deneme açıklaması');
    await page.click('#repBuild');
    await page.waitForFunction(() => !document.getElementById('repMsg').hidden, null, { timeout: 40000 });
    assert.match(await page.textContent('#repMsg'), /Hazır/);
    const zips = fs.readdirSync(reports);
    assert.equal(zips.length, 1);
    assert.match(zips[0], /^Masa-hata-raporu-\d{8}-\d{4}\.zip$/);

    // Kendi fotoğrafın: seçme penceresi taklit; fotoğraf saklanır, duvar kağıdı tarzı fotoğraf olur.
    const pic = path.join(ROOT, 'docs', 'img', 'masaustu.jpg');
    await app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }); }, pic);
    await page.click('.nav[data-cat="looks"]');
    await page.click('#phPick');
    await page.waitForFunction(() => !document.getElementById('phRemove').hidden);
    assert.ok(fs.existsSync(path.join(dir, 'foto.png')));
    const s1 = JSON.parse(fs.readFileSync(path.join(dir, 'veri.json'), 'utf8')).settings;
    assert.equal(s1.wallStyle, 'foto');
    assert.match(s1.photo.id, /^[a-z0-9]+$/);
    assert.ok(await waitFor(() => panels.evaluate(() => window.MasaPhoto.ready())), 'kartlar sayfası fotoğrafı yükledi');
    await page.click('#phPoster');
    assert.ok(await waitFor(async () => JSON.parse(fs.readFileSync(path.join(dir, 'veri.json'), 'utf8')).settings.photo.poster === true));
    await page.click('#phRemove');
    await page.waitForFunction(() => document.getElementById('phRemove').hidden);
    assert.ok(!fs.existsSync(path.join(dir, 'foto.png')));

    // Ambiyans: karttaki düğme çalar ve durdurur.
    await page.evaluate(() => window.masa.setSetting('ambient', { mix: { yagmur: 40 }, on: true }));
    assert.ok(await waitFor(() => panels.evaluate(() => window.MasaAmbient.playing())), 'ambiyans çalıyor');
    assert.equal(await panels.evaluate(() => document.querySelectorAll('#amGrid .am-tile.on').length), 1);
    await panels.evaluate(() => document.getElementById('amPlay').click());
    assert.ok(await waitFor(() => panels.evaluate(() => !window.MasaAmbient.playing())), 'durdu');
  } finally {
    await app.close();
  }
});
