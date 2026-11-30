// README efektleri: docs/img/fx/*.svg. Hepsi tek dosyalık, içinde CSS animasyonu olan SVG; GitHub bunları <img> içinde
// oynatır. Dışarıdan hiçbir şey yüklenmez (img içindeki SVG'ye dış kaynak giremez), yazı tipi dosyaya gömülür.
// Metin genişlikleri gerçek yazı tipiyle ölçülür ki yazı animasyonu harflerle aynı hizada dursun.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'docs', 'img', 'fx');
const write = (name, svg) => fs.writeFileSync(path.join(OUT, `${name}.svg`), svg);

const b64 = (sub, w) => fs.readFileSync(path.join(ROOT, 'ui', 'fonts', `outfit-${sub}-${w}-normal.woff2`)).toString('base64');
const fonts = (...ws) => ws.map((w) => `@font-face{font-family:Outfit;font-weight:${w};src:url(data:font/woff2;base64,${b64('latin', w)}) format("woff2")}`
  + `@font-face{font-family:Outfit;font-weight:${w};unicode-range:U+0100-02BA;src:url(data:font/woff2;base64,${b64('latin-ext', w)}) format("woff2")}`).join('');
const FONT = 'font-family:Outfit,"Segoe UI",system-ui,sans-serif';
const FONT_ATTR = FONT.replace(/"/g, "'"); // style="…" niteliğinin içinde çift tırnak XML'i bozar
const STILL = (css) => `@media (prefers-reduced-motion:reduce){*{animation:none!important}${css}}`;

// ---- Pixel şeritler: README aşağı indikçe gün ilerler, kedi damda gezer. ----
const CELL = 4, CW = 320, CH = 18, LEDGE = 15;
const sprite = (rows, fill, ox = 0, oy = 0) => rows.flatMap((row, y) => [...row].flatMap((c, x) => (c === 'k' ? [`<rect x="${x + ox}" y="${y + oy}" width="1" height="1" fill="${fill}"/>`] : []))).join('');
const BODY = [
  'k..........k.k..',
  'k..........kkkk.',
  'kk.........kkkkk',
  '.kkkkkkkkkkkkkk.',
  '..kkkkkkkkkkkk..',
  '..kkkkkkkkkkk...',
];
const LEGS = [['..kk.kk...kk.kk.', '..k...k...k...k.'], ['...kk.k...kk.k..', '...k..k....k.k..']];
const SIT_HEAD = ['..k.....k..', '..kk...kk..', '..kkkkkkk..', '..kkkkkkk..', '..kkkkkkk..', '...kkkkk...'];
const SIT_BODY = ['..kkkkkkk..', '.kkkkkkkkk.', '.kkkkkkkkk.', 'kkkkkkkkkkk', 'kkkkkkkkkkk', '.kkkkkkkkk.'];
const SLEEP = ['.k.k.........', '.kkkk........', 'kkkkkkkkkk...', 'kkkkkkkkkkkk.', 'kkkkkkkkkkkkk', '.kkkkkkkkkkkk'];
const NOTE = ['..kk', '..k.', '..k.', 'kkk.', 'kk..'];
const ZED = ['kkkk', '...k', '..k.', '.k..', 'kkkk'];
const CLOUD = ['....kkkk......', '..kkkkkkkk.kk.', 'kkkkkkkkkkkkkk', '.kkkkkkkkkkkk.'];

// Tekrarlanabilir sözde rastgele: üretilen dosyalar her çalıştırmada aynı kalsın, git'te gereksiz fark çıkmasın.
function rng(seed) {
  let s = seed;
  return (n) => { s = (s * 1664525 + 1013904223) % 4294967296; return Math.floor((s / 4294967296) * n); };
}

function roofs(r, fill, lit) {
  let out = '', x = -4;
  while (x < CW) {
    const w = 12 + r(16), h = 2 + r(6), top = LEDGE - h;
    out += `<rect x="${x}" y="${top}" width="${w}" height="${h}" fill="${fill}"/>`;
    if (lit) for (let i = 2; i < w - 2; i += 4) if (r(3) && h > 3) out += `<rect class="${r(2) ? 'w1' : 'w2'}" x="${x + i}" y="${top + 1}" width="2" height="2" fill="${lit}"/>`;
    x += w;
  }
  return out;
}

function disc(cx, cy, rad, fill) {
  let out = '';
  for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) if (x * x + y * y <= rad * rad + 1) out += `<rect x="${cx + x}" y="${cy + y}" width="1" height="1" fill="${fill}"/>`;
  return out;
}

