// README görsellerini üretir: `npm run shots` → docs/img/. Masa'nın gerçek sayfaları (ui/) Chromium'da açılır;
// Electron ve kişisel veri gerekmez. GIF için ffmpeg PATH'te olmalı.
// Masaüstü ve kartlar görseli o anın saatiyle ve CANLI veriyle çekilir (live.js: maçlar, oyun fırsatları, hava, kurlar);
// dersler, tarihler, şarkı örnek veridir (demo.js). Çekim zamanı README'de <!-- canli --> işaretleri arasına yazılır.
// Oda, tema, kilit saati ve ayar görselleri sabit saatle (T0) örnek veriyle çekilir.
process.env.TZ = 'Europe/Istanbul';
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const fakeInit = require('./fake');
const { demoState, demoMatches, demoDeals, LYRICS, ALBUM, TEAMS } = require('./demo');
const { liveData } = require('./live');

// README'deki şarkı: gerçek bir çalma anı (sarki/sarki.json + kapak.png); sözler çekimde lrclib'den canlı alınır.
const SONG_DIR = path.join(__dirname, 'sarki');
const REAL_SONG = JSON.parse(fs.readFileSync(path.join(SONG_DIR, 'sarki.json'), 'utf8'));
REAL_SONG.art = `data:image/png;base64,${fs.readFileSync(path.join(SONG_DIR, 'kapak.png')).toString('base64')}`;
let songLines = null; // canlı sözler gelince dolar

