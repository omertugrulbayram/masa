// Kara delik, uçtan uca: düğmeye basınca kartlar kara deliğe çekilir, masaüstünde yalnız yıldız kalır
// (tıklama alanı yalnız yıldız); yıldıza basınca kartlar geri gelir ve tıklama alanları yeniden kartlar olur.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('kara delik: kartlar yıldıza girer, yıldızdan geri çıkar', { timeout: 150000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-e2e-'));
  fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify({ v: 3, onboarded: true, settings: { hidden: ['limits'] } }));
  const app = await electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir, MASA_FINDER_ROOTS: dir } });
  try {
    await app.evaluate(({ ipcMain }) => { global.__rects = null; ipcMain.on('panel:rects', (_e, r) => { global.__rects = r; }); });
    let scene = null;
    for (let i = 0; i < 80 && !scene; i++) { scene = app.windows().find((w) => w.url().includes('scene.html')); if (!scene) await sleep(250); }
    assert.ok(scene, 'kartlar sayfası açılmadı');
    const opts = { polling: 100, timeout: 15000 };
    await scene.waitForFunction(() => document.getElementById('hole')?.getClientRects().length > 0, null, opts);
    await sleep(1500);
    const before = await app.evaluate(() => global.__rects);
    assert.ok(before && before.length > 3, 'başta kart alanları gönderilmeli');

    await scene.evaluate(() => document.getElementById('hole').click());
    // Kara delik gerçekten çizilir (rAF zamanı başlangıçtan önce gelince NaN olup boş kalıyordu).
    // Sabit bekleme yerine çizilene kadar (yük altında animasyon birkaç yüz ms geç başlayabiliyor).
    const count = () => {
      const c = document.getElementById('bh');
      if (c.hidden) return -1;
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
      return n;
    };
    await scene.waitForFunction(`(${count})() > 50`, null, { polling: 100, timeout: 6000 }).catch(() => {});
    const drawn = await scene.evaluate(count);
    assert.ok(drawn > 50, `kara delik çizilmedi (${drawn} piksel)`);
    await scene.waitForFunction(() => document.body.classList.contains('swallowed') && !document.getElementById('star').hidden, null, opts);
    const visible = await scene.evaluate(() => [...document.querySelectorAll('.stack > .glass, .aside > *')].filter((c) => window.getComputedStyle(c).visibility === 'visible' && c.getClientRects().length).length);
    assert.equal(visible, 0, 'kartlar görünmemeli');
    await sleep(300);
    const starOnly = await app.evaluate(() => global.__rects);
    assert.equal(starOnly.length, 1, 'yıldızken tek tıklama alanı olmalı');
    const s = starOnly[0];
    assert.ok(s.right - s.left > 10 && s.bottom - s.top > 10, `yıldız alanı boş: ${JSON.stringify(s)}`);

    await scene.evaluate(() => document.getElementById('star').click());
    await scene.waitForFunction(() => !document.body.classList.contains('swallowed') && document.getElementById('star').hidden, null, opts);
    await sleep(300);
    const after = await app.evaluate(() => global.__rects);
    assert.equal(after.length, before.length, 'kartlar geri gelince alanlar da gelmeli');

    // İkinci tur: yıldız yine görünür boyutta çıkar (önceki çıkışın scale 0 izi kalıyordu).
    // Güvenlik ağı: yıldızken ayarlar açılırsa kartlar kendiliğinden geri gelir.
    const starSize = () => scene.evaluate(() => document.getElementById('star').getBoundingClientRect().width);
    await scene.evaluate(() => document.getElementById('hole').click());
    await scene.waitForFunction(() => document.body.classList.contains('swallowed') && !document.getElementById('star').hidden, null, opts);
    await sleep(1000);
    assert.ok((await starSize()) > 10, `ikinci turda yıldız görünmüyor (genişlik ${await starSize()})`);
    await scene.evaluate(() => window.masa.toggleControl());
    await scene.waitForFunction(() => !document.body.classList.contains('swallowed') && document.getElementById('star').hidden, null, opts);

    // Diğer tarzlar: seçilince düğmenin ipucu değişir; her biri kartları gizler (yalnız işaret tıklanır) ve geri getirir.
    await scene.evaluate(() => window.masa.toggleControl());
    await scene.waitForFunction(() => !document.body.classList.contains('away'), null, opts);
    for (const style of ['toz', 'deste', 'tv', 'kopuk', 'domino']) {
      assert.equal((await scene.evaluate((st) => window.masa.setSetting('holeStyle', st), style)).ok, true);
      await scene.waitForFunction((st) => document.getElementById('hole').title === window.MasaHoles.TITLES[st], style, opts);
      await scene.evaluate(() => document.getElementById('hole').click());
      await scene.waitForFunction(() => document.body.classList.contains('swallowed') && !document.getElementById('star').hidden, null, opts);
      await sleep(300);
      assert.equal((await app.evaluate(() => global.__rects)).length, 1, `${style}: gizliyken tek tıklama alanı olmalı`);
      await scene.evaluate(() => document.getElementById('star').click());
      await scene.waitForFunction(() => !document.body.classList.contains('swallowed') && document.getElementById('star').hidden, null, opts);
      // Kartlarda animasyon izi kalmaz (fill: forwards ile gizli/yamuk kalmasın).
      await sleep(300);
      const stuck = await scene.evaluate(() => [...document.querySelectorAll('.stack > .glass, .aside > *')].filter((c) => c.getAnimations().length || window.getComputedStyle(c).visibility !== 'visible').length);
      assert.equal(stuck, 0, `${style}: geri gelen kartta iz kaldı`);
      assert.equal((await app.evaluate(() => global.__rects)).length, before.length, `${style}: kart alanları geri gelmeli`);
    }
    assert.equal((await scene.evaluate(() => window.masa.setSetting('holeStyle', 'neon'))).ok, false, 'bilinmeyen tarz reddedilir');
  } finally {
    await app.close().catch(() => {});
  }
});