const walker = (cat, dur, delay) => `<g class="walk" style="animation-duration:${dur}s;animation-delay:${delay}s">${sprite(BODY, cat)}<g class="a">${sprite(LEGS[0], cat, 0, 6)}</g><g class="b">${sprite(LEGS[1], cat, 0, 6)}</g></g>`;

const STRIPS = {
  sabah: { seed: 11, sky: ['#6d83c9', '#9a95d6', '#d9a6c4', '#f6bea0', '#ffdca8'], roof: '#4a4a78', ledge: '#2c2c52', cat: '#15131f', body: 'walk', dur: 24, fx: 'sun' },
  ogle: { seed: 29, sky: ['#4f9de0', '#62ace6', '#7cbcec', '#99ccf1', '#bcdff6'], roof: '#5a78a8', ledge: '#34507c', cat: '#15131f', body: 'music', fx: 'clouds' },
  yagmur: { seed: 47, sky: ['#39445c', '#445069', '#505d77', '#5d6b85', '#6c7b94'], roof: '#28324a', ledge: '#1a2236', cat: '#0e0d15', body: 'watch', fx: 'rain' },
  aksam: { seed: 83, sky: ['#3a2a78', '#6a3a94', '#b64f8e', '#ee7c72', '#ffb878'], roof: '#2a1e50', ledge: '#190f36', cat: '#0e0c18', body: 'walk', dur: 28, fx: 'dusk', lit: '#ffd58a' },
  kar: { seed: 131, sky: ['#6b7ea6', '#7f92b6', '#94a7c5', '#aabbd3', '#c2d0e2'], roof: '#e4ebf5', ledge: '#f4f8fd', cat: '#15131f', body: 'watch', fx: 'snow' },
  gece: { seed: 173, sky: ['#0b0e24', '#10143a', '#161b48', '#1d2356', '#262c64'], roof: '#0a0c20', ledge: '#05060f', cat: '#6a678f', body: 'sleep', fx: 'night', lit: '#ffcf7a' },
};

