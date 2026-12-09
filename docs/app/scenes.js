// Pixel kartın odadan başka sahneleri: akvaryum, tren penceresi, kamp ateşi, koi bahçesi, teraryum.
// Her sahne kartın küçük piksel tamponuna (≈120×60) piksel piksel çizilir; pixel.js bunu keskin büyütür.
// Ortak dil odadaki gibi: gerçek saat (gün doğumu/batımına göre gök ve ışık), hava durumu, gerçek ay evresi,
// müzik çalarken ritim, son 7 günün odak turlarıyla büyüyen bitkiler, tıklayınca tepki.
// Kedili sahnelerde (tren, kamp, koi) kullanıcının seçtiği kedi tüyü kullanılır.
(() => {
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const mix = (a, b, t) => { t = clamp(t); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
  const pal = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? hex(v) : v]));
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  const th = (x, y) => (BAYER[y & 3][x & 3] + 0.5) / 16;
  const TAU = Math.PI * 2;
  function rng(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const hash = (n) => {
    let t = (n | 0) + 0x6d2b79f5;
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // Yumuşak 1B gürültü (0..1): sırtlar, tepeler, alev.
  const noise = (x, s = 0) => {
    const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
    return hash(i * 7919 + s * 104729) * (1 - u) + hash((i + 1) * 7919 + s * 104729) * u;
  };

  // Kanonik saat c'den ışık: dark 0 gündüz, 1 gece; warm gün doğumu/batımı turuncusu.
  const darkOf = (c) => (c < 5.6 || c > 20.2 ? 1 : c < 7.4 ? (7.4 - c) / 1.8 : c > 17.8 ? (c - 17.8) / 2.4 : 0);
  const warmOf = (c) => Math.max(0, 1 - Math.abs(c - 18.1) / 1.3, 1 - Math.abs(c - 6.9) / 0.9) * 0.5;
  const season = (month) => (month >= 2 && month <= 4 ? 'spring' : month >= 5 && month <= 7 ? 'summer' : month >= 8 && month <= 10 ? 'autumn' : 'winter');

  // ── Piksel tamponu. m: gök pikseli işareti (gece karartması gökyüzüne bir daha uygulanmaz).
  function Buf(w, h) {
    const d = new Uint8ClampedArray(w * h * 4), m = new Uint8Array(w * h);
    const B = { w, h, d, m };
    B.set = (x, y, c) => {
      x = Math.floor(x); y = Math.floor(y);
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const k = y * w + x, i = k * 4;
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; m[k] = 0;
    };
    B.sky = (x, y, c) => {
      B.set(x, y, c);
      if (x >= 0 && y >= 0 && x < w && y < h) m[y * w + x] = 1;
    };
    B.blend = (x, y, c, a) => {
      x = Math.floor(x); y = Math.floor(y);
      if (x < 0 || y < 0 || x >= w || y >= h || a <= 0) return;
      const i = (y * w + x) * 4;
      d[i] += (c[0] - d[i]) * a; d[i + 1] += (c[1] - d[i + 1]) * a; d[i + 2] += (c[2] - d[i + 2]) * a;
    };
    B.get = (x, y) => {
      x = clamp(Math.floor(x), 0, w - 1); y = clamp(Math.floor(y), 0, h - 1);
      const i = (y * w + x) * 4;
      return [d[i], d[i + 1], d[i + 2]];
    };
    B.rect = (x, y, rw, rh, c) => { for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) B.set(x + i, y + j, c); };
    B.copy = (o) => { d.set(o.d); m.set(o.m); };
    return B;
  }

  // Satırlarla çizilmiş sprite; '.' boş. flip: sola bakan.
  function spr(B, rows, x, y, p, flip = false) {
    const w = rows[0].length;
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j];
      for (let i = 0; i < w; i++) {
        const c = p[row[i]];
        if (c) B.set(x + (flip ? w - 1 - i : i), y + j, c);
      }
    }
  }
  // Bayer titretmeli dikey geçiş (renk durakları eşit aralıklı).
  // soft: bantlar düz, yalnız geçişlerde dar bir titretme şeridi (su gibi geniş yüzeylerde daha temiz).
  function dgrad(B, x0, x1, y0, y1, cols, sky = false, soft = false) {
    const n = cols.length - 1, span = Math.max(1, y1 - y0);
    for (let y = y0; y <= y1; y++) {
      const t = n ? ((y - y0) / span) * n : 0;
      const i = Math.min(Math.max(n - 1, 0), Math.floor(t));
      const f = soft ? clamp((t - i - 0.5) * 2.6 + 0.5) : t - i;
      for (let x = x0; x <= x1; x++) {
        const c = n && f > th(x, y) ? cols[i + 1] : cols[i];
        if (sky) B.sky(x, y, c); else B.set(x, y, c);
      }
    }
  }
  const skyCols = (sky) => [sky[0], mix(sky[0], sky[1], 0.34), mix(sky[0], sky[1], 0.67), sky[1]];

  // Gece: gök dışındaki her şey karartılıp ay ışığı mavisine çekilir. Akşamüstü: turuncuya.
  function grade(B, dark, warm = 0, x0 = 0, y0 = 0, x1 = B.w, y1 = B.h) {
    if (dark <= 0.01 && warm <= 0.01) return;
    const { d, m, w } = B;
    for (let y = Math.max(0, y0); y < Math.min(B.h, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) {
        const k = y * w + x;
        if (m[k]) continue;
        const i = k * 4;
        let r = d[i], g = d[i + 1], b = d[i + 2];
        if (warm > 0) { r += (r * 1.1 + 16 - r) * warm; g += (g * 0.93 + 2 - g) * warm; b += (b * 0.72 - b) * warm; }
        if (dark > 0) {
          const l = r * 0.3 + g * 0.55 + b * 0.15;
          r += (l * 0.3 + r * 0.12 + 5 - r) * dark;
          g += (l * 0.38 + g * 0.12 + 9 - g) * dark;
          b += (l * 0.52 + b * 0.2 + 24 - b) * dark;
        }
        d[i] = r; d[i + 1] = g; d[i + 2] = b;
      }
    }
  }

  // Sıcak nokta ışığı (ateş, fener, mum): yüzeyleri aydınlatır; basamaklı (titretilmiş) düşüş, parlama değil.
  function pointLight(B, lx, ly, R, col, I, sy = 1, x0 = 0, y0 = 0, x1 = B.w, y1 = B.h) {
    if (I <= 0.01) return;
    const { d, m, w } = B;
    for (let y = Math.max(y0, Math.floor(ly - R / sy)); y < Math.min(y1, Math.ceil(ly + R / sy)); y++) {
      for (let x = Math.max(x0, Math.floor(lx - R)); x < Math.min(x1, Math.ceil(lx + R)); x++) {
        const k = y * w + x;
        if (m[k]) continue;
        const dist = Math.hypot(x - lx, (y - ly) * sy);
        if (dist >= R) continue;
        let a = (1 - dist / R);
        a = Math.floor((a * a * I) * 5 + th(x, y)) / 5;
        if (a <= 0) continue;
        a = Math.min(0.8, a * 0.75);
        const i = k * 4;
        // Işık rengiyle çarp + ekle: koyu yüzey ışığın rengini alır, açık yüzey ısınır.
        d[i] += (Math.min(255, d[i] * 1.3 + col[0] * 0.45) - d[i]) * a;
        d[i + 1] += (Math.min(255, d[i + 1] * 1.15 + col[1] * 0.3) - d[i + 1]) * a;
        d[i + 2] += (Math.min(255, d[i + 2] * 0.95 + col[2] * 0.12) - d[i + 2]) * a;
      }
    }
  }

  // Gerçek ay evresi (0 yeni ay, 0.5 dolunay); karanlık kısım gökten biraz açık.
  function moon(B, cx, cy, r, phase, sky) {
    const lit = hex('#f3efd6'), shade = hex('#cfc8a8'), dark = mix(sky, lit, 0.1);
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        if (x * x + y * y > r * r + r * 0.8) continue;
        const ny = y / r, nx = x / r;
        const xt = Math.sqrt(Math.max(0, 1 - ny * ny)) * Math.cos(phase * TAU);
        const on = phase < 0.5 ? nx > xt : nx < -xt;
        const crater = on && ((x === -1 && y === 1) || (x === 1 && y === -1) || (x === 2 && y === 1 && r > 3));
        if (B.m[(cy + y) * B.w + cx + x]) B.sky(cx + x, cy + y, on ? (crater ? shade : lit) : dark);
      }
    }
  }
  function sun(B, cx, cy, r, c1, c2) {
    for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
      const d2 = x * x + y * y;
      if (!B.m[(cy + y) * B.w + cx + x]) continue;
      if (d2 <= r * r) B.sky(cx + x, cy + y, c1);
      else if (d2 <= (r + 1) * (r + 1) && (x + y) % 2 === 0) B.sky(cx + x, cy + y, c2);
    }
  }


  // ── Yazı: 3×5 piksel harfler (rakamlar pixel.js'ten). ':' ve '.' bir piksel.
  const FONT = {
    A: ['.x.', 'x.x', 'xxx', 'x.x', 'x.x'], B: ['xx.', 'x.x', 'xx.', 'x.x', 'xx.'], C: ['.xx', 'x..', 'x..', 'x..', '.xx'],
    D: ['xx.', 'x.x', 'x.x', 'x.x', 'xx.'], E: ['xxx', 'x..', 'xx.', 'x..', 'xxx'], F: ['xxx', 'x..', 'xx.', 'x..', 'x..'],
    G: ['.xx', 'x..', 'x.x', 'x.x', '.xx'], H: ['x.x', 'x.x', 'xxx', 'x.x', 'x.x'], I: ['xxx', '.x.', '.x.', '.x.', 'xxx'],
    J: ['..x', '..x', '..x', 'x.x', '.x.'], K: ['x.x', 'x.x', 'xx.', 'x.x', 'x.x'], L: ['x..', 'x..', 'x..', 'x..', 'xxx'],
    M: ['x...x', 'xx.xx', 'x.x.x', 'x...x', 'x...x'], N: ['x..x', 'xx.x', 'x.xx', 'x..x', 'x..x'], O: ['.xx.', 'x..x', 'x..x', 'x..x', '.xx.'],
    P: ['xx.', 'x.x', 'xx.', 'x..', 'x..'], R: ['xx.', 'x.x', 'xx.', 'x.x', 'x.x'], S: ['.xx', 'x..', '.x.', '..x', 'xx.'],
    T: ['xxx', '.x.', '.x.', '.x.', '.x.'], U: ['x.x', 'x.x', 'x.x', 'x.x', 'xxx'], V: ['x.x', 'x.x', 'x.x', 'x.x', '.x.'],
    Y: ['x.x', 'x.x', '.x.', '.x.', '.x.'], X: ['x.x', 'x.x', '.x.', 'x.x', 'x.x'], W: ['x...x', 'x...x', 'x.x.x', 'xx.xx', 'x...x'], Q: ['.xx.', 'x..x', 'x..x', 'x.xx', '.xxx'], Z: ['xxx', '..x', '.x.', 'x..', 'xxx'], '!': ['x', 'x', 'x', '.', 'x'], '-': ['...', '...', 'xxx', '...', '...'], '%': ['x.x', '..x', '.x.', 'x..', 'x.x'], '/': ['..x', '..x', '.x.', 'x..', 'x..'], '+': ['...', '.x.', 'xxx', '.x.', '...'],
  };
  const TR_UP = { 'İ': 'I', 'Ş': 'S', 'Ğ': 'G', 'Ü': 'U', 'Ö': 'O', 'Ç': 'C' };
  const norm = (s) => [...String(s).toLocaleUpperCase('tr')].map((c) => TR_UP[c] || c).join('');
  function textW(s) {
    let w = 0;
    for (const ch of norm(s)) w += ch === ':' || ch === '.' || ch === ' ' ? 2 : (FONT[ch] && !(ch >= '0' && ch <= '9') ? FONT[ch][0].length : 3) + 1;
    return Math.max(0, w - 1);
  }
  function text(B, kit, s, x, y, c, shadow) {
    if (shadow) text(B, kit, s, x + 1, y + 1, shadow);
    let cx = x;
    for (const ch of norm(s)) {
      if (ch === ':') { B.set(cx, y + 1, c); B.set(cx, y + 3, c); cx += 2; continue; }
      if (ch === '.') { B.set(cx, y + 4, c); cx += 2; continue; }
      if (ch === ' ') { cx += 2; continue; }
      const g = ch >= '0' && ch <= '9' ? kit.DIGITS[ch] : FONT[ch];
      if (g) spr(B, g, cx, y, { x: c });
      cx += (g ? g[0].length : 3) + 1;
    }
    return cx;
  }
  const pad2 = (n) => String(n).padStart(2, '0');
  const timeStr = (now) => { const d = new Date(now); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
  const dateStr = (now) => { const d = new Date(now); return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}`; };
  const inRect = (r, x, y) => !!r && x >= r.x - 1 && x <= r.x + r.w && y >= r.y - 1 && y <= r.y + r.h;

  // Odadaki LED saatin aynısı (21×9): saat:dakika turuncu, tıklayınca 4 sn gün.ay mavi; sönük rakamlar soluk.
  function ledClock(B, kit, x, y, now, showDate, dim = 0.85) {
    const box = hex('#1b1820'), hi = hex('#3b3543'), lo = hex('#0e0c12');
    for (let j = 0; j < 9; j++) for (let i = 0; i < 21; i++) B.set(x + i, y + j, i === 0 || i === 20 || j === 0 ? hi : j === 8 ? lo : box);
    const led = showDate ? hex('#8fd3ff') : hex('#ff8a5c');
    const on = mix(box, led, dim), ghost = mix(box, led, 0.13);
    const d = new Date(now);
    const t = showDate ? pad2(d.getDate()) + pad2(d.getMonth() + 1) : pad2(d.getHours()) + pad2(d.getMinutes());
    [0, 4, 10, 14].forEach((ox, k) => { spr(B, kit.DIGITS[8], x + 2 + ox, y + 2, { x: ghost }); spr(B, kit.DIGITS[t[k]], x + 2 + ox, y + 2, { x: on }); });
    if (showDate) B.set(x + 10, y + 6, on);
    else { const bl = now % 1000 < 520; B.set(x + 10, y + 3, bl ? on : ghost); B.set(x + 10, y + 5, bl ? on : ghost); }
    return { x, y, w: 21, h: 9 };
  }
  // Takvim yaprağı (11×10): sıradaki tarihe kalan gün (kırmızı başlık), tarih yoksa ayın günü (gri başlık; dini günde
  // altın). Tıklayınca pixel takvim açılır (ctx.calendar).
  function calLeaf(B, kit, x, y, ctx) {
    const paper = hex('#efe8d8'), head = ctx.calExam ? hex('#c0504d') : ctx.calDini ? hex('#d9962b') : hex('#7b7f95'), ink = hex('#2a2331');
    const n = String(Math.min(999, Math.max(0, ctx.calExam ? ctx.calNum : new Date(ctx.now).getDate())));
    const pad = n.length > 2 ? 1 : 0, w = 11 + pad * 2, x0 = x - pad;
    for (let j = 0; j < 10; j++) for (let i = 0; i < w; i++) B.set(x0 + i, y + j, j < 3 ? head : j === 9 ? hex('#c9bfa9') : paper);
    B.set(x + 3, y - 1, ink); B.set(x + 7, y - 1, ink); B.set(x + 3, y, ink); B.set(x + 7, y, ink);
    text(B, kit, n, x0 + Math.floor((w - textW(n)) / 2), y + 4, ink);
    return { x: x0, y, w, h: 10 };
  }
  // Çerçeveli poster (11×11): çalan şarkının kapağı (yoksa gün batımı).
  function posterFrame(B, x, y, ctx, frame = hex('#2a2331')) {
    for (let j = 0; j < 11; j++) for (let i = 0; i < 11; i++) B.set(x + i, y + j, frame);
    const px = ctx.poster;
    if (px) for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) { const k = (j * 9 + i) * 4; if (px[k + 3]) B.set(x + 1 + i, y + 1 + j, [px[k], px[k + 1], px[k + 2]]); }
  }

  // Yüzen semboller (kalp, not, z).
  function floaters(B, list, kit, frame) {
    for (const n of list) {
      n.life--;
      n.y -= n.g === 'heart' ? 0.35 : 0.3;
      n.x += n.vx || 0;
      if (n.life < 6 && frame % 2) continue;
      const ch = n.g === 'z' ? 'z' : n.g === 'note' ? 'n' : 'h';
      spr(B, kit.GLYPH[n.g], Math.round(n.x), Math.round(n.y), { [ch]: n.c });
    }
    return list.filter((n) => n.life > 0 && n.y > -6);
  }

  // ── Kedi (pixel.js'teki odanın kedisiyle aynı siluet ve tüy desenleri).
  const RIM_DARK = hex('#1a1420');
  function catPaint(B, cells, coat, rim, lit) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const pts = [...cells].map((k) => k.split(',').map(Number));
    for (const [x, y] of pts) { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); }
    const fur = (x, y) => {
      const dx = x - minX, dy = y - minY;
      if (coat.kind === 'stripe') return dy >= 2 && dy % 3 === 0 && (dx + dy) % 5 !== 0 ? coat.alt : coat.base;
      if (coat.kind === 'point') return dy <= 1 || y === maxY || x >= maxX - 1 ? coat.alt : coat.base;
      if (coat.kind === 'patch') {
        const h = (Math.floor(dx / 3) * 7 + Math.floor(dy / 3) * 13) % 5;
        return h === 1 ? coat.alt : h === 3 ? coat.alt2 : coat.base;
      }
      return coat.base;
    };
    for (const [x, y] of pts) {
      const up = !cells.has(`${x},${y - 1}`), left = !cells.has(`${x - 1},${y}`), right = !cells.has(`${x + 1},${y}`);
      let c = fur(x, y);
      if (up || left || right) c = coat.light ? mix(c, RIM_DARK, 0.28) : mix(c, rim, 0.35);
      if (lit) {
        const facing = (lit.x > x && right) || (lit.x < x && left) || (lit.y < y && up);
        if (facing) c = mix(c, lit.col, clamp(1 - Math.hypot(lit.x - x, lit.y - y) / lit.r) * lit.k);
      }
      B.set(x, y, c);
    }
  }
  function catSit(B, kit, x, y, coat, o = {}) {
    const cells = new Set();
    const hy = o.yawn ? -1 : o.bob || 0, tl = o.yawn ? 0 : o.tilt || 0;
    kit.CAT_SIT.forEach((row, j) => [...row].forEach((v, i) => {
      if (v !== 'k') return;
      if (j < kit.HEAD) cells.add(`${x + i + tl},${y + j + hy}`);
      else cells.add(`${x + i},${y + j}`);
    }));
    for (const [i, j] of kit.TAILS[o.tail || 0]) cells.add(`${x + i},${y + j}`);
    catPaint(B, cells, coat, o.rim || hex('#9aa0c0'), o.lit);
  }
  function catSleep(B, kit, x, y, coat, o = {}) {
    const cells = new Set();
    kit.CAT_SLEEP.forEach((row, j) => [...row].forEach((v, i) => { if (v === 'k') cells.add(`${x + i},${y + j}`); }));
    if (o.breathe) for (let i = 4; i < 9; i++) cells.add(`${x + i},${y + 1}`);
    catPaint(B, cells, coat, o.rim || hex('#9aa0c0'), o.lit);
  }

  // Yağmur ve kar: alan içinde dolaşan parçacıklar.
  // pixelfx hava katmanı (ui/arena.js → MasaAtmo) bu sahnenin yağmurunu/karını çiziyorsa burası boş kalır.
  const fxState = { weather: false };
  function precip(st, kind, x0, y0, x1, y1, r, slant = 0.3) {
    const want = fxState.weather ? '' : kind === 'rain' || kind === 'storm' ? 'rain' : kind === 'snow' ? 'snow' : '';
    const area = (x1 - x0) * (y1 - y0);
    if (st.kind !== want || st.area !== area) {
      st.kind = want; st.area = area;
      const n = want === 'rain' ? Math.round(area / (kind === 'storm' ? 26 : 45)) : want === 'snow' ? Math.round(area / 40) : 0;
      st.p = Array.from({ length: n }, () => ({ x: x0 + r() * (x1 - x0), y: y0 + r() * (y1 - y0), sp: want === 'rain' ? 1.6 + r() * 0.8 : 0.18 + r() * 0.28, ph: r() * TAU }));
    }
    return st;
  }
  function drawPrecip(B, st, x0, y0, x1, y1, now, slant, rainCol, snowCol, onHit) {
    for (const p of st.p || []) {
      if (st.kind === 'rain') {
        p.y += p.sp; p.x += slant;
        if (p.y > y1) { if (onHit) onHit(p.x, y1); p.y = y0 - 2; p.x = x0 + Math.random() * (x1 - x0); }
        if (p.x >= x1) p.x -= x1 - x0;
        if (p.x < x0) p.x += x1 - x0;
        B.blend(p.x, p.y, rainCol, 0.55);
        B.blend(p.x - slant * 0.6, p.y - 1, rainCol, 0.35);
      } else {
        p.y += p.sp; p.x += Math.sin(now / 700 + p.ph) * 0.15 + slant * 0.3;
        if (p.y > y1) { p.y = y0 - 1; p.x = x0 + Math.random() * (x1 - x0); }
        if (p.x >= x1) p.x -= x1 - x0;
        if (p.x < x0) p.x += x1 - x0;
        B.set(p.x, p.y, snowCol);
      }
    }
  }

  // Kenar yumuşatmasız kalın çizgi (dal, kütük, sap).
  function line(B, x0, y0, x1, y1, c) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) B.set(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), typeof c === 'function' ? c(i / n) : c);
  }
  // Tepeden ışık alan yuvarlak kaya / taş (pal: koyu → açık 5 ton).
  function rock(B, cx, cy, rx, ry, p, clipY = Infinity, seed = 1) {
    for (let y = -ry; y <= ry; y++) {
      for (let x = -rx; x <= rx; x++) {
        const nx = x / (rx + 0.5), ny = y / (ry + 0.5);
        const bump = (hash(seed * 31 + x * 7 + y * 13) - 0.5) * 0.18;
        const dd = nx * nx + ny * ny + bump;
        if (dd > 1 || cy + y > clipY) continue;
        const nz = Math.sqrt(Math.max(0, 1 - dd));
        const l = -nx * 0.5 - ny * 0.75 + nz * 0.55;
        const idx = clamp(Math.floor((l + 0.35) * 2.6 + th(cx + x, cy + y) * 0.9), 0, p.length - 1);
        B.set(cx + x, cy + y, p[idx]);
      }
    }
  }

  // ════════════════════════════════════════════════════════════════════════════════════
  // AKVARYUM: yedi tür balık, salyangoz, dipte koridoras, kabarcık taşı, sallanan bitkiler, hazine sandığı.
  // Akvaryum lambası gerçek saate göre 08–22 arası yanar, sonra ay ışığı mavisi. Tıklayınca yem; balıklar toplanır
  // (odadaki kedinin mama kabıyla aynı sayaç). Aç kalınca yüzeye yakın dolaşırlar. Müzikte ritimle sıçrarlar.
  // Bitkiler son 7 günün odak turlarıyla uzar.
  // ════════════════════════════════════════════════════════════════════════════════════
  const FISH = {
    japon: {
      rows: [
        ['......rr....', 'F....rOOOr..', 'fF..rOhhOOr.', 'ffFrOOOOOOer', 'fF..roOOOwwr', 'F....rwwwwr.', '......rr....'],
        ['......rr....', '.....rOOOr..', 'F...rOhhOOr.', 'fFFrOOOOOOer', 'F...roOOOwwr', '.....rwwwwr.', '......rr....'],
      ],
      pal: pal({ r: '#c4501a', o: '#f07a22', O: '#ff9a3c', h: '#ffd08a', w: '#ffe6c4', e: '#1a0c08', f: '#ff8c3a', F: '#ffc58a' }),
      sp: 0.32, band: [0.2, 0.62],
    },
    oranda: {
      rows: [
        ['.....rr.....', 'F...rhhhr...', 'fF.rOhhhOr..', 'ffFrOOOOOOer', 'fF.roOOOwwwr', 'F...rwwwwr..', '.....rr.....'],
        ['.....rr.....', '....rhhhr...', 'F..rOhhhOr..', 'fFFrOOOOOOer', 'F..roOOOwwwr', '....rwwwwr..', '.....rr.....'],
      ],
      pal: pal({ r: '#9a2418', o: '#e8463a', O: '#ff6a50', h: '#fff0e8', w: '#ffd9cc', e: '#1a0c08', f: '#ffb0a0', F: '#fff2ec' }),
      sp: 0.26, band: [0.25, 0.6],
    },
    melek: {
      rows: [
        ['...ff......', '...fsf.....', '....bsf....', '...sbssb...', '..ssbSSbs..', 'f.ssbSSbSe.', 'ffssbSSbssk',
          'f.ssbssbsd.', '...dbssbd..', '....bddb...', '....bdf....', '...fdf.....', '...ff......'],
        ['....f......', '...fsf.....', '....bsf....', '...sbssb...', '..ssbSSbs..', '..ssbSSbSe.', 'ffssbSSbssk',
          '..ssbssbsd.', '...dbssbd..', '....bddb...', '....bdf....', '...fdf.....', '....f......'],
      ],
      pal: pal({ s: '#d7dce3', S: '#f6f8fb', d: '#9aa3b0', b: '#2a2a35', e: '#c0282a', k: '#6a7280', f: '#c3cad4' }),
      sp: 0.2, band: [0.3, 0.6],
    },
    beta: {
      rows: [
        ['..ggff......', '.gfFFfnn....', 'gfFfFnbBbn..', 'fFfFnbBBbben', 'fFFfnbbbbbbn', 'gfFfgnbbbn..', '.gfFFggf....', '..gfFFf.....', '...gff......'],
        ['...gff......', '..gfFfnn....', '.gfFFnbBbn..', 'gfFfnbBBbben', 'fFFfnbbbbbbn', '.gfFgnbbbn..', '..gfFggf....', '...gfFf.....', '....gf......'],
      ],
      pal: pal({ b: '#3a4fd0', B: '#7a8eff', n: '#1f2a7a', f: '#c0306a', F: '#ff5e8f', g: '#7a1a48', e: '#0a0a10' }),
      sp: 0.18, band: [0.2, 0.55],
    },
    palyaco: {
      rows: [
        ['....kkk...', 'kk.kwOkwk.', 'owkowOOwek', 'kk.kwokwk.', '....kkk...'],
        ['....kkk...', '.k.kwOkwk.', 'kwkowOOwek', '.k.kwokwk.', '....kkk...'],
      ],
      pal: pal({ o: '#ff7a1a', O: '#ffa04a', w: '#ffffff', k: '#2a1a14', e: '#0a0a0a' }),
      sp: 0.36, band: [0.45, 0.78],
    },
    lepistes: {
      rows: [
        ['tt......', 'tTt.sss.', 'tTtssSse', 'tt..ddd.'],
        ['t.......', 'tTt.sss.', 'TTtssSse', 't...ddd.'],
      ],
      pal: pal({ t: '#3d7bff', T: '#ff9a3d', s: '#b8c4cc', S: '#e8f0f4', d: '#7d8a94', e: '#101014' }),
      sp: 0.42, band: [0.15, 0.7],
    },
    lepistes2: {
      rows: [
        ['tt......', 'tTt.sss.', 'tTtssSse', 'tt..ddd.'],
        ['t.......', 'tTt.sss.', 'TTtssSse', 't...ddd.'],
      ],
      pal: pal({ t: '#ff4a7a', T: '#ffd23a', s: '#c4bcb0', S: '#f0ece4', d: '#8a8478', e: '#101014' }),
      sp: 0.42, band: [0.15, 0.7],
    },
  };
  const TETRA = [['..sss.', 'fbbbbe', 'frrss.'], ['..sss.', '.bbbbe', 'frrss.']];
  const TETRA_PAL = pal({ s: '#9fb4c0', b: '#29d6ff', r: '#ff3b4e', e: '#101014', f: '#8ab4c4' });
  const CORY = [['..d....', '.ddcc..', 'cccccce', '.c.c...'], ['..d....', '.ddcc..', 'cccccce', '..c.c..']];
  const CORY_PAL = pal({ c: '#c9b48a', d: '#6a5a44', e: '#1a1410' });
  const SNAIL = ['..sss....', '.sSddS..t', '.sdSsdsbt', '.sSssSbb.', 'bbbbbbbb.'];
  const SNAIL_PAL = pal({ s: '#c98a3a', S: '#ecb868', d: '#7a4a20', b: '#ddd0b4', t: '#8a8070' });

  function akvaryum(kit) {
    let W = 0, H = 0, bg = null, B = null, key = '';
    let fish = [], tetras = [], lead = null, cories = [], bubbles = [], flakes = [], fx = [], snail = null, plants = [];
    let bubbleFx = null, bubbleLast = 0;
    let sandTop = [], chest = 0, nextChest = 0, beatN = 0, clock = null, dateUntil = 0, crab = null, diverAt = 0;
    let bonus = 0; // odak ödülü balıkları (state.rewards.fish)
    const r = rng(1234);
    const SURF = 5;
    const BONUS_KINDS = ['lepistes', 'palyaco', 'beta', 'japon', 'lepistes2', 'melek', 'oranda', 'palyaco'];
    // live: sahne çalışırken gelen ödül balığı kenardan yüzerek girer.
    function makeFish(k, i, live = false) {
      const F = FISH[k];
      const y = SURF + 3 + (H - 14) * (F.band[0] + r() * (F.band[1] - F.band[0]));
      const side = i % 2 ? 1 : -1;
      return { k, F, x: live ? (side < 0 ? -6 : W + 6) : 8 + ((i * 0.37 + 0.1) % 1) * (W - 16), y, vx: live ? -side * F.sp : (r() < 0.5 ? -1 : 1) * F.sp, vy: 0, tx: 0, ty: y, dir: live ? -side : 1, ph: r() * TAU, next: 0, hop: 0, gulp: 0 };
    }

    function setup() {
      sandTop = Array.from({ length: W }, (_, x) => Math.round(H - 9 + Math.sin(x * 0.09 + 1) * 1.6 + Math.sin(x * 0.27) * 0.6));
      const kinds = ['japon', 'oranda', 'melek', 'beta', 'palyaco', 'lepistes', 'lepistes2'];
      fish = kinds.map((k, i) => makeFish(k, i));
      bonus = 0;
      lead = { x: W * 0.55, y: SURF + (H - 14) * 0.45, vx: 0.3, tx: W * 0.3, ty: 0, next: 0, dir: 1 };
      tetras = Array.from({ length: 7 }, (_, i) => ({ ox: -((i % 4) * 4 + (i > 3 ? 2 : 0)), oy: (i % 2 ? 2 : -2) + (i > 3 ? 3 : 0), x: lead.x, y: lead.y, ph: r() * TAU }));
      cories = [0, 1].map((i) => ({ x: W * (0.3 + i * 0.25), dir: i ? -1 : 1, go: 0, rest: 30 + i * 20 }));
      snail = { x: W * 0.78, dir: -1 };
      crab = { x: W * 0.4, dir: 1, go: 0, rest: 40 };
      // Bitkiler: arkada uzun vallisneria kümeleri, solda kırmızı ludwigia, ortada geniş yapraklı amazon kılıcı.
      plants = [];
      const vall = (x0, n) => { for (let i = 0; i < n; i++) plants.push({ t: 'v', x: x0 + i * 1.5 + r(), h: 0.55 + r() * 0.35, ph: r() * TAU }); };
      vall(2, 5); vall(W - 12, 6); vall(Math.round(W * 0.42), 3);
      plants.push({ t: 'l', x: Math.round(W * 0.2), h: 0.6, ph: 1 }, { t: 'l', x: Math.round(W * 0.2) + 3, h: 0.45, ph: 2 });
      plants.push({ t: 's', x: Math.round(W * 0.68), h: 0.5, ph: 0.5 });
      bubbles = []; flakes = [];
    }

    // Su, kum, taşlar, kök (her saat ve boyutta bir kez).
    function build(lit) {
      bg = Buf(W, H);
      const day = ['#8fe0dc', '#5cc4cc', '#38a2bb', '#257fa3', '#1a5f86', '#14476a'].map(hex);
      const nite = ['#3e64a8', '#2e5090', '#243f78', '#1b3162', '#14264e', '#0e1c3c'].map(hex);
      const water = day.map((c, i) => mix(nite[i], c, lit));
      // Kapak ve LED şerit.
      bg.rect(0, 0, W, 1, hex('#3a3e48'));
      bg.rect(0, 1, W, 2, hex('#22252c'));
      bg.rect(0, 3, W, 1, mix(hex('#4a6cff'), hex('#f4fbff'), lit));
      bg.rect(0, 4, W, 1, mix(water[0], hex('#c8dce4'), 0.35));
      dgrad(bg, 1, W - 2, SURF, H - 3, water, false, true);
      // Arka camdaki soluk bitki gölgeleri.
      for (let i = 0; i < Math.round(W / 6); i++) {
        const x0 = Math.floor(r() * W), hgt = 8 + Math.floor(r() * 14), lean = r() * 2 - 1;
        for (let j = 0; j < hgt; j++) {
          const x = Math.round(x0 + lean * (j / hgt) * 3), y = H - 8 - j;
          bg.set(x, y, mix(bg.get(x, y), water[5], 0.32));
        }
      }
      // Kum: üstte açık kenar, derine indikçe koyu, çakıl taneleri.
      const sand = ['#ecd29a', '#d6b47a', '#c09a62', '#a8864f'].map((c) => mix(mix(hex(c), hex('#2a3a6a'), 0.55), hex(c), lit));
      const peb = ['#8a8f98', '#6b4f3a', '#b9b1a0', '#d27d4f', '#5a6470'].map((c) => mix(mix(hex(c), hex('#2a3a6a'), 0.55), hex(c), lit));
      for (let x = 1; x < W - 1; x++) {
        for (let y = sandTop[x]; y <= H - 3; y++) {
          const dpt = y - sandTop[x];
          const t = dpt === 0 ? 0 : clamp(1 + (dpt - 1) * 0.45 + (th(x, y) - 0.5) * 0.9, 1, 3);
          bg.set(x, y, sand[Math.round(t)]);
        }
      }
      for (let i = 0; i < W * 0.9; i++) {
        const x = 1 + Math.floor(r() * (W - 2)), y = sandTop[x] + 1 + Math.floor(r() * (H - 3 - sandTop[x]));
        const c = peb[Math.floor(r() * peb.length)];
        bg.set(x, y, c);
        if (r() < 0.4) bg.set(x + 1, y, mix(c, hex('#ffffff'), 0.25));
      }
      // Kök (driftwood) ve üstünde java eğrelti otu.
      const wood = (t) => mix(mix(hex('#4a3020'), hex('#7d5636'), t), hex('#1a2440'), (1 - lit) * 0.5);
      const kx0 = Math.round(W * 0.07), ky0 = sandTop[Math.round(W * 0.07)] + 1, kx1 = Math.round(W * 0.3), ky1 = Math.round(H * 0.5);
      for (let k = 0; k < 2; k++) line(bg, kx0 + k, ky0, kx1 + k, ky1, wood(k ? 0.2 : 0));
      line(bg, kx0, ky0 - 1, kx1, ky1 - 1, wood(1));
      line(bg, kx1, ky1, kx1 + 5, ky1 - 6, wood(0.2));
      line(bg, kx1, ky1 - 1, kx1 + 4, ky1 - 6, wood(1));
      line(bg, Math.round((kx0 + kx1) / 2), Math.round((ky0 + ky1) / 2), Math.round((kx0 + kx1) / 2) - 4, Math.round((ky0 + ky1) / 2) - 5, wood(0.6));
      const fern = [hex('#2f6b3a'), hex('#4f9a4a'), hex('#7cc45e')].map((c) => mix(mix(c, hex('#1a2a55'), 0.5), c, lit));
      for (let i = 0; i < 4; i++) {
        const fx0 = Math.round(kx0 + (kx1 - kx0) * (0.45 + i * 0.16)), fy0 = Math.round(ky0 + (ky1 - ky0) * (0.45 + i * 0.16));
        for (let j = 0; j < 4; j++) { bg.set(fx0 + (i % 2 ? j : -j * 0.5), fy0 - j, fern[j === 3 ? 2 : 1]); bg.set(fx0 + 1 + (i % 2 ? j : -j * 0.5), fy0 - j, fern[0]); }
      }
      // Taşlar (kuma gömülü), üstlerinde yosun.
      const stone = ['#3a3f4a', '#555b66', '#727985', '#959ca6', '#b9bfc6'].map((c) => mix(mix(hex(c), hex('#1a2a55'), 0.5), hex(c), lit));
      const rocks = [[0.36, 5, 4], [0.86, 4, 3]];
      for (const [fx, rx, ry] of rocks) {
        const cx = Math.round(W * fx), cy = sandTop[cx] + 1;
        rock(bg, cx, cy, rx, ry, stone, sandTop[cx] + 1, cx);
        for (let i = -rx + 1; i < rx; i += 2) if (hash(cx + i) < 0.5) bg.set(cx + i, cy - ry + Math.abs(i) * 0.3 + 0.5, fern[1]);
      }
      // Cam çerçeve: yanlar ve alt kaide.
      for (let y = 0; y < H; y++) { bg.set(0, y, hex('#101216')); bg.set(W - 1, y, hex('#101216')); }
      for (let y = SURF; y < H - 2; y++) { bg.blend(1, y, hex('#ffffff'), 0.12); bg.blend(W - 2, y, hex('#000000'), 0.15); }
      bg.rect(0, H - 2, W, 1, hex('#2e313a'));
      bg.rect(0, H - 1, W, 1, hex('#131419'));
    }

    function plant(p, t, lit, beatSway, stage) {
      const grow = 0.55 + stage * 0.09;
      const x0 = Math.round(p.x), base = sandTop[clamp(x0, 0, W - 1)];
      const avail = base - SURF - 3;
      const shade = (c) => mix(mix(hex(c), hex('#1a2a55'), 0.5), hex(c), lit);
      if (p.t === 'v') {
        const h = Math.round(avail * p.h * grow);
        const dark = shade('#3a8a44'), mid = shade('#5cb653'), tip = shade('#9be07a');
        for (let j = 0; j < h; j++) {
          const k = j / h;
          const x = x0 + Math.sin(t * 1.3 + p.ph + j * 0.12) * k * k * (2.4 + beatSway);
          B.set(x, base - j, k > 0.85 ? tip : (j + Math.round(p.ph * 3)) % 7 < 2 ? dark : mid);
        }
      } else if (p.t === 'l') {
        const h = Math.round(avail * p.h * grow);
        // Rotala: aşağıda yeşilimsi, yukarı doğru kızaran, yukarı bakan ince yapraklı gür sap.
        const cols = ['#5a6a2e', '#9a4a2a', '#d0503e', '#ff7a5a', '#ffb08a'].map(shade);
        for (let j = 0; j < h; j++) {
          const k = j / h;
          const x = Math.round(x0 + Math.sin(t * 0.9 + p.ph + j * 0.1) * k * (1.2 + beatSway * 0.5));
          const c = cols[Math.min(4, Math.floor(k * 4.2))];
          B.set(x, base - j, mix(c, hex('#000000'), 0.25));
          if (j > 1) {
            const side = j % 2 ? 1 : -1;
            B.set(x + side, base - j, c);
            if (j % 4 < 2) B.set(x + side * 2, base - j - 1, cols[Math.min(4, Math.floor(k * 4.2) + 1)]);
          }
        }
        const tx = Math.round(x0 + Math.sin(t * 0.9 + p.ph + h * 0.1) * (1.2 + beatSway * 0.5));
        B.set(tx, base - h, cols[4]); B.set(tx - 1, base - h + 1, cols[4]); B.set(tx + 1, base - h + 1, cols[3]);
      } else {
        // Amazon kılıcı: tabandan yelpaze gibi açılan geniş yapraklar, ortasında açık damar.
        const leaves = 5, h = avail * p.h * grow;
        const dk = shade('#2f7a3a'), md = shade('#4fa64a'), vein = shade('#a8e07a');
        for (let l = 0; l < leaves; l++) {
          const ang = -Math.PI / 2 + (l - (leaves - 1) / 2) * 0.32 + Math.sin(t * 0.8 + l) * 0.04 * (1 + beatSway);
          const len = h * (0.7 + (l % 2) * 0.3);
          for (let s = 0; s < len; s++) {
            const k = s / len, wdt = Math.sin(k * Math.PI) * 1.6;
            const cx = x0 + Math.cos(ang) * s, cy = base + Math.sin(ang) * s + k * k * 3;
            for (let q = -Math.round(wdt); q <= Math.round(wdt); q++) B.set(cx + q, cy, q === 0 ? vein : q < 0 ? md : dk);
          }
        }
      }
    }

    function drawChest(t, lit, open) {
      const cx = Math.round(W * 0.6), base = sandTop[cx] + 1;
      const sh = (c) => mix(mix(hex(c), hex('#1a2a55'), 0.5), hex(c), lit);
      const wd = sh('#7a4a26'), wl = sh('#a0663a'), wk = sh('#3e2414'), gd = sh('#e8b83a'), gl = sh('#fff0a0');
      const x = cx - 5, y = base - 6;
      for (let j = 0; j < 5; j++) for (let i = 0; i < 11; i++) B.set(x + i, y + 1 + j, i === 0 || i === 10 || j === 4 ? wk : i === 2 || i === 8 ? gd : j === 0 ? wl : wd);
      B.set(x + 5, y + 2, gd); B.set(x + 5, y + 3, gl);
      if (!open) {
        for (let i = 1; i < 10; i++) { B.set(x + i, y - 1, i === 2 || i === 8 ? gd : wl); B.set(x + i, y, i === 2 || i === 8 ? gd : wd); }
        B.set(x, y, wk); B.set(x + 10, y, wk);
      } else {
        // Kapak arkaya açılır; içinde altın parıltısı.
        for (let i = 0; i < 9; i++) B.set(x + 1 + i, y - 3 + (i < 2 || i > 6 ? 1 : 0), i === 1 || i === 7 ? gd : wl);
        for (let i = 1; i < 10; i++) B.set(x + i, y, i % 3 === Math.floor(t * 4) % 3 ? gl : gd);
        for (let i = 1; i < 10; i++) B.set(x + i, y - 1, wk);
      }
    }

    function steerFish(f, now, hungry, t) {
      const F = f.F, half = F.rows[0][0].length / 2;
      const top = SURF + 4, bot = H - 14;
      let target = null;
      if (flakes.length) {
        let best = 1e9;
        for (const fl of flakes) { const dd = Math.hypot(fl.x - f.x, fl.y - f.y); if (dd < best && dd < 50) { best = dd; target = fl; } }
      }
      if (target) { f.tx = target.x; f.ty = target.y; }
      else if (now > f.next || Math.abs(f.tx - f.x) < 2) {
        f.tx = half + 3 + r() * (W - half * 2 - 6);
        f.ty = hungry ? top + r() * 4 : top + (bot - top) * (F.band[0] + r() * (F.band[1] - F.band[0]));
        f.next = now + 3000 + r() * 5000;
      }
      const sp = F.sp * (target ? 1.6 : 1);
      const dx = f.tx - f.x;
      f.vx += clamp(dx * 0.02, -0.05, 0.05);
      f.vx = clamp(f.vx, -sp, sp);
      if (Math.abs(dx) < 3 && !target) f.vx *= 0.9;
      // Birbirinin üstüne binmesinler: yakındaki balıktan dikeyde uzaklaş.
      for (const o of fish) {
        if (o === f) continue;
        if (Math.abs(o.x - f.x) < 10 && Math.abs(o.y - f.y) < 5) f.ty += (f.y <= o.y ? -0.6 : 0.6);
      }
      f.ty = clamp(f.ty, top, bot);
      f.vy = clamp((f.ty - f.y) * 0.03, -0.25, 0.25);
      f.x = clamp(f.x + f.vx, half + 1, W - half - 2);
      f.y = clamp(f.y + f.vy, top, bot);
      if (f.vx > 0.04) f.dir = 1; else if (f.vx < -0.04) f.dir = -1;
      if (target && Math.hypot(target.x - (f.x + f.dir * half), target.y - f.y) < 2.5) {
        flakes.splice(flakes.indexOf(target), 1);
        f.gulp = 4;
        if (r() < 0.5) bubbles.push({ x: f.x + f.dir * half, y: f.y - 1, sp: 0.25, ph: r() * TAU, big: false });
      }
      f.hop = Math.max(0, f.hop - 0.25);
      f.gulp = Math.max(0, f.gulp - 1);
    }

    function draw(ctx) {
      const { now, frame, hour } = ctx;
      let fresh = false;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); key = ''; setup(); fresh = true; }
      // Odak ödülü: her 5 odak turunda bir balık daha (en çok 8).
      const wantFish = Math.min(8, ctx.state?.rewards?.fish || 0);
      while (bonus < wantFish) { fish.push(makeFish(BONUS_KINDS[bonus % BONUS_KINDS.length], fish.length, !fresh)); bonus++; }
      // Akvaryum lambası: 08–22 arası açık, aralarda yarım saatlik geçiş.
      const lit = clamp((hour - 7.5) / 0.5) * clamp((22 - hour) / 0.5);
      const k = [W, H, Math.round(lit * 8)].join('|');
      if (k !== key) { key = k; build(lit); }
      const t = now / 1000;
      B.copy(bg);
      const hungry = ctx.fullness <= 0.25;
      if (ctx.beat) {
        beatN++;
        for (const f of fish) f.hop = 1.5;
        bubbles.push({ x: W - 9 + r() * 2, y: sandTop[W - 9] - 1, sp: 0.35 + r() * 0.2, ph: r() * TAU, big: r() < 0.5 });
        if (beatN % 8 === 0) chest = now + 1600;
      }
      if (!nextChest) nextChest = now + 6000;
      if (now > nextChest) { chest = now + 1800; nextChest = now + 14000 + r() * 8000; }
      const open = now < chest;
      if (open && frame % 3 === 0) bubbles.push({ x: W * 0.6 - 2 + r() * 4, y: sandTop[Math.round(W * 0.6)] - 7, sp: 0.3 + r() * 0.15, ph: r() * TAU, big: r() < 0.4 });
      // Hava taşından sürekli kabarcık (pixelfx varsa onun parlak kabarcık sütunu, döngüsü bubbleFx).
      if (!window.MasaFx && frame % 4 === 0) bubbles.push({ x: W - 9 + r() * 2, y: sandTop[W - 9] - 1, sp: 0.3 + r() * 0.25, ph: r() * TAU, big: r() < 0.3 });

      // Işık huzmeleri (lamba açıkken) ve dipteki kostik ışık ağı.
      if (lit > 0.05) {
        const rayC = hex('#eaffff');
        for (let y = SURF + 1; y < H - 9; y++) {
          const fade = (1 - (y - SURF) / (H - SURF)) * 0.16 * lit;
          for (let x = 1; x < W - 1; x++) {
            const u = x + y * 0.55;
            const v = Math.sin(u * 0.13 - t * 0.25) + Math.sin(u * 0.31 + t * 0.4) * 0.5;
            if (v > 1.05) B.blend(x, y, rayC, fade * (v > 1.3 ? 1.6 : 1));
          }
        }
        for (let x = 1; x < W - 1; x++) {
          const v = Math.sin(x * 0.55 + t * 1.4) * Math.sin(x * 0.21 - t * 0.9);
          if (v > 0.45) { B.blend(x, sandTop[x], rayC, 0.35 * lit); if (v > 0.7) B.blend(x, sandTop[x] + 1, rayC, 0.2 * lit); }
        }
      }
      // Yüzey: kıpırdayan parlak çizgi.
      const surfC = mix(hex('#5a7ac0'), hex('#d8fbff'), lit);
      for (let x = 1; x < W - 1; x++) {
        const s = Math.sin(x * 0.45 + t * 2.2) + Math.sin(x * 0.17 - t * 1.3);
        B.blend(x, SURF, surfC, s > 0.6 ? 0.7 : 0.3);
        if (s > 1.2) B.blend(x, SURF + 1, surfC, 0.35);
      }

      const sway = ctx.beat ? 1.2 : 0;
      for (const p of plants) if (p.t !== 'l') plant(p, t, lit, sway, ctx.stage);
      drawChest(t, lit, open);

      // Salyangoz kumda çok yavaş gezer; koridoraslar dipte kısa kısa koşar.
      snail.x += snail.dir * 0.03;
      if (snail.x < W * 0.66 || snail.x > W - 12) snail.dir *= -1;
      spr(B, SNAIL, Math.round(snail.x), sandTop[Math.round(snail.x) + 4] - 4, SNAIL_PAL, snail.dir < 0);
      for (const c of cories) {
        if (c.go > 0) { c.x += c.dir * 0.5; c.go--; } else if (--c.rest <= 0) { c.go = 6 + Math.floor(r() * 10); c.rest = 25 + Math.floor(r() * 40); if (r() < 0.4) c.dir *= -1; }
        // Dibe çökmüş yemi ararlar.
        const near = flakes.find((f) => f.rest && Math.abs(f.x - c.x) < 14);
        if (near) { c.dir = near.x > c.x ? 1 : -1; if (Math.abs(near.x - c.x) < 2) flakes.splice(flakes.indexOf(near), 1); else { c.x += c.dir * 0.3; } }
        if (c.x < 4) { c.x = 4; c.dir = 1; } if (c.x > W - 10) { c.x = W - 10; c.dir = -1; }
        const cx = Math.round(c.x);
        spr(B, CORY[c.go > 0 ? frame % 2 : 0], cx, sandTop[cx + 3] - 3, CORY_PAL, c.dir < 0);
      }

      // Yem: yüzeyden yavaşça sallanarak iner, dipte kalır.
      for (const f of flakes) {
        if (!f.rest) {
          f.y += f.vy; f.x += Math.sin(t * 2 + f.ph) * 0.12;
          const ground = sandTop[clamp(Math.round(f.x), 0, W - 1)] - 1;
          if (f.y >= ground) { f.y = ground; f.rest = true; }
        }
        f.life--;
        B.set(f.x, f.y, f.c);
      }
      flakes = flakes.filter((f) => f.life > 0);

      // Neon tetra sürüsü: önde bir lider, diğerleri kendi yerlerine yumuşak gelir.
      if (now > lead.next || Math.abs(lead.tx - lead.x) < 3) { lead.tx = 10 + r() * (W - 20); lead.ty = SURF + 6 + r() * (H - 26); lead.next = now + 4000 + r() * 4000; }
      lead.vx = clamp(lead.vx + clamp((lead.tx - lead.x) * 0.01, -0.04, 0.04), -0.45, 0.45);
      lead.x += lead.vx; lead.y += clamp((lead.ty - lead.y) * 0.02, -0.2, 0.2);
      if (lead.vx > 0.05) lead.dir = 1; else if (lead.vx < -0.05) lead.dir = -1;
      for (const m of tetras) {
        const sx = lead.x + m.ox * lead.dir, sy = lead.y + m.oy + Math.sin(t * 2 + m.ph) * 0.8;
        m.x += (sx - m.x) * 0.12; m.y += (sy - m.y) * 0.12;
        spr(B, TETRA[(frame + Math.round(m.ph * 3)) % 4 < 2 ? 0 : 1], Math.round(m.x - 3), Math.round(m.y - 1 - (ctx.beat ? 1 : 0)), TETRA_PAL, lead.dir < 0);
      }

      for (const f of fish) {
        steerFish(f, now, hungry, t);
        const rows = f.F.rows[Math.floor((frame + f.ph * 4) / (Math.abs(f.vx) > 0.2 ? 2 : 4)) % 2];
        const w = rows[0].length, h = rows.length;
        spr(B, rows, Math.round(f.x - w / 2), Math.round(f.y - h / 2 + Math.sin(t * 1.6 + f.ph) * 0.6 - f.hop), f.F.pal, f.dir < 0);
        if (f.gulp) B.set(f.x + f.dir * (w / 2 + 1), f.y, hex('#e8fbff'));
      }
      for (const p of plants) if (p.t === 'l') plant(p, t, lit, sway, ctx.stage);

      // Dalgıç süsü: kaskından ara sıra kabarcık. Yengeç dipte yan yan yürür, durunca kıskaçlarını açıp kapar.
      const dx0 = Math.round(W * 0.5), dy0 = sandTop[dx0] + 1;
      const shd = (c) => mix(mix(hex(c), hex('#1a2a55'), 0.5), hex(c), lit);
      spr(B, ['.hhh..', 'hHwwh.', 'hwwwh.', '.hhh..', 'sSsss.', 'sssss.', '.ss.s.', '.ss.s.', 'bb.bb.'], dx0 - 3, dy0 - 9,
        { h: shd('#c99a3a'), H: shd('#f0d080'), w: shd('#7ac8e8'), s: shd('#4a6a8a'), S: shd('#6a8aaa'), b: shd('#2a2a30') });
      if (now > diverAt) { diverAt = now + 2200 + r() * 1800; for (let i = 0; i < 2; i++) bubbles.push({ x: dx0 - 1 + i, y: dy0 - 10 - i * 2, sp: 0.25, ph: r() * TAU, big: i === 0 }); }
      if (crab.go > 0) { crab.x += crab.dir * 0.35; crab.go--; } else if (--crab.rest <= 0) { crab.go = 8 + Math.floor(r() * 20); crab.rest = 30 + Math.floor(r() * 60); if (r() < 0.5) crab.dir *= -1; }
      crab.x = clamp(crab.x, W * 0.28, W * 0.44);
      const snap = crab.go === 0 && Math.floor(now / 400) % 4 === 0;
      const cxr = Math.round(crab.x);
      spr(B, [snap ? 'R.....R' : '.R...R.', 'RrererR', '.rRrRr.', crab.go && frame % 2 ? '.r.r.r.' : 'r.r.r.r'],
        cxr - 3, sandTop[clamp(cxr, 0, W - 1)] - 3, { r: shd('#d8442a'), R: shd('#ff7a4a'), e: hex('#101010') });

      // Kabarcıklar: sallanarak çıkar, yüzeyde patlar.
      const bub = mix(hex('#8aa8e0'), hex('#e8fbff'), lit), bubHi = hex('#ffffff');
      if (window.MasaFx) {
        if (!bubbleFx) bubbleFx = window.MasaFx.make('bubbles', { seed: 4 });
        bubbleFx.update(bubbleLast ? Math.min(0.1, (now - bubbleLast) / 1000) : 0);
        bubbleLast = now;
        bubbleFx.paint(B, W - 8, sandTop[W - 9] + 1, 0.6, 2);
      }
      for (const b of bubbles) {
        b.y -= b.sp; b.sp = Math.min(0.7, b.sp + 0.004);
        const x = Math.round(b.x + Math.sin(t * 3 + b.ph) * 0.8);
        if (b.y <= SURF + 1) { B.set(x - 1, SURF, bubHi); B.set(x + 1, SURF, bubHi); b.dead = true; continue; }
        if (b.big) { B.blend(x, b.y, bub, 0.8); B.blend(x + 1, b.y, bub, 0.8); B.blend(x, b.y + 1, bub, 0.5); B.blend(x + 1, b.y + 1, bub, 0.5); B.set(x, b.y, bubHi); }
        else B.blend(x, b.y, bub, 0.85);
      }
      bubbles = bubbles.filter((b) => !b.dead).slice(-60);
      // Ön camda yapışık LED saat (tıklayınca tarih).
      clock = ledClock(B, kit, W - 24, 8, now, now < dateUntil, 0.6 + lit * 0.3);
      fx = floaters(B, fx, kit, frame);
      return B;
    }

    function click(nx, ny, ctx) {
      if (inRect(clock, nx, ny)) { dateUntil = ctx.now + 4000; return; }
      for (let i = 0; i < 6; i++) flakes.push({ x: clamp(nx + (r() - 0.5) * 8, 3, W - 4), y: SURF + 1 + r() * 2, vy: 0.06 + r() * 0.06, ph: r() * TAU, c: [hex('#e0a040'), hex('#c0602a'), hex('#f0d070')][i % 3], life: 900 });
      return 'feed';
    }
    return { draw, click, title: 'Akvaryum: tıkla, yem at · saate tıkla: tarih' };
  }

  // ════════════════════════════════════════════════════════════════════════════════════
  // TREN PENCERESİ: kompartımandan kayan manzara (uzak dağlar, köyler ve minare, kavaklar, tarlalar, direkler ve teller),
  // ara sıra tünel ve nehir köprüsü. Masada titreyen çay bardağı ve simit; koltukta kedi pencereden bakar.
  // Gök ve hava gerçek; gece köy pencereleri ve kompartıman lambası yanar.
  // ════════════════════════════════════════════════════════════════════════════════════
  function tren(kit) {
    let W = 0, H = 0, B = null, bg = null, key = '', G = null;
    const r = rng(99);
    let wx = { kind: '' }, drops = [], fx = [], wake = 0, clock = null, dateUntil = 0, passUntil = 0;
    const NEAR = 42; // yakın katmanın hızı (px/sn)

    function geo() {
      const wx0 = Math.round(W * 0.07), wx1 = Math.round(W * 0.68), wy0 = Math.round(H * 0.13), wy1 = Math.round(H * 0.66);
      return { wx0, wx1, wy0, wy1, iw: wx1 - wx0, ih: wy1 - wy0, hy: Math.round(wy0 + (wy1 - wy0) * 0.6), ty: wy1 + 2, seatX: wx1 + 4 };
    }
    const inWin = (x, y) => {
      const { wx0, wx1, wy0, wy1 } = G;
      if (x < wx0 || x >= wx1 || y < wy0 || y >= wy1) return false;
      const cx = x < wx0 + 3 ? wx0 + 3 : x >= wx1 - 3 ? wx1 - 4 : x, cy = y < wy0 + 3 ? wy0 + 3 : y >= wy1 - 3 ? wy1 - 4 : y;
      return Math.hypot(x - cx, y - cy) <= 3.2;
    };

    // Kompartıman: duvar, pencere çerçevesi, perdeler, masa, koltuk, bagaj rafı.
    function build(dark, warm, lamp) {
      bg = Buf(W, H);
      const { wx0, wx1, wy0, wy1, ty, seatX } = G;
      const wall = hex('#3f6a62'), wallLo = hex('#2f524c'), wallHi = hex('#5a8a7e');
      const wood = hex('#6b4428'), woodHi = hex('#93623c'), woodLo = hex('#3e2616');
      dgrad(bg, 0, W - 1, 0, H - 1, [wallHi, wall, wall, wallLo]);
      bg.rect(0, 0, W, 2, hex('#24403b'));
      bg.rect(0, 2, W, 1, hex('#c9c2ae'));
      // Alt lambri (ahşap) ve kalorifer ızgarası.
      for (let y = ty + 3; y < H; y++) for (let x = 0; x < seatX - 1; x++) bg.set(x, y, (x % 6 === 0) ? woodLo : y === ty + 3 ? woodHi : wood);
      for (let x = wx0 + 4; x < wx1 - 4; x++) for (let y = H - 5; y < H - 1; y++) bg.set(x, y, (x + y) % 2 ? hex('#2a2420') : hex('#4a4038'));
      // Pencere çerçevesi (yuvarlak köşeli): dış koyu, metal, iç conta.
      for (let y = wy0 - 3; y < wy1 + 3; y++) {
        for (let x = wx0 - 3; x < wx1 + 3; x++) {
          if (inWin(x, y)) continue;
          const cx = clamp(x, wx0 + 3, wx1 - 4), cy = clamp(y, wy0 + 3, wy1 - 4), d = Math.hypot(x - cx, y - cy);
          if (d <= 4.3) bg.set(x, y, hex('#1c1c20'));
          else if (d <= 5.4) bg.set(x, y, y < cy ? hex('#e3dccb') : hex('#b9b2a0'));
          else if (d <= 6.3) bg.set(x, y, hex('#7c7666'));
        }
      }
      // Masa: pencerenin altından çıkan ahşap tabla.
      bg.rect(wx0 + 2, ty, wx1 - wx0 - 4, 1, woodHi);
      bg.rect(wx0 + 2, ty + 1, wx1 - wx0 - 4, 1, wood);
      bg.rect(wx0 + 3, ty + 2, wx1 - wx0 - 6, 1, woodLo);
      bg.rect(Math.round((wx0 + wx1) / 2) - 1, ty + 3, 2, 4, hex('#8c8676'));
      // Koltuk: kadife sırt, beyaz başlık örtüsü, kapitone çizgiler.
      const vel = hex('#8a2e33'), velHi = hex('#ad4448'), velLo = hex('#5e1c22');
      const sy0 = Math.round(H * 0.4);
      for (let y = sy0; y < H; y++) {
        for (let x = seatX; x < W; x++) {
          const edge = x === seatX || x === W - 1;
          let c = edge ? velLo : (x - seatX) % 7 === 3 ? velLo : (x - seatX) % 7 === 4 ? velHi : vel;
          if (y > H * 0.8) c = y === Math.round(H * 0.8) + 1 ? velHi : mix(vel, velLo, 0.3);
          bg.set(x, y, c);
        }
      }
      const lace = hex('#ece6d6'), laceLo = hex('#bdb5a2');
      for (let y = sy0; y < sy0 + 5; y++) for (let x = seatX + 2; x < W - 2; x++) bg.set(x, y, y === sy0 + 4 ? ((x % 2) ? laceLo : lace) : lace);
      // Bagaj rafı + bavul.
      const ry = Math.round(H * 0.17);
      for (let x = seatX - 2; x < W; x++) { bg.set(x, ry, hex('#c8c8c8')); bg.set(x, ry + 3, hex('#9a9a9a')); if (x % 4 === 0) { bg.set(x, ry + 1, hex('#8a8a8a')); bg.set(x, ry + 2, hex('#8a8a8a')); } }
      const sx = seatX + 3, sw = Math.min(16, W - seatX - 5);
      for (let y = ry - 7; y < ry; y++) for (let x = sx; x < sx + sw; x++) bg.set(x, y, y === ry - 7 ? hex('#b07a48') : x === sx || x === sx + sw - 1 ? hex('#5a3a22') : (x - sx) % 5 === 2 ? hex('#3a2a1c') : hex('#8a5a34'));
      bg.rect(sx + Math.floor(sw / 2) - 2, ry - 9, 4, 1, hex('#3a2a1c'));
      bg.set(sx + Math.floor(sw / 2) - 2, ry - 8, hex('#3a2a1c')); bg.set(sx + Math.floor(sw / 2) + 1, ry - 8, hex('#3a2a1c'));
      // Kompartıman: gece loş ve sıcak; tavan lambası.
      grade(bg, dark * 0.75, warm);
      if (lamp) pointLight(bg, Math.round(W * 0.82), 3, W * 0.5, hex('#ffcf8a'), 0.9, 1.4);
      // Perdeler (ışıktan sonra: kumaş kendi tonunda kalsın): üstte büzgülü saçak, yanlarda bağlı.
      const cur = hex('#9a3a3e'), curHi = hex('#c45a5a'), curLo = hex('#6a2228');
      const cd = (c) => mix(c, mix(c, hex('#101830'), 0.7), dark * 0.7);
      for (let x = wx0 - 2; x < wx1 + 2; x++) {
        const s = (x - wx0) % 4;
        bg.set(x, wy0 - 2, cd(curLo)); bg.set(x, wy0 - 1, cd(s === 1 ? curHi : cur)); bg.set(x, wy0, cd(s === 1 ? curHi : cur));
        if (s !== 3) bg.set(x, wy0 + 1, cd(s === 1 ? cur : curLo));
      }
      for (const [x0, dir] of [[wx0 - 1, 1], [wx1 - 3, -1]]) {
        for (let y = wy0 + 1; y < wy1; y++) {
          const k = (y - wy0) / (wy1 - wy0);
          const pinch = k > 0.45 && k < 0.55;
          const wdt = pinch ? 2 : k < 0.45 ? 3 : 3 + Math.round((k - 0.55) * 4);
          for (let i = 0; i < wdt; i++) {
            const x = dir > 0 ? x0 + i : x0 + 3 - i;
            bg.set(x, y, cd(pinch ? hex('#e3c060') : i === 0 ? curLo : i === 1 ? curHi : cur));
          }
        }
      }
    }

    // Dışarıdaki katmanlar; o: yakın katmanın kat ettiği yol (px).
    function outside(ctx, o, dark) {
      const { wx0, wx1, wy0, wy1, hy, ih } = G;
      const t = ctx.now / 1000;
      const sky = skyCols(ctx.sky);
      const seas = season(ctx.month);
      const snowy = ctx.kind === 'snow' || seas === 'winter';
      const fogK = ctx.kind === 'fog' ? 0.55 : ctx.kind === 'cloud' || ctx.kind === 'rain' || ctx.kind === 'storm' ? 0.18 : 0;
      const ink = hex('#0b1020');
      const nite = (c, k = 0.78) => mix(c, mix(c, ink, k), dark);
      const fog = (c, depth) => mix(c, ctx.sky[1], fogK * depth);
      for (let y = wy0; y < wy1; y++) for (let x = wx0; x < wx1; x++) {
        if (!inWin(x, y)) continue;
        const tt = clamp((y - wy0) / (hy - wy0)) * 3;
        const i = Math.min(2, Math.floor(tt));
        B.sky(x, y, tt - i > th(x, y) ? sky[i + 1] : sky[i]);
      }
      // Yıldızlar, ay, güneş (uzak: kaymaz).
      if (ctx.night && (ctx.kind === 'clear' || ctx.kind === 'part')) {
        for (let i = 0; i < 26; i++) {
          const x = wx0 + Math.floor(hash(i * 3 + 1) * G.iw), y = wy0 + Math.floor(hash(i * 3 + 2) * (hy - wy0 - 4));
          if (inWin(x, y) && (ctx.frame + i * 7) % 50 > 2) B.set(x, y, hash(i) < 0.3 ? hex('#c9d2ff') : hex('#ffffff'));
        }
      }
      const arc = (c) => (ctx.night ? ((c < 12 ? c + 24 : c) - 19) / 11.75 : (c - 6.75) / 11);
      const a = clamp(arc(ctx.c));
      const bx = Math.round(wx0 + G.iw * (0.15 + 0.7 * a)), by = Math.round(hy - 4 - Math.sin(a * Math.PI) * (hy - wy0 - 8));
      if (ctx.night) moon(B, bx, by, 3, ctx.moon, ctx.sky[0]);
      else if (ctx.kind === 'clear' || ctx.kind === 'part') sun(B, bx, by, 3, hex('#fff4c8'), hex('#ffd98a'));
      // Bulutlar yavaş kayar.
      const cl = ctx.kind === 'clear' ? 1 : ctx.kind === 'part' ? 3 : 5;
      const cloudC = nite(mix(hex('#f4f6fb'), hex('#a3abbd'), ctx.kind === 'clear' || ctx.kind === 'part' ? 0 : 0.7), 0.7);
      for (let i = 0; i < cl; i++) {
        const cw = 14 + Math.floor(hash(i + 50) * 10), cy = wy0 + 2 + Math.floor(hash(i + 60) * (hy - wy0) * 0.35);
        const cx = wx0 + ((hash(i + 70) * 300 - t * 1.6 * (1 + i * 0.2)) % (G.iw + cw) + G.iw + cw) % (G.iw + cw) - cw;
        for (let j = 0; j < 5; j++) for (let k = 0; k < cw; k++) {
          const nx = (k - cw / 2) / (cw / 2), ny = (j - 3) / 2.5;
          if (nx * nx + ny * ny * (j < 3 ? 1.8 : 4) < 1 && inWin(cx + k, cy + j)) B.set(cx + k, cy + j, j > 3 ? mix(cloudC, ctx.sky[1], 0.3) : cloudC);
        }
      }
      // Uzak dağlar.
      const far = o * 0.03;
      const mtn = nite(fog(mix(ctx.sky[1], hex('#4a5878'), 0.55), 1), 0.6), mtnHi = mix(mtn, hex('#ffffff'), snowy ? 0.6 : 0.12);
      for (let x = wx0; x < wx1; x++) {
        const w = x + far;
        const top = Math.round(hy - 3 - noise(w * 0.035, 1) * 11 - noise(w * 0.12, 2) * 3);
        for (let y = top; y < hy; y++) if (inWin(x, y)) B.set(x, y, y - top < (snowy ? 2 : 1) ? mtnHi : mtn);
      }
      // Tepeler, köyler, kavaklar (orta hız).
      const mid = o * 0.18;
      const grassC = { spring: '#6a9a4a', summer: '#7a9a3e', autumn: '#a88a3a', winter: '#dfe6ee' }[snowy ? 'winter' : seas];
      const hill = nite(fog(hex(grassC), 0.6)), hillLo = mix(hill, hex('#203018'), snowy ? 0.15 : 0.3);
      const hillTop = (x) => Math.round(hy - 1 - noise((x + mid) * 0.05, 3) * 5);
      for (let x = wx0; x < wx1; x++) {
        const top = hillTop(x);
        for (let y = top; y <= hy + 3; y++) if (inWin(x, y)) B.set(x, y, (y - top) % 4 === 3 && (x + y) % 2 ? hillLo : hill);
      }
      const wallC = nite(fog(hex('#ece4d2'), 0.5)), roofC = nite(fog(hex('#b0442c'), 0.5)), poplar = nite(fog(hex(seas === 'autumn' ? '#c89a2a' : '#2f5a2a'), 0.5));
      const litWin = hex('#ffcf6e');
      for (let cell = Math.floor((wx0 + mid) / 9) - 1; cell <= Math.floor((wx1 + mid) / 9) + 1; cell++) {
        const hsh = hash(cell * 13 + 5);
        const x = Math.round(cell * 9 - mid + hash(cell) * 4);
        const base = hillTop(x + 2);
        if (hsh < 0.16) {
          // Köy evi: beyaz duvar, kiremit çatı, gece yanan pencere.
          for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) if (inWin(x + i, base - j)) B.set(x + i, base - j, wallC);
          for (let i = -1; i < 6; i++) if (inWin(x + i, base - 3)) B.set(x + i, base - 3, roofC);
          for (let i = 0; i < 5; i++) if (i > 0 && i < 4 && inWin(x + i, base - 4)) B.set(x + i, base - 4, roofC);
          if (inWin(x + 2, base - 1)) B.set(x + 2, base - 1, dark > 0.5 && hash(cell + 9) < 0.8 ? litWin : nite(hex('#4a5060')));
          // Bazı köylerin minaresi.
          if (hash(cell * 7 + 3) < 0.35) {
            const mx = x + 6;
            for (let j = 0; j < 9; j++) if (inWin(mx, base - j)) B.set(mx, base - j, wallC);
            if (inWin(mx - 1, base - 6)) B.set(mx - 1, base - 6, wallC);
            if (inWin(mx + 1, base - 6)) B.set(mx + 1, base - 6, wallC);
            if (inWin(mx, base - 9)) B.set(mx, base - 9, nite(hex('#7a8090')));
            if (inWin(mx, base - 10)) B.set(mx, base - 10, nite(hex('#7a8090')));
            if (dark > 0.5 && inWin(mx, base - 6)) B.set(mx, base - 6, litWin);
          }
        } else if (hsh < 0.5) {
          // Kavak sırası.
          const ph = 6 + Math.floor(hash(cell + 3) * 4);
          for (let j = 0; j < ph; j++) for (let i = 0; i < (j > 1 && j < ph - 2 ? 2 : 1); i++) if (inWin(x + i, base - j)) B.set(x + i, base - j, j === ph - 1 || i ? mix(poplar, hex('#ffffff'), snowy && j > ph - 3 ? 0.5 : 0) : mix(poplar, hex('#000000'), 0.25));
        }
      }
      // Ova: tarlalar, yakın ağaçlar ve koyunlar (hızlı).
      const near = o * 0.55;
      const fieldA = nite(hex(snowy ? '#e6ecf2' : seas === 'autumn' ? '#c8a050' : '#8ab04a')), fieldB = nite(hex(snowy ? '#cdd6e0' : seas === 'autumn' ? '#a07a38' : '#6a9a3a'));
      for (let y = hy + 1; y < wy1; y++) {
        for (let x = wx0; x < wx1; x++) {
          if (!inWin(x, y)) continue;
          const w = x + near * (0.6 + ((y - hy) / ih) * 1.6);
          B.set(x, y, Math.floor(w / 18 + (y - hy) * 0.4) % 2 ? fieldA : fieldB);
        }
      }
      const tree = nite(hex(seas === 'autumn' ? '#c05a2a' : snowy ? '#e8eef4' : '#2f6a32')), treeLo = nite(hex(snowy ? '#5a6a5a' : '#1e4a24')), trunk = nite(hex('#3a2a1e'));
      for (let cell = Math.floor((wx0 + near) / 16) - 1; cell <= Math.floor((wx1 + near) / 16) + 1; cell++) {
        if (hash(cell * 31 + 7) > 0.45) continue;
        const x = Math.round(cell * 16 - near + hash(cell) * 6), base = hy + 5 + Math.floor(hash(cell + 4) * 3);
        for (let j = 0; j < 3; j++) if (inWin(x, base - j)) B.set(x, base - j, trunk);
        for (let j = -4; j <= 0; j++) for (let i = -3; i <= 3; i++) if (i * i + (j + 2) * (j + 2) * 1.6 < 9 && inWin(x + i, base - 3 + j)) B.set(x + i, base - 3 + j, i + j < -2 ? tree : (i + j) % 3 ? tree : treeLo);
        if (hash(cell * 3 + 1) < 0.3) for (const sx of [x + 6, x + 9]) { if (inWin(sx, base + 1)) { B.set(sx, base + 1, nite(hex('#f2efe6'))); B.set(sx + 1, base + 1, nite(hex('#f2efe6'))); B.set(sx + 2, base + 1, nite(hex('#3a3a3a'))); } }
      }
      // Direkler ve teller (çok hızlı).
      const po = o * 1.1, gap = 70;
      const poleC = nite(hex('#3a3430')), wireC = nite(hex('#2a2a30'), 0.4);
      for (let k = Math.floor((wx0 + po) / gap) - 1; k <= Math.floor((wx1 + po) / gap) + 1; k++) {
        const px = Math.round(k * gap - po);
        for (let y = wy0 + 3; y < wy1; y++) if (inWin(px, y)) { B.set(px, y, poleC); B.set(px + 1, y, poleC); }
        for (let i = -3; i <= 4; i++) if (inWin(px + i, wy0 + 5)) B.set(px + i, wy0 + 5, poleC);
      }
      for (let x = wx0; x < wx1; x++) {
        const u = (((x + po) % gap) + gap) % gap / gap;
        const sag = 4 * u * (1 - u) * 4;
        for (const yy of [wy0 + 5, wy0 + 8]) if (inWin(x, Math.round(yy + sag))) B.blend(x, yy + sag, wireC, 0.7);
      }
      // Karşıdan gelen tren: ~40 sn'de bir, 1,5 sn boyunca vagonlar hızla geçer (beyaz gövde, kırmızı şerit, pencereler).
      if (t % 40 < 1.5 || ctx.now < passUntil) {
        const off = t * 320, top = hy - 6, bot = wy1 - 3;
        for (let x = wx0; x < wx1; x++) {
          const u = (((x + off) % 50) + 50) % 50;
          for (let y = top; y < bot; y++) {
            if (!inWin(x, y)) continue;
            let c = nite(hex('#e8e4da'), 0.6);
            if (u < 2) c = nite(hex('#2a2a30'), 0.4);
            else if (y === top) c = nite(hex('#b8b4aa'), 0.6);
            else if (y === bot - 3 || y === bot - 4) c = nite(hex('#c8302a'), 0.6);
            else if (y >= top + 2 && y <= top + 4 && u % 8 > 2 && u > 4 && u < 46) c = dark > 0.5 ? hex('#ffd88a') : nite(hex('#3a4a5a'), 0.5);
            else if (y === bot - 1) c = nite(hex('#3a3a40'), 0.4);
            B.set(x, y, c);
          }
        }
      }
      // Tren yolu kenarı: en altta bulanık çakıl.
      const gr = o * 1.6;
      for (let y = wy1 - 3; y < wy1; y++) for (let x = wx0; x < wx1; x++) if (inWin(x, y)) B.set(x, y, nite(hash(Math.floor((x + gr) / 5) + y * 99) < 0.5 ? hex('#6a645a') : hex('#4a463e')));
      // Nehir ve köprü: yakın katmanla aynı hızda geçen bölge (su + çelik kafes).
      const PER = 2600;
      const water = nite(hex('#4a8ab8')), waterHi = nite(hex('#bfe4ff'));
      const steel = nite(hex('#3a3f48'), 0.5), steelHi = nite(hex('#6a7380'), 0.5);
      for (let x = wx0; x < wx1; x++) {
        const w = (((x + o) % PER) + PER) % PER;
        if (w > 900 && w < 1100) {
          for (let y = hy + 2; y < wy1; y++) if (inWin(x, y)) B.set(x, y, Math.sin(x * 0.9 + y * 2 + t * 3) > 0.85 ? waterHi : water);
          const u = (w - 900) % 22;
          const top = wy0 + Math.round(ih * 0.22), bot = wy1 - 4;
          for (const yy of [top, top + 1, bot]) if (inWin(x, yy)) B.set(x, yy, yy === top ? steelHi : steel);
          const yA = top + Math.round(((bot - top) * u) / 22), yB = bot - Math.round(((bot - top) * u) / 22);
          if (inWin(x, yA)) B.set(x, yA, steel);
          if (inWin(x, yB)) B.set(x, yB, steel);
          if (u === 0) for (let y = top; y < bot; y++) if (inWin(x, y)) B.set(x, y, steel);
        }
        // Tünel: taş ağız, içi karanlık, geçen sarı lambalar.
        if (w > 2200 && w < 2420) {
          const edge = w < 2208 || w > 2412;
          for (let y = wy0; y < wy1; y++) {
            if (!inWin(x, y)) continue;
            if (edge) B.set(x, y, (Math.floor(y / 3) + Math.floor(w / 4)) % 2 ? hex('#6a6660') : hex('#57534d'));
            else B.set(x, y, Math.floor(w) % 40 < 2 && y === wy0 + Math.round(ih * 0.3) ? hex('#ffb347') : hex('#151315'));
          }
        }
      }
    }

    function draw(ctx) {
      const { now, frame } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); G = geo(); key = ''; }
      const dark = darkOf(ctx.c), warm = warmOf(ctx.c);
      const o = (now / 1000) * NEAR;
      const PER = 2600, ww = ((o + G.wx0 + G.iw / 2) % PER + PER) % PER;
      const tunnel = ww > 2200 && ww < 2420;
      const lamp = dark > 0.4 || tunnel;
      const k = [W, H, Math.round(dark * 10), Math.round(warm * 10), lamp].join('|');
      if (k !== key) { key = k; build(dark, warm, lamp); }
      B.copy(bg);
      outside(ctx, o, dark);
      // Cam: yağmurda eğik akan damlalar (tren hızından), karda yatay uçuşan taneler; buğu lekeleri.
      precip(wx, ctx.kind, G.wx0, G.wy0, G.wx1, G.wy1, r);
      if (wx.kind === 'rain') {
        for (const p of wx.p) {
          p.x -= 1.4; p.y += 0.5;
          if (p.x < G.wx0 || p.y > G.wy1) { p.x = G.wx1 + r() * 10; p.y = G.wy0 + r() * G.ih; }
          if (inWin(Math.round(p.x), Math.round(p.y))) { B.blend(p.x, p.y, hex('#dbe4ff'), 0.6); B.blend(p.x + 1, p.y - 0.4, hex('#dbe4ff'), 0.35); }
        }
        if (!drops.length) drops = Array.from({ length: Math.round(G.iw / 6) }, () => ({ x: G.wx0 + r() * G.iw, y: G.wy0 + r() * G.ih }));
        for (const d of drops) { d.x -= 0.08; if (d.x < G.wx0) d.x = G.wx1 - 1; if (inWin(Math.round(d.x), Math.round(d.y))) B.blend(d.x, d.y, hex('#e8f0ff'), 0.45); }
      } else if (wx.kind === 'snow') {
        for (const p of wx.p) {
          p.x -= 1.8 + p.sp * 2; p.y += 0.25 + Math.sin(now / 400 + p.ph) * 0.2;
          if (p.x < G.wx0 || p.y > G.wy1) { p.x = G.wx1 + r() * 10; p.y = G.wy0 + r() * G.ih; }
          if (inWin(Math.round(p.x), Math.round(p.y))) B.set(p.x, p.y, hex('#f4f6ff'));
        }
      } else drops = [];
      // Camda ince yansıma çizgisi.
      for (let i = 0; i < 6; i++) { const x = G.wx0 + 6 + i, y = G.wy0 + 9 - i; if (inWin(x, y)) B.blend(x, y, hex('#ffffff'), 0.22); }

      // Ray birleşimleri: ~0,9 sn'de bir "taka-tak", bardak ve simit sarsılır.
      const beatT = (now % 900);
      const jolt = beatT < 70 || (beatT > 160 && beatT < 230) ? 1 : 0;
      const { ty, wx0, iw } = G;
      // Simit (peçetede).
      const smx = Math.round(wx0 + iw * 0.24), smy = ty - 3 - jolt;
      const nap = hex('#f2eee4');
      for (let i = -1; i < 9; i++) B.set(smx + i, ty - 1, nap);
      const sim = ['..BsBB..', '.BsBBsB.', 'bB.  .Bb', 'bb.  .bb', '.dbbbbd.'];
      spr(B, sim, smx, smy - 2, pal({ b: '#b4622a', B: '#d68a44', s: '#f6e2b0', d: '#7a3a18' }));
      // Çay bardağı: ince belli cam, demli çay, tabak; sarsıntıda yüzey kıpırdar; buhar.
      // İnce belli bardak: ağzı geniş, belde daralır, altı yine genişler; içinde tavşan kanı çay.
      const gx = Math.round(wx0 + iw * 0.58), gy = ty - 10;
      const rows = ['w.....w', 'gTTTTTg', 'gtttttg', '.gtttg.', '..gtg..', '.gtttg.', 'gtttttg', 'gtttttg', '.ggggg.'];
      spr(B, rows, gx, gy - jolt, pal({ w: '#ffffff', g: '#cfe0e6', T: jolt ? '#e8743a' : '#c4501f', t: '#a83a18' }));
      B.set(gx + 1, gy + 2 - jolt, hex('#e8743a'));
      for (let j = 5; j < 8; j++) B.blend(gx + 1, gy + j - jolt, hex('#ffffff'), 0.4);
      // Tabak (kırmızı yaldız çizgili) ve kaşık.
      for (let i = -2; i < 9; i++) B.set(gx + i, ty - 1, i === -2 || i === 8 ? hex('#c9c2b0') : hex('#f4f4f0'));
      B.set(gx - 1, ty - 1, hex('#c0504d')); B.set(gx + 7, ty - 1, hex('#c0504d'));
      line(B, gx + 5, gy - 2 - jolt, gx + 4, gy + 3 - jolt, hex('#c8c8cc'));
      for (let k2 = 0; k2 < 3; k2++) {
        const tt = (frame * 0.3 + k2 * 3) % 8;
        B.blend(gx + 3 + Math.round(Math.sin((frame + k2 * 6) / 4)), gy - 2 - tt, hex('#ffffff'), 0.35 * (1 - tt / 8));
      }

      // Kedi koltukta: gündüz pencereden bakar, gece (müzik yoksa) kıvrılıp uyur.
      const coat = ctx.coat;
      const seatTop = Math.round(H * 0.8);
      const cx = Math.min(W - 15, G.seatX + Math.round((W - G.seatX) / 2) - 6);
      const awake = ctx.playing || now < wake || ctx.phase === 'break' || (!ctx.night && !ctx.focusing);
      const rim = mix(hex('#d8e4ff'), hex('#ffcf8a'), dark);
      let head;
      if (awake) {
        catSit(B, kit, cx, seatTop - 12 + 1, coat, { bob: ctx.bob, tilt: ctx.tilt, tail: ctx.tail, rim });
        head = { x: cx + 3, y: seatTop - 17 };
      } else {
        catSleep(B, kit, cx - 1, seatTop - 5, coat, { breathe: Math.floor(now / 1600) % 2, rim });
        if (frame % 14 === 0) fx.push({ g: 'z', x: cx + 2, y: seatTop - 9, life: 26, c: hex('#cfd3ea'), vx: 0.08 });
        head = { x: cx + 1, y: seatTop - 10 };
      }
      if (ctx.beat && awake && Math.random() < 0.35) fx.push({ g: 'note', x: head.x + 4, y: head.y - 2, life: 20, c: ctx.acc || hex('#ff7a9a'), vx: 0.1 });
      draw.cat = { x: cx - 2, y: seatTop - 15, w: 15, h: 15 };
      // Bölmenin duvarında, bagaj rafının altında LED saat (tıklayınca tarih).
      const crx = G.seatX + Math.max(0, Math.floor((W - G.seatX - 21) / 2)), cry = Math.round(H * 0.17) + 4;
      clock = ledClock(B, kit, Math.min(crx, W - 21), cry, now, now < dateUntil);
      fx = floaters(B, fx, kit, frame);
      draw.head = head;
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(clock, nx, ny)) { dateUntil = ctx.now + 4000; return; }
      if (inRect(draw.cat, nx, ny)) {
        wake = ctx.now + 4000;
        const h = draw.head || { x: W - 15, y: H * 0.5 };
        fx.push({ g: 'heart', x: h.x, y: h.y, life: 24, c: hex('#ff7a9a'), vx: 0 });
        return;
      }
      if (ctx.now > passUntil) passUntil = ctx.now + 1500;
    }
    return { draw, click, title: 'Tren: kediye tıkla, sevilsin · pencereye tıkla: karşıdan tren geçsin · saate tıkla: tarih' };
  }

  // ════════════════════════════════════════════════════════════════════════════════════
  // KAMP ATEŞİ: orman açıklığı. Ateş gerçek "alev simülasyonu" (ısı ızgarası), kıvılcımlar, duman, demlik.
  // Ateşin ışığı yere, çadıra, ağaçlara ve kediye vurur. Gece ateş böcekleri, gerçek ay evresi ve yıldızlar;
  // gündüz kuşlar. Yağmurda ateş küçülür, tüter; karda her yer beyaz. Müzikte alev ritimle yükselir.
  // Tıklayınca ateş dürtülür: kıvılcım patlar, kedi uyanır.
  // ════════════════════════════════════════════════════════════════════════════════════
  const FIRE_PAL = ['#5a1206', '#8e1e08', '#c4320c', '#e8550e', '#f88218', '#ffad2a', '#ffd25a', '#fff0a8', '#fffbe0'].map(hex);
  function kamp(kit) {
    let W = 0, H = 0, B = null, bg = null, key = '';
    const r = rng(77);
    let heat = null, FW = 15, FH = 20, sparks = [], smoke = [], flies = [], fx = [], birds = [], wx = { kind: '' };
    let boost = 0, clock = null, dateUntil = 0, star = null, nextStar = 0;
    // pixelfx kamp ateşi (ui/arena.js içindeki window.MasaFx): varsa eski ısı ızgarası yerine o yanar.
    let flame = null, flameKey = '', lastNow = 0;
    let G = null;

    function geo() {
      const g = { fx: Math.round(W * 0.43), fy: Math.round(H * 0.84), tx: Math.round(W * 0.76), ty: Math.round(H * 0.8), gy: Math.round(H * 0.6), logX: Math.round(W * 0.12), logY: Math.round(H * 0.86) };
      // Eşyalar sığdığı kadar: fener çadırın sağında (radyoya değmezse), çanta çadırın solunda, baltalı kütük ateşle çanta arasında.
      g.lanX = g.tx + 18; g.lan = g.lanX + 4 < W - 28;
      g.packX = g.tx - 13 - 12;
      const l = g.fx + 11, rr = g.packX - 2;
      g.stumpX = Math.round((l + rr) / 2) - 4; g.stump = rr - l >= 10;
      g.woodX = g.logX + 21; g.wood = g.woodX + 14 < g.fx - 10;
      return g;
    }

    // Çam. Küçükse düz üçgen; büyükse dal katları: her katın üstü bir üstteki katın gölgesinde, alt saçağı dişli.
    // lightSide 1: ışık sağdan (ateşe bakan), -1: soldan, 0: önden (kenarlar koyu).
    function pine(Bf, x, base, h, cols, lightSide, snowy) {
      const [lo, md, hi] = cols;
      const snow = hex('#e8eef4'), snowLo = hex('#b8c4d4'), bark = mix(lo, hex('#2a1a12'), 0.55);
      const L = lightSide || 0;
      const trunk = h >= 14 ? Math.max(1, Math.round(h * 0.08)) : 1, crown = h - trunk, top = base - h;
      const shade = (i, half) => {
        if (!L) return Math.abs(i) >= half && half > 0 ? lo : md;
        const s = half ? (i * L) / half : 0;
        return s > 0.4 ? hi : s < -0.25 ? lo : md;
      };
      if (crown <= 10) {
        // Küçük çam: düz üçgen, her üç satırda bir kenar çentiği; ışıklı kenar tek piksel.
        for (let j = 0; j < crown; j++) {
          const half = Math.floor((j + 1) * 0.42) - (j % 3 === 0 && j > 2 ? 1 : 0);
          for (let i = -half; i <= half; i++) {
            let c = shade(i, half);
            if (snowy && j % 3 === 0 && j > 0) c = snow;
            Bf.set(x + i, top + j, c);
          }
        }
      } else {
        // Büyük çam: alttan üste dal katları. Her katın üstü bir üst katın gölgesinde (koyu), alt saçağı ışıkta ve dişli.
        const tiers = Math.max(3, Math.round(crown / 7));
        const tH = crown / (1 + 0.55 * (tiers - 1));
        const maxHalf = crown * 0.36;
        for (let t = tiers - 1; t >= 0; t--) {
          const y0 = top + Math.round(t * tH * 0.55), y1 = Math.min(base - trunk, Math.round(y0 + tH));
          const wHalf = maxHalf * ((t + 1) / tiers) ** 0.85;
          for (let y = y0; y <= y1; y++) {
            const p = (y - y0) / Math.max(1, y1 - y0);
            const half = Math.round(wHalf * (t === 0 ? p : 0.12 + 0.88 * p ** 0.8));
            for (let i = -half; i <= half; i++) {
              let c = shade(i, half);
              if (t > 0 && p < 0.4 && i * L < half * 0.6) c = lo;
              if (snowy && (y === y0 || (y === y1 && i * L >= 0))) c = i * L >= 0 ? snow : snowLo;
              Bf.set(x + i, y, c);
            }
            if (y === y1 && half > 1) {
              // Saçak uçları: dişli, bir piksel sarkar.
              for (let i = -half; i <= half; i += 2) Bf.set(x + i + (t % 2), y + 1, snowy && i * L > 0 ? snow : shade(i, half));
            }
          }
        }
      }
      for (let j = 0; j <= trunk; j++) Bf.set(x, base - trunk + j, bark);
    }

    // Çokgen dolgu: içteki her piksel f(x, y) rengini alır (null: boş geç).
    function fillPoly(Bf, pts, f) {
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
        for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
          let inside = false;
          for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            const [xi, yi] = pts[i], [xj, yj] = pts[j];
            if ((yi > y + 0.5) !== (yj > y + 0.5) && x + 0.5 < ((xj - xi) * (y + 0.5 - yi)) / (yj - yi) + xi) inside = !inside;
          }
          if (inside) { const c = f(x, y); if (c) Bf.set(x, y, c); }
        }
      }
    }

    function build(ctx, dark, warm, snowy) {
      bg = Buf(W, H);
      const { gy, fx: fx0, fy, tx, ty, logX, logY } = G;
      dgrad(bg, 0, W - 1, 0, gy, skyCols(ctx.sky), true, true);
      // Uzak dağlar: soldan ışık alan yamaçlar açık, öbür yüzler gölgede; karda doruklar beyaz.
      const mtn = mix(ctx.sky[1], hex('#3a4a66'), 0.55);
      const mtnLit = mix(mtn, mix(ctx.sky[0], hex('#ffffff'), 0.5), 0.22), mtnSh = mix(mtn, hex('#1a2236'), 0.18);
      const mtnHi = mix(mtn, hex('#ffffff'), snowy ? 0.55 : 0.16);
      const ridge = Array.from({ length: W + 4 }, (_, x) => Math.round(gy - 6 - noise((x - 2) * 0.05, 7) * 12 - noise((x - 2) * 0.17, 8) * 3));
      for (let x = 0; x < W; x++) {
        const top = ridge[x + 2], rise = ridge[x] - ridge[x + 4];
        for (let y = top; y <= gy; y++) {
          const d = y - top;
          let c = rise > 0 && d < 3 + rise * 2 ? mtnLit : rise < 0 && d < 3 - rise * 2 ? mtnSh : mtn;
          if (d < 1) c = rise >= 0 ? mtnHi : mix(mtnHi, mtnSh, 0.5);
          else if (snowy && d < 3 && top < gy - 12) c = rise >= 0 ? hex('#e8eef4') : hex('#b8c4d4');
          bg.sky(x, y, c);
        }
      }
      // İki sıra çam: uzaktaki sisli ve küçük, yakındaki koyu; ışık soldan.
      const far = [mix(mtn, hex('#1e3a2a'), 0.35), mix(mtn, hex('#2e5038'), 0.32), mix(mtnLit, hex('#4a7050'), 0.3)];
      for (let i = 0; i < W / 3; i++) pine(bg, Math.round(i * 3 + hash(i + 41) * 2), gy - 1, 5 + Math.floor(hash(i + 43) * 5), far, 1, snowy);
      const back = [mix(mtn, hex('#14261e'), 0.6), mix(mtn, hex('#1e3a2a'), 0.55), mix(mtn, hex('#3e6a44'), 0.5)];
      for (let i = 0; i < W / 4; i++) {
        const x = Math.round(i * 4 + hash(i + 11) * 3);
        pine(bg, x, gy + 1, 7 + Math.floor(hash(i + 3) * 8), back, 1, snowy);
      }
      // Zemin: yatay çimen bantları (yakına doğru açılır), ağaç dibinde gölge şeridi.
      const seas = season(ctx.month);
      const grass = snowy ? ['#b4c0d0', '#c8d2de', '#dfe6ee', '#f2f5f8'] : seas === 'autumn' ? ['#3a3a1e', '#4a4a24', '#6a5e2c', '#86763a'] : ['#1c3419', '#24401f', '#2f5228', '#3f6a32'];
      const gr = grass.map(hex);
      for (let y = gy + 1; y < H; y++) {
        const k = (y - gy) / (H - gy);
        for (let x = 0; x < W; x++) {
          const n = noise(x * 0.06 + Math.floor(y / 2) * 5.3, 3) * 0.7 + noise(x * 0.23 + y * 2.1, 4) * 0.3;
          let v = 0.6 + n * 1.5 + k * 0.9 + (th(x, y) - 0.5) * 0.22;
          if (y <= gy + 2) v = Math.min(v, 0.6 + (y - gy - 1) * 0.6 + (th(x, y) - 0.5));
          bg.set(x, y, gr[clamp(Math.floor(v), 0, 3)]);
        }
      }
      // Ateşin çevresi toprak; çadırdan ateşe ayak izi patikası.
      const dirt = ['#3e2a1c', '#5a3e28', '#74523a', '#8e6a4a'].map(hex);
      for (let s = 0; s <= 1; s += 1 / 80) {
        const px0 = tx - 2 + (fx0 + 12 - (tx - 2)) * s, py0 = ty + 1 + (fy - 1 - ty - 1) * s + Math.sin(s * Math.PI) * 3;
        for (let q = -1; q <= 1; q++) if (th(Math.round(px0 + q), Math.round(py0)) < 0.75 - Math.abs(q) * 0.25) bg.set(px0 + q, py0, dirt[q === 0 ? 2 : 1]);
      }
      for (let y = fy - 4; y < H; y++) for (let x = fx0 - 16; x <= fx0 + 16; x++) {
        const dd = ((x - fx0) / 15) ** 2 + ((y - fy - 1) / 5) ** 2;
        if (dd < 1 + (hash(x * 3 + y * 17) - 0.5) * 0.25) bg.set(x, y, dirt[clamp(Math.floor((1 - dd) * 2.4 + th(x, y) * 0.8), 0, 2)]);
      }
      // Çimen tutamları (yakında büyük), çiçek ya da düşmüş yaprak, çakıl.
      const near = (x, y) => (Math.abs(x - fx0) < 17 && Math.abs(y - fy) < 6) || (Math.abs(x - tx) < 15 && y > ty - 16 && y <= ty + 1);
      for (let i = 0; i < W * 0.55; i++) {
        const x = Math.floor(r() * W), y = gy + 3 + Math.floor(r() * (H - gy - 3));
        if (near(x, y)) continue;
        const big = y > gy + (H - gy) * 0.55, hi = gr[3], tip = mix(gr[3], hex('#f0f0b0'), snowy ? 0 : 0.25);
        bg.set(x - 1, y - 1, hi); bg.set(x + 1, y - 1, hi); bg.set(x, y, gr[3]);
        if (big) { bg.set(x - 1, y - 2, tip); bg.set(x + 2, y - 2, tip); bg.set(x + 1, y - 1, tip); }
      }
      const petals = seas === 'autumn' ? ['#c8642a', '#e09a3a', '#a8401e'] : seas === 'winter' ? [] : seas === 'spring' ? ['#f4f0ff', '#ffd6e8', '#ffe27a'] : ['#ffe27a', '#f4f0ff', '#c8a0ff'];
      if (!snowy && petals.length) for (let i = 0; i < W * 0.07; i++) {
        const x = Math.floor(r() * W), y = gy + 4 + Math.floor(r() * (H - gy - 5));
        if (near(x, y)) continue;
        const c = hex(petals[i % petals.length]);
        bg.set(x, y, c);
        if (seas !== 'autumn') bg.set(x, y + 1, gr[0]); else if (i % 2) bg.set(x + 1, y, mix(c, hex('#3a2010'), 0.35));
      }
      const st = ['#3a3a40', '#5a5a62', '#86868e', '#b0b0b8'].map(hex);
      for (let i = 0; i < W / 22; i++) {
        const x = Math.floor(r() * W), y = gy + 5 + Math.floor(r() * (H - gy - 6));
        if (near(x, y)) continue;
        spr(bg, ['.hm', 'hmm', 'mdd'], x, y - 2, { h: st[3], m: st[2], d: st[1] });
      }
      // Çadır: arkaya uzanan yan yüz (gölgede, dikiş çizgili), önde ışıklı sol ve gölgeli sağ panel,
      // açık kapı (kıvrık kanat + karanlık iç), yerde gölge, gergi ipleri ve kazıklar.
      const tw = 13, th2 = 15, dep = 8, up = 3;
      const canvasC = [hex('#7a3e16'), hex('#b45e22'), hex('#e08a3a'), hex('#f6b45e')];
      for (let i = -tw - 1; i <= tw + dep + 2; i++) { bg.blend(tx + i, ty + 1, hex('#0a0a06'), 0.45); if (i > -tw + 2 && i < tw + dep) bg.blend(tx + i, ty + 2, hex('#0a0a06'), 0.25); }
      fillPoly(bg, [[tx, ty - th2], [tx + dep, ty - th2 - up], [tx + tw + dep + 0.5, ty - up + 0.5], [tx + tw + 0.5, ty + 0.5]], (x, y) => {
        const along = (x - tx) - (y - (ty - th2)) * (tw / th2) * 0;
        const d = (y - (ty - th2)) - (x - tx) * (-up / dep); // tepe çizgisinden aşağı uzaklık
        if (d < 1) return canvasC[2];
        return (Math.round(along) % 4 === 3) ? mix(canvasC[0], hex('#3a1a08'), 0.3) : d < 4 ? mix(canvasC[1], canvasC[0], 0.35) : canvasC[0];
      });
      bg.set(tx + dep, ty - th2 - up - 1, hex('#5a3a22'));
      for (let j = 0; j <= th2; j++) {
        const half = Math.round((j / th2) * tw), y = ty - th2 + j;
        const dw = (j / th2) * 4.6;
        for (let i = -half; i <= half; i++) {
          const door = Math.abs(i) < dw && j > th2 * 0.28;
          const flap = !door && i < 0 && i >= -dw - 2 && j > th2 * 0.28;
          let c = i < 0 ? canvasC[2] : canvasC[1];
          if (i < 0 && th(i, j) < 0.25 && i < -half * 0.5) c = canvasC[3];
          if (i === -half) c = canvasC[3];
          if (i === half) c = canvasC[0];
          if (i === 0 || i === -1) c = i === 0 ? canvasC[3] : c;
          if (flap) c = i >= -dw - 1 ? canvasC[3] : mix(canvasC[2], canvasC[0], 0.3);
          if (door) c = j > th2 - 2 ? hex('#3a2a4a') : j > th2 - 4 && i > 0 ? hex('#2a3a5a') : hex('#1a120e');
          if (!door && !flap && j % 5 === 4 && Math.abs(i) > 2 && Math.abs(i) < half) c = mix(c, canvasC[0], 0.35);
          if (j === th2 && !door) c = mix(c, hex('#1a0e06'), 0.35);
          bg.set(tx + i, y, c);
        }
      }
      const rope = hex('#b8aa8e'), peg = hex('#6a4a2a');
      for (const [ax, ay, bx2] of [[tx - tw + 3, ty - 5, tx - tw - 5], [tx + tw + dep - 2, ty - up - 3, tx + tw + dep + 5]]) {
        line(bg, ax, ay, bx2, ty, rope); bg.set(bx2, ty, peg); bg.set(bx2, ty - 1, hex('#a07a4a')); bg.set(bx2, ty + 1, hex('#0a0a06'));
      }
      bg.set(tx, ty - th2 - 1, hex('#5a3a22')); bg.set(tx, ty - th2 - 2, hex('#5a3a22'));
      // Kütük oturak: üstü ışıklı, kabukta oyuklar, ucunda yıllık halkaları.
      const logC = [hex('#2e1c10'), hex('#4e301c'), hex('#6e4628'), hex('#8e623a')], ring = hex('#d0a46a'), ringD = hex('#a87a48');
      for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) {
        let c = j === 3 ? logC[3] : j === 2 ? logC[2] : j === 1 ? logC[1] : logC[0];
        if (j > 0 && j < 3 && (i * 7 + j * 3) % 9 === 0) c = logC[0];
        if (j === 3 && i % 5 === 2) c = logC[2];
        bg.set(logX + i, logY - j, c);
      }
      spr(bg, ['bRb', 'RrR', 'RrR', 'bRb'], logX + 15, logY - 3, { b: logC[1], R: ring, r: ringD });
      for (let i = 1; i < 17; i++) bg.blend(logX + i, logY + 1, hex('#0a0a06'), 0.35);
      // Odun yığını (alında halkalar), sırt çantası, baltalı kütük, direkte fener.
      if (G.wood) {
        const wy = fy + 1, lg = { t: logC[3], b: logC[2], B: logC[1], d: logC[0], R: ring, r: ringD };
        for (const [ox, oy] of [[0, 0], [5, 0], [2, -3]]) spr(bg, ['tttttttR.', 'bBbbBbbRr', 'dddddddR.'], G.woodX + ox, wy - 2 + oy, lg);
        for (let i = 0; i < 14; i++) bg.blend(G.woodX + i, wy + 1, hex('#0a0a06'), 0.35);
      }
      spr(bg, ['.ttt..', 'tTTTt.', 'mMMMms', 'mPPPms', 'mPpPms', 'mmmmms', 'd...d.'], G.packX, ty - 6,
        pal({ t: '#2a5a66', T: '#4a8a96', m: '#2f6f7a', M: '#4a92a0', P: '#24525c', p: '#d8c08a', s: '#1c3e46', d: '#1a1a1a' }));
      if (G.stump) {
        const sx = G.stumpX, sy = fy - 1;
        spr(bg, ['.TTTTT.', 'bTRrRTb', 'bBbbBbb', 'bbBbbBb', 'dbbdbbd'], sx, sy - 4, pal({ T: '#c49a64', R: '#a87a48', r: '#8a5a30', b: '#4e301c', B: '#6e4628', d: '#2e1c10' }));
        line(bg, sx + 4, sy - 5, sx + 7, sy - 9, hex('#8a5a30')); bg.set(sx + 8, sy - 10, hex('#5a3a1a'));
        spr(bg, ['ee.', 'EEk'], sx + 2, sy - 6, pal({ e: '#d8dde4', E: '#9aa0a8', k: '#3a3a40' }));
        for (let i = 0; i < 8; i++) bg.blend(sx + i, sy + 1, hex('#0a0a06'), 0.35);
      }
      if (G.lan) {
        const lx = G.lanX;
        for (let j = 0; j < 12; j++) bg.set(lx, ty - j, j % 4 === 0 ? hex('#4a3020') : hex('#6a4a2a'));
        bg.set(lx + 1, ty - 11, hex('#6a4a2a')); bg.set(lx + 2, ty - 11, hex('#6a4a2a')); bg.set(lx + 2, ty - 10, hex('#3a3a40'));
        spr(bg, ['.k.', 'kgk', 'kGk', 'kkk'], lx + 1, ty - 9, pal({ k: '#2a2a30', g: '#e8c070', G: '#c09040' }));
      }
      // Ön planda kenar çamları (karta taşar).
      const frontL = [hex('#0f2218'), hex('#1a3a26'), hex('#2e5a3a')];
      pine(bg, 3, H - 2, Math.round(H * 0.82), frontL, 1, snowy);
      pine(bg, W - 4, H - 1, Math.round(H * 0.7), frontL, -1, snowy);
      // Taş halka (ateşin önünde), çatı direkleri ve demlik.
      // Taş halka: arkadakiler ateşin ardında, öndekiler iri; ateşe bakan yüz sıcak.
      for (let i = 1; i < 8; i++) { const a = Math.PI * (i / 8); bg.set(Math.round(fx0 - Math.cos(a) * 7), Math.round(fy - 1 - Math.sin(a) * 1.5), st[i % 2 ? 1 : 2]); }
      for (let i = 0; i < 11; i++) {
        const a = Math.PI * (i / 10);
        const x = Math.round(fx0 - Math.cos(a) * 8) - 1, y = Math.round(fy + 1 + Math.sin(a) * 2.5);
        const big = i % 3 !== 1;
        spr(bg, big ? ['.hh.', 'hmmw', 'mmdd'] : ['hm', 'md'], x, y - (big ? 2 : 1), { h: st[3], m: st[2], d: st[1], w: hex('#c08a6a') });
      }
      const stick = hex('#4a3020');
      line(bg, fx0 - 7, fy, fx0, fy - 17, stick); line(bg, fx0 + 7, fy, fx0, fy - 17, stick);
      bg.set(fx0, fy - 18, stick); bg.set(fx0 - 1, fy - 18, stick); bg.set(fx0 + 1, fy - 18, stick);
      for (let j = 0; j < 4; j++) bg.set(fx0, fy - 16 + j, hex('#6a6a70'));
      const ket = ['.kkk.', 'kKkkk', 'kkkkk', '.kkk.'];
      spr(bg, ket, fx0 - 2, fy - 12, pal({ k: '#24242a', K: '#6a6a78' }));
      bg.set(fx0 + 3, fy - 11, hex('#24242a'));
      grade(bg, dark, warm);
      // Kütüklerin ışıkla değil kendi renginde kalan yanık uçları sonradan (ateş içinde) çizilir.
    }

    function stepFire(intensity) {
      if (!heat) heat = new Float32Array(FW * FH);
      // Alt sıra: ortası en sıcak; yoğunluk müzik, yağmur ve tıklamayla değişir.
      for (let x = 0; x < FW; x++) {
        const d = Math.abs(x - (FW - 1) / 2) / ((FW - 1) / 2);
        heat[(FH - 1) * FW + x] = d > 0.85 ? 0 : (8.6 - d * 4) * intensity * (0.75 + Math.random() * 0.35);
      }
      for (let y = 0; y < FH - 1; y++) {
        for (let x = 0; x < FW; x++) {
          const src = (y + 1) * FW + clamp(x + Math.floor(Math.random() * 3) - 1, 0, FW - 1);
          const decay = Math.random() * 1.15 + 0.15 + Math.abs(x - (FW - 1) / 2) * 0.06;
          heat[y * FW + x] = Math.max(0, heat[src] - decay);
        }
      }
    }

    function draw(ctx) {
      const { now, frame } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) {
        W = ctx.W; H = ctx.H; B = Buf(W, H); G = geo(); key = '';
        flies = Array.from({ length: 9 }, () => ({ x: r() * W, y: H * (0.45 + r() * 0.45), ph: r() * TAU, sp: 0.5 + r() }));
        heat = null;
        for (let i = 0; i < 12; i++) stepFire(1);
      }
      const dark = darkOf(ctx.c), warm = warmOf(ctx.c);
      const snowy = ctx.kind === 'snow' || (season(ctx.month) === 'winter' && ctx.kind !== 'rain');
      const k = [W, H, Math.floor(ctx.c * 6), ctx.kind, snowy, ctx.month].join('|');
      if (k !== key) { key = k; build(ctx, dark, warm, snowy); }
      B.copy(bg);
      const t = now / 1000;
      const wet = ctx.kind === 'rain' || ctx.kind === 'storm';
      const { fx: fx0, fy } = G;
      if (ctx.beat) boost = 1;
      boost = Math.max(0, boost - 0.12);
      const intensity = (wet ? 0.62 : 1) * (0.92 + boost * 0.35) * (1 + Math.sin(t * 1.7) * 0.04);
      stepFire(intensity);
      if (frame % 2) stepFire(intensity);

      // Yıldızlar ve ay (gece, açık havada).
      if (ctx.night && (ctx.kind === 'clear' || ctx.kind === 'part')) {
        for (let i = 0; i < W * 0.45; i++) {
          const x = Math.floor(hash(i * 5 + 1) * W), y = Math.floor(hash(i * 5 + 2) * G.gy * 0.75);
          if (B.m[y * W + x] && (frame + i * 7) % 60 > 2) B.set(x, y, hash(i) < 0.25 ? hex('#c9d2ff') : hash(i * 9) < 0.15 ? hex('#ffe9c0') : hex('#ffffff'));
        }
        moon(B, Math.round(W * 0.62), Math.round(H * 0.15), 4, ctx.moon, ctx.sky[0]);
      } else if (!ctx.night && (ctx.kind === 'clear' || ctx.kind === 'part')) {
        const a = clamp((ctx.c - 6.75) / 11);
        sun(B, Math.round(W * (0.2 + a * 0.6)), Math.round(G.gy - 6 - Math.sin(a * Math.PI) * G.gy * 0.6), 3, hex('#fff4c8'), hex('#ffd98a'));
      }
      // Gündüz bulut ve kuşlar.
      if (!ctx.night) {
        const cloudC = mix(hex('#f4f6fb'), hex('#a3abbd'), ctx.kind === 'clear' || ctx.kind === 'part' ? 0 : 0.7);
        const cloudHi = mix(cloudC, hex('#ffffff'), 0.6), cloudLo = mix(cloudC, ctx.sky[1], 0.4);
        const n = ctx.kind === 'clear' ? 1 : 3;
        for (let i = 0; i < n; i++) {
          const cw = 18 + Math.floor(hash(i + 5) * 10), ch = 7, cy = 2 + Math.floor(hash(i + 6) * H * 0.2);
          const cx = Math.round(((hash(i + 7) * 300 + t * 0.8) % (W + cw)) - cw);
          for (let q = 0; q < cw; q++) {
            const nx = (q - cw / 2) / (cw / 2);
            const bump = 1 + Math.sin(q * 0.55 + i * 2) * 0.22 + Math.sin(q * 1.3 + i) * 0.1;
            let first = true;
            for (let j = 0; j < ch; j++) {
              const ny = (j - 4.5) / 4.5;
              const inside = j >= 4 ? Math.abs(nx) < 0.95 - (j - 4) * 0.12 : nx * nx + ny * ny * 1.6 < bump * (1 - Math.abs(nx) * 0.25);
              if (!inside || !B.m[(cy + j) * W + cx + q]) continue;
              B.sky(cx + q, cy + j, first ? cloudHi : j >= 5 ? cloudLo : q > cw * 0.7 && j >= 3 ? mix(cloudC, cloudLo, 0.5) : cloudC);
              first = false;
            }
          }
        }
        if (!birds.length || birds.every((b) => b.x > W + 5)) if (r() < 0.004) birds = [0, 1, 2].map((i) => ({ x: -4 - i * 5, y: H * 0.18 + i * 2 + r() * 4 }));
        for (const b of birds) { b.x += 0.5; const up = Math.floor(now / 250 + b.y) % 2; B.set(b.x - 1, b.y - up, hex('#2a2a34')); B.set(b.x, b.y, hex('#2a2a34')); B.set(b.x + 1, b.y - up, hex('#2a2a34')); }
      }

      // Ateşin ışığı: gece güçlü, gündüz hafif; titrer.
      const flick = 0.85 + Math.sin(t * 9) * 0.06 + Math.sin(t * 23) * 0.05 + boost * 0.25;
      const fireLight = hex('#ff9a4a');
      pointLight(B, fx0, fy - 3, 24 + dark * 14, fireLight, (0.25 + dark * 0.95) * flick * (wet ? 0.7 : 1), 1.6, 0, G.gy - 14, W, H);
      // Çadırın içinde fener (gece).
      if (dark > 0.5) {
        pointLight(B, G.tx, G.ty - 3, 9, hex('#ffd27a'), 0.8, 1.2, G.tx - 6, G.ty - 12, G.tx + 7, G.ty + 1);
        B.set(G.tx, G.ty - 3, hex('#fff0b0'));
      }
      if (G.lan && dark > 0.35) {
        pointLight(B, G.lanX + 2, G.ty - 7, 10, hex('#ffcf7a'), 0.7 * dark, 1.3, 0, G.gy, W, H);
        B.set(G.lanX + 2, G.ty - 8, hex('#fff4c0')); B.set(G.lanX + 2, G.ty - 7, hex('#ffd890'));
      }
      // Kütüğe yaslı gitar ve emaye kupa; ateşe bakan kenarları turuncu. Müzik çalarken gitardan nota çıkar.
      const night = mix(hex('#ffffff'), hex('#3a3a5a'), dark * 0.55);
      const tone = (h) => { const c = hex(h); return [c[0] * night[0] / 255, c[1] * night[1] / 255, c[2] * night[2] / 255]; };
      const gx = G.logX + 3, gy = G.logY - 14;
      spr(B, ['...k...', '..kk...', '...n...', '...n...', '...n...', '...n...', '..bnb..', '.bBnBb.', '.bBoBb.', '..bBb..', '.bBBBb.', 'bBBBBBb', 'bBBsBBf', '.bBBBf.', '..bbb..'], gx, gy,
        { k: tone('#2a1a10'), n: tone('#5a3a22'), b: tone('#8a4a1e'), B: tone('#d08a3a'), o: tone('#2a1a10'), s: tone('#3a2414'), f: mix(tone('#d08a3a'), hex('#ff9a4a'), dark * 0.6) });
      spr(B, ['mmmh', 'mMmh', 'mmm.'], G.logX + 11, G.logY - 6, { m: tone('#c84a3a'), M: tone('#f4e8d8'), h: tone('#8a2a20') });
      const head = { x: gx + 3, y: gy };
      // Kütükler (çapraz), alev, közler. pixelfx varsa: kütüklü, dilli alev, kopan alevcikler, közler ve ışık onun.
      const MF = window.MasaFx;
      if (MF) {
        const fk = wet ? 'yas' : 'kuru';
        if (!flame || flameKey !== fk) { flame = MF.make('campfire', { height: wet ? 16 : 24, seed: 3 }); flameKey = fk; }
        const dts = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0;
        lastNow = now;
        flame.update(dts * (1 + boost * 0.6));
        flame.paint(B, fx0, fy + 2, 0.35 + dark * 0.65, true);
      }
      const lc = [hex('#2a1810'), hex('#4a2c1a'), hex('#6a4026')];
      if (!MF) {
        line(B, fx0 - 6, fy, fx0 + 5, fy - 3, lc[1]); line(B, fx0 - 6, fy + 1, fx0 + 5, fy - 2, lc[0]);
        line(B, fx0 + 6, fy, fx0 - 5, fy - 3, lc[2]); line(B, fx0 + 6, fy + 1, fx0 - 5, fy - 2, lc[1]);
        B.set(fx0 - 6, fy, hex('#c49a64')); B.set(fx0 + 6, fy, hex('#c49a64'));
        for (let i = -4; i <= 4; i++) if ((frame + i * 3) % 7 < 4) B.set(fx0 + i, fy, i % 2 ? hex('#ff6a1a') : hex('#ffb347'));
        const ox = fx0 - Math.floor(FW / 2), oy = fy - FH + 1;
        for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
          const v = heat[y * FW + x];
          if (v < 0.8) continue;
          B.set(ox + x, oy + y, FIRE_PAL[clamp(Math.floor(v), 0, 8)]);
        }
      }
      // Kıvılcımlar ve duman.
      const sRate = (wet ? 0.15 : 0.45) + boost * 0.8;
      if (Math.random() < sRate) sparks.push({ x: fx0 + (Math.random() - 0.5) * 6, y: fy - 8, vy: -0.5 - Math.random() * 0.5, ph: Math.random() * TAU, life: 18 + Math.random() * 18 });
      for (const s of sparks) {
        s.y += s.vy; s.x += Math.sin(t * 4 + s.ph) * 0.35; s.life--;
        B.set(s.x, s.y, s.life > 20 ? hex('#ffe27a') : s.life > 10 ? hex('#ff9a2a') : hex('#c8401a'));
      }
      sparks = sparks.filter((s) => s.life > 0 && s.y > 0);
      if (frame % (wet ? 1 : !ctx.night ? 2 : 4) === 0) smoke.push({ x: fx0 + (Math.random() - 0.5) * 3, y: fy - 14, life: 45, ph: Math.random() * TAU });
      const smokeC = mix(hex('#b8b8c0'), hex('#4a4a58'), dark);
      for (const s of smoke) {
        s.y -= 0.28; s.x += 0.12 + Math.sin(t * 1.5 + s.ph) * 0.15; s.life--;
        const a = (s.life / 45) * (wet ? 0.5 : 0.32);
        B.blend(s.x, s.y, smokeC, a); B.blend(s.x + 1, s.y, smokeC, a * 0.6); B.blend(s.x, s.y - 1, smokeC, a * 0.5);
      }
      smoke = smoke.filter((s) => s.life > 0);
      // Demlikten buhar.
      for (let q = 0; q < 2; q++) { const tt = (frame * 0.25 + q * 4) % 8; B.blend(fx0 + 3 + Math.round(Math.sin((frame + q * 5) / 4)), fy - 13 - tt, hex('#ffffff'), 0.4 * (1 - tt / 8)); }

      // Ateş böcekleri (gece, yağışsız).
      if (dark > 0.5 && !wet && ctx.kind !== 'snow') {
        for (const f of flies) {
          f.x += Math.sin(t * f.sp + f.ph) * 0.25; f.y += Math.cos(t * f.sp * 0.7 + f.ph) * 0.15;
          if (f.x < 0) f.x += W; if (f.x > W) f.x -= W;
          const on = Math.sin(t * 2.2 * f.sp + f.ph * 3);
          if (on > 0.3) { B.set(f.x, f.y, hex('#e8ff8a')); if (on > 0.8) { B.blend(f.x + 1, f.y, hex('#b8e05a'), 0.5); B.blend(f.x - 1, f.y, hex('#b8e05a'), 0.5); } }
        }
      }
      // Kayan yıldız (gece, açık havada ~25 sn'de bir).
      if (ctx.night && (ctx.kind === 'clear' || ctx.kind === 'part')) {
        if (!nextStar) nextStar = now + 6000;
        if (!star && now > nextStar) { star = { x: W * (0.2 + r() * 0.5), y: 3 + r() * G.gy * 0.3, life: 9 }; nextStar = now + 18000 + r() * 15000; }
        if (star) {
          for (let i = 0; i < 6; i++) if (B.m[Math.round(star.y - i * 0.5) * W + Math.round(star.x - i)]) B.blend(star.x - i, star.y - i * 0.5, hex('#ffffff'), (1 - i / 6) * (star.life / 9));
          star.x += 2.2; star.y += 1.1;
          if (--star.life <= 0) star = null;
        }
      }
      // Baykuş (gece, sağdaki çamda): ara sıra göz kırpar, başını çevirir.
      if (dark > 0.5) {
        const blink = now % 5000 < 180, turn = Math.floor(now / 3000) % 3 === 1;
        spr(B, ['k..k', 'bbbb', blink ? 'bkkb' : turn ? 'yyb.' : 'ybyb', 'bBBb', '.bb.'], W - 8, Math.round(H * 0.38), pal({ k: '#3a2a20', b: '#6a4a30', B: '#a07a52', y: '#ffd23a' }));
      }
      // Radyo: sağ altta, ekranında saat; müzik çalarken anteninden nota çıkar.
      const rx = W - 27, ry = H - 11;
      const body = mix(hex('#b8402e'), hex('#3a1a18'), dark * 0.6), bodyHi = mix(hex('#e06a4a'), hex('#4a2420'), dark * 0.6);
      line(B, rx + 22, ry - 1, rx + 26, ry - 7, hex('#9a9aa0'));
      for (let i = 4; i < 20; i++) B.set(rx + i, ry - 2, hex('#2a2a30'));
      B.set(rx + 4, ry - 1, hex('#2a2a30')); B.set(rx + 19, ry - 1, hex('#2a2a30'));
      for (let j = 0; j < 11; j++) for (let i = 0; i < 27; i++) B.set(rx + i, ry + j, j === 0 ? bodyHi : body);
      for (let j = 2; j < 9; j++) for (let i = 1; i < 4; i++) if ((i + j) % 2) B.set(rx + i, ry + j, hex('#2a1a18'));
      clock = ledClock(B, kit, rx + 5, ry + 1, now, now < dateUntil);
      if (ctx.playing && ctx.beat) fx.push({ g: 'note', x: rx + 22, y: ry - 10, life: 20, c: ctx.acc || hex('#ff7a9a'), vx: -0.12 });
      precip(wx, ctx.kind, 0, 0, W, H, r);
      drawPrecip(B, wx, 0, 0, W, H, now, 0.2, mix(hex('#dbe4ff'), hex('#8a9ac0'), dark * 0.5), hex('#f4f6ff'));
      if (ctx.beat && Math.random() < 0.35) fx.push({ g: 'note', x: head.x + 4, y: head.y - 2, life: 20, c: ctx.acc || hex('#ff7a9a'), vx: 0.1 });
      fx = floaters(B, fx, kit, frame);
      draw.head = head;
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(clock, nx, ny)) { dateUntil = ctx.now + 4000; return; }
      boost = 1.6;
      for (let i = 0; i < 14; i++) sparks.push({ x: G.fx + (Math.random() - 0.5) * 8, y: G.fy - 6, vy: -0.6 - Math.random() * 0.8, ph: Math.random() * TAU, life: 16 + Math.random() * 22 });
      smoke.push(...Array.from({ length: 6 }, () => ({ x: G.fx + (Math.random() - 0.5) * 6, y: G.fy - 10 - Math.random() * 6, life: 45, ph: Math.random() * TAU })));
    }
    return { draw, click, title: 'Kamp ateşi: ateşi dürt · radyonun saatine tıkla: tarih' };
  }

  // ════════════════════════════════════════════════════════════════════════════════════
  // KOİ BAHÇESİ: kiremit başlıklı bahçe duvarı, taş fener, budanmış açelya, mevsime göre ağaç (ilkbaharda sakura,
  // yazın yeşil + nilüfer çiçeği + yusufçuk, sonbaharda kızıl akçaağaç, kışın karlı çıplak dallar).
  // Havuzda beş koi (kohaku, showa, yamabuki, asagi, tancho) süzülür, yaprak ve yağmur halkaları açılır.
  // Gece fener yanar, ışığı suya vurur; ay suda titrer. Kedi kenardaki taşta balıkları izler. Tıklayınca yem.
  // ════════════════════════════════════════════════════════════════════════════════════
  const KOI = {
    kohaku: (i, s) => (i >= 1 && i <= 3) || (i >= 6 && i <= 7 && s >= 0) ? '#d9361e' : '#f4f0e8',
    showa: (i, s) => (i === 2 || i === 5 || (i === 7 && s < 0)) ? '#1c1c22' : (i === 1 || i === 4 || i === 6) ? '#d9361e' : '#f2ede4',
    yamabuki: (i) => (i === 1 ? '#ffe28a' : '#f2b631'),
    asagi: (i, s) => (s === 0 || i < 2 ? '#7d93a8' : i < 4 ? '#e2683a' : '#9ab0c4'),
    tancho: (i) => (i === 1 ? '#e0281e' : '#f6f4ee'),
  };
  function koi(kit) {
    let W = 0, H = 0, B = null, bg = null, key = '', G = null;
    const r = rng(2024);
    let fishes = [], ripples = [], petals = [], floats = [], food = [], fx = [], wx = { kind: '' }, fly = null, gust = [], leafC = [];
    let clock = null, cal = null, dateUntil = 0, frog = null;

    function geo() {
      const py = Math.round(H * 0.47);
      return { wy0: Math.round(H * 0.09), wy1: Math.round(H * 0.3), gy: Math.round(H * 0.3), py, lx: Math.round(W * 0.82), catX: Math.round(W * 0.27) };
    }

    function build(ctx, dark, warm, seas, lamp) {
      bg = Buf(W, H);
      const { wy0, wy1, py, lx } = G;
      dgrad(bg, 0, W - 1, 0, wy0 + 2, skyCols(ctx.sky), true);
      const snowy = seas === 'winter' || ctx.kind === 'snow';
      // Bahçe duvarı: kiremit başlık, sıva, ahşap direkler, taş temel.
      const tile = [hex('#2e343c'), hex('#454d58'), hex('#5e6874')];
      for (let x = 0; x < W; x++) {
        bg.set(x, wy0, snowy ? hex('#eef2f6') : tile[2]);
        bg.set(x, wy0 + 1, snowy ? hex('#d8dfe8') : x % 3 === 0 ? tile[0] : tile[1]);
        bg.set(x, wy0 + 2, x % 3 === 0 ? tile[0] : tile[1]);
        bg.set(x, wy0 + 3, tile[0]);
      }
      const plaster = [hex('#d8ccb2'), hex('#e8dec8'), hex('#c4b698')];
      for (let y = wy0 + 4; y < wy1; y++) for (let x = 0; x < W; x++) {
        const post = x % 26 < 2;
        bg.set(x, y, post ? (x % 26 === 0 ? hex('#5a3e2c') : hex('#3e2a1e')) : y === wy0 + 4 ? plaster[2] : hash(x * 7 + y * 31) < 0.06 ? plaster[2] : (th(x, y) < 0.2 ? plaster[0] : plaster[1]));
      }
      for (let x = 0; x < W; x++) bg.set(x, wy1 - 1, (x >> 2) % 2 ? hex('#7a7a74') : hex('#8e8e86'));
      // Tırmıklanmış çakıl.
      const gv = [hex('#bdb39c'), hex('#d4cab2'), hex('#a89e86')];
      for (let y = wy1; y < py; y++) for (let x = 0; x < W; x++) {
        const wave = Math.round(Math.sin(x * 0.2) * 0.8);
        bg.set(x, y, (y + wave) % 2 ? gv[1] : hash(x * 3 + y * 7) < 0.2 ? gv[2] : gv[0]);
      }
      if (snowy) for (let y = wy1; y < py; y++) for (let x = 0; x < W; x++) if (hash(x * 13 + y) < 0.75) bg.set(x, y, hex('#eef2f6'));
      // Açelya çalısı (ilkbaharda pembe çiçekli).
      const bx = Math.round(W * 0.64), by = py - 1;
      const bush = [hex('#1e4a2a'), hex('#2f6a38'), hex('#4a8a48')];
      for (let y = -7; y <= 0; y++) for (let x = -8; x <= 8; x++) {
        const dd = (x / 8.5) ** 2 + ((y + 3) / 4.2) ** 2;
        if (dd > 1) continue;
        let c = bush[clamp(Math.floor((-x * 0.06 - y * 0.12 + 0.5) * 2 + th(bx + x, by + y) * 0.9), 0, 2)];
        if (seas === 'spring' && hash(x * 5 + y * 11) < 0.25) c = hash(x + y) < 0.5 ? hex('#ff8ab8') : hex('#ffc0d8');
        if (snowy && y < -4) c = hex('#eef2f6');
        bg.set(bx + x, by + y, c);
      }
      // Taş fener.
      const stoneP = pal({ k: '#5e5c56', s: '#9a9890', S: '#c4c2b8', W: lamp ? '#ffd27a' : '#3a3834', w: lamp ? '#ffb347' : '#2a2824' });
      const lantern = ['....k....', '...kSk...', '.kkSSSkk.', 'kSSSSSSSk', '..kkkkk..', '..sWsWs..', '..swsws..', '..ksssk..', '.kkSSSkk.', '...sss...', '...sSs...', '...sss...', '...sss...', '..ksssk..', '.kSSSSSk.', 'kkkkkkkkk'];
      spr(bg, lantern, lx - 4, py - lantern.length + 1, stoneP);
      if (snowy) { for (let i = 1; i < 8; i++) bg.set(lx - 4 + i, py - 16 + (i > 2 && i < 6 ? 0 : 1), hex('#eef2f6')); }
      // Havuz: kenar taşları, su, dipteki koyulaşma.
      const water = [hex('#3a7a70'), hex('#2b6460'), hex('#1f4e4c'), hex('#163a3a')];
      dgrad(bg, 0, W - 1, py, H - 1, water, false, true);
      // Su yüzeyinde gök ve duvar yansıması (soluk).
      for (let y = py; y < py + 5; y++) for (let x = 0; x < W; x++) bg.blend(x, y, ctx.sky[1], 0.12 * (1 - (y - py) / 5));
      const rim = ['#4a4a4e', '#6a6a70', '#8c8c90', '#aeaeb2', '#c8c8cc'].map(hex);
      let x = -2;
      while (x < W + 2) {
        const rw = 3 + Math.floor(r() * 4), rh = 1 + Math.floor(r() * 2);
        rock(bg, x + rw, py, rw, rh, rim, Infinity, x + 7);
        if (snowy) for (let i = 0; i < rw * 2; i++) bg.set(x + i + 1, py - rh, hex('#eef2f6'));
        x += rw * 2 - 1;
      }
      // Ağaç: gövde ve dallar, mevsime göre taç.
      const tx = Math.round(W * 0.12);
      const bark = [hex('#2a1e1e'), hex('#3e2c2a'), hex('#5a4038')];
      for (let y = 0; y < py; y++) {
        const wdt = y > py - 6 ? 3 : 2;
        const cx = tx + Math.round(Math.sin(y * 0.15) * 1.2);
        for (let i = 0; i < wdt; i++) bg.set(cx + i, y, i === 0 ? bark[2] : bark[i]);
      }
      // Dallar: eğri, çatallanan; kışın üstlerinde kar.
      const tr = rng(17);
      const branch = (x, y, a, len, depth) => {
        let cx = x, cy = y;
        for (let i = 0; i < len; i++) {
          a += (tr() - 0.5) * 0.35;
          cx += Math.cos(a); cy += Math.sin(a);
          bg.set(cx, cy, bark[depth > 1 ? 1 : 0]);
          if (snowy && depth > 0 && i % 2 === 0) bg.set(cx, cy - 1, hex('#eef2f6'));
          if (depth > 0 && i > 2 && tr() < 0.18) branch(cx, cy, a + (tr() < 0.5 ? -0.7 : 0.7), Math.round(len * 0.55), depth - 1);
        }
      };
      const k = snowy ? 1 : 0.6;
      branch(tx, Math.round(H * 0.22), -0.85, Math.round(20 * k), 2);
      branch(tx + 1, Math.round(H * 0.27), -0.55, Math.round(24 * k), 2);
      branch(tx, Math.round(H * 0.16), -2.3, Math.round(10 * k), 1);
      branch(tx + 1, Math.round(H * 0.1), -1.3, Math.round(9 * k), 1);
      if (!snowy) {
        const crown = {
          spring: ['#c96a90', '#f4a6c0', '#ffd0e0', '#fff0f6'], summer: ['#1f4a26', '#2f6a32', '#4f8a42', '#7aae58'],
          autumn: ['#8a1e14', '#c8381e', '#ec6a2a', '#ffa040'], winter: ['#000000', '#000000', '#000000', '#000000'],
        }[seas].map(hex);
        const blobs = [[0.08, 0.06, 9], [0.2, 0.04, 9], [0.3, 0.1, 7], [0.02, 0.16, 6], [0.16, 0.16, 8], [0.36, 0.03, 6], [0.27, 0.2, 5]];
        for (const [fxp, fyp, rad] of blobs) {
          const cx = Math.round(W * fxp), cy = Math.round(H * fyp);
          for (let y = -rad; y <= rad; y++) for (let xx = -rad - 2; xx <= rad + 2; xx++) {
            const dd = (xx / (rad + 2)) ** 2 + (y / rad) ** 2 + (hash(cx * 3 + xx * 17 + y * 29) - 0.5) * 0.35;
            if (dd > 1 || cy + y < 0) continue;
            const l = (-xx * 0.05 - y * 0.09) + (1 - dd) * 0.6;
            bg.set(cx + xx, cy + y, crown[clamp(Math.floor(l * 2.4 + th(cx + xx, cy + y) * 1.1), 0, 3)]);
          }
        }
      }
      grade(bg, dark, warm);
    }

    let bonusKoi = 0; // odak ödülü (state.rewards.koi)
    const makeKoi = (k, i) => ({ k, x: W * (0.15 + (i % 5) * 0.17 + (i >= 5 ? 0.08 : 0)), y: G.py + 4 + (i % 3) * 3, a: r() * TAU, ta: 0, sp: 0.22 + r() * 0.1, ph: r() * TAU, next: 0, len: k === 'tancho' ? 10 : 11 });
    function setup() {
      const kinds = Object.keys(KOI);
      fishes = kinds.map((k, i) => makeKoi(k, i));
      bonusKoi = 0;
      floats = [];
      // Nilüfer yaprakları: sabit yerler.
      floats.pads = [[0.58, 0.72], [0.66, 0.86], [0.22, 0.9], [0.9, 0.62]].map(([fx2, fy2]) => ({ x: Math.round(W * fx2), y: Math.round(G.py + (H - G.py) * (fy2 - 0.5) * 2), ph: r() * TAU }));
    }

    function drawKoi(f, t, lit, water) {
      const L = f.len, ca = Math.cos(f.a), sa = Math.sin(f.a);
      const wid = [1.2, 1.6, 1.8, 1.8, 1.6, 1.3, 1, 0.8, 0.6, 0.5, 0.4];
      const pts = [];
      for (let i = 0; i < L; i++) {
        const wave = Math.sin(t * 5 + f.ph - i * 0.55) * (i / L) * 1.6 * (0.6 + f.sp * 2);
        pts.push([f.x - ca * i * 0.95 - sa * wave, f.y - sa * i * 0.95 * 0.6 + ca * wave * 0.6]);
      }
      const shadow = mix(water, hex('#0a1a1a'), 0.45);
      for (const [px, py] of pts) B.blend(px + 1, py + 2, shadow, 0.6);
      // Yüzgeçler ve kuyruk (yarı saydam).
      const fin = mix(hex(KOI[f.k](5, 0)), water, 0.45);
      for (const sgn of [-1, 1]) {
        const [px, py] = pts[3];
        B.blend(px - sa * 2.4 * sgn, py + ca * 2.4 * sgn * 0.6, fin, 0.7);
        const [qx, qy] = pts[L - 1];
        const sw = Math.sin(t * 5 + f.ph) * 0.8;
        B.blend(qx - ca * 1.2 - sa * (1.4 + sw) * sgn, qy - sa * 0.7 + ca * (1.4 + sw) * sgn * 0.6, fin, 0.8);
      }
      for (let i = L - 1; i >= 0; i--) {
        const [px, py] = pts[i];
        const w = wid[Math.min(i, wid.length - 1)];
        for (let s = -Math.ceil(w); s <= Math.ceil(w); s++) {
          if (Math.abs(s) > w + 0.2) continue;
          const side = s < 0 ? -1 : s > 0 ? 1 : 0;
          let c = hex(KOI[f.k](i, side));
          if (side > 0) c = mix(c, hex('#000000'), 0.18);
          if (side < 0 && i < 6) c = mix(c, hex('#ffffff'), 0.12);
          B.set(px - sa * s, py + ca * s * 0.6, mix(c, mix(c, hex('#102030'), 0.6), 1 - lit));
        }
      }
    }

    function draw(ctx) {
      const { now, frame } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); G = geo(); key = ''; setup(); }
      // Odak ödülü: her 5 odak turunda havuza bir koi daha (en çok 4).
      const wantKoi = Math.min(4, ctx.state?.rewards?.koi || 0);
      while (bonusKoi < wantKoi) { const ks = Object.keys(KOI); fishes.push(makeKoi(ks[bonusKoi % ks.length], fishes.length)); bonusKoi++; }
      const dark = darkOf(ctx.c), warm = warmOf(ctx.c);
      const seas = ctx.kind === 'snow' ? 'winter' : season(ctx.month);
      const lamp = dark > 0.45;
      const k = [W, H, Math.floor(ctx.c * 6), seas, lamp, ctx.kind === 'snow'].join('|');
      if (k !== key) { key = k; build(ctx, dark, warm, seas, lamp); }
      B.copy(bg);
      const t = now / 1000;
      const { py, lx } = G;
      const lit = 1 - dark * 0.7;
      const water = mix(hex('#245a56'), hex('#0e2030'), dark);

      // Ay ve fener ışığı suda titrer.
      if (ctx.night && ctx.kind !== 'rain' && ctx.kind !== 'storm') {
        const mx = Math.round(W * 0.45);
        for (let y = py + 3; y < py + 12; y += 2) { const w2 = 2 - (y - py) / 8; for (let i = -w2; i <= w2; i++) B.blend(mx + i + Math.round(Math.sin(t * 2 + y) * 1.2), y, hex('#f3efd6'), 0.35); }
      }
      if (lamp) {
        pointLight(B, lx, py - 8, 9, hex('#ffc070'), 0.8, 1.2, 0, 0, W, H);
        for (let y = py + 3; y < py + 12; y += 2) { const j = Math.round(Math.sin(t * 3 + y * 0.8)); B.blend(lx + j, y, hex('#ffcf6e'), 0.5 - (y - py) * 0.035); }
      }

      // Yem: tıklanan yere düşer, koiler toplanır.
      for (const f of food) { f.life--; B.set(f.x, f.y, hex('#c8903a')); }
      // Koiler.
      for (const f of fishes) {
        let tx = null, ty = null;
        if (food.length) { const near = food.reduce((a, b) => (Math.hypot(b.x - f.x, b.y - f.y) < Math.hypot(a.x - f.x, a.y - f.y) ? b : a)); tx = near.x; ty = near.y; if (Math.hypot(near.x - f.x, near.y - f.y) < 2) { food.splice(food.indexOf(near), 1); ripples.push({ x: f.x, y: f.y, r: 0.5, life: 14 }); } }
        else {
          if (now > f.next) { f.tx = 6 + r() * (W - 12); f.ty = py + 4 + r() * (H - py - 7); f.next = now + 3000 + r() * 5000; }
          tx = f.tx; ty = f.ty;
        }
        const want = Math.atan2((ty - f.y) / 0.6, tx - f.x);
        let da = ((want - f.a + Math.PI * 3) % TAU) - Math.PI;
        f.a += clamp(da, -0.08, 0.08);
        const sp = (food.length ? 0.45 : f.sp) * (ctx.playing ? 1.25 : 1);
        f.x += Math.cos(f.a) * sp; f.y += Math.sin(f.a) * sp * 0.6;
        f.x = clamp(f.x, 3, W - 4); f.y = clamp(f.y, py + 3, H - 3);
        if (r() < 0.002) ripples.push({ x: f.x, y: f.y, r: 0.5, life: 16 });
        drawKoi(f, t, lit, water);
      }
      food = food.filter((f) => f.life > 0);
      // Nilüfer yaprakları (yazın pembe çiçek).
      const padC = [hex('#2a5a2a'), hex('#3f7e38'), hex('#5ea04a')].map((c) => mix(c, mix(c, hex('#0a1a20'), 0.6), dark));
      for (const p of floats.pads) {
        const bob = Math.round(Math.sin(t * 0.8 + p.ph) * 0.4);
        for (let y = -2; y <= 2; y++) for (let x = -4; x <= 4; x++) {
          if ((x / 4.5) ** 2 + (y / 2.5) ** 2 > 1) continue;
          if (y === 0 && x > 0) continue; // çentik
          B.set(p.x + x, p.y + y + bob, padC[clamp(1 - Math.sign(y) + (x < -2 ? 1 : 0), 0, 2)]);
        }
        if (seas === 'summer' && p === floats.pads[0]) {
          spr(B, ['.p.p.', 'pPpPp', '.pyp.'], p.x - 2, p.y - 3 + bob, pal({ p: '#ff8ab8', P: '#ffd0e4', y: '#ffe060' }));
        }
      }
      // Halkalar (perspektifle basık elips).
      for (const rp of ripples) {
        rp.r += 0.25; rp.life--;
        const n = Math.max(8, Math.round(rp.r * 6));
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU, x = rp.x + Math.cos(a) * rp.r, y = rp.y + Math.sin(a) * rp.r * 0.45;
          if (y > py + 1) B.blend(x, y, hex('#cfeae4'), (rp.life / 16) * 0.5);
        }
      }
      ripples = ripples.filter((rp) => rp.life > 0);
      // İlkbaharda süzülen taç yaprakları (yaz ve sonbaharda düşen yaprak yok).
      if (seas === 'spring' && Math.random() < 0.22) petals.push({ x: r() * W * 0.42, y: r() * H * 0.22, vx: 0.12 + r() * 0.1, ph: r() * TAU, fl: false, life: 400 });
      const petalC = { spring: [hex('#ffc0d6'), hex('#ff9ec0')], summer: [hex('#4f8a42'), hex('#7aae58')], autumn: [hex('#ec6a2a'), hex('#c8381e')], winter: [hex('#ffffff'), hex('#ffffff')] }[seas];
      for (const p of petals) {
        if (!p.fl) {
          p.y += 0.18; p.x += p.vx + Math.sin(t * 2 + p.ph) * 0.2;
          if (p.y > py + 3) { p.fl = true; ripples.push({ x: p.x, y: p.y, r: 0.5, life: 14 }); }
        } else { p.x += 0.03; p.y += Math.sin(t + p.ph) * 0.01; p.life--; }
        B.set(p.x, p.y, petalC[Math.floor(p.ph * 3) % 2]);
        if (!p.fl && Math.floor(t * 4 + p.ph) % 2) B.set(p.x + 1, p.y, petalC[1]);
      }
      petals = petals.filter((p) => p.life > 0 && p.x < W + 2).slice(-80);
      // Yaz: havuzun üstünde gezen yusufçuk.
      if (seas === 'summer' && dark < 0.5) {
        if (!fly) fly = { x: W * 0.5, y: py - 4, tx: W * 0.5, ty: py, wait: 0 };
        if (fly.wait-- <= 0) { fly.tx = W * (0.3 + r() * 0.6); fly.ty = py - 6 + r() * 12; fly.wait = 20 + r() * 40; }
        fly.x += (fly.tx - fly.x) * 0.12; fly.y += (fly.ty - fly.y) * 0.12;
        const fxp = Math.round(fly.x), fyp = Math.round(fly.y);
        for (let i = 0; i < 5; i++) B.set(fxp + i, fyp, hex('#2a8ac8'));
        B.set(fxp + 5, fyp, hex('#1a3a5a'));
        const up = frame % 2;
        B.blend(fxp + 2, fyp - 1 - up, hex('#e0f4ff'), 0.8); B.blend(fxp + 3, fyp - 1 - up, hex('#e0f4ff'), 0.8);
        B.blend(fxp + 2, fyp + 1 + up, hex('#e0f4ff'), 0.6); B.blend(fxp + 3, fyp + 1 + up, hex('#e0f4ff'), 0.6);
      }
      // Yağmur halkaları ve kar.
      precip(wx, ctx.kind, 0, 0, W, H, r);
      if (wx.kind === 'rain') {
        for (let i = 0; i < 2; i++) if (Math.random() < 0.6) ripples.push({ x: r() * W, y: py + 3 + r() * (H - py - 4), r: 0.3, life: 10 });
        drawPrecip(B, wx, 0, 0, W, py + 4, now, 0.15, mix(hex('#dbe4ff'), hex('#8a9ac0'), dark * 0.5), null);
      } else if (wx.kind === 'snow') drawPrecip(B, wx, 0, 0, W, H, now, 0.1, null, hex('#f4f6ff'));

      // Duvarda yuvarlak saat (akrep, yelkovan) ve takvim yaprağı; tıklayınca altında tarih.
      const ccx = Math.round(W * 0.47), ccy = Math.round((G.wy0 + 4 + G.wy1 - 1) / 2), R = 4;
      const dd = new Date(now), hh = (dd.getHours() % 12) + dd.getMinutes() / 60, mm = dd.getMinutes();
      const face = mix(hex('#f4efe0'), hex('#3a4060'), dark * 0.6), rimC2 = mix(hex('#5a3e2c'), hex('#1a1420'), dark * 0.5), hand = hex('#2a2230');
      for (let y = -R - 1; y <= R + 1; y++) for (let x = -R - 1; x <= R + 1; x++) { const d2 = x * x + y * y; if (d2 <= (R + 1) * (R + 1) - 1) B.set(ccx + x, ccy + y, d2 > R * R ? rimC2 : face); }
      for (const [x, y] of [[0, -R + 1], [R - 1, 0], [0, R - 1], [-R + 1, 0]]) B.set(ccx + x, ccy + y, mix(face, hand, 0.5));
      line(B, ccx, ccy, Math.round(ccx + Math.sin((mm / 60) * TAU) * 3.4), Math.round(ccy - Math.cos((mm / 60) * TAU) * 3.4), hand);
      line(B, ccx, ccy, Math.round(ccx + Math.sin((hh / 12) * TAU) * 2.2), Math.round(ccy - Math.cos((hh / 12) * TAU) * 2.2), hex('#8a2a22'));
      clock = { x: ccx - R - 1, y: ccy - R - 1, w: R * 2 + 3, h: R * 2 + 3 };
      cal = calLeaf(B, kit, Math.round(W * 0.56), G.wy0 + 5, ctx);
      if (now < dateUntil) {
        const ds = dateStr(now), tw2 = textW(ds);
        B.rect(ccx - Math.ceil(tw2 / 2) - 1, G.wy1 + 1, tw2 + 2, 7, hex('#2a2230'));
        text(B, kit, ds, ccx - Math.ceil(tw2 / 2), G.wy1 + 2, hex('#8fd3ff'));
      }
      // Shishi-odoshi: bambu boru dolar, devrilip suyu havuza boşaltır, "tok" diye geri kalkar (~7 sn).
      const sx = W - 9, sy = py - 1, cyc = (now % 7000) / 7000;
      const bam = mix(hex('#8ab84a'), hex('#1a2a20'), dark * 0.6), bamLo = mix(hex('#5a8a2a'), hex('#101a14'), dark * 0.6), post2 = mix(hex('#6a4a2a'), hex('#1a1410'), dark * 0.5);
      for (let j = 0; j < 7; j++) { B.set(sx + 2, sy - j, post2); B.set(sx - 3, sy - j, post2); }
      line(B, sx + 6, sy - 12, sx + 2, sy - 11, bamLo); line(B, sx + 6, sy - 13, sx + 2, sy - 12, bam);
      const tip = cyc < 0.86 ? -4 + Math.round(cyc * 1.5) : cyc < 0.93 ? 3 : -4;
      line(B, sx - 6, sy - 6 - tip, sx + 4, sy - 6 + Math.round(tip * 0.3), bam);
      line(B, sx - 6, sy - 5 - tip, sx + 4, sy - 5 + Math.round(tip * 0.3), bamLo);
      if (cyc < 0.86 && frame % 3 === 0) B.blend(sx + 2, sy - 10 + (frame % 2), hex('#cfeae4'), 0.7);
      if (cyc >= 0.86 && cyc < 0.93) { for (let j = 0; j < 3; j++) B.blend(sx - 7, sy - 2 + j, hex('#cfeae4'), 0.8); if (frame % 4 === 0) ripples.push({ x: sx - 7, y: py + 3, r: 0.5, life: 12 }); }
      // Kurbağa nilüferde: ara sıra vırak (gerdanı şişer), arada bir başka yaprağa zıplar.
      if (!frog) frog = { pad: 1, t0: -1e9, from: null, x: 0, y: 0 };
      const fp = floats.pads[frog.pad];
      if (frog.from != null && now - frog.t0 < 800) {
        const k = (now - frog.t0) / 800, a = floats.pads[frog.from];
        frog.x = a.x + (fp.x - a.x) * k; frog.y = a.y + (fp.y - a.y) * k - Math.sin(k * Math.PI) * 8;
      } else {
        if (frog.from != null) ripples.push({ x: fp.x, y: fp.y + 1, r: 0.5, life: 14 });
        frog.x = fp.x; frog.y = fp.y; frog.from = null;
      }
      if (frog.from == null && now - frog.t0 > 25000 && r() < 0.01) { frog.from = frog.pad; frog.pad = (frog.pad + 1 + Math.floor(r() * (floats.pads.length - 1))) % floats.pads.length; frog.t0 = now; }
      const croak = frog.from == null && now % 9000 < 900 && Math.floor(now / 150) % 2;
      const fg = mix(hex('#5aa04a'), hex('#14261a'), dark * 0.6), fgL = mix(hex('#9ad064'), hex('#22381e'), dark * 0.6);
      spr(B, ['.e.e.', 'gGGGg', croak ? 'gwwwg' : 'ggggg', 'g...g'], Math.round(frog.x) - 2, Math.round(frog.y) - 3, { g: fg, G: fgL, e: hex('#1a1a10'), w: hex('#f0ecd8') });
      // Kenardaki taşta taş fener (tōrō): gece ya da fener ayarında içi yanar.
      const cx = G.catX, nk = dark * 0.5;
      const sc = (h) => mix(hex(h), hex('#1a2030'), nk);
      spr(B, ['...r...', '..rrr..', '.RRRRR.', 'RRRRRRR', '.lLLLl.', '.lLLLl.', '.sssss.', '...s...', '..sSs..', '.sSSSs.', 'sssssss'], cx, py - 11,
        { r: sc('#5a5a60'), R: sc('#7a7a82'), l: sc('#6a6a70'), L: lamp || dark > 0.5 ? hex('#ffd27a') : sc('#2a2a30'), s: sc('#8a8a90'), S: sc('#a8a8b0') });
      if (lamp || dark > 0.5) pointLight(B, cx + 3, py - 6, 12, hex('#ffc070'), 0.55, 1.2);
      // Rüzgâr: savrulan yapraklar (tıklayınca).
      const seasK = season(ctx.month);
      leafC = (seasK === 'spring' ? ['#ffc0d8', '#ffe0ec', '#f4a0c0'] : seasK === 'autumn' ? ['#e07a2a', '#c8402a', '#f0b040'] : seasK === 'winter' ? ['#ffffff', '#dfe6ee'] : ['#8ac85a', '#5aa04a', '#b8e07a']).map(hex);
      for (const g of gust) { g.x += g.vx; g.y += Math.sin(now / 180 + g.ph) * 0.35 + 0.04; g.life--; B.set(g.x, g.y, g.c); if (g.life % 4 < 2) B.set(g.x + 1, g.y, mix(g.c, hex('#000000'), 0.25)); }
      gust = gust.filter((g) => g.life > 0 && g.x < W + 2);
      if (ctx.beat) {
        ripples.push({ x: W * (0.3 + Math.random() * 0.6), y: py + 4 + Math.random() * (H - py - 6), r: 0.5, life: 12 });
      }
      fx = floaters(B, fx, kit, frame);
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(cal, nx, ny) && ctx.calendar) { ctx.calendar(); return; }
      if (inRect(clock, nx, ny) || inRect(cal, nx, ny)) { dateUntil = ctx.now + 4000; return; }
      if (ny > G.py + 1) {
        for (let i = 0; i < 5; i++) food.push({ x: clamp(nx + (r() - 0.5) * 6, 2, W - 3), y: clamp(ny + (r() - 0.5) * 3, G.py + 3, H - 3), life: 300 });
        ripples.push({ x: nx, y: ny, r: 0.5, life: 16 });
        window.MasaFx?.burst('ripples', nx, ny + 2);
      } else {
        const cols = leafC.length ? leafC : [hex('#8ac85a')];
        for (let i = 0; i < 16; i++) gust.push({ x: -2 - r() * 30, y: 2 + r() * (G.py + 8), vx: 0.9 + r() * 0.9, ph: r() * 9, life: 260, c: cols[i % cols.length] });
      }
    }
    return { draw, click, title: 'Koi bahçesi: suya tıkla, yem at · karaya tıkla: rüzgâr essin · saate tıkla: tarih · takvime tıkla: dini günler' };
  }

  // ════════════════════════════════════════════════════════════════════════════════════
  // TERARYUM: rafta pirinç çerçeveli cam ev. İçinde katmanlar (çakıl, kömür, toprak, yosun), eğrelti otu,
  // fittonia, sinek mantarları, çiçek; kelebek uçar, uğur böceği yosunda yürür, salyangoz camı tırmanır.
  // Bitkiler son 7 günün odak turlarıyla büyür (5. evrede çiçek açar). Pencereden vuran ışık saate göre;
  // gece mum yanar, teraryumda ateş böceği. Camda buğu damlaları süzülür. Tıklayınca su püskürtülür.
  // ════════════════════════════════════════════════════════════════════════════════════
  function teraryum(kit) {
    let W = 0, H = 0, B = null, bg = null, key = '', G = null;
    const r = rng(555);
    let fx = [], drops = [], mist = [], fly = null, bug = null, snail = null, ff = null, clock = null, cal = null, dateUntil = 0;
    let candleFx = null, candleLast = 0;

    function geo() {
      const sh = Math.round(H * 0.86);
      const tw = Math.min(72, Math.round(W * 0.56) & ~1);
      const tx0 = Math.round(W * 0.5 - tw / 2) + 3, tx1 = tx0 + tw;
      const bh = Math.round(H * 0.44), rh = Math.round(H * 0.2);
      return { sh, tw, tx0, tx1, by0: sh - bh, rh, ax: Math.round((tx0 + tx1) / 2), ay: sh - bh - rh, soil: sh - 9 };
    }
    // Cam evin içinde mi? (gövde dikdörtgen + üçgen çatı)
    const inside = (x, y) => {
      const { tx0, tx1, by0, ay, ax, sh } = G;
      if (x <= tx0 || x >= tx1 || y >= sh - 1) return false;
      if (y > by0) return true;
      if (y <= ay) return false;
      return Math.abs(x - ax) < ((y - ay) / (by0 - ay)) * ((tx1 - tx0) / 2) - 0.5;
    };

    function build(ctx, dark, warm) {
      bg = Buf(W, H);
      const { sh, tx0, tx1, soil } = G;
      // Duvar: sıcak sıva, ince desen; pencereden düşen ışık lekesi (saatin rengiyle).
      const wall = [hex('#3e3446'), hex('#463b50'), hex('#4f4459')];
      for (let y = 0; y < sh; y++) for (let x = 0; x < W; x++) bg.set(x, y, wall[(x % 9 === 0) ? 0 : hash(x * 31 + y * 17) < 0.08 ? 2 : 1]);
      const sunC = ctx.night ? hex('#8aa0e0') : mix(hex('#ffe8b0'), hex('#ffb070'), warm * 2);
      const lightK = ctx.night ? 0.05 : 0.11;
      for (let y = 2; y < sh; y++) for (let x = 0; x < W; x++) {
        const u = x - y * 0.6 - W * 0.02;
        if (u > 0 && u < W * 0.36 && ((u % (W * 0.12)) > 1.5)) bg.blend(x, y, sunC, lightK * (1.2 - y / sh));
      }
      // Raf.
      for (let x = 0; x < W; x++) {
        bg.set(x, sh, hex('#b07e54')); bg.set(x, sh + 1, hex('#8a5e3c')); bg.set(x, sh + 2, hex('#7a5236')); bg.set(x, sh + 3, hex('#4a3020'));
        for (let y = sh + 4; y < H; y++) bg.set(x, y, mix(hex('#2a2230'), hex('#1a141e'), (y - sh - 4) / 4));
      }
      // Katmanlar (camın içinden görünür): çakıl, kömür, toprak.
      for (let x = tx0 + 1; x < tx1; x++) {
        for (let y = soil; y < sh - 1; y++) {
          const d = y - soil;
          let c;
          if (d >= 6) c = ['#6a7480', '#8a96a4', '#4e5862', '#a8b0b8'].map(hex)[Math.floor(hash(x * 7 + y * 13) * 4)];
          else if (d === 5) c = hash(x) < 0.5 ? hex('#1e1e22') : hex('#2e2e34');
          else c = d < 1 ? hex('#3a2a1c') : (th(x, y) < 0.5 ? hex('#4a3020') : hex('#5e3e28'));
          bg.set(x, y, c);
        }
      }
      // Yosun tepeciği.
      const moss = [hex('#2e5a26'), hex('#4f8a3a'), hex('#6faa48'), hex('#9ad064')];
      G.mossTop = [];
      for (let x = tx0 + 1; x < tx1; x++) {
        const top = soil - 1 - Math.round(Math.max(0, Math.sin(((x - tx0) / (tx1 - tx0)) * Math.PI) * 3 + noise(x * 0.3, 4) * 2 - 1));
        G.mossTop[x] = top;
        for (let y = top; y <= soil; y++) bg.set(x, y, moss[clamp(Math.floor((y === top ? 3 : 1.5) + (th(x, y) - 0.5) * 1.6 - (y - top) * 0.4), 0, 3)]);
      }
      // Yosunlu taş ve küçük çakıl yolu.
      const stn = ['#4a4a54', '#6a6a76', '#8e8e9a', '#b4b4c0'].map(hex);
      const sx = Math.round(tx0 + (tx1 - tx0) * 0.7);
      rock(bg, sx, G.mossTop[sx] - 1, 4, 3, stn, G.mossTop[sx] + 1, 3);
      for (let i = 0; i < 5; i++) bg.set(sx - 3 + i, G.mossTop[sx] - 4 + (i === 0 || i === 4 ? 1 : 0), moss[2]);
      for (let i = 0; i < 6; i++) { const px = Math.round(tx0 + (tx1 - tx0) * (0.42 + i * 0.04)); bg.set(px, G.mossTop[px], hex('#d8d0c0')); }
      // Yan süsler: solda saksıda sarmaşık (raftan sarkar), sağda kitaplar ve mum.
      const potX = Math.round(W * 0.08);
      const pot = ['kkkkkkkkk', 'OOOOOOOOk', '.ooooooo.', '.oOoooooo.'.slice(0, 9), '.ooooooo.', '..ooooo..', '..ddddd..'];
      spr(bg, pot, potX, sh - 7, pal({ k: '#8a442d', O: '#e08a5a', o: '#b45f3e', d: '#7a3a22' }));
      // Sarmaşık: saksıdan taşar, rafın kenarından sarkar; kalp yapraklar.
      const vine = [hex('#2f6a32'), hex('#5aa04a'), hex('#9ad064')];
      const leaf = (x, y, fl) => { bg.set(x, y, vine[1]); bg.set(x + fl, y, vine[1]); bg.set(x, y + 1, vine[0]); bg.set(x + fl, y - 1, vine[2]); };
      for (let i = 0; i < 5; i++) leaf(potX + 1 + i * 2, sh - 8 - (i % 2), i % 2 ? 1 : -1);
      for (const [vx, len] of [[potX - 1, 9], [potX + 3, 12], [potX + 8, 7]]) {
        for (let j = 0; j < len; j++) {
          const xx = vx + Math.round(Math.sin(j * 0.5 + vx) * 1.2), yy = sh + j - 2;
          bg.set(xx, yy, vine[0]);
          if (j % 3 === 2) leaf(xx + (j % 2 ? 1 : -1), yy, j % 2 ? 1 : -1);
        }
      }
      const bkX = tx1 + 4;
      if (bkX + 12 < W) {
        const bk = [['#4a6e9e', '#2e4a72'], ['#9e4a4a', '#6e2e2e']];
        bk.forEach(([c, lo], i) => { for (let x = 0; x < 12 - i * 2; x++) for (let y = 0; y < 3; y++) bg.set(bkX + i + x, sh - 1 - i * 3 - y, x === 0 ? hex('#efe6d2') : y === 0 ? hex(lo) : hex(c)); });
        // Mum (cam kavanozda).
        const cX = bkX + 3, cY = sh - 7;
        spr(bg, ['g....g', 'g.kk.g', 'gwwwwg', 'gwWwwg', 'gwWwwg', '.gggg.'], cX, cY - 5, pal({ g: '#9ab8c0', w: '#efe2c8', W: '#fff8e8', k: '#3a2a1e' }));
      }
      grade(bg, dark * 0.8, warm);
    }

    // Odak ödülü bitkileri: yosunun üstünde biriken küçük çiçek, mantar, kaktüs (state.rewards.plants, en çok 8).
    const REWARD_SPOTS = [0.1, 0.33, 0.55, 0.72, 0.93, 0.27, 0.4, 0.66];
    const REWARD_SPR = [
      [['.p.', 'pyp', '.g.'], { p: '#ff8ac0', y: '#ffe060', g: '#4f9a4e' }],
      [['rR', 'ss'], { r: '#c8642a', R: '#f09a4a', s: '#efe2c8' }],
      [['.g', 'gg', 'gG', 'gg'], { g: '#4f9a4e', G: '#9ad064' }],
      [['.b.', 'byb', '.g.'], { b: '#8ab0ff', y: '#ffffff', g: '#4f9a4e' }],
      [['w.w', '.g.'], { w: '#ffffff', g: '#6faa48' }],
    ];
    function rewardPlants(n, shade) {
      const { tx0, tx1, mossTop } = G;
      for (let i = 0; i < Math.min(8, n); i++) {
        const x = Math.round(tx0 + 2 + (tx1 - tx0 - 4) * REWARD_SPOTS[i]);
        const [rows, p] = REWARD_SPR[i % REWARD_SPR.length];
        const pal = {};
        for (const k of Object.keys(p)) pal[k] = shade(p[k]);
        spr(B, rows, x - 1, mossTop[x] - rows.length + 1, pal);
      }
    }

    function plants(t, stage, sway, lit, reward = 0) {
      const { tx0, tx1, mossTop } = G;
      const shade = (c) => mix(hex(c), mix(hex(c), hex('#101a30'), 0.6), 1 - lit);
      const at = (f) => Math.round(tx0 + (tx1 - tx0) * f);
      if (reward) rewardPlants(reward, shade);
      // Eğrelti: yaylanan yapraklar, yaprakçıklar iki yana.
      const fx0 = at(0.2), fy0 = mossTop[fx0];
      const fronds = 3 + Math.min(3, stage);
      const len = 8 + stage * 2.2;
      const fc = [shade('#2f7a36'), shade('#58b04a'), shade('#9ade6a')];
      for (let f = 0; f < fronds; f++) {
        const ang = -Math.PI / 2 + (f - (fronds - 1) / 2) * 0.42 + Math.sin(t * 0.9 + f) * 0.04 * (1 + sway);
        for (let s = 0; s < len; s++) {
          const k = s / len;
          const x = fx0 + Math.cos(ang) * s + Math.sign(Math.cos(ang)) * k * k * 4, y = fy0 + Math.sin(ang) * s + k * k * 5;
          B.set(x, y, fc[0]);
          if (s % 2 === 0 && s > 1) { const l = Math.round((1 - k) * 2) + 1; for (let q = 1; q <= l; q++) { B.set(x - q * 0.7, y - q * 0.3, fc[1]); B.set(x + q * 0.7, y - q * 0.3, q === l ? fc[2] : fc[1]); } }
        }
      }
      // Fittonia: beyaz damarlı yuvarlak yapraklar.
      const fitX = at(0.47);
      const lv = ['.gG', 'gwg', 'Gg.'];
      for (let i = 0; i < 3 + Math.min(3, stage); i++) {
        const lx = fitX + ((i * 5) % 7) - 3, ly = mossTop[fitX] - 2 - Math.floor(i / 2) * 2;
        spr(B, lv, lx, ly + (sway && i % 2 ? -1 : 0), { g: shade('#2f6a3a'), G: shade('#4f9a4e'), w: shade('#ff9ab4') }, i % 2 === 1);
      }
      // Sinek mantarları (2. evreden).
      if (stage >= 2) {
        const mx = at(0.6);
        const cap = { r: shade('#d83a2a'), R: shade('#ff6a4a'), w: shade('#ffffff'), s: shade('#efe2c8') };
        spr(B, ['.rRr.', 'rwrRr', 'rrrwr', '..s..', '..s..'], mx, mossTop[mx] - 5, cap);
        if (stage >= 3) spr(B, ['.rR.', 'rwrr', '.s..', '.s..'], mx + 5, mossTop[mx + 5] - 4, cap);
      }
      // Çiçek: 4. evrede tomurcuk, 5. evrede açık.
      const cx = at(0.86), cy = mossTop[cx];
      const sh2 = 4 + stage * 1.5;
      for (let j = 0; j < sh2; j++) B.set(cx + Math.round(Math.sin(t + j * 0.3) * (j / sh2) * (0.6 + sway)), cy - j, shade('#4f8a3a'));
      const topX = cx + Math.round(Math.sin(t + sh2 * 0.3) * (0.6 + sway)), topY = cy - sh2;
      B.set(cx - 1, cy - 3, shade('#6faa48')); B.set(cx + 1, cy - 5, shade('#6faa48'));
      if (stage >= 5) spr(B, ['.p.', 'pyp', '.p.'], topX - 1, topY - 1, { p: shade('#ff7ab0'), y: shade('#ffe060') });
      else if (stage >= 4) B.set(topX, topY, shade('#ff9ac0'));
    }

    function draw(ctx) {
      const { now, frame } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) {
        W = ctx.W; H = ctx.H; B = Buf(W, H); G = geo(); key = '';
        fly = { x: G.ax, y: G.by0 + 6, tx: G.ax, ty: G.by0, wait: 0, rest: 0 };
        bug = { f: 0.3, dir: 1 };
        snail = { y: G.sh - 12 };
        ff = { x: G.ax, y: G.by0 + 4, ph: 0 };
        drops = Array.from({ length: 10 }, () => ({ x: G.tx0 + 2 + r() * (G.tw - 4), y: G.by0 - 2 + r() * 8, v: 0 }));
      }
      const dark = darkOf(ctx.c), warm = warmOf(ctx.c);
      const k = [W, H, Math.floor(ctx.c * 6), ctx.night].join('|');
      if (k !== key) { key = k; build(ctx, dark, warm); }
      B.copy(bg);
      const t = now / 1000;
      const lit = 1 - dark * 0.6;
      const { tx0, tx1, by0, ay, ax, sh, mossTop } = G;
      plants(t, ctx.stage, ctx.beat ? 1 : 0, lit, ctx.state?.rewards?.plants || 0);

      // Uğur böceği yosunun üstünde yürür.
      bug.f += bug.dir * 0.0025;
      if (bug.f > 0.62 || bug.f < 0.28) bug.dir *= -1;
      const bx = Math.round(tx0 + (tx1 - tx0) * bug.f);
      spr(B, ['.rr', 'rkr'], bx, mossTop[bx] - 2, { r: hex('#e02a1e'), k: hex('#1a1414') }, bug.dir < 0);
      B.set(bug.dir > 0 ? bx + 3 : bx - 1, mossTop[bx] - 1, hex('#1a1414'));
      // Salyangoz sol camda yukarı tırmanır.
      snail.y -= 0.01;
      if (snail.y < by0 + 2) snail.y = sh - 12;
      spr(B, ['.t', 'ss', 'Ss', 'sb', '.b'], tx0 + 1, Math.round(snail.y), pal({ s: '#c98a3a', S: '#ecb868', b: '#ddd0b4', t: '#8a8070' }));

      // Kelebek: içerde süzülür, ara sıra çiçeğe konar.
      if (fly.rest > 0) fly.rest--;
      else {
        if (fly.wait-- <= 0) {
          const flower = ctx.stage >= 5 && r() < 0.35;
          fly.tx = flower ? Math.round(tx0 + (tx1 - tx0) * 0.86) : tx0 + 6 + r() * (tx1 - tx0 - 12);
          fly.ty = flower ? mossTop[Math.round(tx0 + (tx1 - tx0) * 0.86)] - 4 - ctx.stage * 1.5 : ay + (by0 - ay) * 0.6 + r() * (sh - by0 - 16);
          fly.wait = 30 + r() * 50; fly.land = flower;
        }
        fly.x += (fly.tx - fly.x) * 0.06 + Math.sin(t * 5) * 0.3;
        fly.y += (fly.ty - fly.y) * 0.06 + Math.sin(t * 7) * 0.3;
        if (fly.land && Math.hypot(fly.tx - fly.x, fly.ty - fly.y) < 1) { fly.rest = 40; fly.land = false; }
      }
      const flap = fly.rest > 0 ? Math.floor(now / 600) % 3 === 0 : Math.floor(now / (ctx.beat ? 60 : 120)) % 2;
      const wing = pal({ o: '#ff8a1e', O: '#ffc040', k: '#1a1414', w: '#ffffff' });
      spr(B, flap ? ['o.o', 'OkO', 'o.o'] : ['.k.', 'oko', '...'], Math.round(fly.x) - 1, Math.round(fly.y) - 1, wing);

      // Gece: mum alevi ve teraryumda ateş böceği.
      if (dark > 0.4 && tx1 + 16 < W) {
        const cX = tx1 + 8, cY = sh - 14;
        pointLight(B, cX + 1, cY + 1, 16, hex('#ffc070'), 0.9 * dark, 1, 0, 0, W, sh);
        if (window.MasaFx) {
          if (!candleFx) candleFx = window.MasaFx.make('candle', { seed: 2 });
          candleFx.update(candleLast ? Math.min(0.1, (now - candleLast) / 1000) : 0);
          candleLast = now;
          candleFx.paint(B, cX + 1, cY + 5, 0.9, 4);
        } else {
          const fl = Math.floor(now / 150) % 3;
          B.set(cX + 1, cY + 1, hex('#ffd27a')); B.set(cX + 1 + (fl === 1 ? 1 : 0), cY, hex('#fff2b0'));
          if (fl !== 2) B.set(cX + 1, cY - 1, hex('#ffb347'));
        }
        ff.ph += 0.05;
        ff.x = ax + Math.sin(ff.ph * 0.7) * (tx1 - tx0) * 0.3; ff.y = by0 + 8 + Math.sin(ff.ph) * 5;
        if (Math.sin(ff.ph * 3) > 0) { B.set(ff.x, ff.y, hex('#e8ff8a')); B.blend(ff.x + 1, ff.y, hex('#b8e05a'), 0.4); }
      }

      // Cam: içeriye hafif yeşil buğu, kenar yansımaları, süzülen damlalar, pirinç çerçeve.
      const tint = hex('#d8f0e8');
      for (let y = ay; y < sh; y++) for (let x = tx0; x <= tx1; x++) if (inside(x, y)) B.blend(x, y, tint, 0.06);
      for (const d of drops) {
        if (d.v === 0 && Math.random() < 0.002) d.v = 0.08;
        if (d.v) { d.y += d.v; d.v = Math.min(0.3, d.v * 1.03); B.blend(d.x, d.y - 1, tint, 0.2); }
        if (d.y > sh - 12) { d.y = by0 - 2 + r() * 6; d.v = 0; d.x = tx0 + 2 + r() * (G.tw - 4); }
        if (inside(Math.round(d.x), Math.round(d.y))) B.blend(d.x, d.y, hex('#ffffff'), 0.5);
      }
      for (const m of mist) { m.y += m.vy; m.x += m.vx; m.life--; if (inside(Math.round(m.x), Math.round(m.y))) B.blend(m.x, m.y, hex('#ffffff'), 0.5 * (m.life / 30)); }
      mist = mist.filter((m) => m.life > 0);
      const shine = hex('#ffffff');
      for (let i = 0; i < 9; i++) {
        for (const off of [5, 6, Math.round(G.tw * 0.55)]) {
          const x = tx0 + off + i * 0.6, y = sh - 4 - i * 3;
          if (inside(Math.round(x), y) && y > by0 + 2) B.blend(x, y, shine, off === 6 ? 0.12 : 0.22);
        }
      }
      // Pirinç çerçeve.
      const br = [hex('#8a6a2a'), hex('#c9a24a'), hex('#f0d080')].map((c) => mix(c, mix(c, hex('#101a30'), 0.6), dark * 0.8));
      for (let y = by0; y < sh; y++) { B.set(tx0, y, br[2]); B.set(tx1, y, br[0]); }
      for (let x = tx0; x <= tx1; x++) { B.set(x, by0, br[1]); B.set(x, sh - 1, br[0]); B.set(x, sh - 2, br[1]); }
      for (const f of [0.25, 0.5, 0.75]) { const x = Math.round(tx0 + (tx1 - tx0) * f); for (let y = by0; y < sh - 2; y++) if (y < G.soil - 4 || f !== 0.5) B.set(x, y, br[1]); }
      line(B, ax, ay, tx0, by0, br[2]);
      line(B, ax, ay, tx1, by0, br[1]);
      line(B, ax, ay + 1, tx0 + 1, by0, br[1]);
      for (let y = ay; y <= by0; y++) B.set(ax, y, br[1]);
      B.set(ax, ay - 1, br[2]); B.set(ax, ay - 2, br[1]);
      B.blend(ax - 1, ay - 2, br[2], 0.6); B.blend(ax + 1, ay - 2, br[0], 0.6);
      // Duvarda takvim yaprağı (solda) ve çalan şarkının kapağı (sağda), altında LED saat.
      const wallK = dark * 0.6;
      cal = calLeaf(B, kit, 3, 4, ctx);
      posterFrame(B, W - 15, 3, ctx, mix(hex('#5a3e2c'), hex('#1a1420'), wallK));
      if (wallK > 0.05) for (const [x0, y0, w0, h0] of [[cal.x, 3, cal.w, 11], [W - 15, 3, 11, 11]]) for (let j = 0; j < h0; j++) for (let i = 0; i < w0; i++) B.blend(x0 + i, y0 + j, hex('#0a0e20'), wallK * 0.6);
      clock = ledClock(B, kit, W - 23, 17, now, now < dateUntil, 0.85);
      if (ctx.playing && ctx.beat) fx.push({ g: 'note', x: W - 12, y: 1, life: 18, c: ctx.acc || hex('#ff7a9a'), vx: -0.1 });
      fx = floaters(B, fx, kit, frame);
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(cal, nx, ny) && ctx.calendar) { ctx.calendar(); return; }
      if (inRect(clock, nx, ny) || inRect(cal, nx, ny)) { dateUntil = ctx.now + 4000; return; }
      for (let i = 0; i < 18; i++) mist.push({ x: G.ax + (r() - 0.5) * 10, y: G.ay + 4, vx: (r() - 0.5) * 0.9, vy: 0.2 + r() * 0.5, life: 30 });
      for (const d of drops) if (r() < 0.4) d.v = 0.08;
      fly.wait = 0; fly.rest = 0;
    }
    return { draw, click, title: 'Teraryum: tıkla, su püskürt · saate tıkla: tarih · takvime tıkla: dini günler' };
  }

  const SCENES = { akvaryum, tren, kamp, koi, teraryum };
  // games.js gibi eklentiler buradaki çizim araçlarını kullanıp kendi sahnelerini ekler (pixel.js'ten önce yüklenmeli).
  const lib = {
    hex, mix, clamp, pal, th, rng, hash, noise, TAU, Buf, spr, dgrad, skyCols, grade, pointLight, moon, sun, floaters,
    catPaint, catSit, catSleep, line, rock, text, textW, ledClock, inRect, timeStr, dateStr, darkOf, warmOf, season, calLeaf, posterFrame,
  };
  const ids = Object.keys(SCENES);
  // hd: sahne iki kat sık ızgarada çizilir (kart yüksekliği ≈120 piksel yerine ≈60); pixel.js ölçeği buna göre seçer.
  const hd = new Set();
  window.PixelScenes = {
    ids, lib, fx: fxState, hd,
    register: (id, make, o = {}) => { SCENES[id] = make; if (!ids.includes(id)) ids.push(id); if (o.hd) hd.add(id); },
    create: (id, kit) => (SCENES[id] ? { id, ...SCENES[id](kit) } : null),
  };
})();
