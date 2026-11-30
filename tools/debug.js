// Genel hata ayıklayıcı: gerçek Electron'u geçici veri klasörleriyle açar (gerçek veriye dokunmaz), bütün pencereleri
// ve ayar seçeneklerini sırayla gezer, sorunları tek raporda toplar:
//  - konsol hata/uyarıları, sayfa hataları, yüklenemeyen dosyalar (her pencere), ana süreç hataları, yardimci.log
//  - kartlar: ekran dışına taşan, birbirinin üstüne binen, içeriği kartın dışına taşan ya da kesilen kartlar
//  - ayarlar ekranı: her bölümde yatay taşma, pencereden dışarı çıkan öğe, kesilen yazı
//  - Düzen modu, ilk kurulum (4 adım), odak (seçim → tam ekran → sarkan saat), kilit saati, klasör bulucu, yerleştirici
//  - bütün görünüm seçenekleri (duvar kağıdı, tema, sahne, kart tarzı, yazı tipi, saat, müzik…) ve pixel kart ayarları
// Kullanım: node tools/debug.js [çıktı-klasörü] [--hizli]   (--hizli: görünüm taraması yalnız ilk 2 seçenek)
// Çıktı: rapor.txt + ekran görüntüleri. Çıkış kodu: sorun varsa 1.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');
const store = require('../store.js');

const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);
const QUICK = args.includes('--hizli');
const OUT = args.find((a) => !a.startsWith('--')) || fs.mkdtempSync(path.join(os.tmpdir(), 'masa-debug-'));
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const issues = new Map(); // metin → { where: Set }
function report(where, text) {
  const k = text.slice(0, 500);
  if (!issues.has(k)) issues.set(k, new Set());
  issues.get(k).add(where);
}
const IGNORE = [
  /Electron Security Warning/, // geliştirme uyarısı, paketli sürümde çıkmaz
  /DevTools/,
];

// ── Sayfa içi denetimler (page.evaluate içinde çalışır) ──
function sceneCheck() {
  const out = [];
  const W = innerWidth, H = innerHeight;
  const shown = (e) => !e.hidden && !e.classList.contains('off') && !e.classList.contains('carried') && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const cards = [...document.querySelectorAll('.stack > .glass, .aside > .glass')].filter(shown);
  const name = (e) => e.dataset.slot || e.id || e.className;
  const rect = (e) => e.getBoundingClientRect();
  for (const c of cards) {
    const r = rect(c);
    if (r.bottom > H + 1 || r.top < -1 || r.right > W + 1 || r.left < -1) out.push(`kart ekran dışında: ${name(c)} (${Math.round(r.left)},${Math.round(r.top)}–${Math.round(r.right)},${Math.round(r.bottom)}; ekran ${W}×${H})`);
  }
  const bar = document.getElementById('layoutBar');
  const all = bar && !bar.hidden ? [...cards, bar] : cards;
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = rect(all[i]), b = rect(all[j]);
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > 3 && h > 3) out.push(`kartlar üst üste: ${name(all[i])} ↔ ${name(all[j])} (${Math.round(w)}×${Math.round(h)} px)`);
    }
  }
  // Kart içeriği: kartın dışına taşan ya da yarısı kesilen yazılar. Tamamen kırpılmış içerik (katlanmış kartın gövdesi)
  // kasıtlıdır, sayılmaz; yarısı görünen yazı sayılır.
  // Görünür alan = kart ile aradaki bütün kırpan (overflow) kutuların kesişimi.
  const visibleBox = (e, card) => {
    let b = rect(card), clipped = false;
    for (let p = e.parentElement; p && p !== card.parentElement; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (p !== card && s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      if (p !== card) clipped = true;
      const r = rect(p);
      b = { left: Math.max(b.left, r.left), top: Math.max(b.top, r.top), right: Math.min(b.right, r.right), bottom: Math.min(b.bottom, r.bottom) };
    }
    return { b, clipped };
  };
  for (const c of cards) {
    for (const e of c.querySelectorAll('*')) {
      if (e.closest('.ed-tools') || ['CANVAS', 'svg', 'path', 'circle', 'rect', 'g', 'line', 'polyline'].includes(e.tagName) || e.classList.contains('bg')) continue;
      if (!e.getClientRects().length || e.children.length || !e.textContent.trim()) continue;
      const cs = getComputedStyle(e);
      if (cs.visibility === 'hidden' || cs.opacity === '0' || cs.position === 'fixed') continue;
      const r = rect(e);
      if (r.width < 2 || r.height < 2) continue;
      const { b: box, clipped } = visibleBox(e, c);
      const outside = r.right <= box.left + 1 || r.left >= box.right - 1 || r.bottom <= box.top + 1 || r.top >= box.bottom - 1;
      if (outside) continue; // tamamen gizli (katlanmış kart gövdesi, kayan liste): kasıtlı
      const over = Math.max(r.right - box.right, box.left - r.left, r.bottom - box.bottom, box.top - r.top);
      if (over > 3) out.push(`${clipped ? 'yarısı kesilen' : 'kartın dışına taşan'} yazı: ${name(c)} › ${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : ''} "${e.textContent.trim().slice(0, 30)}" (${Math.round(over)} px)`);
      if (e.children.length === 0 && e.textContent.trim() && e.scrollWidth > e.clientWidth + 2 && cs.overflowX !== 'visible' && cs.textOverflow !== 'ellipsis' && cs.display !== 'inline') {
        out.push(`kesilen yazı (… yok): ${name(c)} › ${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''} "${e.textContent.trim().slice(0, 30)}"`);
      }
    }
  }
  return out;
}