function strip(name, p) {
  const r = rng(p.seed);
  const rows = [3, 3, 3, 3, 6];
  let y = 0, scene = '';
  p.sky.forEach((c, i) => { scene += `<rect x="0" y="${y}" width="${CW}" height="${rows[i]}" fill="${c}"/>`; y += rows[i]; });

  if (p.fx === 'sun') scene += disc(248, 8, 5, '#fff2c4');
  if (p.fx === 'dusk') scene += disc(72, 11, 6, '#ffe2a0');
  if (p.fx === 'night') {
    for (let i = 0; i < 46; i++) scene += `<rect class="s${r(3)}" x="${r(CW)}" y="${r(11)}" width="1" height="1" fill="#e8ecff"/>`;
    scene += disc(262, 5, 3, '#f4ecc8') + disc(264, 4, 3, p.sky[0]);
  }
  if (p.fx === 'clouds') scene += `<g class="drift" style="animation-duration:60s"><g fill="#fff">${sprite(CLOUD, '#fff', 40, 2)}${sprite(CLOUD, '#fff', 150, 5)}${sprite(CLOUD, '#fff', 268, 1)}${sprite(CLOUD, '#fff', 360, 2)}${sprite(CLOUD, '#fff', 470, 5)}${sprite(CLOUD, '#fff', 588, 1)}</g></g>`;
  scene += roofs(r, p.roof, p.lit);
  scene += `<rect x="0" y="${LEDGE}" width="${CW}" height="${CH - LEDGE}" fill="${p.ledge}"/>`;

  if (p.body === 'walk') {
    scene += `<g transform="translate(0 ${LEDGE - 8})">${walker(p.cat, p.dur, 0)}</g>`;
  } else if (p.body === 'sleep') {
    const x = 150;
    scene += `<g transform="translate(${x} ${LEDGE - SLEEP.length})"><g class="breath">${sprite(SLEEP, p.cat)}</g></g>`;
    [0, 1.3, 2.6].forEach((d) => { scene += `<g transform="translate(${x + 15} 7)"><g class="rise" style="animation-delay:${d}s">${sprite(ZED, '#cfd3ea')}</g></g>`; });
  } else {
    const x = 150;
    const head = sprite(SIT_HEAD, p.cat), body = sprite(SIT_BODY, p.cat, 0, 6);
    scene += `<g transform="translate(${x} ${LEDGE - 12})"><g class="${p.body === 'music' ? 'nod' : ''}">${head}</g>${body}</g>`;
    if (p.body === 'music') [0, 1.1, 2.2].forEach((d, i) => { scene += `<g transform="translate(${x + 14 + i * 5} 8)"><g class="rise" style="animation-delay:${d}s">${sprite(NOTE, '#fff7e0')}</g></g>`; });
  }

  // Yağış şeritte en önde: yere inen iki kat, tek bir grup hareket eder (öğe başına animasyon yok).
  if (p.fx === 'rain' || p.fx === 'snow') {
    const dots = (oy) => {
      let s = '';
      for (let i = 0; i < 78; i++) s += p.fx === 'rain' ? `<rect x="${r(CW)}" y="${r(CH) + oy}" width="1" height="3" fill="#b9cdea" opacity=".62"/>` : `<rect x="${r(CW)}" y="${r(CH) + oy}" width="1" height="1" fill="#fff"/>`;
      return s;
    };
    const fall = dots(-CH);
    scene += `<g class="fall" style="animation-duration:${p.fx === 'rain' ? '.55' : '3.4'}s">${fall}${fall.replace(/ y="(-?\d+)"/g, (m, v) => ` y="${Number(v) + CH}"`)}</g>`;
  }

  write(name, `<svg xmlns="http://www.w3.org/2000/svg" width="${CW * CELL}" height="${CH * CELL}" viewBox="0 0 ${CW * CELL} ${CH * CELL}" role="img" aria-label="Pixel şerit: ${name}">
<style>
.walk{animation:walk linear infinite}@keyframes walk{from{transform:translateX(-20px)}to{transform:translateX(${CW + 4}px)}}
.a{animation:t .36s steps(1) infinite}.b{animation:t .36s steps(1) -.18s infinite}@keyframes t{50%{opacity:0}}
.w1{animation:lit 7s steps(1) infinite}.w2{animation:lit 11s steps(1) -4s infinite}@keyframes lit{70%{opacity:.25}}
.s0{animation:tw 3s steps(2) infinite}.s1{animation:tw 4.4s steps(2) -1s infinite}.s2{animation:tw 5.6s steps(2) -3s infinite}@keyframes tw{50%{opacity:.2}}
.drift{animation:drift linear infinite}@keyframes drift{to{transform:translateX(-320px)}}
.fall{animation:fall linear infinite}@keyframes fall{to{transform:translateY(${CH}px)}}
.nod{animation:nod .8s steps(1) infinite}@keyframes nod{50%{transform:translateY(1px)}}
.breath{animation:br 3.2s steps(1) infinite}@keyframes br{50%{transform:translateY(.5px)}}
.rise{opacity:0;animation:rise 3.9s linear infinite}@keyframes rise{0%{opacity:0;transform:translateY(2px)}15%{opacity:1}70%{opacity:.8}100%{opacity:0;transform:translateY(-7px)}}
${STILL('.walk{transform:translateX(150px)}.b{opacity:0}.rise{opacity:0}')}
</style>
<clipPath id="c"><rect width="${CW * CELL}" height="${CH * CELL}" rx="14"/></clipPath>
<g clip-path="url(#c)"><g transform="scale(${CELL})" shape-rendering="crispEdges">${scene}</g></g>
</svg>`);
}

