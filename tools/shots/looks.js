// Görünüm seçeneklerinin README görselleri: 15 duvar kağıdı tarzı (docs/img/tarzlar.png) ve pixel odanın
// manzara / renk / kedi seçenekleri (docs/img/oda-secenekleri.png). Çizimler ui/flow.js ve ui/pixel.js'in kendisi.
// Kart tarzları (docs/img/kart-tarzlari.png) ve kilit saati yüzleri (docs/img/saat-yuzleri.png) gerçek sayfalardan.
// Kullanım: node tools/shots/looks.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const store = require('../../store');
const fakeInit = require('./fake');
const { demoState, ALBUM, LYRICS, TEAMS } = require('./demo');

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
  const browser = await chromium.launch({ args: ['--force-color-profile=srgb', '--allow-file-access-from-files'] });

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
  await pg.close();

  // Kart tarzları ve saat yüzleri: gerçek sayfalar (scene.html, clock.html) sahte köprüyle, iframe'lerde.
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 800 }, deviceScaleFactor: 1, locale: 'tr-TR', timezoneId: 'Europe/Istanbul' });
  const T = new Date('2026-11-11T21:40:00+03:00');
  await ctx.addInitScript(fakeInit, { time: T.getTime(), teams: TEAMS });
  const ui = (p) => pathToFileURL(path.join(root, 'ui', p)).href;
  // w×h hücrede fw×fh sayfa, scale ölçekte; offX sayfanın sağ kısmını göstermek için sola kaydırır.
  const shoot = async (file, page, items, cols, w, h, fw, fh, scale, offX, wall) => {
    const host = await ctx.newPage();
    const cell = (i, name) => `<figure><div class="f" style="position:relative;width:${w}px;height:${h}px"><canvas class="wp" style="position:absolute;inset:0"></canvas><iframe id="f${i}" src="${ui(page)}" style="width:${fw}px;height:${fh}px;transform:scale(${scale});margin-left:${-offX}px"></iframe></div><figcaption>${name}</figcaption></figure>`;
    const html = path.join(os.tmpdir(), `masa-looks-${file}.html`);
    fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>:root{color-scheme:dark} ${CSS} .f{overflow:hidden;border-radius:10px;background:#07080c} iframe{position:relative;border:0;transform-origin:0 0;display:block;background:transparent}</style>
      <div class="g" style="grid-template-columns:repeat(${cols}, ${w}px)">${items.map(([name], i) => cell(i, name)).join('')}</div>`);
    await host.goto(pathToFileURL(html).href);
    await host.waitForLoadState('load');
    if (wall) {
      // Kartların arkasında masaüstündeki gibi duvar kağıdı (aynı bölge, aynı ölçek).
      await host.addScriptTag({ path: path.join(root, 'ui', 'flow.js') });
      await host.evaluate(([v, fw, fh, w, h, scale, offX]) => {
        const off = document.createElement('canvas');
        off.width = fw; off.height = fh;
        window.Flow.render(off.getContext('2d'), fw, fh, v);
        document.querySelectorAll('canvas.wp').forEach((c) => {
          c.width = w; c.height = h;
          c.getContext('2d').drawImage(off, offX / scale, 0, w / scale, h / scale, 0, 0, w, h);
        });
      }, [wall, fw, fh, w, h, scale, offX]);
    }
    for (const [i, [, settings]] of items.entries()) {
      const frame = await (await host.$(`#f${i}`)).contentFrame();
      await frame.waitForFunction(() => window.__ready);
      const st = demoState(T, { settings });
      st.looks = store.looksList();
      await frame.evaluate(([s, art, lyr]) => {
        window.__emit('state', s);
        if (s.media) { window.__emit('media:art', { id: 1, data: art }); window.__emit('media:lyrics', { key: `${s.media.title}|${s.media.artist}`, lines: lyr }); }
      }, [st, ALBUM, LYRICS]);
    }
    await host.waitForTimeout(4000); // beş sayfa birden açılıyor: giriş animasyonları bitsin
    await host.setViewportSize({ width: 1600, height: 200 }); // tam sayfa çekim içerik kadar olsun
    await host.screenshot({ path: out(file), fullPage: true });
    await host.close();
    fs.rmSync(html, { force: true });
  };
  const base = { theme: 'lavender', wallStyle: 'sade' };
  await shoot('kart-tarzlari.png', 'scene.html', Object.entries(store.LOOKS.cardStyle[1]).map(([id, n]) => [n, { ...base, cardStyle: id }]),
    5, 300, 400, 1500, 1000, 0.5, 450, { style: base.wallStyle, theme: base.theme, hour: 21.7, near: 0.3, heat: 0, wx: 'none', night: true });
  await shoot('saat-yuzleri.png', 'clock.html', Object.entries(store.LOOKS.clockStyle[1]).map(([id, n]) => [n, { clockStyle: id }]),
    3, 500, 281, 1000, 562, 0.5, 0);

  // Görünüm ekranı + canlı önizleme (ayar penceresi genişlemiş hâliyle, 980x600, 2x). Fare "Pixel manzara"nın üzerinde.
  const lp = await ctx.newPage();
  await lp.setViewportSize({ width: 980, height: 600 });
  await lp.goto(ui('index.html'));
  const lst = demoState(T, { settings: { wallStyle: 'tepe', theme: 'dusk', roomView: 'istanbul', catCoat: 'sarman', clockStyle: 'flip', musicStyle: 'kaset' } });
  Object.assign(lst, { looks: store.looksList(), lookCode: store.encodeLook(lst.settings), onboarded: true });
  await lp.evaluate((s) => window.__emit('state', s), lst);
  await lp.click('#gear');
  await lp.click('#looksOpen');
  const tile = lp.locator('#looks .look[data-key="wallStyle"][data-id="pixel"]');
  await tile.scrollIntoViewIfNeeded();
  await tile.hover();
  await lp.waitForTimeout(1200);
  await lp.screenshot({ path: out('gorunum-onizleme.png') });
  await lp.close();
  await browser.close();
  console.log('docs/img/tarzlar.png, oda-secenekleri.png, kart-tarzlari.png, saat-yuzleri.png, gorunum-onizleme.png');
})();