function pageCheck() {
  const out = [];
  const W = innerWidth;
  const se = document.scrollingElement;
  if (se && se.scrollWidth > W + 1) out.push(`sayfa yatay taşıyor: ${se.scrollWidth} > ${W}`);
  const vis = (e) => e.getClientRects().length > 0 && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden';
  // Boş kutulardaki ipucu yazısı (placeholder) kutuya sığıyor mu?
  const g = document.createElement('canvas').getContext('2d');
  for (const i of document.querySelectorAll('input[placeholder], textarea[placeholder]')) {
    if (!vis(i) || i.value || i.tagName === 'TEXTAREA') continue;
    const cs = getComputedStyle(i);
    g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const room = i.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - (i.type === 'search' ? 16 : 0);
    const need = g.measureText(i.placeholder).width;
    if (need > room + 1) out.push(`ipucu yazısı kesiliyor: input#${i.id || '?'} "${i.placeholder}" (${Math.round(need)} > ${Math.round(room)} px)`);
  }
  for (const e of document.querySelectorAll('body *')) {
    if (!vis(e) || ['svg', 'path', 'circle', 'rect', 'g', 'line', 'polyline', 'OPTION', 'CANVAS'].includes(e.tagName) || e.closest('[aria-hidden="true"]') || e.id === 'bg') continue; // dekor
    const cs = getComputedStyle(e);
    if (cs.position === 'fixed' && cs.pointerEvents === 'none') continue;
    const r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    // Kaydırılan kutuların içindekiler kutuya göre denetlenir
    let box = e.parentElement;
    while (box && box !== document.body) { const o = getComputedStyle(box).overflowY; if (o === 'auto' || o === 'scroll') break; box = box.parentElement; }
    const br = box && box !== document.body ? box.getBoundingClientRect() : { left: 0, right: W };
    if (r.right > br.right + 2 || r.left < br.left - 2) {
      if (e.children.length === 0 || e.tagName === 'INPUT' || e.tagName === 'BUTTON' || e.tagName === 'SELECT') out.push(`öğe kutusunun dışına taşıyor: ${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${typeof e.className === 'string' && e.className ? '.' + e.className.split(' ')[0] : ''} "${(e.textContent || e.value || '').trim().slice(0, 30)}" (${Math.round(Math.max(r.right - br.right, br.left - r.left))} px)`);
    }
    if (e.children.length === 0 && (e.textContent || '').trim() && e.scrollWidth > e.clientWidth + 2 && cs.overflowX !== 'visible' && cs.textOverflow !== 'ellipsis' && cs.display !== 'inline') {
      out.push(`kesilen yazı (… yok): ${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''} "${e.textContent.trim().slice(0, 30)}"`);
    }
  }
  return out;
}

