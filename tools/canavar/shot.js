// Canavarın kartlar sayfasındaki önizlemesi: gündüz/gece, ejderha/hayalet, tıklama ve odak turu sevinci.
// Kullanım: node tools/canavar/shot.js <çıktı klasörü>
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const fakeInit = require('../shots/fake');
const { demoState, TEAMS } = require('../shots/demo');

const ROOT = path.join(__dirname, '..', '..');
const OUT = process.argv[2] || path.join(require('os').tmpdir(), 'canavar');
fs.mkdirSync(OUT, { recursive: true });
const SW = 1536, SH = 864;
const u = Math.max(10.5, Math.min(24, Math.min(SW * 0.0086, SH * 0.0136)));
const width = Math.ceil(u * 34) + 48 + Math.ceil(u * 19.5);
const url = `${pathToFileURL(path.join(ROOT, 'ui', 'scene.html')).href}?${new URLSearchParams({ u: u.toFixed(2), x: String(SW - width), y: '0', sw: String(SW), sh: String(SH) })}`;

(async () => {
  const browser = await chromium.launch();
  const errs = [];
  async function open(time, mascot, dpr = 1.25) {
    const ctx = await browser.newContext({ viewport: { width, height: SH }, deviceScaleFactor: dpr, timezoneId: 'Europe/Istanbul', locale: 'tr-TR' });
    await ctx.addInitScript(fakeInit, { time: time.getTime(), teams: TEAMS });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errs.push(e.stack));
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(url);
    await page.waitForFunction(() => window.__ready);
    const st = demoState(time, {});
    st.settings = { ...st.settings, mascot };
    st.focusTotal = { count: 12 };
    await page.evaluate((s) => { window.__st = s; window.__emit('state', s); }, st);
    await page.waitForTimeout(800);
    return { ctx, page };
  }
  const day = new Date('2026-11-17T14:00:00+03:00');
  const night = new Date('2026-11-18T01:30:00+03:00');
  for (const [name, t, tag] of [['ejderha', day, 'gunduz'], ['hayalet', day, 'gunduz'], ['ejderha', night, 'gece']]) {
    const { ctx, page } = await open(t, name);
    await page.screenshot({ path: path.join(OUT, `${name}-${tag}-tam.png`) });
    const box = await page.evaluate(() => { const r = document.querySelector('.mascot').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, hidden: document.querySelector('.mascot').hidden }; });
    console.log(name, tag, JSON.stringify(box), JSON.stringify(await page.evaluate(() => {
      const s = document.querySelector('.stack');
      const cards = [...s.children].filter((c) => c.classList.contains('glass') && !c.hidden && c.offsetHeight > 0);
      return { frames: Object.keys(window.MASCOT_FRAMES || {}), bottom: Math.max(...cards.map((c) => c.getBoundingClientRect().bottom)), ih: innerHeight, fs: getComputedStyle(s).fontSize };
    })));
    const clip = { x: Math.max(0, box.x - 260), y: Math.max(0, box.y - 160), width: 360, height: box.h + 180 };
    for (let i = 0; i < 6; i++) { await page.screenshot({ path: path.join(OUT, `${name}-${tag}-k${i}.png`), clip }); await page.waitForTimeout(170); }
    if (tag === 'gunduz') {
      await page.mouse.click(box.x + box.w / 2, box.y + box.h * 0.6);
      await page.waitForTimeout(350);
      await page.screenshot({ path: path.join(OUT, `${name}-tik.png`), clip });
      await page.waitForTimeout(1500);
      await page.evaluate(() => { window.__st.focusTotal = { count: 13 }; window.__emit('state', window.__st); });
      await page.waitForTimeout(450);
      await page.screenshot({ path: path.join(OUT, `${name}-odak.png`), clip });
    }
    await ctx.close();
  }
  console.log(errs.length ? errs.slice(0, 5) : 'hata yok');
  await browser.close();
})();
