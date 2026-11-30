// Masaüstünü tek klasöre topla, uçtan uca: Ayarlar → Genel'deki düğmeler geçici bir masaüstünde (MASA_DESKTOP_DIR)
// dosyaları taşır, simge tarzı desktop.ini yazar, Geri al her şeyi yerine koyar. Gerçek masaüstüne dokunulmaz.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('masaüstü: Topla, simge, Geri al', { timeout: 120000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-e2e-'));
  const desk = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-masaustu-'));
  for (const f of ['rapor.docx', 'ödev.pdf', 'oyun.lnk']) fs.writeFileSync(path.join(desk, f), f);
  fs.mkdirSync(path.join(desk, 'Fotoğraflar'));
  fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify({ v: 3, onboarded: true, settings: {} }));
  const app = await electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_ALWAYS_VISIBLE: '1', MASA_DATA_DIR: dir, MASA_DESKTOP_DIR: desk } });
  try {
    await app.evaluate(({ BrowserWindow }) => { BrowserWindow.prototype.show = BrowserWindow.prototype.showInactive; BrowserWindow.prototype.focus = () => {}; });
    await app.evaluate(({ ipcMain }) => ipcMain.emit('control:toggle', {}));
    let page;
    for (let i = 0; i < 80 && !page; i++) { page = app.windows().find((w) => w.url().includes('index.html')); await sleep(250); }
    await page.waitForSelector('.nav[data-cat="general"]');
    await page.click('.nav[data-cat="general"]');
    await page.waitForFunction(() => /4 öğe/.test(document.getElementById('deskStatus').textContent));
    assert.equal(await page.$$eval('#deskIcons .desk-icon', (l) => l.length), 7, '6 tarz + Windows');
    // İki tık: ilki sorar, ikincisi taşır.
    await page.click('#deskGather');
    assert.match(await page.textContent('#deskGather'), /Emin/);
    assert.ok(fs.existsSync(path.join(desk, 'rapor.docx')), 'ilk tıkta taşınmaz');
    await page.click('#deskGather');
    await page.waitForFunction(() => /4 öğe .* taşındı/.test(document.getElementById('deskStatus').textContent));
    assert.deepEqual(fs.readdirSync(desk).filter((n) => n !== 'desktop.ini'), ['masaüstü']);
    assert.equal(fs.readdirSync(path.join(desk, 'masaüstü')).filter((n) => n !== 'desktop.ini').length, 4);
    // Toplarken varsayılan tarz buzlu cam; başka tarz seçilince desktop.ini o simgeyi gösterir.
    const ini = () => fs.readFileSync(path.join(desk, 'masaüstü', 'desktop.ini')).subarray(2).toString('utf16le');
    assert.match(ini(), /cam-klasor\.ico/);
    await page.click('#deskIcons .desk-icon[data-id="retro"]');
    await page.waitForSelector('#deskIcons .desk-icon.on[data-id="retro"]');
    assert.match(ini(), /retro-klasor\.ico/);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'veri.json'), 'utf8')).settings.deskIcons, 'retro');
    // Geri al: hepsi masaüstüne, boşalan klasör kalkar.
    await page.waitForSelector('#deskUndoRow:not([hidden])');
    await page.click('#deskUndo');
    await page.click('#deskUndo');
    await page.waitForFunction(() => /geri kondu/.test(document.getElementById('deskStatus').textContent));
    assert.deepEqual(fs.readdirSync(desk).sort(), ['Fotoğraflar', 'oyun.lnk', 'rapor.docx', 'ödev.pdf'].sort());
  } finally {
    await app.close();
  }
});
