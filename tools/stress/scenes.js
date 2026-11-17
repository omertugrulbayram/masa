// Bütün pixel sahnelerini farklı durumlarla (internet yok, hava yok, odak, maç günü…) çalıştırıp
// kare döngüsünde yakalanan hataları yığınıyla (dosya:satır) yazar. Kullanım: node tools/stress/scenes.js [saniye]
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const fakeInit = require('../shots/fake');
const { demoState, TEAMS } = require('../shots/demo');

const ROOT = path.join(__dirname, '..', '..');
const SEC = Number(process.argv[2]) || 1.2;
const FROM = process.argv[3] || ''; // bu sahneden başla (uzun koşuları bölmek için)
const SW = 1536, SH = 864;
const u = Math.max(10.5, Math.min(24, Math.min(SW * 0.0086, SH * 0.0136)));
const width = Math.ceil(u * 34) + 48 + Math.ceil(u * 19.5);
const q = new URLSearchParams({ u: u.toFixed(2), x: String(SW - width), y: '0', sw: String(SW), sh: String(SH) });
const url = `${pathToFileURL(path.join(ROOT, 'ui', 'scene.html')).href}?${q}`;

// Durum çeşitleri: her biri demoState'in üzerine yazılır.
const VARIANTS = {
  normal: (s) => s,
  havasiz: (s) => ({ ...s, weather: null }),
  'hava-bos': (s) => ({ ...s, weather: {} }),
  'hava-gunsuz': (s) => ({ ...s, weather: { ...(s.weather || {}), days: [], hourly: [] } }),
  odak: (s) => ({ ...s, focus: { ...(s.focus || {}), phase: 'work', running: true, left: 600, total: 1500 } }),
};

(async () => {
  const browser = await chromium.launch();
  const T = new Date(2026, 10, 16, 17, 35);
  const ctx = await browser.newContext({ viewport: { width, height: SH }, timezoneId: 'Europe/Istanbul', locale: 'tr-TR' });
  await ctx.addInitScript(fakeInit, { time: T.getTime(), teams: TEAMS });
  await ctx.addInitScript(() => {
    window.__errs = [];
    const orig = console.error.bind(console);
    console.error = (...a) => { window.__errs.push(a.map((x) => (x && x.stack) || String(x)).join(' ')); orig(...a); };
    window.addEventListener('error', (e) => window.__errs.push((e.error && e.error.stack) || e.message));
  });
  const page = await ctx.newPage();
  await page.goto(url);
  await page.waitForFunction(() => window.__ready);
  const scenes = await page.evaluate(() => window.PixelRoom.scenes);
  const found = new Map();
  for (const scene of scenes.slice(Math.max(0, scenes.indexOf(FROM)))) {
    for (const [vname, fn] of Object.entries(VARIANTS)) {
      const base = demoState(T, { settings: { pixel: true, pixelScene: scene, pixelWidth: 'kart' } });
      const st = fn(base);
      await page.evaluate((s) => { window.__errs.length = 0; window.__emit('state', s); }, st);
      process.stdout.write(`${scene}/${vname} `);
      const box = await page.locator('#pixCanvas').boundingBox({ timeout: 8000 }).catch(() => null);
      if (!box) { const r = await Promise.race([page.evaluate(() => 'yanıt veriyor'), new Promise((ok) => setTimeout(() => ok('DONDU'), 5000))]); found.set(`kutu alınamadı: ${r}`, [...(found.get(`kutu alınamadı: ${r}`) || []), `${scene}/${vname}`]); if (r === 'DONDU') break; continue; }
      if (!box || box.width < 20) { found.set(`pixel kart görünmüyor (${scene})`, [scene]); continue; }
      // Sahneyle oynayan kullanıcı: rastgele tıklama, basılı tutma, oklar ve boşluk.
      const end = Date.now() + SEC * 1000;
      const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Enter'];
      while (Date.now() < end) {
        const x = box.x + Math.random() * box.width, y = box.y + Math.random() * box.height;
        await page.mouse.move(x, y);
        if (Math.random() < 0.5) await page.mouse.click(x, y);
        if (Math.random() < 0.2) { await page.mouse.down(); await page.waitForTimeout(80); await page.mouse.up(); }
        await page.keyboard.press(keys[Math.floor(Math.random() * keys.length)]);
        await page.waitForTimeout(60);
      }
      const errs = await page.evaluate(() => window.__errs.splice(0));
      for (const e of errs) {
        const k = e.split('\n').slice(0, 3).join(' | ');
        if (!found.has(k)) { found.set(k, []); console.log(`
YENİ HATA ${scene}/${vname}: ${e}`); }
        found.get(k).push(`${scene}/${vname}`);
      }
    }
  }
  for (const [k, where] of found) console.log(`\n${k}\n  → ${[...new Set(where)].join(', ')}`);
  console.log(`\n${scenes.length} sahne × ${Object.keys(VARIANTS).length} durum, ${found.size} farklı hata`);
  await browser.close();
})();
