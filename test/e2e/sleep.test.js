/* global room, sleeping, state -- sayfanın kendi değişkenleri (scene.js), page.evaluate içinde okunur */
// Kartlar görünmezken (başka pencereler örtüyor, kilit, uyku) kart sayfası hiç çizmez; görünür olunca hemen sürer.
// Örtülme bilgisi normalde yardımcıdan gelir (Sampler.cs Covered); test aynı yolu ana süreçteki görünürlük
// nesnesiyle (main.js: test kopyasında global.masaVisibility) sürer.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('kartlar örtülünce sahne durur, açılınca sürer; durum görünür olunca gelir', { timeout: 90000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-e2e-'));
  fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify({ v: 3, onboarded: true, settings: {} }));
  // Boşta kalma uykusu bu testte kapalı (bilgisayarın başında kimse olmayabilir).
  const app = await electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir, MASA_IDLE_AWAY_S: '999999' } });
  try {
    let scene = null;
    for (let i = 0; i < 80 && !scene; i++) { scene = app.windows().find((w) => w.url().includes('scene.html')); if (!scene) await sleep(250); }
    assert.ok(scene, 'kartlar sayfası açılmadı');
    const opts = { polling: 100, timeout: 15000 };
    await scene.waitForFunction(() => typeof room !== 'undefined' && room.frames() > 0, null, opts).catch(() => {});
    // Gerçek yardımcı da örtülme bildirebilir (testi çalıştıranın penceresi kartların üstündeyse): önce görünür yapılır.
    await app.evaluate(() => global.masaVisibility.setCovered(false));
    await scene.waitForFunction(() => room.frames() > 3, null, opts);

    // Örtülü: kare sayısı artmaz, sayfaya durum gitmez.
    await app.evaluate(() => global.masaVisibility.setCovered(true));
    await sleep(400);
    const a = await scene.evaluate(() => room.frames());
    await sleep(1500);
    const b = await scene.evaluate(() => room.frames());
    assert.equal(b, a, `örtülüyken sahne çizmeye devam etti (${a} → ${b})`);
    assert.equal(await scene.evaluate(() => sleeping), true, 'sayfa uyku bilgisini almadı');
    // Bu sırada değişen veri (not) sayfaya gitmez; görünür olunca tek seferde gelir.
    await scene.evaluate(() => window.masa.setNote('görünmezken yazıldı'));
    await sleep(500);
    const hiddenNote = await scene.evaluate(() => state.note);
    assert.notEqual(hiddenNote, 'görünmezken yazıldı', 'örtülüyken durum sayfaya gitmemeli');

    // Açıldı: sahne hemen sürer, son durum gelir.
    const t0 = Date.now();
    await app.evaluate(() => global.masaVisibility.setCovered(false));
    await scene.waitForFunction(() => state.note === 'görünmezken yazıldı', null, opts);
    await scene.waitForFunction((n) => room.frames() > n, b + 2, opts);
    assert.ok(Date.now() - t0 < 3000, 'görünür olunca geç uyandı');
    assert.equal(await scene.evaluate(() => sleeping), false);
  } finally {
    await app.close().catch(() => {});
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* Windows dosyayı geç bırakabilir */ }
  }
});