const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'docs', 'img');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-shots-'));
const SW = 1920, SH = 1080;
const ui = (page, q = {}) => `${pathToFileURL(path.join(ROOT, 'ui', page)).href}?${new URLSearchParams(q)}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T0 = new Date(2026, 10, 12, 14, 40); // Perşembe öğleden sonra
const only = process.argv.slice(2);
const want = (name) => !only.length || only.includes(name);

// main/windows.js panelBounds ile aynı hesap (görev çubuğu yok sayılır).
function panel() {
  const u = Math.max(10.5, Math.min(24, Math.min(SW * 0.0086, SH * 0.0136)));
  const stackW = Math.ceil(u * 34) + 48;
  const width = stackW + Math.ceil(u * 19.5);
  return { u, width, x: SW - width, query: { u: u.toFixed(2), x: String(SW - width), y: '0', sw: String(SW), sh: String(SH) } };
}

// Klasör aç görselleri için örnek klasörler; sıralama uygulamanın kendi kodu (store.rankFolders).
const store = require('../../store');
const FOLDERS = [
  ['Masaüstü', '', '', 0, 'desktop'], ['Okul', 'Masaüstü', 'Masaüstü', 1], ['Ders Notları', 'Okul', 'Masaüstü › Okul', 2],
  ['Ders Notları Eski', 'Arşiv', 'Masaüstü › Okul › Arşiv', 3], ['Vize Soruları', 'Okul', 'Belgeler › Okul', 2],
  ['Notlar', 'Belgeler', 'Belgeler', 1], ['İndirilenler', '', '', 0, 'downloads'], ['Projeler', 'Belgeler', 'Belgeler', 1],
  ['Fotoğraflar', 'Masaüstü', 'Masaüstü', 1], ['Staj Belgeleri', 'Belgeler', 'Belgeler', 1],
].map(([name, parent, where, depth, alias], i) => ({ path: `F${i}`, name, parent, where, depth, alias }));
const FOLDER_USED = { F2: { n: 6, at: Date.now() }, F4: { n: 3, at: Date.now() } };
// Birkaç örnek dosya da: "ders notlarım klasörünü aç" yazınca klasörler önde kalır, "vize pdf" yazınca dosya gelir.
FOLDERS.push(...[
  ['Vize Soruları 2025.pdf', 'Vize Soruları', 'Belgeler › Okul › Vize Soruları', 3], ['Ders Notları Hafta 5.pdf', 'Ders Notları', 'Masaüstü › Okul › Ders Notları', 3],
  ['Diferansiyel Hafta 3.pptx', 'Ders Notları', 'Masaüstü › Okul › Ders Notları', 3],
].map(([name, parent, where, depth], i) => ({ path: `D${i}`, name, parent, where, depth, file: true, kind: store.fileKind(name) })));
const finderRank = (text) => store.rankFolders(FOLDERS, text, FOLDER_USED)
  .map((e) => ({ id: e.path, name: e.name, where: e.where, ...(e.file ? { file: true, kind: e.kind } : {}) }));

let browser;
async function context(time, viewport, scale = 1) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale, timezoneId: 'Europe/Istanbul', locale: 'tr-TR' });
  await ctx.addInitScript(fakeInit, { time: time.getTime(), teams: TEAMS });
  await ctx.exposeFunction('__finderRank', finderRank);
  return ctx;
}

// Sayfaya (ya da iframe'e) olay gönder.
const emit = (target, ch, v) => target.evaluate(([c, x]) => window.__emit(c, x), [ch, v]);

async function wallpaper(time, opts = {}) {
  const ctx = await context(time, { width: 400, height: 300 });
  const page = await ctx.newPage();
  await page.goto(ui('wall.html', { w: String(SW), h: String(SH) }));
  await page.waitForFunction(() => window.__ready);
  await emit(page, 'state', demoState(time, opts));
  await page.waitForFunction(() => window.__wall, null, { timeout: 15000 });
  const b64 = await page.evaluate(() => { let s = ''; const a = window.__wall; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); });
  await ctx.close();
  const file = path.join(TMP, `wall-${time.getTime()}-${opts.theme || 'dark'}-${opts.wx ?? 2}.png`);
  fs.writeFileSync(file, Buffer.from(b64, 'base64'));
  return file;
}

// Kartlar sayfasını doldur: durum, kapak, sözler, maçlar, oyunlar, ses seviyesi.
async function feedScene(target, time, opts = {}) {
  await target.waitForFunction(() => window.__ready);
  // Sözler bulunduysa gerçek şarkı çalar; bulunamazsa uydurma şarkı (söz kartı boş kalmasın).
  const song = songLines ? REAL_SONG : null;
  const st = demoState(time, { song, ...opts });
  await emit(target, 'state', st);
  if (st.media) {
    await emit(target, 'media:art', { id: 1, data: song ? song.art : ALBUM });
    await emit(target, 'media:lyrics', { key: `${st.media.title}|${st.media.artist}`, lines: song ? songLines : LYRICS });
  }
  await emit(target, 'matches', opts.liveMatches ?? (opts.matches === false ? [] : demoMatches(time)));
  await emit(target, 'deals', opts.liveDeals ?? demoDeals(time));
  // Durum ana süreçte saniyede birkaç kez gelir; ses seviyesi 50 ms'de bir.
  await target.evaluate(([s]) => {
    setInterval(() => { s.media && (s.media = { ...s.media }); window.__emit('state', s); }, 1000);
    let lv = 0.4;
    setInterval(() => { lv = Math.min(1, Math.max(0.05, lv + (Math.random() - 0.45) * 0.35)); window.__emit('media:level', lv); }, 50);
  }, [st]);
}

// Masaüstü: duvar kağıdı + sağda kart penceresi (iframe), Windows'taki yerleşimin aynısı.
async function desktop(time, opts = {}) {
  const wall = await wallpaper(time, opts);
  const p = panel();
  const host = path.join(TMP, `desk-${time.getTime()}.html`);
  fs.writeFileSync(host, `<!doctype html><meta charset="utf-8"><style>:root{color-scheme:dark}html,body{margin:0;width:${SW}px;height:${SH}px;overflow:hidden;background:#000 url('${pathToFileURL(wall).href}') 0 0/${SW}px ${SH}px}
    iframe{position:absolute;left:${p.x}px;top:0;width:${p.width}px;height:${SH}px;border:0;background:transparent}</style>
    <iframe src="${ui('scene.html', p.query)}" allowtransparency="true"></iframe>`);
  // 2 kat çözünürlük: küçültülünce yazı ve pixel sanat keskin kalır.
  const ctx = await context(time, { width: SW, height: SH }, 2);
  const page = await ctx.newPage();
  await page.goto(pathToFileURL(host).href);
  const frame = page.frames().find((f) => f.url().includes('scene.html'));
  await feedScene(frame, time, opts);
  await sleep(2500);
  return { ctx, page, frame, wall };
}

// Bir bölgeden kare kare GIF (ekran görüntüsü döngüsü; video kaydından daha net).
async function gif(page, clip, name, { seconds = 6, width = clip.width } = {}) {
  const dir = fs.mkdtempSync(path.join(TMP, 'frames-'));
  const start = Date.now();
  let n = 0;
  while (Date.now() - start < seconds * 1000) {
    await page.screenshot({ path: path.join(dir, `${String(n).padStart(4, '0')}.png`), clip });
    n++;
  }
  const fps = Math.max(4, Math.round(n / seconds));
  const out = path.join(OUT, `${name}.gif`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(dir, '%04d.png'),
    '-vf', `scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=192:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle`,
    '-loop', '0', out]);
  console.log(`${name}.gif  ${n} kare, ${fps} fps, ${Math.round(fs.statSync(out).size / 1024)} KB`);
}

// Ögelerin birleşik kutusu (sayfa koordinatı), kenar payıyla.
async function box(frame, sels, padPx = 14) {
  const bs = (await Promise.all(sels.map((s) => frame.locator(s).first().boundingBox()))).filter(Boolean);
  const x = Math.min(...bs.map((b) => b.x)) - padPx, y = Math.max(0, Math.min(...bs.map((b) => b.y)) - padPx);
  const r = Math.max(...bs.map((b) => b.x + b.width)) + padPx, bt = Math.max(...bs.map((b) => b.y + b.height)) + padPx;
  return { x: Math.round(x), y: Math.round(y), width: Math.round(r - x), height: Math.round(bt - y) };
}

// Görselleri yan yana dizen sayfa (etiketli), bulanık duvar kağıdı zemininde.
// item.files varsa görseller hücrede alt alta (doğal boyda) durur; o zaman sayfanın boyu içeriğe göre çekilir.
async function collage(items, name, { cols = items.length, cell, gap = 28, label = true, bg } = {}) {
  const rows = Math.ceil(items.length / cols);
  const W = cols * cell.w + (cols + 1) * gap;
  const stacked = items.some((it) => it.files);
  const H = rows * (cell.h + (label ? 34 : 0)) + (rows + 1) * gap;
  const html = `<!doctype html><meta charset="utf-8"><style>
    html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;font:600 17px "Segoe UI",sans-serif;color:#e9ecf6}
    .bg{position:absolute;inset:-60px;background:#0c0e14 ${bg ? `url('${pathToFileURL(bg).href}') center/cover` : ''};filter:blur(28px) brightness(.55)}
    .g{position:relative;display:flex;flex-wrap:wrap;justify-content:center;gap:${gap}px;padding:${gap}px}
    figure{margin:0;display:grid;gap:10px;justify-items:center}
    img{width:${cell.w}px;height:${cell.h}px;object-fit:contain;filter:drop-shadow(0 14px 26px rgba(0,0,0,.45))}
    figcaption{opacity:.85;letter-spacing:.02em}
    figure.st{align-content:start}figure.st img{height:auto}
    ${stacked ? 'html,body{height:auto}.g{width:' + W + 'px;box-sizing:border-box}' : ''}</style><div class="bg"></div><div class="g">${items.map((it) => (it.files
    ? `<figure class="st">${label ? `<figcaption>${it.label}</figcaption>` : ''}${it.files.map((x) => `<img src="${pathToFileURL(x).href}">`).join('')}</figure>`
    : `<figure><img src="${pathToFileURL(it.file).href}">${label ? `<figcaption>${it.label}</figcaption>` : ''}</figure>`)).join('')}</div>`;
  const file = path.join(TMP, `${name}.html`);
  fs.writeFileSync(file, html);
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  const page = await ctx.newPage();
  await page.goto(pathToFileURL(file).href);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  // Alt alta görsellerde sayfa içeriğin boyuna getirilir (bulanık arka plan da bu boya yayılsın).
  if (stacked) await page.setViewportSize({ width: W, height: await page.evaluate(() => Math.ceil(document.querySelector('.g').getBoundingClientRect().height)) });
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  await ctx.close();
  console.log(`${name}.png`);
}

// README'de <!-- canli --> … <!-- /canli --> arasını çekim zamanı ve kaynaklarla günceller.
function stampReadme(live) {
  const file = path.join(ROOT, 'README.md');
  const when = new Date(live.at).toLocaleString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const names = { matches: 'maçlar', deals: 'oyun fırsatları', weather: 'hava', rates: 'kurlar', lyrics: 'şarkı sözleri' };
  const ok = Object.keys(names).filter((k) => live[k]).map((k) => names[k]);
  const list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} ve ${a.at(-1)}` : a[0] || '');
  let text = `Çekim: ${when} (İstanbul). `;
  const live1 = list(ok);
  if (ok.length) text += `${live1[0].toLocaleUpperCase('tr-TR')}${live1.slice(1)} o an Masa'nın kendi koduyla canlı çekildi. Çalan şarkı gerçek: ${REAL_SONG.artist} – ${REAL_SONG.title}. Dersler ve tarihler örnek veridir.`;
  if (live.failed.length) text += ` Alınamayan (örnek veriyle): ${list(live.failed.map((k) => names[k]))}.`;
  const src = fs.readFileSync(file, 'utf8');
  if (!src.includes('<!-- canli -->')) { console.warn('README içinde <!-- canli --> işareti yok'); return; }
  const next = src.replace(/<!-- canli -->[\s\S]*?<!-- \/canli -->/, `<!-- canli -->${text}<!-- /canli -->`);
  fs.writeFileSync(file, next);
  console.log(`README: ${text}`);
}

