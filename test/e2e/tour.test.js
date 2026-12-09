// Rehber (3.87), uçtan uca: kurulumu bitmiş ama rehberi görmemiş kullanıcıda ayar penceresi açılınca rehber başlar,
// adımlar ileri/geri gezilir, vurgulanan yer ekranda kalır, "Bitir" tourDone yazar ve bir daha açılmaz;
// Genel → "Rehberi başlat" yeniden açar, Esc geçer. Geliştirme kopyasında rehber yalnız MASA_TOUR=1 ile.
// MASA_SHOTS=<klasör> verilirse her adımın ekran görüntüsü oraya yazılır.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('rehber: ilk açılışta bir kez, adım adım, yeniden başlatılabilir', { timeout: 150000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-e2e-'));
  fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify({ v: 5, onboarded: true, seenVersion: '99.0.0', settings: { hidden: ['limits'] } }));
  const app = await electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir, MASA_FINDER_ROOTS: dir, MASA_TOUR: '1' } });
  const shots = process.env.MASA_SHOTS;
  try {
    let scene = null;
    for (let i = 0; i < 80 && !scene; i++) { scene = app.windows().find((w) => w.url().includes('scene.html')); if (!scene) await sleep(250); }
    assert.ok(scene, 'kartlar sayfası açılmadı');
    const opts = { polling: 100, timeout: 15000 };
    await scene.waitForFunction(() => !!window.masa, null, opts);
    await scene.evaluate(() => window.masa.toggleControl());
    let ctl = null;
    for (let i = 0; i < 80 && !ctl; i++) { ctl = app.windows().find((w) => w.url().includes('index.html')); if (!ctl) await sleep(250); }
    assert.ok(ctl, 'ayar penceresi açılmadı');
    await ctl.waitForFunction(() => !document.getElementById('tour').hidden, null, opts);
    const steps = await ctl.evaluate(() => Number(document.getElementById('tourStep').textContent.split('/')[1]));
    assert.ok(steps >= 6, `adım sayısı ${steps}`);
    const errs = [];
    ctl.on('pageerror', (e) => errs.push(e.message));
    for (let i = 1; i <= steps; i++) {
      await sleep(450);
      const info = await ctl.evaluate(() => {
        const c = document.getElementById('tourCard').getBoundingClientRect(), h = document.getElementById('tourHole');
        const r = h.getBoundingClientRect();
        return { step: document.getElementById('tourStep').textContent, title: document.getElementById('tourTitle').textContent, card: [c.left, c.top, c.right, c.bottom], hole: h.hidden ? null : [r.left, r.top, r.right, r.bottom], w: window.innerWidth, h: window.innerHeight };
      });
      assert.equal(info.step, `${i} / ${steps}`);
      assert.ok(info.card[0] >= 0 && info.card[1] >= 0 && info.card[2] <= info.w + 1 && info.card[3] <= info.h + 1, `adım ${i}: balon ekran dışında ${JSON.stringify(info)}`);
      if (info.hole) assert.ok(info.hole[2] - info.hole[0] > 10 && info.hole[3] - info.hole[1] > 10, `adım ${i}: vurgu boş`);
      if (shots) await ctl.screenshot({ path: path.join(shots, `rehber-${i}.png`) });
      if (i === 3) { await ctl.click('#tourBack'); await sleep(200); assert.equal(await ctl.textContent('#tourStep'), `2 / ${steps}`); await ctl.click('#tourNext'); await sleep(200); }
      await ctl.click('#tourNext');
    }
    await ctl.waitForFunction(() => document.getElementById('tour').hidden, null, opts);
    assert.ok(await waitData(dir, (d) => d.tourDone === true), 'tourDone yazılmalı');
    // Genel → Rehberi başlat yeniden açar; Esc geçer, ayar penceresi açık kalır.
    await ctl.evaluate(() => document.getElementById('tourAgain').click());
    await ctl.waitForFunction(() => !document.getElementById('tour').hidden, null, opts);
    await ctl.keyboard.press('Escape');
    await ctl.waitForFunction(() => document.getElementById('tour').hidden, null, opts);
    assert.ok(!ctl.isClosed());
    // Güncelleme şeridi (görsel kontrol için zorla gösterilir).
    if (shots) {
      await scene.evaluate(() => { document.getElementById('updPill').hidden = false; document.getElementById('updText').textContent = 'Masa 3.88 hazır'; });
      await ctl.keyboard.press('Escape');
      await sleep(1200);
      const r = await scene.evaluate(() => { const b = document.getElementById('updPill').getBoundingClientRect(); return { x: Math.max(0, b.left - 200), y: Math.max(0, b.top - 120), width: b.width + 220, height: b.height + 140 }; });
      await scene.screenshot({ path: path.join(shots, 'guncelle-serit.png'), clip: r });
    }
    assert.deepEqual(errs, []);
  } finally {
    await app.close().catch(() => {});
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

async function waitData(dir, ok) {
  for (let i = 0; i < 40; i++) {
    try { if (ok(JSON.parse(fs.readFileSync(path.join(dir, 'veri.json'), 'utf8')))) return true; } catch { /* yazılıyor */ }
    await sleep(150);
  }
  return false;
}