// ---- Yazı yazan slogan: klasör aç kartının terminali gibi. ----
function typing(widthOf) {
  const W = 1280, H = 92, SIZE = 34;
  const lines = [
    'Takımın gol atınca kedin konfetiyle sevinir.',
    'Yağmur başlayınca duvar kağıdında damlalar belirir.',
    'Finalden en az kaç alman gerektiğini söyler.',
    '“ders notlarım aç” yaz, klasör önüne gelsin.',
  ];
  const SLOT = 6, TOTAL = SLOT * lines.length;
  const pct = (s) => ((s / TOTAL) * 100).toFixed(2);
  let css = '', body = '', defs = '';
  lines.forEach((text, i) => {
    const w = Math.ceil(widthOf(text, SIZE, 300)) + 2;
    const x = Math.round((W - w) / 2);
    const steps = [...text].length;
    const delay = i * SLOT;
    const key = `@keyframes k${i}{0%{width:0}${pct(2.4)}%{width:${w}px}${pct(5.3)}%{width:${w}px}${pct(5.6)}%,100%{width:0}}`;
    const keyC = `@keyframes c${i}{0%{transform:translateX(0);opacity:1}${pct(2.4)}%{transform:translateX(${w}px);opacity:1}${pct(5.3)}%{transform:translateX(${w}px);opacity:1}${pct(5.6)}%,100%{transform:translateX(0);opacity:0}}`;
    css += `${key}${keyC}.r${i}{width:0;animation:k${i} ${TOTAL}s ${delay}s infinite;animation-timing-function:steps(${steps},end)}.q${i}{opacity:0;animation:c${i} ${TOTAL}s ${delay}s infinite;animation-timing-function:steps(${steps},end)}`;
    defs += `<clipPath id="p${i}"><rect class="r${i}" x="${x}" y="0" height="${H}"/></clipPath>`;
    body += `<text class="t" x="${x}" y="58" font-size="${SIZE}" font-weight="300" clip-path="url(#p${i})">${text}</text><rect class="q${i}" x="${x + 3}" y="30" width="3" height="36" fill="#ffc09a"/>`;
  });
  write('daktilo', `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${lines.join(' ')}">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#161a31"/><stop offset=".5" stop-color="#1e2040"/><stop offset="1" stop-color="#161a31"/></linearGradient>${defs}</defs>
<style>${fonts(300)}.t{${FONT};fill:#eef0ff}${css}${STILL('.r0{width:1280px}')}</style>
<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="20" fill="url(#bg)" stroke="#b9b6ff" stroke-opacity=".28"/>
${body}
</svg>`);
}