// ── Oturum ──
async function session(name, data, steps) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-dbg-'));
  fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify(data));
  const app = await electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir, MASA_FINDER_ROOTS: dir } });
  let phase = 'açılış';
  const tag = () => `${name}/${phase}`;
  const page = (w) => w.url().split('/').pop().split('?')[0];
  const hooked = new WeakSet();
  const hook = (w) => {
    if (hooked.has(w)) return;
    hooked.add(w);
    w.on('console', (m) => {
      if (!['error', 'warning'].includes(m.type()) || IGNORE.some((re) => re.test(m.text()))) return;
      report(tag(), `[${page(w)}] konsol ${m.type()}: ${m.text()}`);
    });
    w.on('pageerror', (e) => report(tag(), `[${page(w)}] sayfa hatası: ${e.message}`));
    w.on('requestfailed', (r) => { if (r.url().startsWith('file:')) report(tag(), `[${page(w)}] dosya yüklenemedi: ${r.url()}`); });
    w.on('crash', () => report(tag(), `[${page(w)}] SAYFA ÇÖKTÜ`));
  };
  app.on('window', hook);
  app.process().stderr.on('data', (b) => {
    for (const line of String(b).split('\n')) {
      if (/Uncaught|Error:|TypeError|ReferenceError|UnhandledPromise/.test(line) && !IGNORE.some((re) => re.test(line))) report(tag(), `[ana süreç stderr] ${line.trim().slice(0, 300)}`);
    }
  });
  const shot = (w, file) => w.screenshot({ path: path.join(OUT, `${name}-${file}.png`) }).catch(() => {});
  const win = async (part, ms = 15000) => {
    for (let t = 0; t < ms; t += 150) { const w = app.windows().find((x) => x.url().includes(part)); if (w) { hook(w); return w; } await sleep(150); }
    return null;
  };
  const gone = async (part, ms = 4000) => { for (let t = 0; t < ms; t += 150) { if (!app.windows().some((x) => x.url().includes(part))) return true; await sleep(150); } return false; };
  try {
    const scene = await win('scene.html', 20000);
    if (!scene) { report(name, 'kartlar penceresi (scene.html) hiç açılmadı'); return; }
    // Testler gibi: pencereler odak çalmasın; ana süreç hataları toplansın.
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.prototype.show = BrowserWindow.prototype.showInactive;
      BrowserWindow.prototype.focus = () => {};
      global.__dbg = [];
      process.on('uncaughtException', (e) => global.__dbg.push(`uncaughtException: ${e?.stack || e}`));
      process.on('unhandledRejection', (e) => global.__dbg.push(`unhandledRejection: ${e?.stack || e}`));
      for (const k of ['error', 'warn']) {
        const orig = console[k];
        console[k] = (...a) => { global.__dbg.push(`console.${k}: ${a.map(String).join(' ')}`); orig(...a); };
      }
    });
    for (const w of app.windows()) hook(w);
    await scene.waitForFunction(() => window.Layout, null, { timeout: 15000 });
    await sleep(3000);
    const ctx = {
      app, scene, win, gone, shot, sleep,
      phase: (p) => { phase = p; },
      checkScene: async (label) => { for (const t of await ctx.scene.evaluate(sceneCheck)) report(`${name}/${label}`, t); },
      checkPage: async (w, label) => { for (const t of await w.evaluate(pageCheck)) report(`${name}/${label}`, `[${page(w)}] ${t}`); },
      set: (k, v) => ctx.scene.evaluate(([a, b]) => window.masa.setSetting(a, b), [k, v]),
      // Bazı ayarlar (pixel kart genişliği) kartlar penceresini yeniden kurar: yeni sayfayı bul.
      refresh: async () => {
        await sleep(400);
        if (!ctx.scene.isClosed()) return;
        await gone('__yok__', 300);
        for (let t = 0; t < 15000; t += 200) {
          const w = app.windows().find((x) => x.url().includes('scene.html') && !x.isClosed());
          if (w) { hook(w); ctx.scene = w; await w.waitForFunction(() => window.Layout, null, { timeout: 15000 }); await sleep(1500); return; }
          await sleep(200);
        }
        throw new Error('kartlar penceresi yeniden kurulmadı');
      },
    };
    await steps(ctx);
    phase = 'son';
    await sleep(800);
    for (const t of await app.evaluate(() => global.__dbg || [])) if (!IGNORE.some((re) => re.test(t))) report(`${name}/ana süreç`, t.slice(0, 600));
  } catch (e) {
    report(`${name}/${phase}`, `HATA AYIKLAYICI DURDU: ${e.message.split('\n')[0]}`);
  } finally {
    await app.close().catch(() => {});
    try {
      const log = fs.readFileSync(path.join(dir, 'yardimci.log'), 'utf8');
      for (const line of log.split('\n')) if (/hata|error|başarısız|failed|exception|çöktü/i.test(line) && !/bildirim gösterilmedi/.test(line)) report(`${name}/yardimci.log`, line.replace(/^\S+ /, '').slice(0, 300));
    } catch {}
  }
}

