// Özel gün süslerinin önizlemesi: her süs × birkaç sahne, tek görüntü. Kullanım: node tools/stress/decor-shot.js <çıktı.png>
const path = require('path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..', '..');
const out = process.argv[2] || path.join(require('os').tmpdir(), 'decor.png');
const KINDS = ['yilbasi', 'ramazan', 'bayram', 'milli', 'dogum', 'sevgili'];
const SCENES = (process.argv[3] || 'oda,kamp,panorama,dovus').split(',');
(async () => {
  const browser = await chromium.launch();
  const pg = await browser.newPage({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 1 });
  const errs = [];
  pg.on('pageerror', (e) => errs.push(e.stack));
  pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.setContent(`<style>body{margin:0;background:#0d0f1a;color:#ccd;font:600 13px sans-serif}.g{display:grid;grid-template-columns:repeat(${SCENES.length},1fr);gap:10px;padding:10px}canvas{display:block;width:100%;height:150px;image-rendering:pixelated}</style><div class="g" id="g"></div>`);
  for (const f of ['scenes.js', 'scenes2.js', 'scenes3.js', 'scenes4.js', 'games.js', 'arena.js', 'decor.js', 'pixel.js']) await pg.addScriptTag({ path: path.join(root, 'ui', f) });
  await pg.evaluate(([kinds, scenes]) => {
    const g = document.getElementById('g');
    for (const kind of kinds) for (const scene of scenes) {
      const f = document.createElement('figure'); f.style.margin = '0';
      const c = document.createElement('canvas');
      f.append(c, Object.assign(document.createElement('figcaption'), { textContent: `${kind} · ${scene}` }));
      g.append(f);
      const state = { settings: {}, weather: { code: 1, isDay: true }, dates: [], focus: {}, classes: {}, decor: kind };
      window.PixelRoom.start(c, () => ({ state }), {}, { once: true, look: { view: 'sehir', color: 'mor', cat: 'kara', scene } });
    }
  }, [KINDS, SCENES]);
  await pg.waitForTimeout(500);
  await pg.screenshot({ path: out, fullPage: true });
  console.log(out, errs.length ? errs.slice(0, 5) : 'hata yok');
  await browser.close();
})();