// ---- Gezinme düğmeleri: her biri ayrı bağlantı olduğu için ayrı dosya. ----
const NAV = [
  ['nedir', 'Masa nedir'], ['neler', 'Neler var'], ['duvar', 'Duvar kağıtları'], ['hepsi', 'Bütün özellikler'],
  ['kurulum', 'Kurulum'], ['gizlilik', 'Gizlilik'], ['sss', 'Sık sorulanlar'], ['gelistirme', 'Geliştirme'], ['notlar', 'Sürüm notları'],
];
function nav(widthOf) {
  NAV.forEach(([id, label], i) => {
    const w = Math.ceil(widthOf(label, 18, 500)) + 48, h = 44;
    write(`nav-${id}`, `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">
<defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#262a4d"/><stop offset="1" stop-color="#161930"/></linearGradient>
<linearGradient id="l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8b87ff"/><stop offset=".55" stop-color="#ffc09a"/><stop offset="1" stop-color="#8b87ff"/></linearGradient>
<linearGradient id="s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".3"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<clipPath id="c"><rect width="${w}" height="${h}" rx="22"/></clipPath></defs>
<style>${fonts(500)}.t{${FONT};fill:#f1f0ff}.sh{transform:translateX(-90px);animation:sh 7s ${(i * 0.42).toFixed(2)}s ease-in-out infinite}@keyframes sh{0%{transform:translateX(-90px)}26%,100%{transform:translateX(${w + 40}px)}}${STILL('.sh{opacity:0}')}</style>
<g clip-path="url(#c)"><rect width="${w}" height="${h}" fill="url(#b)"/><rect class="sh" y="-8" width="70" height="60" fill="url(#s)"/></g>
<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="21" fill="none" stroke="url(#l)" stroke-opacity=".75" stroke-width="1.6"/>
<text class="t" x="${w / 2}" y="28.5" text-anchor="middle" font-size="18" font-weight="500">${label}</text>
</svg>`);
  });
}

// ---- Sayılar: rakamlar slot makinesi gibi dönüp yerine oturur. ----
function stats() {
  const W = 1280, H = 178, GAP = 18, N = 4;
  const items = [['180', 'duvar kağıdı görünümü', '#b9b6ff'], ['21', 'masaüstü kartı', '#ffc09a'], ['3', 'soruda kurulum', '#9fe0c4'], ['0', 'hesap, reklam, takip', '#ff9fb2']];
  const CARD = (W - GAP * (N - 1)) / N, LINE = 74;
  let body = '';
  items.forEach(([value, label, color], i) => {
    const x = i * (CARD + GAP), digits = [...value], DW = 42;
    const start = x + CARD / 2 - (digits.length * DW) / 2;
    let cols = '';
    digits.forEach((d, j) => {
      const seq = [...'0123456789', ...'0123456789'.slice(0, Number(d) + 1)];
      const move = (seq.length - 1) * LINE;
      const delay = (i * 0.22 + j * 0.12).toFixed(2);
      cols += `<g class="col" style="--m:-${move}px;animation-delay:${delay}s">${seq.map((n, k) => `<text class="n" x="${start + j * DW + DW / 2}" y="${84 + k * LINE}" text-anchor="middle" fill="${color}">${n}</text>`).join('')}</g>`;
    });
    body += `<rect x="${x + 1}" y="1" width="${CARD - 2}" height="${H - 2}" rx="22" fill="url(#g)" stroke="${color}" stroke-opacity=".32"/>
<g clip-path="url(#w${i})">${cols}</g>
<text class="l" x="${x + CARD / 2}" y="141" text-anchor="middle">${label}</text>`;
  });
  const clips = items.map((_, i) => `<clipPath id="w${i}"><rect x="${i * (CARD + GAP)}" y="26" width="${CARD}" height="${LINE}"/></clipPath>`).join('');
  write('sayilar', `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="180 duvar kağıdı görünümü, 21 masaüstü kartı, 3 soruda kurulum, 0 hesap, reklam, takip">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#20233f"/><stop offset="1" stop-color="#12142a"/></linearGradient>${clips}</defs>
<style>${fonts(300, 600)}.n{${FONT};font-size:66px;font-weight:600}.l{${FONT};font-size:23px;font-weight:300;fill:#d6d7ea}
.col{animation:roll 9s cubic-bezier(.16,.84,.3,1) infinite}@keyframes roll{0%{transform:translateY(0)}24%,92%{transform:translateY(var(--m))}100%{transform:translateY(var(--m))}}
${STILL('.col{transform:translateY(var(--m))}')}</style>
${body}
</svg>`);
}