// ── Adımlar ──
async function controlTour(c, label) {
  c.phase('ayarlar ekranı');
  await c.app.evaluate(({ ipcMain }) => ipcMain.emit('control:toggle', {}));
  const ctl = await c.win('index.html');
  if (!ctl) return report(label, 'ayarlar ekranı (index.html) açılmadı');
  await ctl.waitForLoadState();
  await sleep(1200);
  const cats = await ctl.evaluate(() => [...document.querySelectorAll('.nav[data-cat]')].map((b) => b.dataset.cat));
  for (const cat of cats) {
    c.phase(`ayarlar › ${cat}`);
    await ctl.evaluate((k) => document.querySelector(`.nav[data-cat="${k}"]`).click(), cat);
    await sleep(700);
    await c.checkPage(ctl, `ayarlar › ${cat}`);
    await c.shot(ctl, `ayarlar-${cat}`);
  }
  await c.app.evaluate(({ ipcMain }) => ipcMain.emit('control:hide', {}));
  await sleep(500);
}

async function editTour(c, label) {
  c.phase('düzen modu');
  await c.scene.evaluate(() => window.masa.layoutEdit(true));
  await c.scene.waitForFunction(() => document.body.classList.contains('editing'), null, { timeout: 8000 });
  await sleep(1500);
  await c.checkScene(`${label} düzen modu`);
  await c.shot(c.scene, 'duzen');
  await c.scene.evaluate(() => window.masa.layoutEdit(false));
  await sleep(1200);
  await c.checkScene(`${label} düzen sonrası`);
}

async function windowsTour(c) {
  // Odak: seçim → tam ekran → sarkan saat → dur
  c.phase('odak');
  await c.scene.evaluate(() => window.masa.focus('start'));
  const chooser = await c.win('chooser.html', 6000);
  if (!chooser) report('odak', 'odak seçim penceresi açılmadı');
  else {
    await sleep(600); await c.checkPage(chooser, 'odak seçimi'); await c.shot(chooser, 'odak-secim');
    await chooser.evaluate(() => document.querySelector('.opt[data-view="full"]')?.click());
    const full = await c.win('full.html', 6000);
    if (!full) report('odak', 'tam ekran açılmadı');
    else { await sleep(900); await c.checkPage(full, 'odak tam ekran'); await c.shot(full, 'odak-tam'); }
    await c.scene.evaluate(() => window.masa.focus('view:hang'));
    const hang = await c.win('hang.html', 6000);
    if (!hang) report('odak', 'sarkan saat açılmadı');
    else { await sleep(1500); await c.shot(hang, 'odak-sarkan'); }
  }
  await c.scene.evaluate(() => window.masa.focus('stop'));
  await sleep(1500);

  c.phase('kilit saati');
  await c.app.evaluate(() => global.masaCtx.lockClock.open(true));
  const clock = await c.win('clock.html', 6000);
  if (!clock) report('kilit saati', 'kilit saati önizlemesi açılmadı');
  else { await sleep(1500); await c.checkPage(clock, 'kilit saati'); await c.shot(clock, 'kilit-saati'); }
  await c.app.evaluate(() => global.masaCtx.lockClock.close('debug'));
  await sleep(800);

  c.phase('klasör bulucu');
  await c.app.evaluate(() => global.masaCtx.windows.toggleFinder());
  const finder = await c.win('finder.html', 6000);
  if (!finder) report('klasör bulucu', 'klasör bulucu açılmadı');
  else {
    await sleep(700);
    await finder.evaluate(() => { const i = document.querySelector('input'); if (i) { i.value = 'ders'; i.dispatchEvent(new Event('input', { bubbles: true })); } });
    await sleep(900);
    await c.checkPage(finder, 'klasör bulucu'); await c.shot(finder, 'klasor-bulucu');
    await c.app.evaluate(() => global.masaCtx.windows.hideFinder());
  }
  await sleep(600);

  c.phase('pencere yerleştirici');
  await c.app.evaluate(() => global.masaArrange.toggle());
  const arr = await c.win('arrange.html', 6000);
  if (!arr) report('pencere yerleştirici', 'pencere yerleştirici açılmadı');
  else { await sleep(1500); await c.checkPage(arr, 'pencere yerleştirici'); await c.shot(arr, 'yerlestirici'); await c.app.evaluate(() => global.masaArrange.hide()); }
  await sleep(600);
}

