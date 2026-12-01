// Açılış animasyonu, uçtan uca: Masa açılınca logo penceresi açılır, kartlar o sırada gizli bekler;
// logo uçtuktan sonra kartlar görünür, pencere kapanır ve tıklama alanları kartlardır. Ayardan kapatılınca hiç açılmaz.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch(settings) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-e2e-'));
  fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify({ v: 3, onboarded: true, settings: { hidden: ['limits'], ...settings } }));
  const app = await electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir, MASA_FINDER_ROOTS: dir, MASA_INTRO: '1' } });
  await app.evaluate(({ BrowserWindow }) => {
    global.__intro = { seen: false, closed: false };
    const scan = () => {
      for (const w of BrowserWindow.getAllWindows()) {
        if (w.__watched || !/intro\.html/.test(w.webContents.getURL())) continue;
        w.__watched = true; global.__intro.seen = true;
        w.on('closed', () => { global.__intro.closed = true; });
      }
    };
    global.__introScan = setInterval(scan, 20);
  });
  let scene = null;
  for (let i = 0; i < 80 && !scene; i++) { scene = app.windows().find((w) => w.url().includes('scene.html')); if (!scene) await sleep(250); }
  assert.ok(scene, 'kartlar sayfası açılmadı');
  return { app, scene };
}

test('açılış animasyonu: logo penceresi açılır, kartlar ardından gelir', { timeout: 90000 }, async () => {
  const { app, scene } = await launch({});
  try {
    const opts = { polling: 50, timeout: 20000 };
    assert.ok(scene.url().includes('intro=1'), 'kartlar sayfası açılış bekleyerek kurulmalı');
    await scene.waitForFunction(() => !document.body.classList.contains('intro-wait'), null, opts);
    for (let i = 0; i < 100 && !(await app.evaluate(() => global.__intro.closed)); i++) await sleep(100);
    const st = await app.evaluate(() => global.__intro);
    assert.ok(st.seen, 'logo penceresi açılmadı');
    assert.ok(st.closed, 'logo penceresi kapanmadı');
    // Kartların giriş animasyonu biter, iz bırakmaz (yavaş makinede süresi uzayabilir: bekle).
    const introLeft = () => [...document.querySelectorAll('.stack > .glass, .aside > *')].filter((c) => c.getAnimations().some((a) => a.id === 'intro')).length;
    await scene.waitForFunction(() => ![...document.querySelectorAll('.stack > .glass, .aside > *')].some((c) => c.getAnimations().some((a) => a.id === 'intro')), null, { polling: 100, timeout: 10000 }).catch(() => {});
    assert.equal(await scene.evaluate(introLeft), 0, 'kartlarda açılış animasyonu izi kaldı');
    const shown = await scene.evaluate(() => window.getComputedStyle(document.querySelector('.stack')).opacity);
    assert.equal(shown, '1');
  } finally {
    await app.close().catch(() => {});
  }
});

test('açılış animasyonu: ayardan kapalıysa açılmaz', { timeout: 60000 }, async () => {
  const { app, scene } = await launch({ intro: false });
  try {
    await sleep(3000);
    assert.equal(await app.evaluate(() => global.__intro.seen), false, 'kapalıyken logo penceresi açılmamalı');
    assert.equal(await scene.evaluate(() => document.body.classList.contains('intro-wait')), false);
  } finally {
    await app.close().catch(() => {});
  }
});
