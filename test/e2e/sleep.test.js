/* global room, sleeping, state, PointerEvent -- sayfanın kendi değişkenleri (scene.js), page.evaluate içinde okunur */
// Pixel sahne: varsayılan döngü (GIF gibi) kaydedilip oynar; üstüne gelince canlı ve tıklanabilir olur.
// Kartlar başka pencerelerin altında kalınca durmaz; yalnız uyku/kilitte durur, dönüşte hemen sürer
// (main.js: test kopyasında global.masaVisibility).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('pixel sahne döngüde oynar, dokununca canlanır; uykuda durur, dönünce sürer', { timeout: 90000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-e2e-'));
  fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify({ v: 3, onboarded: true, settings: { hidden: ['limits'] } }));
  const app = await electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir } });
  try {
    let scene = null;
    for (let i = 0; i < 80 && !scene; i++) { scene = app.windows().find((w) => w.url().includes('scene.html')); if (!scene) await sleep(250); }
    assert.ok(scene, 'kartlar sayfası açılmadı');
    const opts = { polling: 100, timeout: 15000 };
    await scene.waitForFunction(() => typeof room !== 'undefined' && room.frames() > 3, null, opts);

    // Döngü kaydı biter, sonra kayıt olmadan oynar.
    await scene.waitForFunction(() => room.loopKey()[2] > 0 && !room.recording(), null, opts);
    const a = await scene.evaluate(() => room.frames());
    await sleep(1000);
    assert.ok((await scene.evaluate(() => room.frames())) > a + 4, 'döngü oynamıyor');

    // Üstüne gelince canlı: döngü kaydı yapılmaz, sahne her kare hesaplanır.
    await scene.evaluate(() => document.getElementById('pixCanvas').dispatchEvent(new PointerEvent('pointerenter')));
    await sleep(300);
    assert.equal(await scene.evaluate(() => room.live()), true, 'üstüne gelince canlanmadı');
    assert.equal(await scene.evaluate(() => room.recording()), false);

    // Uyku: kare sayısı artmaz, sayfaya durum gitmez; dönünce son durum gelir, sahne sürer.
    await app.evaluate(() => global.masaVisibility.setSuspended(true));
    await sleep(400);
    const b = await scene.evaluate(() => room.frames());
    await sleep(1500);
    assert.equal(await scene.evaluate(() => room.frames()), b, 'uykudayken sahne çizmeye devam etti');
    assert.equal(await scene.evaluate(() => sleeping), true, 'sayfa uyku bilgisini almadı');
    await scene.evaluate(() => window.masa.setNote('uykudayken yazıldı'));
    await sleep(500);
    assert.notEqual(await scene.evaluate(() => state.note), 'uykudayken yazıldı', 'uykudayken durum sayfaya gitmemeli');

    const t0 = Date.now();
    await app.evaluate(() => global.masaVisibility.setSuspended(false));
    await scene.waitForFunction(() => state.note === 'uykudayken yazıldı', null, opts);
    await scene.waitForFunction((n) => room.frames() > n, b + 2, opts);
    assert.ok(Date.now() - t0 < 3000, 'dönünce geç uyandı');
    assert.equal(await scene.evaluate(() => sleeping), false);
  } finally {
    await app.close().catch(() => {});
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* Windows dosyayı geç bırakabilir */ }
  }
});
