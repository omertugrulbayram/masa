// Hata ayıklama: Düzen modunda kartlar ekrana sığıyor mu, araç çubuğu kartları örtüyor mu, konsolda hata var mı?
// Kullanım: node tools/debug-edit.js [cikti-klasoru]  (geçici veri klasörüyle; gerçek veriye dokunmaz)
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'masa-debug-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CASES = {
  yeni: { v: 3, onboarded: true }, // 3.63 sade başlangıç: 11 kart rafta
  hepsi: { v: 3, onboarded: true, settings: { hidden: [] } },
  // Ömer'in düzeni (2026-11-30): Abonelikler + Ses ana sütunun en altında
  ben: { v: 3, onboarded: true, settings: { hidden: ['poem', 'fx', 'weather', 'links'], pixelWidth: 'kart', layout: {
    main: [['pix', 'full'], ['music', 'full'], ['dates', 'half'], ['usage', 'half'], ['focus', 'full'], ['weather', 'half'], ['sys', 'half'], ['fx', 'half'],
      ['links', 'half'], ['limits', 'full'], ['note', 'half'], ['tasks', 'half'], ['abone', 'half'], ['ses', 'half']].map(([id, size]) => ({ id, size })),
    side: ['finder', 'poem', 'matches', 'deals', 'classes', 'etkinlik', 'yemek'] } } },
};

async function run(name, data) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-dbg-'));
  fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify(data));
  const app = await electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir, MASA_FINDER_ROOTS: dir } });
  const logs = [];
  const hook = (w) => {
    w.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[${w.url().split('/').pop()}] ${m.type()}: ${m.text()}`); });
    w.on('pageerror', (e) => logs.push(`[${w.url().split('/').pop()}] pageerror: ${e.message}`));
  };
  app.on('window', hook);
  app.process().stderr.on('data', (b) => { const s = String(b).trim(); if (/error|Error|uncaught/i.test(s)) logs.push(`[main] ${s.slice(0, 400)}`); });
  try {
    let scene = null;
    for (let i = 0; i < 80 && !scene; i++) { scene = app.windows().find((w) => w.url().includes('scene.html')); if (!scene) await sleep(250); }
    for (const w of app.windows()) hook(w);
    await scene.waitForFunction(() => window.Layout, null, { timeout: 15000 });
    await sleep(2500);
    const measure = () => scene.evaluate(() => {
      const bar = document.getElementById('layoutBar');
      const br = bar && !bar.hidden ? bar.getBoundingClientRect() : null;
      const cards = [...document.querySelectorAll('.stack > .glass, .aside > .glass')]
        .filter((e) => !e.hidden && !e.classList.contains('off') && e.getClientRects().length)
        .map((e) => { const r = e.getBoundingClientRect(); return { slot: e.dataset.slot, top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; });
      const off = cards.filter((c) => c.bottom > innerHeight - 2).map((c) => `${c.slot}(${c.top}-${c.bottom})`);
      const under = br ? cards.filter((c) => c.top < br.bottom && c.right > br.left && c.left < br.right).map((c) => c.slot) : [];
      return { h: innerHeight, w: innerWidth, bar: br && { top: Math.round(br.top), bottom: Math.round(br.bottom), left: Math.round(br.left), right: Math.round(br.right) }, u: getComputedStyle(document.documentElement).getPropertyValue('--u'), off, under, n: cards.length };
    });
    const before = await measure();
    await scene.screenshot({ path: path.join(OUT, `${name}-normal.png`) });
    await scene.evaluate(() => window.masa.layoutEdit(true));
    await scene.waitForFunction(() => document.body.classList.contains('editing'), null, { timeout: 8000 });
    await sleep(1500);
    const during = await measure();
    await scene.screenshot({ path: path.join(OUT, `${name}-duzen.png`) });
    await scene.evaluate(() => window.masa.layoutEdit(false));
    await sleep(1200);
    const after = await measure();
    console.log(JSON.stringify({ name, before, during, after }, null, 1));
  } finally {
    await app.close().catch(() => {});
  }
  console.log(`--- ${name} log (${logs.length}) ---\n${logs.join('\n')}`);
}

(async () => {
  for (const [n, d] of Object.entries(CASES)) await run(n, d);
  console.log('ekran görüntüleri:', OUT);
})();