const at = (h, m = 0) => new Date(2026, 10, 12, h, m);

// Duvar kağıdının üstüne küçük cam etiket (tema adı ya da saat) koyup kare olarak kaydeder.
async function labeled(file, label, i) {
  const W = 1280, H = 720;
  const html = `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;font:600 30px "Segoe UI",sans-serif;color:#f3f4fa}
    body{background:url('${pathToFileURL(file).href}') center/cover}
    b{position:absolute;left:44px;bottom:40px;padding:12px 24px;border-radius:22px;background:rgba(12,14,24,.55);border:1px solid rgba(255,255,255,.18);backdrop-filter:blur(8px)}</style><b>${label}</b>`;
  const page = path.join(TMP, `lab-${i}.html`);
  fs.writeFileSync(page, html);
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  const p = await ctx.newPage();
  await p.goto(pathToFileURL(page).href);
  await p.waitForFunction(() => getComputedStyle(document.body).backgroundImage !== 'none');
  await sleep(150);
  const out = path.join(TMP, `lab-${i}.png`);
  await p.screenshot({ path: out });
  await ctx.close();
  return out;
}

// Kareler arasında yumuşak geçişli GIF (ffmpeg xfade).
function slideshow(files, name, { hold = 1.6, fade = 0.6, width = 760, fps = 12 } = {}) {
  const args = ['-y', '-loglevel', 'error'];
  for (const f of files) args.push('-loop', '1', '-t', String(hold + fade), '-i', f);
  let chain = '', last = '[0:v]';
  files.slice(1).forEach((_, i) => {
    const outL = `[x${i}]`;
    chain += `${last}[${i + 1}:v]xfade=transition=fade:duration=${fade}:offset=${((i + 1) * hold + i * fade).toFixed(2)}${outL};`;
    last = outL;
  });
  chain += `${last}fps=${fps},scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=sierra2_4a`;
  const out = path.join(OUT, `${name}.gif`);
  execFileSync('ffmpeg', [...args, '-filter_complex', chain, '-loop', '0', out]);
  console.log(`${name}.gif  ${files.length} kare, ${Math.round(fs.statSync(out).size / 1024)} KB`);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  browser = await chromium.launch({ args: ['--allow-file-access-from-files', '--force-color-profile=srgb'] });
  try {
    if (want('desktop')) {
      // 1) Masaüstünün tamamı + iki hareketli bölge, şu anın saati ve canlı veriyle.
      const live = await liveData(Date.now(), { song: REAL_SONG });
      songLines = live.lyrics;
      const TL = new Date(live.at);
      const lopts = { weather: live.weather || undefined, rates: live.rates || undefined, liveMatches: live.matches ?? undefined, liveDeals: live.deals ?? undefined };
      if (live.weather) Object.assign(lopts, { wx: live.weather.code, isDay: live.weather.isDay });
      const d = await desktop(TL, lopts);
      const big = path.join(TMP, 'masaustu-2x.png');
      await d.page.screenshot({ path: big });
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', big, '-vf', 'scale=1920:-1:flags=lanczos', '-q:v', '2', path.join(OUT, 'masaustu.jpg')]);
      console.log('masaustu.jpg');
      await gif(d.page, await box(d.frame, ['#pix', '#music']), 'oda-muzik', { seconds: 7, width: 760 });
      // Sol sütunun kartları yan yana: maçlar, oyun fırsatları, günün dersleri.
      await d.ctx.close();
      // Kartlar saydam zeminli tek başına sayfadan çekilir (iframe'de arkadaki duvar kağıdı köşelere girer).
      const p = panel();
      const ctx = await context(TL, { width: p.width, height: SH }, 2);
      const page = await ctx.newPage();
      await page.goto(ui('scene.html', p.query));
      await feedScene(page, TL, lopts);
      await sleep(2500);
      const cards = [];
      const tag = (ok) => (ok ? ' · canlı' : ' · örnek');
      for (const [sel, label] of [['#matches', `Bugünün maçları${tag(live.matches)}`], ['#deals', `Oyun fırsatları${tag(live.deals)}`],
        ['.weather', `Hava${tag(live.weather)}`]]) {
        if (await page.locator(sel).first().isHidden()) { console.warn(`${sel} kartı boş (bugün gösterecek bir şey yok), atlandı`); continue; }
        const file = path.join(TMP, `card-${cards.length}.png`);
        await page.locator(sel).first().screenshot({ path: file, omitBackground: true });
        cards.push({ file, label });
      }
      await ctx.close();
      // Dersler örnek veri: çekim hafta sonu ya da akşama denk gelse de program görünsün diye hafta içi öğleden sonra (T0).
      const cctx = await context(T0, { width: p.width, height: SH }, 2);
      const cpage = await cctx.newPage();
      await cpage.goto(ui('scene.html', p.query));
      await feedScene(cpage, T0);
      await sleep(1500);
      cards.push({ file: path.join(TMP, 'card-classes.png'), label: 'Günün dersleri · örnek' });
      await cpage.locator('#classes').screenshot({ path: cards.at(-1).file, omitBackground: true });
      await cctx.close();
      await collage(cards, 'kartlar', { cols: cards.length, cell: { w: 300, h: 430 }, bg: d.wall });
      stampReadme(live);
    }

    if (want('rooms')) {
      // 2) Pixel oda: günün saatleri ve hava.
      const variants = [
        [new Date(2026, 10, 12, 8, 20), { wx: 0 }, 'Sabah'],
        [new Date(2026, 10, 12, 13, 10), { wx: 2 }, 'Öğle'],
        [new Date(2026, 10, 12, 16, 50), { wx: 0 }, 'Gün batımı'],
        [new Date(2026, 10, 12, 15, 0), { wx: 63 }, 'Yağmur'],
        [new Date(2026, 10, 12, 21, 30), { wx: 0, isDay: false, focus: true }, 'Gece, odak turu'],
        [new Date(2026, 10, 12, 20, 0), { wx: 73, isDay: false }, 'Kar'],
      ];
      const items = [];
      for (const [time, opts, label] of variants) {
        const p = panel();
        const ctx = await context(time, { width: p.width, height: SH });
        const page = await ctx.newPage();
        await page.goto(ui('scene.html', p.query));
        await feedScene(page, time, { ...opts, playing: opts.wx !== 63 });
        await sleep(1800);
        const file = path.join(TMP, `room-${items.length}.png`);
        await page.locator('#pix').screenshot({ path: file, omitBackground: true });
        items.push({ file, label });
        await ctx.close();
      }
      await collage(items, 'pixel-oda', { cols: 3, cell: { w: 460, h: 178 }, bg: await wallpaper(T0) });
    }

    if (want('themes')) {
      // 3) Duvar kağıtları: 8 tema (kolaj + sırayla geçen GIF) ve gün akışı temasının bir günü (GIF).
      const items = [
        { file: await wallpaper(at(15), { theme: 'dark' }), label: 'Koyu' },
        { file: await wallpaper(at(9), { theme: 'flow', wx: 0 }), label: 'Gün akışı · sabah' },
        { file: await wallpaper(at(18, 30), { theme: 'flow', wx: 61, isDay: false }), label: 'Gün akışı · yağmurlu akşam' },
        { file: await wallpaper(at(13), { theme: 'ocean', wx: 0 }), label: 'Okyanus' },
        { file: await wallpaper(at(19, 30), { theme: 'ember', wx: 3, isDay: false }), label: 'Kor' },
        { file: await wallpaper(at(8), { theme: 'forest', wx: 45 }), label: 'Orman · sisli sabah' },
        { file: await wallpaper(at(23), { theme: 'aurora', wx: 0, isDay: false }), label: 'Kuzey ışıkları · açık gece' },
        { file: await wallpaper(at(17), { theme: 'rose', wx: 2 }), label: 'Gül' },
        { file: await wallpaper(at(21), { theme: 'mono', wx: 73, isDay: false }), label: 'Grafit · kar' },
      ];
      await collage(items, 'temalar', { cols: 3, cell: { w: 520, h: 293 } });
      // 8 tema sırayla (gün akışı bir kez, sabah).
      const frames = [];
      for (const [i, it] of items.filter((x) => !x.label.includes('akşam')).entries()) frames.push(await labeled(it.file, it.label.split(' · ')[0], `t${i}`));
      slideshow(frames, 'duvar-kagitlari', { hold: 1.5, fade: 0.6 });
      // Gün akışı teması bir gün boyunca: renkler saate göre kayar, gece yıldızlar.
      const day = [[5, 30], [7, 0], [9, 0], [12, 0], [15, 0], [17, 30], [18, 30], [20, 0], [22, 0], [23, 30]];
      const dayFrames = [];
      for (const [i, [h, m]] of day.entries()) {
        const night = h < 7 || h >= 18;
        const file = await wallpaper(at(h, m), { theme: 'flow', wx: 0, isDay: !night });
        dayFrames.push(await labeled(file, `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`, `d${i}`));
      }
      slideshow(dayFrames, 'gun-akisi', { hold: 0.9, fade: 0.5 });
    }

    if (want('finder')) {
      // 4) Klasör aç: Ctrl+Alt+Boşluk penceresine komut yazılır, sonuçlar yazdıkça değişir (hareketli).
      // Pencere saydam: duvar kağıdının üstünde, masaüstündeki gibi çekilir. Sıralama store.rankFolders.
      const wall = await wallpaper(at(16, 20), { theme: 'aurora', wx: 0 });
      const GW = 680, GH = 360;
      const host = path.join(TMP, 'finder-host.html');
      fs.writeFileSync(host, `<!doctype html><meta charset="utf-8"><style>:root{color-scheme:dark}html,body{margin:0;width:${GW}px;height:${GH}px;overflow:hidden;background:#000 url('${pathToFileURL(wall).href}') 30% 60%/1400px auto}
        iframe{position:absolute;left:40px;top:36px;width:600px;height:300px;border:0;background:transparent}</style>
        <iframe src="${ui('finder.html')}" allowtransparency="true"></iframe>`);
      // Yazım akıcı görünsün diye ekran görüntüsü döngüsü yerine video kaydı, sonra GIF.
      const vdir = fs.mkdtempSync(path.join(TMP, 'video-'));
      const ctx = await browser.newContext({ viewport: { width: GW, height: GH }, timezoneId: 'Europe/Istanbul', locale: 'tr-TR', recordVideo: { dir: vdir, size: { width: GW, height: GH } } });
      await ctx.addInitScript(fakeInit, { time: T0.getTime(), teams: TEAMS });
      await ctx.exposeFunction('__finderRank', finderRank);
      const page = await ctx.newPage();
      const started = Date.now();
      await page.goto(pathToFileURL(host).href);
      const frame = page.frames().find((f) => f.url().includes('finder.html'));
      await frame.waitForSelector('.fd-in');
      await frame.evaluate(() => window.__emit('finder:show'));
      const typing = (async () => {
        await sleep(900);
        for (const ch of 'ders notlarım klasörünü aç') { await frame.type('.fd-in', ch); await sleep(95); }
        await sleep(1400);
        await frame.press('.fd-in', 'ArrowDown'); await sleep(800);
        await frame.press('.fd-in', 'ArrowUp'); await sleep(1600);
      })();
      const skip = (Date.now() - started) / 1000 + 0.2;
      await typing;
      const video = await page.video().path();
      await ctx.close();
      const out = path.join(OUT, 'klasor-ac.gif');
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', skip.toFixed(2), '-i', video, '-vf',
        `fps=10,scale=${GW}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle`, '-loop', '0', out]);
      console.log(`klasor-ac.gif  ${Math.round(fs.statSync(out).size / 1024)} KB`);
    }

    if (want('poem')) {
      // 4) Günün şiiri: 14 rulo teması, her biri kapalı (üstte) ve açık (altta); kamu malı dörtlükler.
      const POEMS = require('../../data/siirler.json').poems;
      const pick = (a, first) => POEMS.find((x) => x.a === a && x.l[0].startsWith(first));
      const poems = [pick('Karacaoğlan', 'Gel gönül gurbete'), pick('Köroğlu', 'Dağlar duman'), pick('Pir Sultan Abdal', 'Söyleşelim'), pick('Yunus Emre', 'Ben aşkından')];
      if (poems.some((x) => !x)) throw new Error('şiir bulunamadı');
      const themes = [['parsomen', 'Parşömen'], ['masa', 'Gece mavisi'], ['gece', 'Yıldızlı gece'], ['ebru', 'Ebru'], ['ferman', 'Ferman'], ['papirus', 'Papirüs'], ['washi', 'Washi'],
        ['defter', 'Defter'], ['hazine', 'Hazine haritası'], ['ayaz', 'Ayaz'], ['sakura', 'Sakura'], ['orman', 'Orman'], ['kadife', 'Kadife'], ['tebesir', 'Kara tahta']];
      const items = [];
      for (const [i, [theme, label]] of themes.entries()) {
        const p = panel();
        const ctx = await context(T0, { width: p.width, height: SH }, 2);
        const page = await ctx.newPage();
        await page.goto(ui('scene.html', p.query));
        await feedScene(page, T0, { poem: poems[i % poems.length], settings: { poemTheme: theme } });
        await page.waitForFunction(() => !document.getElementById('poem').hidden);
        // Harf harf yazılma beklenmesin: animasyon kapatılır (CSP satır içi stile izin vermez, yapılandırılmış sayfa kullanılır).
        await page.evaluate(() => { const sh = new CSSStyleSheet(); sh.replaceSync('.pm-lines.ink i, .pm-by.ink { animation: none !important; opacity: 1 !important; }'); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sh]; });
        await sleep(900);
        const shut = path.join(TMP, `poem-${theme}-kapali.png`), open = path.join(TMP, `poem-${theme}-acik.png`);
        await page.locator('#poem').screenshot({ path: shut, omitBackground: true });
        await page.evaluate(() => document.getElementById('poem').click());
        await sleep(1500);
        await page.locator('#poem').screenshot({ path: open, omitBackground: true });
        items.push({ files: [shut, open], label });
        await ctx.close();
      }
      await collage(items, 'siir', { cols: 7, cell: { w: 230, h: 0 }, gap: 22, bg: await wallpaper(T0) });
    }

    if (want('clock')) {
      // 4) Kilit saati.
      const time = new Date(2026, 10, 12, 23, 47);
      const wall = await wallpaper(time, { isDay: false, wx: 0 });
      const ctx = await context(time, { width: SW, height: SH });
      const page = await ctx.newPage();
      await page.goto(ui('clock.html'));
      await page.waitForFunction(() => window.__ready);
      await emit(page, 'state', demoState(time, { isDay: false, wx: 0, song: REAL_SONG }));
      await emit(page, 'clock:bg', `data:image/png;base64,${fs.readFileSync(wall).toString('base64')}`);
      await emit(page, 'matches', demoMatches(new Date(2026, 10, 12, 22, 0)).slice(1).map((m) => ({ ...m, state: 'in', detail: "81'", home: { ...m.home, score: '1' }, away: { ...m.away, score: '1' } })));
      await sleep(1500);
      await page.screenshot({ path: path.join(OUT, 'kilit-saati.jpg'), type: 'jpeg', quality: 88 });
      console.log('kilit-saati.jpg');
      await ctx.close();
    }

    if (want('control')) {
      // 5) Ayar penceresi: ilk açılış, ders programı, notlar, takvim, ayarlar.
      const shots = [];
      const shoot = async (label, prep, opts = {}) => {
        const ctx = await context(T0, { width: 946, height: 1004 });
        const page = await ctx.newPage();
        await page.goto(ui('index.html'));
        await page.waitForFunction(() => window.__ready);
        await emit(page, 'state', demoState(T0, opts));
        await sleep(300);
        await prep(page);
        await sleep(400);
        const file = path.join(TMP, `ctl-${shots.length}.png`);
        await page.screenshot({ path: file, omitBackground: true });
        shots.push({ file, label });
        await ctx.close();
      };
      await shoot('İlk açılış · sen', async (p) => { await p.click('#sNext'); await p.click('#sStudent'); }, { onboarded: false });
      await shoot('Takımlar', async (p) => { await p.click('#sNext'); await p.click('#sFootball'); await p.waitForSelector('#sTeams label'); }, { onboarded: false });
      await shoot('Ders programı', async (p) => { await p.click('.nav[data-cat="classes"]'); });
      await shoot('Not hesabı', async (p) => { await p.click('.nav[data-cat="classes"]'); await p.click('.seg.sub button[data-sub="Grades"]'); });
      await shoot('Kartlar', async (p) => { await p.click('.nav[data-cat="cards"]'); await p.waitForSelector('#teams label'); });
      await shoot('Genel', async (p) => { await p.click('.nav[data-cat="general"]'); });
      await collage(shots, 'ayarlar', { cols: 3, cell: { w: 630, h: 669 }, bg: await wallpaper(T0) });
    }
  } finally {
    await browser.close();
    fs.rmSync(TMP, { recursive: true, force: true });
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