async function looksSweep(c) {
  const sweeps = Object.entries(store.LOOKS).map(([k, [def, names]]) => [k, def, Object.keys(names)]);
  sweeps.push(['pixelWidth', 'yan', Object.keys(store.PIXEL_WIDTHS)], ['pixelFrame', 'cam', Object.keys(store.PIXEL_FRAMES)],
    ['pixelWalker', 'kedi', Object.keys(store.PIXEL_WALKERS)], ['pixelMotion', 'dongu', Object.keys(store.PIXEL_MOTIONS)],
    ['pixelH', 13, [store.PIXEL_H[0], store.PIXEL_H[1]]], ['lite', 'auto', ['on', 'off']]);
  for (const [k, def, values] of sweeps) {
    for (const v of QUICK ? values.slice(0, 2) : values) {
      c.phase(`görünüm ${k}=${v}`);
      const res = await c.set(k, v).catch(() => null);
      await c.refresh();
      if (res && res.ok === false) { report(`görünüm ${k}=${v}`, `ayar reddedildi: ${JSON.stringify(res)}`); continue; }
      await sleep(k === 'pixelScene' ? 1600 : 700);
      const before = issues.size;
      await c.checkScene(`görünüm ${k}=${v}`);
      if (issues.size > before) await c.shot(c.scene, `gorunum-${k}-${v}`);
    }
    await c.set(k, def).catch(() => null);
    await c.refresh();
  }
  await sleep(800);
}

// ── Senaryolar ──
const BEN_LAYOUT = {
  main: [['pix', 'full'], ['music', 'full'], ['dates', 'half'], ['usage', 'half'], ['focus', 'full'], ['weather', 'half'], ['sys', 'half'], ['fx', 'half'],
    ['links', 'half'], ['limits', 'full'], ['note', 'half'], ['tasks', 'half'], ['abone', 'half'], ['ses', 'half']].map(([id, size]) => ({ id, size })),
  side: ['finder', 'poem', 'matches', 'deals', 'classes', 'etkinlik', 'yemek'],
};

(async () => {
  const t0 = Date.now();
  // 1) İlk kurulum: 4 adım, sonra sade başlangıç kartları
  await session('kurulum', { v: 3 }, async (c) => {
    c.phase('kurulum');
    const ctl = await c.win('index.html');
    if (!ctl) return report('kurulum', 'ilk açılışta kurulum ekranı açılmadı');
    await ctl.waitForFunction(() => !document.getElementById('setup').hidden, null, { timeout: 10000 }).catch(() => report('kurulum', 'kurulum bölümü görünmedi'));
    for (let s = 1; s <= 4; s++) {
      c.phase(`kurulum adım ${s}`);
      await sleep(1400);
      await c.checkPage(ctl, `kurulum adım ${s}`);
      await c.shot(ctl, `kurulum-${s}`);
      await ctl.evaluate(() => document.getElementById('sNext')?.click());
    }
    await sleep(2500);
    c.phase('kurulum sonrası kartlar');
    await c.checkScene('kurulum sonrası');
    await c.shot(c.scene, 'kartlar');
    await editTour(c, 'kurulum');
  });
  // 2) Bütün kartlar açık: kartlar, düzen modu, ayarlar ekranı, bütün pencereler, bütün görünüm seçenekleri
  await session('hepsi', { v: 3, onboarded: true, settings: { hidden: [] } }, async (c) => {
    c.phase('kartlar'); await c.checkScene('kartlar'); await c.shot(c.scene, 'kartlar');
    await editTour(c, 'hepsi');
    await controlTour(c, 'hepsi');
    await windowsTour(c);
    await looksSweep(c);
  });
  // 3) Ömer'in düzeni
  await session('ben', { v: 3, onboarded: true, settings: { hidden: ['poem', 'fx', 'weather', 'links'], pixelWidth: 'kart', layout: BEN_LAYOUT } }, async (c) => {
    c.phase('kartlar'); await c.checkScene('kartlar'); await c.shot(c.scene, 'kartlar');
    await editTour(c, 'ben');
  });

  const lines = [`Masa hata ayıklama raporu · ${new Date().toLocaleString('tr-TR')} · ${Math.round((Date.now() - t0) / 1000)} sn`, `Ekran görüntüleri: ${OUT}`, ''];
  if (!issues.size) lines.push('✓ Sorun bulunmadı.');
  else {
    lines.push(`${issues.size} farklı sorun:`, '');
    for (const [text, where] of issues) lines.push(`• ${text}`, `    nerede: ${[...where].slice(0, 6).join(', ')}${where.size > 6 ? ` (+${where.size - 6})` : ''}`);
  }
  const txt = lines.join('\n');
  fs.writeFileSync(path.join(OUT, 'rapor.txt'), txt);
  console.log(txt);
  process.exit(issues.size ? 1 : 0);
})();
