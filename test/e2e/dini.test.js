// Dini günler (3.86), uçtan uca: kart açıkken hicri tarih ve sıradaki günler yazılır, pixel karttaki takvim düğmesi
// görünür; düğme pixel takvimi açar, güne tıklanır, ay değişir, Esc kapatır. Kart kapalıyken düğme de gizli.
// MASA_SHOTS=<klasör> verilirse kart ve takvimin ekran görüntüleri oraya yazılır (görsel kontrol için).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('dini günler kartı ve pixel takvim', { timeout: 120000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-e2e-'));
  fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify({ v: 5, onboarded: true, settings: { hidden: ['limits'], pixelScene: 'oda' } }));
  const app = await electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir, MASA_FINDER_ROOTS: dir } });
  const shots = process.env.MASA_SHOTS;
  try {
    let scene = null;
    for (let i = 0; i < 80 && !scene; i++) { scene = app.windows().find((w) => w.url().includes('scene.html')); if (!scene) await sleep(250); }
    assert.ok(scene, 'kartlar sayfası açılmadı');
    const opts = { polling: 100, timeout: 15000 };
    await scene.waitForFunction(() => !document.getElementById('dini').hidden && document.querySelectorAll('#dnList .dn-row').length > 0, null, opts);
    const hijri = await scene.textContent('#dnHijri');
    const expect = await scene.evaluate(() => { const h = window.Dini.hijri(new Date()); return h ? `${h.d} ${h.name} ${h.y}` : 'Hicri'; });
    assert.ok(hijri.includes(expect), `hicri tarih: ${hijri}`);
    assert.equal(await scene.evaluate(() => document.getElementById('calBtn').hidden), false);
    if (shots) {
      const box = await scene.evaluate(() => { const r = document.getElementById('dini').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
      await scene.screenshot({ path: path.join(shots, 'dini-kart.png'), clip: box });
    }

    // Takvim düğmesi pixel takvimi açar; güne tıklayınca seçilir, sağ ok sonraki aya geçer, Esc kapatır.
    await scene.evaluate(() => document.getElementById('calBtn').click());
    await scene.waitForFunction(() => window.PixelCal.isOpen() && !!document.querySelector('#pix .pix-cal'), null, opts);
    await sleep(400);
    const pixBox = () => scene.evaluate(() => { const r = document.getElementById('pix').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
    if (shots) await scene.screenshot({ path: path.join(shots, 'pixel-takvim.png'), clip: await pixBox() });
    const box = await pixBox();
    await scene.mouse.click(box.x + box.width * 0.2, box.y + box.height * 0.6);
    await scene.keyboard.press('ArrowRight');
    await sleep(100);
    if (shots) await scene.screenshot({ path: path.join(shots, 'pixel-takvim-sonraki.png'), clip: box });
    await scene.keyboard.press('Escape');
    await scene.waitForFunction(() => !window.PixelCal.isOpen() && !document.querySelector('#pix .pix-cal'), null, opts);
    const errs = [];
    scene.on('pageerror', (e) => errs.push(e.message));
    await scene.evaluate(() => window.PixelCal.open('2027-03-09')); // Ramazan Bayramı
    await sleep(400);
    if (shots) await scene.screenshot({ path: path.join(shots, 'pixel-takvim-bayram.png'), clip: box });
    await scene.evaluate(() => window.PixelCal.close());
    assert.deepEqual(errs, []);
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
