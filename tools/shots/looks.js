// Görünüm seçeneklerinin README görselleri: 15 duvar kağıdı tarzı (docs/img/tarzlar.png) ve pixel odanın
// manzara / renk / kedi seçenekleri (docs/img/oda-secenekleri.png). Çizimler ui/flow.js ve ui/pixel.js'in kendisi.
// Kullanım: node tools/shots/looks.js
const path = require('path');
const { chromium } = require('playwright');
const store = require('../../store');

const root = path.join(__dirname, '..', '..');
const out = (n) => path.join(root, 'docs', 'img', n);

// Sabit saat: sayfadaki Date, betiklerden önce değiştirilir (addInitScript setContent sonrası çalışmaz).
const clock = (h) => `(() => { const R = Date; const f = new R(); f.setHours(${Math.floor(h)}, ${Math.round((h % 1) * 60)}, 0, 0); const t = f.getTime();
  window.Date = class extends R { constructor(...a) { super(...(a.length ? a : [t])); } static now() { return t; } }; })();`;

const CSS = `body { margin: 0; background: #0d0f1a; color: #d7dcef; font: 600 15px/1.2 'Segoe UI', sans-serif; }
  .g { display: grid; gap: 14px; padding: 18px; } h2 { grid-column: 1 / -1; margin: 10px 0 0; font-size: 17px; color: #fff; }
  figure { margin: 0; } canvas { display: block; width: 100%; border-radius: 10px; image-rendering: pixelated; }
  figcaption { margin-top: 6px; text-align: center; color: #aab3d4; }`;

async function page(browser, width, hour) {
  const pg = await browser.newPage({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });
  pg.on('pageerror', (e) => { throw e; });
  await pg.setContent(`<style>${CSS}</style><div class="g" id="g"></div>`);
  await pg.addScriptTag({ content: clock(hour) });
  await pg.addScriptTag({ path: path.join(root, 'ui', 'flow.js') });
  await pg.addScriptTag({ path: path.join(root, 'ui', 'pixel.js') });
  return pg;
}

(async () => {
  const browser = await chromium.launch({ args: ['--force-color-profile=srgb'] });

  // Tarzlar: her biri farklı bir renk temasıyla, akşam 20:30.
  const themes = ['dusk', 'ocean', 'lavender', 'sand', 'forest', 'aurora', 'rose', 'mint', 'flow', 'ember', 'dark', 'mono', 'ocean', 'dusk', 'lavender'];
  let pg = await page(browser, 1600, 20.5);
  await pg.evaluate(([styles, names, themes]) => {
    const g = document.getElementById('g');
    g.style.gridTemplateColumns = 'repeat(5, 1fr)';
    styles.forEach((id, i) => {
      const c = document.createElement('canvas');
      c.width = 576; c.height = 324;
      window.Flow.render(c.getContext('2d'), 576, 324, { style: id, theme: themes[i], hour: 20.5, near: 0.3, heat: 0, wx: 'none', night: true });
      const f = document.createElement('figure');
      f.append(c, Object.assign(document.createElement('figcaption'), { textContent: names[id] }));
      g.append(f);
    });
  }, [Object.keys(store.WALL_STYLE_NAMES), store.WALL_STYLE_NAMES, themes]);
  await pg.screenshot({ path: out('tarzlar.png'), fullPage: true });
  await pg.close();

  // Oda: manzaralar (öğleden sonra), oda renkleri ve kediler.
  pg = await page(browser, 1600, 16.5);
  await pg.evaluate((groups) => {
    const g = document.getElementById('g');
    g.style.gridTemplateColumns = 'repeat(4, 1fr)';
    const state = { settings: {}, weather: { code: 1, isDay: true, sunrise: null, sunset: null }, dates: [], focus: {}, classes: {} };
    for (const [title, items] of groups) {
      g.append(Object.assign(document.createElement('h2'), { textContent: title }));
      for (const [name, look] of items) {
        const f = document.createElement('figure');
        const c = document.createElement('canvas');
        c.style.height = '140px';
        f.append(c, Object.assign(document.createElement('figcaption'), { textContent: name }));
        g.append(f);
        window.PixelRoom.start(c, () => ({ state }), {}, { once: true, look });
      }
    }
  }, [
    ['Pencereden manzara', Object.entries(store.ROOM_VIEW_NAMES).map(([id, n]) => [n, { view: id, color: 'mor', cat: 'kara' }])],
    ['Oda renkleri', Object.entries(store.ROOM_COLOR_NAMES).map(([id, n]) => [n, { view: 'kir', color: id, cat: 'sarman' }])],
    ['Kedi', Object.entries(store.CAT_COAT_NAMES).map(([id, n]) => [n, { view: 'deniz', color: 'krem', cat: id }])],
  ]);
  await pg.screenshot({ path: out('oda-secenekleri.png'), fullPage: true });
  await browser.close();
  console.log('docs/img/tarzlar.png, docs/img/oda-secenekleri.png');
})();