// ---- Gol anı: kart "GOL" der, skor değişir, odada kedi zıplar, konfeti yağar. ----
function goal() {
  const W = 880, H = 300, LOOP = 10;
  const r = rng(7);
  const colors = ['#ff6b6b', '#ffd166', '#ffffff', '#9fe0c4', '#b9b6ff'];
  let confetti = '';
  for (let i = 0; i < 34; i++) {
    const x = 12 + r(76), s = 1 + r(2);
    confetti += `<g class="cf" style="--d:${(r(60) / 100).toFixed(2)}s;--y:${44 + r(26)}px"><rect x="${x}" y="${-6 - r(30)}" width="${s}" height="${s + 1}" fill="${colors[i % colors.length]}"/></g>`;
  }
  const flags = [...Array(10).keys()].map((i) => `<path d="M${i * 10 + 2} ${10 + (i % 2)}h7l-3.5 7z" fill="${i % 2 ? '#fff' : '#e8413f'}"/>`).join('');
  const room = `<g shape-rendering="crispEdges">
<rect width="100" height="20" fill="#3a2a78"/><rect y="20" width="100" height="20" fill="#7a3f96"/><rect y="40" width="100" height="20" fill="#d3607f"/><rect y="60" width="100" height="40" fill="#ff9a72"/>
${[...Array(9).keys()].map((i) => `<rect x="${i * 11 + 3}" y="${60 - (i * 7) % 12}" width="10" height="${(i * 7) % 12 + 22}" fill="#2a1e50"/>`).join('')}
<rect y="82" width="100" height="18" fill="#190f36"/>
<g class="flags"><rect y="9" width="100" height="1" fill="#f4e6c8"/>${flags}</g>
<g transform="translate(44 70)"><g class="jump">${sprite(SIT_HEAD, '#0e0c18', 0, 0)}${sprite(SIT_BODY, '#0e0c18', 0, 6)}<rect x="3" y="3" width="1" height="1" fill="#ffd166"/><rect x="7" y="3" width="1" height="1" fill="#ffd166"/></g></g>
${confetti}
</g>`;
  write('gol-ani', `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gol anı: skor değişir, kart GOL der, kedi konfetiyle zıplar">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#262a4a"/><stop offset="1" stop-color="#12142a"/></linearGradient>
<clipPath id="o"><rect width="${W}" height="${H}" rx="26"/></clipPath><clipPath id="sc"><rect x="700" y="124" width="74" height="60"/></clipPath></defs>
<style>${fonts(300, 500, 600)}.t{${FONT};fill:#f3f4fa}
.jump{animation:jump ${LOOP}s infinite}@keyframes jump{0%,31%{transform:translateY(0)}34%{transform:translateY(-12px)}37%{transform:translateY(0)}40%{transform:translateY(-12px)}43%{transform:translateY(0)}46%{transform:translateY(-12px)}49%,100%{transform:translateY(0)}}
.cf{opacity:0;animation:cf ${LOOP}s var(--d) infinite linear}@keyframes cf{0%,32%{opacity:0;transform:translateY(0)}33%{opacity:1}58%{opacity:1;transform:translateY(calc(var(--y) + 40px))}62%,100%{opacity:0;transform:translateY(calc(var(--y) + 40px))}}
.flags{animation:sway 2s ease-in-out infinite alternate}@keyframes sway{from{transform:translateX(-1px)}to{transform:translateX(1px)}}
.old{animation:old ${LOOP}s infinite}@keyframes old{0%,30%{transform:translateY(0)}34%,100%{transform:translateY(-62px)}}
.new{animation:neu ${LOOP}s infinite}@keyframes neu{0%,30%{transform:translateY(62px)}34%,100%{transform:translateY(0)}}
.tag{transform-box:fill-box;transform-origin:center;opacity:0;animation:tag ${LOOP}s infinite}@keyframes tag{0%,30%{opacity:0;transform:scale(.4)}34%{opacity:1;transform:scale(1.14)}38%,78%{opacity:1;transform:scale(1)}84%,100%{opacity:0;transform:scale(1)}}
.flash{opacity:0;animation:fl ${LOOP}s infinite}@keyframes fl{0%,31%{opacity:0}34%{opacity:.34}48%,100%{opacity:0}}
.dot{animation:dot 1.2s steps(2) infinite}@keyframes dot{50%{opacity:.25}}
${STILL('.old{transform:translateY(-62px)}.new{transform:translateY(0)}.tag{opacity:1;transform:none}.cf{opacity:0}')}</style>
<g clip-path="url(#o)">
<rect width="${W}" height="${H}" fill="#0d0f1c"/>
<g transform="scale(3)">${room}</g>
<rect x="300" width="${W - 300}" height="${H}" fill="url(#g)"/>
<rect class="flash" x="300" width="${W - 300}" height="${H}" fill="#ffc09a"/>
<text class="t" x="336" y="62" font-size="24" font-weight="300" fill-opacity=".72">Bugünün maçları</text>
<circle class="dot" cx="760" cy="54" r="6" fill="#ff5b5b"/><text class="t" x="776" y="62" font-size="24" font-weight="500">78'</text>
<g class="tag"><rect x="540" y="30" width="118" height="46" rx="23" fill="#ffc09a"/><text x="599" y="62" text-anchor="middle" font-size="27" font-weight="600" style="${FONT_ATTR};fill:#20142a">GOL</text></g>
<text class="t" x="336" y="168" font-size="44" font-weight="600">Takımın</text>
<g clip-path="url(#sc)"><text class="t old" x="738" y="170" text-anchor="middle" font-size="56" font-weight="600">1</text><text class="new" x="738" y="170" text-anchor="middle" font-size="56" font-weight="600" style="${FONT_ATTR};fill:#ffc09a">2</text></g>
<rect x="336" y="196" width="${W - 336 - 36}" height="1" fill="#fff" fill-opacity=".14"/>
<text class="t" x="336" y="256" font-size="40" font-weight="300" fill-opacity=".72">Rakip</text>
<text class="t" x="738" y="258" text-anchor="middle" font-size="50" font-weight="300" fill-opacity=".72">1</text>
</g>
<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="25" fill="none" stroke="#fff" stroke-opacity=".12"/>
</svg>`);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(`<style>${fonts(300, 500)}</style><canvas></canvas>`);
  await page.evaluate(`Promise.all(['300','500'].map((w) => document.fonts.load(w + ' 20px Outfit', 'aığşİ')))`);
  const texts = [...NAV.map(([, l]) => [l, 18, 500]), ...['Takımın gol atınca kedin konfetiyle sevinir.', 'Yağmur başlayınca duvar kağıdında damlalar belirir.', 'Finalden en az kaç alman gerektiğini söyler.', '“ders notlarım aç” yaz, klasör önüne gelsin.'].map((l) => [l, 34, 300])];
  const widths = await page.evaluate(`(${JSON.stringify(texts)}).map(([t, s, w]) => { const g = document.querySelector('canvas').getContext('2d'); g.font = w + ' ' + s + 'px Outfit'; return g.measureText(t).width; })`);
  await browser.close();
  const table = new Map(texts.map(([t, s, w], i) => [`${t}|${s}|${w}`, widths[i]]));
  const widthOf = (t, s, w) => table.get(`${t}|${s}|${w}`);

  Object.entries(STRIPS).forEach(([name, p]) => strip(name, p));
  typing(widthOf);
  nav(widthOf);
  stats();
  goal();
  for (const f of fs.readdirSync(OUT)) console.log(f, Math.round(fs.statSync(path.join(OUT, f)).size / 1024), 'KB');
})();
