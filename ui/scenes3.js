// Pixel kartın üçüncü sahne paketi (yüksek çözünürlük: kart ≈120 piksel yüksekliğinde çizilir, PixelScenes.hd):
// Gece pazarı, Şehir inşası, Bahçe, Dağ tırmanışı, Kütüphane, Gece balkonu, Denizaltı.
// Zindan, Kale ve Ejderha pixelfx karakterlerini kullandığı için tools/arena/quest.js'te (ui/arena.js içine derlenir).
// scenes.js'teki çizim araçlarını (PixelScenes.lib) kullanır; scenes2.js'ten sonra, pixel.js'ten önce yüklenir.
// Ortak akış: durağan arka plan (anahtar değişince) → hareketliler → gece/akşam renk geçişi (grade) → ışık saçanlar
// (yanan pencereler, fenerler, közler: gece karartmasından sonra çizilir ki gerçekten parlasın) → saat, efektler.
(() => {
  const PS = window.PixelScenes;
  if (!PS) return;
  const { hex, mix, clamp, pal, th, rng, hash, noise, TAU, Buf, spr, dgrad, skyCols, grade, pointLight, moon, sun, floaters, catSit, catSleep, line, text, textW, ledClock, calLeaf, inRect, darkOf, warmOf, season } = PS.lib;
  const HEART = hex('#ff7a9a');
  const BLACK = hex('#000000'), WHITE = hex('#ffffff');
  const shade = (c, k) => mix(c, BLACK, k), tint = (c, k) => mix(c, WHITE, k);
  const colorOf = (s) => (typeof s === 'string' && /^#?[0-9a-f]{6}$/i.test(s) ? hex(s[0] === '#' ? s : '#' + s) : null);
  const ownWeather = () => !PS.fx.weather; // pixelfx hava katmanı yağmuru/karı çizmiyorsa sahne kendisi çizer

  // ── Ortak parçalar
  // Gece yıldızları (yalnız gök piksellerine), ara sıra göz kırpar.
  function stars(B, x0, y0, x1, y1, dark, now, seed = 1) {
    if (dark < 0.3) return;
    const n = Math.round(((x1 - x0) * (y1 - y0)) / 55);
    for (let i = 0; i < n; i++) {
      const x = x0 + Math.floor(hash(seed + i * 3) * (x1 - x0)), y = y0 + Math.floor(hash(seed * 7 + i * 7 + 1) * (y1 - y0));
      if (x < 0 || y < 0 || x >= B.w || y >= B.h || !B.m[y * B.w + x]) continue;
      const tw = hash(i * 31 + Math.floor(now / 350)) < 0.05;
      const k = (dark - 0.25) * (0.35 + hash(i * 11) * 0.65) * (tw ? 0.35 : 1);
      B.sky(x, y, mix(B.get(x, y), hash(i * 5) < 0.2 ? hex('#c9d2ff') : WHITE, k));
      if (hash(i * 13) < 0.04 && !tw) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (B.m[(y + dy) * B.w + x + dx]) B.sky(x + dx, y + dy, mix(B.get(x + dx, y + dy), WHITE, k * 0.35));
    }
  }
  // Kabarık, altı düz bulutlar; havaya göre sayısı ve rengi.
  function clouds(B, x0, y0, x1, y1, ctx, now, n, seed = 1, speed = 1) {
    const k = ctx.kind, cover = k === 'cloud' || k === 'rain' || k === 'storm' || k === 'snow' ? 1 : k === 'part' || k === 'fog' ? 0.6 : 0.25;
    const dark = darkOf(ctx.c);
    const col = mix(mix(ctx.sky[1], WHITE, 0.72), ctx.sky[0], dark * 0.55), sh = mix(col, mix(ctx.sky[0], hex('#5a6080'), 0.4), 0.35);
    const span = x1 - x0;
    for (let i = 0; i < Math.round(n * cover); i++) {
      const w = (14 + hash(seed + i) * 30) * (B.h / 100) * 1.4, cy = y0 + hash(seed + i * 5) * (y1 - y0), sp = (0.4 + hash(i * 9) * 0.5) * speed;
      const cx = x0 + ((hash(seed + i * 3) * (span + w * 2) + (now / 1000) * sp) % (span + w * 2)) - w;
      for (let q = 0; q < 5; q++) {
        const px = cx + (q - 2) * w * 0.2, mid = q > 0 && q < 4, py = cy - (q === 2 ? w * 0.16 : mid ? w * 0.09 : 0), r = w * (q === 2 ? 0.22 : mid ? 0.17 : 0.12);
        for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
          if (x * x + y * y > r * r) continue;
          const X = Math.round(px + x), Y = Math.round(py + y);
          if (Y > cy + 1 || X < 0 || Y < 0 || X >= B.w || Y >= B.h || !B.m[Y * B.w + X]) continue;
          const low = (Y - (cy - w * 0.25)) / (w * 0.3);
          B.sky(X, Y, low + th(X, Y) * 0.5 > 1.1 ? sh : col);
        }
      }
    }
  }
  // Küçük insan (5×12, ayaklar y'de): saç, ten, üst, alt; yürürken bacak ve kol sallanır. Yağmurda şemsiye.
  const SKINS = ['#f2c9a2', '#dca57c', '#b57a52', '#7c4c32'].map(hex);
  const HAIRS = ['#2a1c14', '#4a2e1c', '#8a5a2a', '#1a1414', '#c8b090', '#6a6a72'].map(hex);
  const TOPS = ['#c0504d', '#3a6aa8', '#e0c070', '#4a8a5a', '#8a4a8a', '#e8e0d0', '#2a2a34', '#d87a3a', '#5a9ab8'].map(hex);
  const BOTTOMS = ['#2a3448', '#3a3030', '#4a4a58', '#5a4a3a', '#1e2230'].map(hex);
  function newPerson(r) {
    return {
      skin: SKINS[Math.floor(r() * 4)], hair: HAIRS[Math.floor(r() * 6)], top: TOPS[Math.floor(r() * TOPS.length)], bot: BOTTOMS[Math.floor(r() * 5)],
      um: TOPS[Math.floor(r() * TOPS.length)], hat: r() < 0.2, bag: r() < 0.3 ? TOPS[Math.floor(r() * TOPS.length)] : null, tall: r() < 0.5 ? 1 : 0,
    };
  }
  function person(B, x, y, p, step, dir = 1, o = {}) {
    const X = Math.round(x), Y = Math.round(y) - 12 - p.tall, f = (i) => (dir > 0 ? X + i : X + 4 - i);
    const P = (i, j, c) => B.set(f(i), Y + j, c);
    const walk = o.still ? 0 : step % 4;
    // saç / şapka, yüz
    for (let i = 1; i <= 3; i++) P(i, 0, p.hat ? shade(p.top, 0.4) : p.hair);
    if (p.hat) { P(0, 1, shade(p.top, 0.4)); P(4, 1, shade(p.top, 0.4)); }
    P(1, 1, p.hair); P(2, 1, p.skin); P(3, 1, p.skin);
    P(1, 2, p.skin); P(2, 2, p.skin); P(3, 2, shade(p.skin, 0.15));
    // gövde
    const t2 = shade(p.top, 0.25);
    for (let j = 3; j <= 6 + p.tall; j++) for (let i = 1; i <= 3; i++) P(i, j, i === 3 ? t2 : p.top);
    const sw = walk === 1 ? 1 : walk === 3 ? -1 : 0;
    for (let j = 4; j <= 6 + p.tall; j++) { P(0, j + (sw > 0 ? -1 : 0), t2); P(4, j + (sw < 0 ? -1 : 0), shade(p.top, 0.4)); }
    P(0, 7 + p.tall + (sw > 0 ? -1 : 0), p.skin);
    if (p.bag) { P(4, 6 + p.tall, p.bag); P(4, 7 + p.tall, shade(p.bag, 0.3)); }
    // bacaklar
    const ly = 7 + p.tall;
    for (let i = 1; i <= 3; i++) P(i, ly, p.bot);
    const a = walk === 1 ? [0, 3] : walk === 3 ? [1, 4] : [1, 3];
    for (let j = 1; j <= 3; j++) { P(a[0] + (j === 3 && walk === 1 ? 0 : 0), ly + j, j === 3 ? hex('#1a1414') : p.bot); P(a[1] - (j === 3 && walk === 3 ? 0 : 0), ly + j, j === 3 ? hex('#1a1414') : shade(p.bot, 0.25)); }
    // şemsiye
    if (o.umbrella) {
      const cx = f(2), top = Y - 6;
      for (let i = -5; i <= 5; i++) { const h = Math.round(3 - (i * i) / 10); for (let j = 0; j <= h; j++) B.set(cx + i, top + 3 - j, j === h ? tint(p.um, 0.25) : (i + 6) % 4 < 2 ? p.um : shade(p.um, 0.18)); }
      for (let j = 4; j < 7; j++) B.set(cx, top + j, hex('#2a2a2a'));
    }
  }
  // Tek renkli ışık noktası (gece karartmasından sonra): çekirdek + yumuşak hâle.
  function glow(B, x, y, c, k = 1, r = 2) {
    if (k <= 0) return;
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const d = Math.hypot(i, j);
      if (d > r + 0.2) continue;
      if (d < 0.5) B.set(x, y, mix(B.get(x, y), c, k));
      else B.blend(x + i, y + j, c, k * 0.32 * (1 - d / (r + 0.6)) * (th(x + i, y + j) * 0.5 + 0.75));
    }
  }
  // Islak zemin: yukarıdaki görüntünün titrek yansıması.
  function wetReflect(B, y0, y1, k, now) {
    const { w, d } = B;
    for (let y = y0; y < y1; y++) {
      const sy = 2 * y0 - y - 1;
      if (sy < 0) break;
      const fall = k * (1 - (y - y0) / (y1 - y0 + 4));
      for (let x = 0; x < w; x++) {
        const sx = clamp(Math.round(x + Math.sin(y * 0.9 + now / 260) * 1.2), 0, w - 1), si = (sy * w + sx) * 4, i = (y * w + x) * 4;
        const a = fall * (0.55 + th(x, y) * 0.45);
        d[i] += (d[si] - d[i]) * a; d[i + 1] += (d[si + 1] - d[i + 1]) * a; d[i + 2] += (d[si + 2] - d[i + 2]) * a;
      }
    }
  }
  // Sahne kendi yağışını çizecekse (pixelfx katmanı yoksa) basit yağmur/kar.
  function ownPrecip(B, ctx, now, x0 = 0, y0 = 0, x1 = B.w, y1 = B.h) {
    if (!ownWeather()) return;
    const t = now / 1000;
    if (ctx.kind === 'rain' || ctx.kind === 'storm') {
      const n = Math.round(((x1 - x0) * (y1 - y0)) / (ctx.kind === 'storm' ? 40 : 70));
      for (let i = 0; i < n; i++) {
        const x = x0 + ((hash(i * 7) * (x1 - x0) + t * 30) % (x1 - x0)), y = y0 + ((hash(i * 3) * (y1 - y0) + t * (150 + hash(i) * 60)) % (y1 - y0));
        B.blend(x, y, hex('#c8d4f0'), 0.45); B.blend(x - 0.4, y - 1, hex('#c8d4f0'), 0.3); B.blend(x - 0.8, y - 2, hex('#c8d4f0'), 0.15);
      }
    } else if (ctx.kind === 'snow') {
      const n = Math.round(((x1 - x0) * (y1 - y0)) / 60);
      for (let i = 0; i < n; i++) {
        const x = x0 + ((hash(i * 5) * (x1 - x0) + Math.sin(t + i) * 3 + t * 3) % (x1 - x0)), y = y0 + ((hash(i * 9) * (y1 - y0) + t * (8 + hash(i) * 10)) % (y1 - y0));
        B.set(x, y, hex('#f4f6ff'));
      }
    }
  }
  // Hareketliler ayrı katmana çizilir, gece/akşam rengi ona da uygulanır, sonra sahneye basılır (ışıklar üstte kalsın).
  function Layer(w, h) {
    const L = Buf(w, h);
    L.clear = () => { L.d.fill(0); L.m.fill(0); };
    L.over = (B, dark, warm) => {
      grade(L, dark, warm);
      const s = L.d, d = B.d;
      for (let i = 3; i < s.length; i += 4) if (s[i]) { d[i - 3] = s[i - 3]; d[i - 2] = s[i - 2]; d[i - 1] = s[i - 1]; }
    };
    return L;
  }
  // Durağan katmanın ışık saçan bölgesini (dükkân içi) karartılmamış hâlinden geri getirir.
  function relight(B, raw, x0, y0, x1, y1, k, c) {
    for (let y = Math.max(0, y0); y <= Math.min(B.h - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(B.w - 1, x1); x++) {
      const i = (y * B.w + x) * 4;
      B.d[i] += (Math.min(255, raw.d[i] * 1.05 + c[0] * 0.08) - B.d[i]) * k; B.d[i + 1] += (Math.min(255, raw.d[i + 1] + c[1] * 0.04) - B.d[i + 1]) * k; B.d[i + 2] += (raw.d[i + 2] * 0.85 - B.d[i + 2]) * k;
    }
  }
  const wet = (k) => k === 'rain' || k === 'storm';
  const hourIn = (h, a, b) => (a <= b ? h >= a && h < b : h >= a || h < b);

  // ════════════════════════════════════════════════════════════════════════════════════
  // GECE PAZARI: İstanbul ara sokağı. Arkada cumbalı ahşap evler ve uzakta cami silueti; önde Arnavut kaldırımı.
  // Dükkânlar gerçek saatte açılır/kapanır (kapalıyken kepenk), simitçi sabah, kestaneci akşam çıkar. Akşam olunca
  // sokak lambaları ve iki yanda gerilmiş ampul zinciri yanar, yağmurda ıslak taşlarda ışıklar yansır, insanlar
  // şemsiyeyle geçer. Maç günü ampullerin arasına takım renklerinde bayraklar asılır. Kedi dükkân eşiğinde oturur.
  // Tıklayınca biri sokaktan geçer, kedi sevinir.
  // ════════════════════════════════════════════════════════════════════════════════════
  const FACADES = ['#c8704c', '#d8b06a', '#7e9a86', '#b45a5a', '#6a80a8', '#dccba8', '#9a7aa0', '#c89060'].map(hex);
  const SHOPS = [
    { id: 'firin', sign: 'FIRIN', open: [6, 21], goods: ['#d8a050', '#b87a30', '#f0d090'] },
    { id: 'bakkal', sign: 'BAKKAL', open: [7, 24], goods: ['#c0504d', '#e0c070', '#4a8a5a', '#3a6aa8'] },
    { id: 'cay', sign: 'CAY', open: [7, 2], goods: ['#c03a2a', '#f0e0c0', '#c03a2a'] },
    { id: 'cicek', sign: 'CICEK', open: [9, 21], goods: ['#ff7aa0', '#ffd23a', '#e85a5a', '#b07ae0', '#7ac85a'] },
    { id: 'bufe', sign: 'BUFE', open: [8, 3], goods: ['#3a8ad0', '#e8a030', '#c0c0c8'] },
    { id: 'lokanta', sign: 'LOKANTA', open: [11, 23], goods: ['#e8c890', '#c87a3a', '#e8e0d0'] },
  ];
  function pazar(kit) {
    let W = 0, H = 0, B = null, bg = null, raw = null, T = null, key = '', G = null, lights = [], shopLit = [];
    const r = rng(1453);
    let walkers = [], smoke = [], gulls = [], fx = [], clock = null, dateUntil = 0, nextWalker = 0;

    function geo() {
      const u = H / 100, y0 = Math.round(H * 0.76), shopTop = Math.round(H * 0.47);
      const houses = [], rr = rng(77);
      let x = -6, i = 0, G0gap = null;
      while (x < W + 4) {
        if (!G0gap && x > W * 0.42) { G0gap = { x0: x, x1: x + Math.round(30 * u) }; x = G0gap.x1; continue; }
        const w = Math.round((42 + rr() * 18) * u * 1.08), top = Math.round(H * (0.2 + rr() * 0.08));
        houses.push({ x, w, top, c: FACADES[(i * 3 + Math.floor(rr() * 3)) % FACADES.length], cumba: rr() < 0.55, shop: SHOPS[(i + 2) % SHOPS.length], seed: Math.floor(rr() * 9999) });
        x += w + (rr() < 0.3 ? Math.round(3 * u) : 0); i++;
      }
      return { u, y0, shopTop, houses, gap: G0gap, simitX: Math.round(W * 0.08), kesX: Math.round(W * 0.78), lampX: [Math.round(W * 0.3), Math.round(W * 0.66)] };
    }

    function drawHouse(h, ctx, night, hour) {
      const { u, y0, shopTop } = G, x0 = h.x, x1 = h.x + h.w - 1, hr = rng(h.seed);
      const siding = shade(h.c, 0.16), trim = tint(h.c, 0.55), edge = shade(h.c, 0.32);
      for (let y = h.top; y < shopTop; y++) for (let x = x0; x <= x1; x++) bg.set(x, y, x === x0 || x === x1 ? edge : (y - h.top) % 3 === 0 ? siding : h.c);
      // çatı: saçak + kiremit
      const rh = Math.round(6 * u);
      for (let j = 0; j < rh; j++) {
        const inset = Math.round((j * h.w) / (rh * 4.2));
        for (let x = x0 - 2 + inset; x <= x1 + 2 - inset; x++) bg.set(x, h.top - 1 - j, (j % 2 === 0) ? hex('#a04a32') : (x + j) % 4 === 0 ? hex('#7a3424') : hex('#b85a3a'));
      }
      for (let x = x0 - 3; x <= x1 + 3; x++) { bg.set(x, h.top, hex('#3a2418')); bg.set(x, h.top + 1, hex('#5a3a28')); }
      // baca
      if (hr() < 0.5) { const cx = x0 + Math.round(h.w * 0.7); for (let j = 0; j < rh + 4; j++) for (let i = 0; i < 4; i++) bg.set(cx + i, h.top - 2 - j, j === rh + 3 ? hex('#5a4038') : i === 0 ? hex('#8a5a48') : hex('#a86a52')); h.chim = { x: cx + 2, y: h.top - rh - 6 }; }
      // pencereler (iki kat)
      const floors = [h.top + Math.round(5 * u)].filter((y) => y + 9 * u < shopTop - 2);
      const ww = Math.max(4, Math.round(5 * u)), wh = Math.max(6, Math.round(8 * u));
      floors.forEach((fy, fi) => {
        const cumba = h.cumba && fi === 0;
        let cx0 = x0 + 3, cx1 = x1 - 3;
        if (cumba) {
          cx0 = x0 + Math.round(h.w * 0.14); cx1 = x1 - Math.round(h.w * 0.14);
          // çıkma: koyu gölge, çerçeve, payanda
          for (let y = fy - 3; y < fy + wh + 4; y++) for (let x = cx0 - 2; x <= cx1 + 2; x++) bg.set(x, y, y === fy - 3 ? trim : y >= fy + wh + 2 ? shade(h.c, 0.25) : x === cx0 - 2 || x === cx1 + 2 ? edge : tint(h.c, 0.08));
          for (let k = 0; k < 4; k++) { bg.set(cx0 - 1 + k, fy + wh + 4 + k, edge); bg.set(cx1 + 1 - k, fy + wh + 4 + k, edge); }
          for (let x = cx0 - 2; x <= cx1 + 2; x++) bg.set(x, fy + wh + 4, shade(h.c, 0.45));
        }
        const n = Math.max(2, Math.floor((cx1 - cx0 + 3) / (ww + 3)));
        const gap = (cx1 - cx0 + 1 - n * ww) / (n + 1);
        for (let k = 0; k < n; k++) {
          const wx = Math.round(cx0 + gap + k * (ww + gap)), wy = fy;
          const lit = night > 0.25 && hash(h.seed * 13 + fi * 7 + k) < (hour > 1 && hour < 6 ? 0.12 : 0.55);
          for (let j = -1; j <= wh; j++) for (let i = -1; i <= ww; i++) bg.set(wx + i, wy + j, j === -1 || j === wh || i === -1 || i === ww ? trim : hex('#2a3448'));
          for (let j = 0; j < wh; j++) for (let i = 0; i < ww; i++) {
            const glass = mix(ctx.sky[1], hex('#5a7a9a'), 0.4);
            bg.set(wx + i, wy + j, (i + j) % 7 === 1 && j < wh - 2 ? tint(glass, 0.3) : j > wh / 2 ? shade(glass, 0.2) : glass);
          }
          for (let j = 0; j < wh; j++) bg.set(wx + Math.floor(ww / 2), wy + j, trim);
          bg.set(wx - 1, wy + wh + 1, shade(trim, 0.2)); for (let i = -1; i <= ww; i++) bg.set(wx + i, wy + wh + 1, shade(trim, 0.15));
          if (lit) lights.push({ rect: [wx, wy, ww, wh], c: hash(h.seed + k) < 0.3 ? hex('#ffe2a8') : hex('#ffc46a'), curtain: hash(h.seed * 3 + k) < 0.5, mid: wx + Math.floor(ww / 2), seed: h.seed + k * 7 + fi });
        }
      });
      // dükkân
      const s = h.shop, open = hourIn(hour, s.open[0], s.open[1] % 24 || 24);
      const sy0 = shopTop, sy1 = y0 - 1, aw = Math.round(5 * u);
      for (let y = sy0; y <= sy1; y++) for (let x = x0; x <= x1; x++) bg.set(x, y, x === x0 || x === x1 ? edge : hex('#4a3a30'));
      // tabela
      const tw = textW(s.sign), sx = x0 + Math.round((h.w - tw) / 2), fits = tw + 6 <= h.w - 2;
      if (fits) {
        for (let y = sy0 - 1; y < sy0 + 7; y++) for (let x = sx - 3; x < sx + tw + 3; x++) bg.set(x, y, y === sy0 - 1 || y === sy0 + 6 ? hex('#c8a050') : x === sx - 3 || x === sx + tw + 2 ? hex('#1a1a26') : hex('#2a2a3a'));
        text(bg, kit, s.sign, sx, sy0 + 1, hex('#f0e0b0'));
      }
      const iy0 = sy0 + 8 + aw, ix0 = x0 + 3, ix1 = x1 - 3;
      if (open) {
        // tente (çizgili), vitrin: raflar ve mallar, kapı
        const stripe = [hex('#c0392b'), hex('#f0e8d8')];
        if (s.id === 'cicek') stripe[0] = hex('#3a8a5a');
        if (s.id === 'cay') stripe[0] = hex('#2a5a9a');
        for (let j = 0; j < aw; j++) for (let x = x0 - 1 - Math.floor(j / 2); x <= x1 + 1 + Math.floor(j / 2); x++) bg.set(x, sy0 + 7 + j, j === aw - 1 ? shade(stripe[0], 0.3) : stripe[(Math.floor((x - x0) / 4) % 2 + 2) % 2]);
        for (let x = x0 - 1 - Math.floor(aw / 2); x <= x1 + 1 + Math.floor(aw / 2); x++) if (Math.floor((x - x0) / 2) % 2) bg.set(x, sy0 + 7 + aw, stripe[(Math.floor((x - x0) / 4) % 2 + 2) % 2]);
        const warm = hex('#e8c890');
        for (let y = iy0; y <= sy1; y++) for (let x = ix0; x <= ix1; x++) bg.set(x, y, mix(warm, hex('#8a6a4a'), (y - iy0) / (sy1 - iy0 + 1) * 0.6));
        const door = Math.round(h.w * 0.62) + x0;
        for (let y = iy0 + 1; y <= sy1; y++) for (let x = door; x < door + Math.round(6 * u); x++) bg.set(x, y, x === door ? hex('#3a2a20') : hex('#6a4a34'));
        for (let row = 0; row < 3; row++) {
          const ry = iy0 + 3 + row * Math.round(5 * u);
          if (ry > sy1 - 2) break;
          for (let x = ix0 + 1; x < door - 1; x++) bg.set(x, ry + 2, hex('#5a3a24'));
          for (let x = ix0 + 2; x < door - 2; x += 2) { const c = hex(s.goods[Math.floor(hash(x * 7 + row + h.seed) * s.goods.length)]); bg.set(x, ry + 1, c); bg.set(x, ry, shade(c, 0.2)); if (hash(x + row) < 0.4) bg.set(x + 1, ry + 1, tint(c, 0.2)); }
        }
        shopLit.push({ x0: ix0, y0: iy0, x1: ix1, y1: sy1, lx: Math.round((ix0 + ix1) / 2), ly: iy0 + 4, c: hex('#ffc070') });
        if (s.id === 'cicek') for (let k = 0; k < 5; k++) { const fx0 = x0 + 2 + k * 3; for (let j = 0; j < 3; j++) bg.set(fx0, sy1 - j, hex('#3a6a2a')); bg.set(fx0, sy1 - 3, hex(s.goods[k % s.goods.length])); bg.set(fx0 + 1, sy1 - 4, tint(hex(s.goods[k % s.goods.length]), 0.3)); }
        if (s.id === 'cay') { for (let k = 0; k < 2; k++) { const tx = x0 + 3 + k * 8, ty = sy1 - 3; for (let i = 0; i < 6; i++) bg.set(tx + i, ty, hex('#8a5a34')); bg.set(tx + 1, ty + 1, hex('#5a3a24')); bg.set(tx + 4, ty + 1, hex('#5a3a24')); bg.set(tx + 2, ty - 1, hex('#c03a2a')); bg.set(tx + 2, ty - 2, tint(hex('#c03a2a'), 0.4)); } }
      } else {
        // kepenk: yatay oluklu gri, kilit
        for (let y = sy0 + 7; y <= sy1; y++) for (let x = ix0 - 1; x <= ix1 + 1; x++) bg.set(x, y, (y - sy0) % 3 === 0 ? hex('#5a5e66') : (y - sy0) % 3 === 1 ? hex('#8a8e98') : hex('#72767e'));
        bg.set(Math.round((ix0 + ix1) / 2), sy1 - 1, hex('#c8a040'));
        // grafiti çizgisi
        if (hash(h.seed) < 0.4) for (let k = 0; k < 8; k++) bg.set(ix0 + 3 + k, sy0 + 12 + Math.round(Math.sin(k) * 1.5), hex('#4aa0d0'));
      }
      // basamak
      for (let x = x0; x <= x1; x++) { bg.set(x, y0, hex('#8a8478')); bg.set(x, y0 + 1, hex('#6a665e')); }
    }

    function build(ctx) {
      bg = Buf(W, H); lights = []; shopLit = [];
      const { u, y0 } = G, hour = ctx.hour, night = darkOf(ctx.c);
      dgrad(bg, 0, W - 1, 0, Math.round(H * 0.55), skyCols(ctx.sky), true, true);
      // Uzakta cami (kubbe, yarım kubbeler, dört minare) ve sırt.
      const far = mix(ctx.sky[1], hex('#141a2e'), 0.5), far2 = mix(ctx.sky[1], hex('#262c48'), 0.32);
      const ridgeY = (x) => Math.round(H * 0.42 + (noise(x * 0.03, 4) - 0.5) * 6 * u);
      for (let x = 0; x < W; x++) for (let y = ridgeY(x); y < y0; y++) bg.set(x, y, far2);
      const mx = G.gap ? Math.round((G.gap.x0 + G.gap.x1) / 2) : Math.round(W * 0.5), my = Math.round(H * 0.19), R = Math.round(11 * u);
      const dome = (cx, cy, rr) => { for (let y = -rr; y <= 0; y++) for (let x = -rr; x <= rr; x++) if (x * x + y * y <= rr * rr) bg.set(cx + x, cy + y, far); };
      for (let y = my; y < H * 0.6; y++) for (let x = mx - R * 2; x <= mx + R * 2; x++) bg.set(x, y, far);
      dome(mx, my, R); dome(mx - R - 2, my + 3, Math.round(R * 0.6)); dome(mx + R + 2, my + 3, Math.round(R * 0.6));
      for (let y = my - R - 4; y < my - R; y++) bg.set(mx, y, far);
      for (const [dx, hh] of [[-2.6, 1], [2.6, 1], [-1.9, 0.82], [1.9, 0.82]]) {
        const x = Math.round(mx + dx * R), top = Math.round(my - R * 1.9 * hh);
        for (let y = top; y < H * 0.6; y++) { bg.set(x, y, far); bg.set(x + 1, y, far); }
        for (let j = 0; j < 5; j++) bg.set(x + (j < 3 ? 0 : 1), top - j - 1, far);
        for (const f of [0.28, 0.5]) { const y = Math.round(top + (my - top) * f); bg.set(x - 1, y, far); bg.set(x + 2, y, far); if (night > 0.4) lights.push({ pt: [x, y], c: hex('#ffd890'), k: 0.7 }); }
      }
      if (night > 0.4) lights.push({ pt: [mx, my - R - 5], c: hex('#ffe0a0'), k: 0.6 });
      for (let x = 0; x < W; x++) { bg.set(x, y0, hex('#8a8478')); bg.set(x, y0 + 1, hex('#6a665e')); } // evler arası eşik
      if (G.gap) {
        // yokuş: taş merdiven ve iki yanında duvar
        const { x0: gx0, x1: gx1 } = G.gap, top = Math.round(H * 0.56);
        for (let y = top; y < y0 + 2; y++) {
          const k = Math.min(1, (y - top) / (y0 - top)), half = Math.round(((gx1 - gx0) / 2) * (0.35 + k * 0.65)), cx = Math.round((gx0 + gx1) / 2);
          for (let x = cx - half; x <= cx + half; x++) bg.set(x, y, (y - top) % 3 === 0 ? hex('#6a665e') : (y - top) % 3 === 1 ? hex('#b0a898') : hex('#948c80'));
          for (let x = gx0; x < cx - half; x++) bg.set(x, y, (x + y) % 5 === 0 ? hex('#7a6a5a') : hex('#8a7a68'));
          for (let x = cx + half + 1; x <= gx1; x++) bg.set(x, y, (x + y) % 5 === 0 ? hex('#7a6a5a') : hex('#8a7a68'));
        }
        // duvar dibinde saksılar
        for (const px of [gx0 + 2, gx1 - 4]) spr(bg, ['.gRg', 'gRgR', '.tt.', '.tt.'], px, y0 - 4, pal({ g: '#4a8a3a', R: '#e8405a', t: '#b8603a' }));
      }
      for (const h of G.houses) drawHouse(h, ctx, night, hour);
      // Kaldırım ve Arnavut kaldırımı.
      for (let y = y0 + 2; y < y0 + Math.round(5 * u); y++) for (let x = 0; x < W; x++) bg.set(x, y, (x % 9 === 0 || y === y0 + 2) ? hex('#6a665e') : hex('#9a9488'));
      const ry0 = y0 + Math.round(5 * u);
      for (let x = 0; x < W; x++) bg.set(x, ry0, hex('#c8c0b0'));
      const sw = Math.max(4, Math.round(5 * u)), shh = Math.max(3, Math.round(3.5 * u));
      for (let y = ry0 + 1; y < H; y++) {
        const row = Math.floor((y - ry0 - 1) / shh), off = row % 2 ? Math.floor(sw / 2) : 0, jy = (y - ry0 - 1) % shh;
        for (let x = 0; x < W; x++) {
          const jx = (x + off) % sw, stone = hash(Math.floor((x + off) / sw) * 17 + row * 131);
          const base = mix(hex('#6e6a64'), hex('#8a847a'), stone);
          let c = base;
          if (jx === 0 || jy === shh - 1) c = hex('#3e3a36');
          else if (jy === 0 || jx === 1) c = tint(base, 0.14);
          else if (jx === sw - 1) c = shade(base, 0.15);
          bg.set(x, y, c);
        }
      }
      // Sokak lambaları (direk + fener).
      for (const lx of G.lampX) {
        const top = Math.round(H * 0.4);
        for (let y = top; y < y0 + 3; y++) { bg.set(lx, y, hex('#2a2a30')); bg.set(lx + 1, y, hex('#3e3e46')); }
        for (let i = -3; i <= 4; i++) bg.set(lx + i, top, hex('#2a2a30'));
        spr(bg, ['.kkkk.', 'kggggk', 'kggggk', '.kkkk.', '..kk..'], lx - 2, top - 5, pal({ k: '#2a2a30', g: '#a8a090' }));
        if (night > 0.2) lights.push({ lamp: [lx + 1, top - 3], c: hex('#ffd890') });
      }
      // Ampul zinciri: iki ip, sarkarak; maç günü aralarında bayraklar.
      const cols = (ctx.matchDay?.colors || []).map(colorOf).filter(Boolean);
      G.bulbs = [];
      for (const [yA, sag, seed] of [[Math.max(...G.houses.map((h) => h.top)) - 1, 4 * u, 2]]) {
        const span = Math.round(W / 3);
        for (let x = 0; x < W; x++) {
          const f = (x % span) / span, y = Math.round(yA + Math.sin(f * Math.PI) * sag + (seed === 2 ? 2 : 0));
          bg.set(x, y, hex('#2a2420'));
          if (x % Math.max(4, Math.round(7 * u)) === 2) G.bulbs.push({ x, y: y + 1, c: [hex('#ffd27a'), hex('#ff9a5a'), hex('#fff0c0'), hex('#ffb0d0')][Math.floor(hash(x * 3 + seed) * 4)] });
          if (cols.length && seed === 2 && x % 8 === 4) {
            const c = cols[Math.floor(x / 8) % cols.length];
            for (let j = 1; j <= 4; j++) for (let i = -2 + Math.floor(j / 2); i <= 2 - Math.floor(j / 2); i++) bg.set(x + i, y + j, j === 1 ? tint(c, 0.15) : c);
          }
        }
      }
      for (const b of G.bulbs) bg.set(b.x, b.y, hex('#8a8478'));
      bg.night = night;
    }

    function cart(B, kind, x, y, now, open) {
      if (!open) return;

      if (kind === 'simit') {
        // kırmızı simit arabası: tekerlek, gövde, camlı kasa içinde simitler, üstte şemsiye
        const s = pal({ r: '#c0392b', R: '#e05a48', d: '#7a2018', w: '#2a2a2a', g: '#cfe4ee', s: '#b8742a', S: '#e0a050', h: '#5a3418', y: '#f0e0b0' });
        const rows = [
          '...yyyyyyyyyyyyyy...', '..yyrryyrryyrryyyy..', '.yrryyrryyrryyrryyy.', '.........kk.........',
          '.........kk.........', '..gggggggggggggggg..', '..gSsSgSsSgSsSgSsg..', '..gshsgshsgshsgshg..', '..gSsSgSsSgSsSgSsg..',
          '..RRRRRRRRRRRRRRRR..', '..rrrrrrrrrrrrrrrr..', '..rrrrrrrrrrrrrrrr..', '..dddddddddddddddd..', '...ww..........ww...', '..wkkw........wkkw..', '...ww..........ww...',
        ];
        s.k = hex('#3a3a3a');
        spr(B, rows, x - 10, y - 16, s);
        person(B, x + 9, y, { skin: SKINS[1], hair: HAIRS[0], top: hex('#e8e0d0'), bot: hex('#2a3448'), hat: false, tall: 1 }, 0, -1, { still: true });
      } else {
        // kestane / mısır arabası: ızgara, közler, duman
        const winter = G.winter;
        const rows = [
          'kkkkkkkkkkkkkkkkkk', 'kccccccccccccccccck'.slice(0, 18), 'kmmmmmmmmmmmmmmmmk', 'kaaaaaaaaaaaaaaaak', 'kbbbbbbbbbbbbbbbbk', '.kbbbbbbbbbbbbbbk.', '..k............k..', '..k............k..', '.www..........www.', 'wkkw..........wkkw'.slice(0, 18),
        ];
        const p = pal({ k: '#2a2420', a: '#5a5a62', b: '#7a7a84', w: '#2a2a2a', c: '#3a3030', m: '#3a3030' });
        spr(B, rows, x - 9, y - 10, p);
        const pts = [];
        for (let i = 1; i < 17; i++) {
          const ember = hash(i * 7 + Math.floor(now / 180)) < 0.5;
          pts.push([x - 9 + i, y - 9, ember ? hex('#ff9a3a') : hex('#e04a1a')]);
          if (i % 2 === 0) B.set(x - 9 + i, y - 10, winter ? hex('#5a2e18') : hex('#f0c030'));
          if (i % 2 === 0 && !winter) B.set(x - 9 + i, y - 11, hex('#7aa040'));
        }
        if (Math.random() < 0.45) smoke.push({ x: x - 6 + Math.random() * 12, y: y - 12, life: 26 + Math.random() * 10, vx: 0.05 + Math.random() * 0.1 });
        person(B, x - 13, y, { skin: SKINS[2], hair: HAIRS[1], top: hex('#5a4a8a'), bot: hex('#2a2a34'), hat: true, tall: 0 }, 0, 1, { still: true });
        G.coal = { x, y: y - 9, pts };
      }
    }

    function draw(ctx) {
      const { now, frame } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); T = Layer(W, H); G = geo(); key = ''; walkers = []; }
      const hour = ctx.hour, dark = darkOf(ctx.c), warm = warmOf(ctx.c);
      G.winter = season(ctx.month) === 'winter' || season(ctx.month) === 'autumn';
      const openSig = SHOPS.map((s) => (hourIn(hour, s.open[0], s.open[1] % 24 || 24) ? 1 : 0)).join('');
      const k = [W, H, Math.floor(ctx.c * 4), ctx.kind, openSig, (ctx.matchDay?.colors || []).join(), Math.floor(hour)].join('|');
      if (k !== key) { key = k; build(ctx); raw = Buf(W, H); raw.copy(bg); grade(bg, dark * 0.82, warm); }
      B.copy(bg);
      const t = now / 1000, { u, y0 } = G;
      if (ctx.night) moon(B, Math.round(W * 0.86), Math.round(H * 0.1), Math.round(3 * u), ctx.moon, ctx.sky[0]);
      else if (ctx.kind === 'clear' || ctx.kind === 'part') sun(B, Math.round(W * 0.12), Math.round(H * 0.1), Math.round(3.5 * u), hex('#fff4c8'), hex('#ffd98a'));
      stars(B, 0, 0, W, Math.round(H * 0.45), dark, now, 3);
      clouds(B, 0, Math.round(H * 0.04), W, Math.round(H * 0.3), ctx, now, 6, 11);

      // Işık saçanlar (durağan katmanda): yanan pencereler, dükkân içleri, minare kandilleri.
      for (const L of lights) {
        if (!L.rect) continue;
        const [x0, yy, w, h] = L.rect;
        if (hash(L.seed + Math.floor(now / 90000)) < 0.08) continue;
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
          let c = mix(L.c, hex('#ff9a4a'), (j / h) * 0.4);
          if (L.curtain && (i === 0 || i === w - 1)) c = shade(c, 0.35);
          if (x0 + i === L.mid) c = shade(c, 0.6);
          B.set(x0 + i, yy + j, c);
        }
        pointLight(B, x0 + w / 2, yy + h + 3, 7, L.c, 0.6 * dark);
      }
      if (dark > 0.15) for (const sl of shopLit) { relight(B, raw, sl.x0, sl.y0, sl.x1, sl.y1, Math.min(1, dark * 1.1), sl.c); pointLight(B, sl.lx, sl.y1 + 6, 18, sl.c, 0.75 * dark, 0.9); }
      for (const L of lights) if (L.pt) glow(B, L.pt[0], L.pt[1], L.c, L.k * dark, 1);

      // Hareketliler katmana: martılar, duman, arabalar, kedi, yürüyenler.
      T.clear();
      if (!ctx.night && !wet(ctx.kind)) {
        if (gulls.length < 3 && r() < 0.01) gulls.push({ x: -6, y: H * (0.08 + r() * 0.16), sp: 0.4 + r() * 0.3, ph: r() * 9 });
        for (const g of gulls) {
          g.x += g.sp; const fl = Math.floor(now / 160 + g.ph) % 2;
          spr(T, fl ? ['w...w', '.w.w.', '..k..'] : ['.....', 'ww.ww', '..k..'], Math.round(g.x), Math.round(g.y + Math.sin(t + g.ph) * 2), pal({ w: '#f4f4f0', k: '#e8a030' }));
        }
        gulls = gulls.filter((g) => g.x < W + 8);
      } else gulls = [];
      if (G.winter || dark > 0.5) for (const h of G.houses) if (h.chim && hash(h.seed) < 0.6 && frame % 3 === 0) smoke.push({ x: h.chim.x, y: h.chim.y, life: 30, vx: 0.12 });
      for (const s of smoke) { s.life--; s.y -= 0.35; s.x += s.vx + Math.sin(t * 2 + s.y) * 0.08; }
      smoke = smoke.filter((s) => s.life > 0 && s.y > 0);
      for (const s of smoke) { T.set(s.x, s.y, mix(hex('#8a8680'), hex('#d8d4d0'), s.life / 36)); }
      G.coal = null;
      cart(T, 'simit', G.simitX + 10, H - Math.round(4 * u), now, hourIn(hour, 6, 19));
      cart(T, 'kestane', G.kesX, H - Math.round(4 * u), now, hourIn(hour, 15, 2));
      const ch = G.houses[1] || G.houses[0];
      const catX = ch.x + Math.round(ch.w * 0.22), catY = y0 - 10;
      const asleep = dark > 0.7 && !ctx.playing;
      if (asleep) catSleep(T, kit, catX, catY + 4, ctx.coat, { breathe: Math.floor(now / 1600) % 2, rim: hex('#ffcf8a') });
      else catSit(T, kit, catX, catY - 2, ctx.coat, { bob: ctx.bob, tilt: ctx.tilt, tail: ctx.tail, rim: hex('#ffcf8a') });
      const busy = hourIn(hour, 8, 22) ? 1 : hourIn(hour, 22, 1) ? 0.5 : 0.15;
      if (now > nextWalker && walkers.length < 3 + busy * 6) {
        const dir = r() < 0.5 ? 1 : -1;
        walkers.push({ x: dir > 0 ? -6 : W + 2, y: y0 + Math.round(10 * u) + Math.floor(r() * (H - y0 - 11 * u)), dir, sp: 0.35 + r() * 0.3, p: newPerson(r), dist: 0 });
        nextWalker = now + (1500 + r() * 4000) / busy;
      }
      walkers.sort((a, b) => a.y - b.y);
      for (const w of walkers) { w.x += w.sp * w.dir; w.dist += w.sp; person(T, w.x, w.y, w.p, Math.floor(w.dist / 2.2), w.dir, { umbrella: wet(ctx.kind) }); }
      walkers = walkers.filter((w) => w.x > -10 && w.x < W + 10);
      T.over(B, dark, warm);

      // Fenerler, ampuller, közler; ıslak taşlarda yansıma.
      for (const L of lights) if (L.lamp) {
        const [lx, ly] = L.lamp;
        pointLight(B, lx, ly + 20, 26, L.c, 0.9 * dark, 0.7);
        for (let j = -1; j <= 0; j++) for (let i = -1; i <= 2; i++) B.set(lx + i - 1, ly + j, mix(hex('#fff0c0'), L.c, (j + 1) * 0.5));
        glow(B, lx, ly, L.c, 0.8 * dark, 3);
      }
      if (dark > 0.2) for (const b of G.bulbs) glow(B, b.x, b.y, b.c, (hash(b.x + Math.floor(now / 500)) < 0.93 ? 1 : 0.35) * Math.min(1, dark * 1.5), 2);
      if (G.coal) {
        for (const [x, y, c] of G.coal.pts) B.set(x, y, c);
        pointLight(B, G.coal.x, G.coal.y, 16, hex('#ff8a3a'), 0.5 + 0.5 * dark);
      }
      if (wet(ctx.kind)) wetReflect(B, y0 + Math.round(5 * u) + 1, H, 0.32, now);
      ownPrecip(B, ctx, now);
      clock = ledClock(B, kit, W - 24, Math.round(H * 0.4), now, now < dateUntil);
      if (ctx.beat && Math.random() < 0.3) fx.push({ g: 'note', x: catX + 6, y: catY - 8, life: 20, c: ctx.acc || HEART, vx: 0.1 });
      fx = floaters(B, fx, kit, frame);
      draw.cat = { x: catX, y: catY };
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(clock, nx, ny)) { dateUntil = ctx.now + 4000; return; }
      nextWalker = 0;
      const c = draw.cat || { x: W / 2, y: H / 2 };
      fx.push({ g: 'heart', x: c.x + 3, y: c.y - 6, life: 24, c: HEART, vx: 0 });
    }
    return { draw, click, title: 'Gece pazarı: dükkânlar gerçek saatte açılır · tıkla: sokak canlansın · saate tıkla: tarih' };
  }

  PS.register('pazar', pazar);
  // ════════════════════════════════════════════════════════════════════════════════════
  // ŞEHİR İNŞASI: her tamamlanan odak turu (bütün zamanlar) şehre bir bina ekler. İlk binalar ön sırada ortadan
  // dışarı dizilir, sıra dolunca arkadaki sıraya geçilir; üç sıra dolunca binalar kat çıkar. Sıradaki bina şantiyede:
  // vinç, iskele; odak turu sürerken tur ilerledikçe yükselir. Yeni bina bitince kutlama. Gece pencereler, sokak
  // lambaları, farlı arabalar. Tıklayınca şehrin üstünde havai fişek.
  // ════════════════════════════════════════════════════════════════════════════════════
  const BTYPES = ['ev', 'apt', 'apt', 'ev', 'kule', 'park', 'apt', 'kafe', 'ev', 'fabrika', 'apt', 'cami', 'apt', 'saat', 'ev', 'park'];
  const BCOLS = ['#e8d8b8', '#c8a080', '#a8b8c8', '#d89878', '#b8c8a0', '#e0c0a0', '#9aa0b8', '#d8c8e0', '#c0b090'].map(hex);
  function insa(kit) {
    let W = 0, H = 0, B = null, bg = null, T = null, key = '', G = null, lights = [], lamps = [];
    const r = rng(1923);
    let cars = [], smoke = [], birds = [], fx = [], clock = null, dateUntil = 0, seen = -1, party = 0, banner = null, chimneys = [];

    function geo() {
      const u = H / 100, y0 = Math.round(H * 0.8), slot = Math.max(12, Math.round(17 * u));
      const per = Math.max(4, Math.floor((W - 4) / slot));
      return { u, y0, slot, per, rows: 3 };
    }
    // k. binanın yeri: ön sıra ortadan dışarı, sonra arka sıralar.
    function place(k) {
      const { per, slot, y0, u } = G;
      const row = Math.floor(k / per), i = k % per;
      const order = i === 0 ? 0 : i % 2 ? Math.ceil(i / 2) : -i / 2;
      const mid = Math.floor(per / 2), s = clamp(mid + order, 0, per - 1);
      const x0 = Math.round((W - per * slot) / 2 + s * slot + (row % 2 ? slot / 2 : 0));
      return { row, x: x0, base: y0 - Math.round(row * 7 * u), w: slot - 2 };
    }
    function building(T2, k, x, base, w, extra, haze, ctx, emit) {
      const type = BTYPES[Math.floor(hash(k * 7 + 3) * BTYPES.length)], u = G.u;
      const c = mix(BCOLS[Math.floor(hash(k * 11) * BCOLS.length)], ctx.sky[1], haze), dk = shade(c, 0.25), lt = tint(c, 0.25);
      const win = mix(hex('#3a4a66'), ctx.sky[1], haze * 0.6), roof = mix(hex('#8a3a2a'), ctx.sky[1], haze);
      const fh = Math.max(5, Math.round(6 * u));
      const box = (x0, x1, top, col = c) => { for (let y = top; y < base; y++) for (let xx = x0; xx <= x1; xx++) T2.set(xx, y, xx === x1 ? shade(col, 0.22) : xx === x0 ? tint(col, 0.12) : col); };
      const windows = (x0, x1, top, bottom, every = 4) => {
        for (let y = top + 2; y < bottom - 2; y += fh) for (let xx = x0 + 2; xx < x1 - 1; xx += every) {
          T2.set(xx, y, win); T2.set(xx + 1, y, win); T2.set(xx, y + 1, win); T2.set(xx + 1, y + 1, shade(win, 0.2));
          if (hash(k * 97 + xx * 13 + y * 7) < 0.68) emit.push([xx, y, hash(xx + y * 3 + k) < 0.3 ? hex('#ffe8b0') : hex('#ffc870')]);
        }
      };
      if (type === 'park') {
        for (let xx = x; xx < x + w; xx++) T2.set(xx, base - 1, mix(hex('#4a8a3a'), ctx.sky[1], haze));
        for (let t = 0; t < 3; t++) {
          const tx = x + 3 + t * Math.floor(w / 3), th0 = Math.round((6 + hash(k + t) * 4) * u * 0.8);
          for (let y = 0; y < 3; y++) T2.set(tx, base - 2 - y, mix(hex('#5a3a22'), ctx.sky[1], haze));
          for (let y = -th0; y <= 0; y++) for (let xx = -3; xx <= 3; xx++) if (xx * xx + (y + th0 / 2) ** 2 * 0.5 < 10) T2.set(tx + xx, base - 4 + y, mix(xx + y < -2 ? hex('#6ab04a') : hex('#3a7a3a'), ctx.sky[1], haze));
        }
        return;
      }
      if (type === 'ev') {
        const top = base - fh * (1 + Math.min(2, extra)) - 2;
        box(x + 1, x + w - 2, top);
        for (let j = 0; j < Math.ceil(w / 2); j++) for (let xx = x + j; xx <= x + w - 1 - j; xx++) T2.set(xx, top - 1 - j, (j + xx) % 3 === 0 ? shade(roof, 0.2) : roof);
        windows(x + 1, x + w - 2, top, base, 5);
        for (let y = base - 4; y < base; y++) { T2.set(x + Math.floor(w / 2), y, shade(dk, 0.4)); T2.set(x + Math.floor(w / 2) + 1, y, shade(dk, 0.4)); }
        return;
      }
      if (type === 'kafe') {
        const top = base - fh * (1 + Math.min(1, extra)) - 3;
        box(x + 1, x + w - 2, top);
        for (let xx = x; xx < x + w; xx++) { T2.set(xx, top + 3, (xx >> 1) % 2 ? hex('#e04a3a') : hex('#f4ece0')); T2.set(xx, top + 4, (xx >> 1) % 2 ? hex('#a03228') : hex('#d0c8bc')); }
        for (let xx = x + 2; xx < x + w - 2; xx++) for (let y = top + 6; y < base - 1; y++) T2.set(xx, y, hex('#e8c890'));
        emit.push([x + 3, top + 7, hex('#ffd890')]); emit.push([x + w - 4, top + 7, hex('#ffd890')]);
        return;
      }
      if (type === 'cami') {
        const top = base - Math.round(9 * u), cx = x + Math.floor(w / 2), R = Math.floor(w / 3);
        box(x + 1, x + w - 2, top, tint(c, 0.3));
        for (let y = -R; y <= 0; y++) for (let xx = -R; xx <= R; xx++) if (xx * xx + y * y <= R * R) T2.set(cx + xx, top + y, xx < 0 ? tint(c, 0.35) : tint(c, 0.15));
        const mt = top - R - Math.round(8 * u);
        for (let y = mt; y < base; y++) T2.set(x + w - 2, y, tint(c, 0.3));
        T2.set(x + w - 2, mt - 1, hex('#5a6a8a')); T2.set(x + w - 2, mt - 2, hex('#5a6a8a'));
        emit.push([x + w - 2, mt + 3, hex('#ffe0a0')]);
        return;
      }
      if (type === 'saat') {
        const top = base - Math.round(20 * u) - extra * fh, x0 = x + Math.floor(w / 2) - 3;
        box(x0, x0 + 6, top, tint(c, 0.15));
        for (let j = 0; j < 4; j++) for (let xx = x0 + j; xx <= x0 + 6 - j; xx++) T2.set(xx, top - 1 - j, roof);
        for (let y = -2; y <= 2; y++) for (let xx = -2; xx <= 2; xx++) if (xx * xx + y * y <= 5) T2.set(x0 + 3 + xx, top + 5 + y, hex('#f4f0e0'));
        T2.set(x0 + 3, top + 4, hex('#2a2a2a')); T2.set(x0 + 3, top + 5, hex('#2a2a2a')); T2.set(x0 + 4, top + 5, hex('#2a2a2a'));
        emit.push([x0 + 3, top + 5, hex('#fff4d0')]);
        return;
      }
      if (type === 'fabrika') {
        const top = base - fh * 2 - 2;
        box(x + 1, x + w - 2, top);
        for (let j = 0; j < 3; j++) for (let xx = x + 1; xx < x + w - 1; xx++) if ((xx - x) % 5 < 5 - j) T2.set(xx, top - 1 - j, roof);
        const cx = x + w - 4;
        for (let y = top - Math.round(10 * u); y < top; y++) { T2.set(cx, y, hex('#8a4a3a')); T2.set(cx + 1, y, hex('#6a3a2a')); }
        chimneys.push([cx, top - Math.round(10 * u) - 1]);
        windows(x + 1, x + w - 2, top, base, 3);
        return;
      }
      // apartman ve kule: düz çatı, çok kat; ek turlar kat çıkar.
      const tall = type === 'kule';
      const floors = (tall ? 6 : 3) + Math.floor(hash(k * 5) * 3) + extra;
      const x0 = tall ? x + 3 : x + 1, x1 = tall ? x + w - 4 : x + w - 2, top = base - floors * fh - 2;
      box(x0, x1, top);
      for (let xx = x0 - 1; xx <= x1 + 1; xx++) T2.set(xx, top, lt);
      windows(x0, x1, top, base, tall ? 3 : 4);
      if (tall) { for (let y = top - Math.round(6 * u); y < top; y++) T2.set(Math.round((x0 + x1) / 2), y, hex('#8a8a92')); emit.push([Math.round((x0 + x1) / 2), top - Math.round(6 * u), hex('#ff4a3a'), 'blink']); }
      else if (hash(k * 3) < 0.5) { T2.set(x0 + 2, top - 1, hex('#8a8a92')); T2.set(x0 + 2, top - 2, hex('#8a8a92')); T2.set(x0 + 3, top - 2, hex('#8a8a92')); }
    }

    function build(ctx, n) {
      bg = Buf(W, H); lights = []; lamps = []; chimneys = [];
      const { u, y0, per, rows } = G;
      dgrad(bg, 0, W - 1, 0, y0, skyCols(ctx.sky), true, true);
      // Uzak tepeler.
      for (const [k, yy, col] of [[0.022, 0.6, '#5a7a8a'], [0.035, 0.68, '#4a6a5a']]) {
        const c = mix(hex(col), ctx.sky[1], 0.45);
        for (let x = 0; x < W; x++) for (let y = Math.round(H * yy - noise(x * k, yy * 10) * 10 * u); y < y0; y++) bg.set(x, y, c);
      }
      // Binalar: arkadan öne. Üç sıra dolunca ekler kat olarak dağılır.
      const cap = per * rows, built = Math.min(n, cap), extraAll = Math.max(0, n - cap);
      const list = [];
      for (let k = 0; k < built; k++) list.push({ k, ...place(k) });
      list.sort((a, b) => b.row - a.row);
      for (const b of list) {
        const extra = Math.floor(extraAll / cap) + (b.k < extraAll % cap ? 1 : 0);
        const emit = [];
        building(bg, b.k, b.x, b.base, b.w, extra, b.row * 0.18, ctx, emit);
        for (const e of emit) lights.push({ x: e[0], y: e[1], c: e[2], blink: e[3] === 'blink', fade: 1 - b.row * 0.2 });
      }
      // Zemin: kaldırım, yol, şerit.
      for (let x = 0; x < W; x++) {
        for (let y = y0; y < y0 + 2; y++) bg.set(x, y, hex('#a8a498'));
        for (let y = y0 + 2; y < H; y++) bg.set(x, y, y === y0 + 2 ? hex('#3a3a40') : hex('#4a4a52'));
        if (x % 10 < 5) bg.set(x, Math.round((y0 + 2 + H) / 2), hex('#e8e0b0'));
      }
      for (let x = 6; x < W; x += Math.round(40 * u)) {
        for (let y = y0 - Math.round(10 * u); y < y0; y++) bg.set(x, y, hex('#3a3a42'));
        bg.set(x + 1, y0 - Math.round(10 * u), hex('#3a3a42')); bg.set(x + 2, y0 - Math.round(10 * u), hex('#3a3a42'));
        lamps.push([x + 2, y0 - Math.round(10 * u) + 1]);
      }
      // Şantiye yeri.
      G.site = n < cap ? place(n) : null;
      if (!G.site) { const k = n % cap; G.site = { ...place(k), grow: true }; }
    }

    function crane(T2, s, prog, now) {
      const { u } = G, mx = s.x + s.w + 2, top = s.base - Math.round(34 * u), jl = Math.round(26 * u);
      const steel = hex('#e8b830'), st2 = hex('#b88a20');
      for (let y = top; y < s.base; y++) { T2.set(mx, y, steel); T2.set(mx + 2, y, steel); if ((y - top) % 3 === 0) T2.set(mx + 1, y, st2); }
      for (let x = mx - jl; x <= mx + 8; x++) { T2.set(x, top, steel); if (x % 3 === 0) T2.set(x, top + 1, st2); }
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) T2.set(mx + 5 + i, top + 1 + j, hex('#6a6a72'));
      T2.set(mx - 1, top - 1, steel); T2.set(mx + 1, top - 3, steel); T2.set(mx + 1, top - 2, steel);
      const tx = mx - Math.round(jl * (0.4 + Math.sin(now / 3000) * 0.25)), len = Math.round(8 * u + Math.sin(now / 1700) * 3 * u);
      for (let y = top + 1; y < top + len; y++) T2.set(tx, y, hex('#3a3a3a'));
      const sw = Math.round(Math.sin(now / 600) * 1);
      for (let i = -3; i <= 3; i++) { T2.set(tx + i + sw, top + len, hex('#8a5a3a')); T2.set(tx + i + sw, top + len + 1, hex('#6a4028')); }
      // iskele: yükselen gövde
      const full = Math.round(18 * u), h = Math.max(2, Math.round(full * prog));
      for (let y = s.base - h; y < s.base; y++) for (let x = s.x + 1; x < s.x + s.w - 1; x++) T2.set(x, y, (x + y) % 6 === 0 ? hex('#b8a890') : hex('#c8b8a0'));
      for (let y = s.base - full - 2; y < s.base; y++) { T2.set(s.x, y, hex('#8a6a40')); T2.set(s.x + s.w - 1, y, hex('#8a6a40')); }
      for (let y = s.base - full - 2; y < s.base; y += 4) for (let x = s.x; x < s.x + s.w; x++) T2.set(x, y, hex('#a07a48'));
      T2.set(s.x + 1, s.base - full - 3, hex('#ff8a1a'));
    }

    function draw(ctx) {
      const { now, frame } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); T = Layer(W, H); G = geo(); key = ''; }
      const n = Math.max(0, ctx.state?.focusTotal?.count ?? 0), dark = darkOf(ctx.c), warm = warmOf(ctx.c);
      if (seen >= 0 && n > seen) { party = now + 4000; banner = { text: 'YENI BINA!', until: now + 3000 }; const s = G.site; if (s) for (let i = 0; i < 3; i++) window.MasaFx?.burst('collectBurst', s.x + s.w / 2 + (i - 1) * 6, s.base - 10, { scale: 2 }); }
      seen = n;
      const k = [W, H, Math.floor(ctx.c * 4), ctx.kind, n].join('|');
      if (k !== key) { key = k; build(ctx, n); grade(bg, dark, warm); }
      B.copy(bg);
      const t = now / 1000, { u, y0 } = G;
      if (ctx.night) moon(B, Math.round(W * 0.82), Math.round(H * 0.14), Math.round(3.5 * u), ctx.moon, ctx.sky[0]);
      else if (ctx.kind === 'clear' || ctx.kind === 'part') sun(B, Math.round(W * 0.15), Math.round(H * 0.14), Math.round(4 * u), hex('#fff4c8'), hex('#ffd98a'));
      stars(B, 0, 0, W, Math.round(H * 0.6), dark, now, 5);
      clouds(B, 0, Math.round(H * 0.05), W, Math.round(H * 0.35), ctx, now, 7, 21);
      for (const L of lights) {
        if (dark < 0.2 && !L.blink) continue;
        if (L.blink) { if (Math.floor(now / 700) % 2) glow(B, L.x, L.y, L.c, 0.9, 1); continue; }
        if (hash(L.x * 7 + L.y + Math.floor(now / 60000)) < 0.06) continue;
        const a = Math.min(1, dark * 1.3) * L.fade;
        for (let q = 0; q < 4; q++) B.set(L.x + (q & 1), L.y + (q >> 1), mix(B.get(L.x + (q & 1), L.y + (q >> 1)), q === 3 ? mix(L.c, hex('#c87a3a'), 0.4) : L.c, a));
      }
      T.clear();
      // Şantiye: odak turu sürüyorsa tur ilerledikçe yükselir.
      const f = ctx.state?.focus;
      const prog = f?.phase === 'work' && f.total ? clamp(1 - f.left / f.total) : 0.12;
      if (G.site) crane(T, G.site, prog, now);
      // Fabrika dumanı, kuşlar, arabalar.
      for (const [cx, cy] of chimneys) if (frame % 4 === 0) smoke.push({ x: cx, y: cy, life: 34 });
      for (const s of smoke) { s.life--; s.y -= 0.3; s.x += 0.15 + Math.sin(t + s.y) * 0.05; T.set(s.x, s.y, mix(hex('#7a7a80'), hex('#d0d0d4'), s.life / 34)); }
      smoke = smoke.filter((s) => s.life > 0);
      if (!ctx.night && birds.length < 4 && r() < 0.008) birds.push({ x: W + 4, y: H * (0.1 + r() * 0.25), ph: r() * 9 });
      for (const b of birds) { b.x -= 0.5; spr(T, Math.floor(now / 200 + b.ph) % 2 ? ['k.k', '.k.'] : ['...', 'kkk'], Math.round(b.x), Math.round(b.y + Math.sin(t * 2 + b.ph)), pal({ k: '#2a2a34' })); }
      birds = birds.filter((b) => b.x > -6);
      if (cars.length < 4 && r() < 0.03) { const dir = r() < 0.5 ? 1 : -1; cars.push({ x: dir > 0 ? -12 : W + 2, dir, sp: 0.8 + r() * 0.6, c: TOPS[Math.floor(r() * TOPS.length)], lane: dir > 0 ? 1 : 0 }); }
      for (const c of cars) {
        c.x += c.sp * c.dir;
        const cy = y0 + 4 + c.lane * Math.round(6 * u), x = Math.round(c.x);
        spr(T, ['..bbbbb...', '.bwwbwwb..', 'bbbbbbbbbb', 'bbbbbbbbbb', '.kk....kk.'], x, cy, pal({ b: c.c, w: '#a8c8e0', k: '#1a1a1a' }), c.dir < 0);
      }
      cars = cars.filter((c) => c.x > -14 && c.x < W + 14);
      T.over(B, dark, warm);
      if (dark > 0.2) {
        for (const [lx, ly] of lamps) { pointLight(B, lx, ly + 8, 12, hex('#ffd890'), 0.8 * dark, 0.8); glow(B, lx, ly, hex('#fff0c0'), dark, 2); }
        for (const c of cars) { const x = Math.round(c.x) + (c.dir > 0 ? 10 : -1), y = y0 + 6 + c.lane * Math.round(6 * u); glow(B, x, y, hex('#fff4c0'), dark, 2); for (let i = 1; i < 8; i++) B.blend(x + i * c.dir, y, hex('#fff4c0'), 0.3 * dark * (1 - i / 8)); }
      }
      ownPrecip(B, ctx, now);
      // Bina sayısı ve saat.
      const label = `${n} BINA`;
      text(B, kit, label, W - 26 - textW(label), 3, hex('#ffe8a0'), hex('#1a1424'));
      clock = ledClock(B, kit, W - 23, 1, now, now < dateUntil);
      if (banner && now < banner.until) { const w = textW(banner.text); text(B, kit, banner.text, Math.round(W / 2 - w / 2), Math.round(H * 0.18), Math.floor(now / 150) % 2 ? hex('#fff4a0') : hex('#ffb040'), hex('#1a1424')); }
      if (party > now && frame % 6 === 0) window.MasaFx?.burst('fireworkBurst', 20 + r() * (W - 40), H * (0.12 + r() * 0.2), { scale: 4 });
      fx = floaters(B, fx, kit, frame);
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(clock, nx, ny)) { dateUntil = ctx.now + 4000; return; }
      window.MasaFx?.burst('fireworkBurst', nx, Math.min(ny, H * 0.45), { scale: 4 });
      fx.push({ g: 'heart', x: clamp(nx - 2, 1, W - 6), y: clamp(ny - 4, 1, H - 6), life: 20, c: HEART, vx: 0 });
    }
    return { draw, click, title: 'Şehir inşası: her odak turu şehre bir bina ekler · tıkla: havai fişek · saate tıkla: tarih' };
  }

  // ════════════════════════════════════════════════════════════════════════════════════
  // GECE BALKONU: balkondan karşı yakadaki şehre bakış. Tepelerde binlerce pencere ışığı, köprü, suda yansımalar ve
  // geçen vapur; gökte gerçek ay evresi, yıldızlar, yanıp sönen uçaklar. Balkonda ferforje korkuluk, sardunyalar,
  // rüzgârda sallanan çamaşırlar, buharı tüten ince belli çay bardağı; kedi korkulukta. Gündüz aynı manzara güneşte.
  // Tıklayınca çay tazelenir, kedi sevinir.
  // ════════════════════════════════════════════════════════════════════════════════════
  function balkon(kit) {
    let W = 0, H = 0, B = null, bg = null, T = null, key = '', G = null, city = [];
    const r = rng(2024);
    let planes = [], ferry = null, steam = [], fx = [], clock = null, dateUntil = 0, teaAt = 0;

    function geo() {
      const u = H / 100;
      return { u, hz: Math.round(H * 0.6), sea1: Math.round(H * 0.72), rail: Math.round(H * 0.7), floor: Math.round(H * 0.9) };
    }
    function build(ctx) {
      bg = Buf(W, H); city = [];
      const { u, hz } = G, night = darkOf(ctx.c);
      dgrad(bg, 0, W - 1, 0, hz, skyCols(ctx.sky), true, true);
      // Karşı yaka: iki sıra tepe, üstünde evler (gündüz renkli kutucuklar, gece ışık noktaları).
      const ridges = [
        { y: 0.44, amp: 9, k: 0.018, s: 3, col: mix(hex('#2a3448'), ctx.sky[1], 0.55), dens: 0.35 },
        { y: 0.52, amp: 7, k: 0.03, s: 7, col: mix(hex('#24304a'), ctx.sky[1], 0.35), dens: 0.55 },
      ];
      for (const R of ridges) {
        const top = (x) => Math.round(H * R.y - noise(x * R.k, R.s) * R.amp * u);
        for (let x = 0; x < W; x++) for (let y = top(x); y < hz; y++) bg.set(x, y, R.col);
        for (let x = 1; x < W - 1; x += 2) for (let y = top(x) + 2; y < hz - 1; y += 2) {
          const h0 = hash(x * 131 + y * 17 + R.s);
          if (h0 > R.dens) continue;
          const day = BCOLS[Math.floor(hash(x + y * 3) * BCOLS.length)];
          bg.set(x, y, mix(day, R.col, 0.45)); if (hash(x * 3 + y) < 0.5) bg.set(x + 1, y, mix(shade(day, 0.2), R.col, 0.45));
          city.push({ x, y, c: hash(h0 * 99) < 0.25 ? hex('#f4f0ff') : hex('#ffcc78'), ph: h0 * 100, k: R.s === 3 ? 0.65 : 1 });
        }
      }
      // Köprü: iki kule, sarkan halat, tabliye (sağda).
      const bx0 = Math.round(W * 0.5), bx1 = Math.round(W * 0.98), by = Math.round(H * 0.56), tH = Math.round(14 * u);
      const steel = mix(hex('#5a6278'), ctx.sky[1], 0.3);
      for (let x = bx0; x <= bx1; x++) bg.set(x, by, steel);
      G.bridge = [];
      for (const tx of [bx0 + Math.round((bx1 - bx0) * 0.25), bx0 + Math.round((bx1 - bx0) * 0.75)]) { for (let y = by - tH; y < hz; y++) { bg.set(tx, y, steel); bg.set(tx + 1, y, steel); } G.bridge.push([tx, by - tH]); }
      const [t1, t2] = G.bridge;
      for (let x = bx0; x <= bx1; x++) {
        const f = x < t1[0] ? (t1[0] - x) / (t1[0] - bx0) : x > t2[0] ? (x - t2[0]) / (bx1 - t2[0]) : 1 - Math.sin(((x - t1[0]) / (t2[0] - t1[0])) * Math.PI);
        const y = Math.round(by - tH + (x < t1[0] || x > t2[0] ? f * tH : (1 - f) * (tH - 2)));
        bg.set(x, x < t1[0] || x > t2[0] ? Math.round(by - tH * (1 - f)) : y, steel);
        if (x % 6 === 0) G.bridge.push([x, by - 1, 'deck']);
      }
      // Deniz.
      dgrad(bg, 0, W - 1, hz, H - 1, [mix(ctx.sky[1], hex('#2a4a6a'), 0.5), mix(ctx.sky[1], hex('#1a3050'), 0.7), hex('#102038'), hex('#0c1a30')], false, true);
      bg.night = night;
    }
    function balcony(T2, ctx, now) {
      const { u, rail, floor } = G, t = now / 1000;
      // duvar (sol), kapı aralığı; zemin karoları
      const wall = hex('#c8b8a0'), wall2 = hex('#a89880');
      for (let y = 0; y < H; y++) for (let x = 0; x < Math.round(10 * u); x++) T2.set(x, y, x === Math.round(10 * u) - 1 ? wall2 : (y % 6 === 0 && x % 8 < 7) ? wall2 : wall);
      for (let y = floor; y < H; y++) for (let x = 0; x < W; x++) T2.set(x, y, ((x >> 3) + (y >> 2)) % 2 ? hex('#b86a4a') : hex('#a85a3a'));
      for (let x = 0; x < W; x++) T2.set(x, floor, hex('#e8d8c0'));
      // ferforje korkuluk: parlak üst tırabzan, seyrek ince dikmeler, ortada baklava süs bandı (arkası görünür)
      const iron = hex('#2a2a34'), ironHi = hex('#6a6a7a'), x0 = Math.round(10 * u);
      for (let x = x0; x < W; x++) { T2.set(x, rail, ironHi); T2.set(x, rail + 1, iron); T2.set(x, floor - 1, iron); }
      const mid = Math.round((rail + floor) / 2);
      for (let x = x0 + 2; x < W; x += 4) {
        for (let y = rail + 2; y < floor - 1; y++) T2.set(x, y, iron);
        if (((x - x0) >> 2) % 2 === 0) for (const [dx, dy] of [[1, -1], [2, 0], [1, 1], [3, -1], [3, 1]]) T2.set(x + dx, mid + dy, iron);
      }
      // saksılar ve sardunyalar (solda, korkuluğun üstünde)
      for (const px of [Math.round(16 * u), Math.round(30 * u)]) {
        const pot = ['tttttttt', '.oooooo.', '.oooooo.', '..oooo..'];
        pot.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') T2.set(px - 4 + i, rail - 4 + j, ch === 't' ? hex('#e08a5a') : i < 3 ? hex('#c86a3e') : hex('#a8542e')); }));
        const leaf = [[-4, -1], [-3, -2], [-2, -1], [-1, -3], [0, -2], [1, -1], [2, -3], [3, -2], [4, -1], [-1, -1], [2, -1]];
        for (const [dx, dy] of leaf) { T2.set(px + dx, rail - 4 + dy, hex('#3a7a32')); if (dy < -1) T2.set(px + dx, rail - 4 + dy + 1, hex('#2a5a26')); }
        for (const [dx, dy] of [[-3, -4], [-1, -6], [1, -5], [3, -4]]) {
          const fy = rail - 4 + dy + Math.round(Math.sin(t * 1.5 + dx) * 0.5);
          T2.set(px + dx, fy, hex('#e8304a')); T2.set(px + dx + 1, fy, hex('#ff5a6a')); T2.set(px + dx, fy - 1, hex('#ff8a9a')); T2.set(px + dx + 1, fy - 1, hex('#e8304a'));
        }
      }
      // üstte ahşap saçak ve altında sarkan ampul dizisi
      for (let x = 0; x < W; x++) { T2.set(x, 0, hex('#2a1c14')); T2.set(x, 1, hex('#4a3020')); T2.set(x, 2, (x % 6) ? hex('#5a3a26') : hex('#3a2418')); T2.set(x, 3, hex('#2a1c14')); }
      G.bulbs = [];
      const span = Math.round(W / 4);
      for (let x = 0; x < W; x++) {
        const y = 4 + Math.round(Math.sin(((x % span) / span) * Math.PI) * 3);
        T2.set(x, y, hex('#1a1410'));
        if (x % 6 === 3) { G.bulbs.push([x, y + 1]); T2.set(x, y + 1, hex('#8a8070')); }
      }
      // sehpa, çay bardağı (ince belli), tabak
      const tx = W - Math.round(40 * u), ty = floor - Math.round(9 * u);
      for (let x = tx - 6; x <= tx + 12; x++) { T2.set(x, ty, hex('#8a5a34')); T2.set(x, ty + 1, hex('#6a4024')); }
      for (let y = ty + 2; y < floor; y++) { T2.set(tx - 4, y, hex('#5a3a22')); T2.set(tx + 10, y, hex('#5a3a22')); }
      for (let x = tx - 1; x <= tx + 5; x++) T2.set(x, ty - 1, hex('#e8e8f0'));
      const glass = ['k...k', 'krrrk', '.krk.', '.krk.', 'krrrk', 'krrrk', '.kkk.'];
      glass.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') T2.set(tx + i, ty - 8 + j, ch === 'k' ? hex('#e8f0f4') : (now - teaAt < 30000 || j > 3) ? hex('#b8301a') : hex('#d8a080')); }));
      G.tea = [tx + 2, ty - 9];
    }

    function draw(ctx) {
      const { now, frame } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); T = Layer(W, H); G = geo(); key = ''; }
      const dark = darkOf(ctx.c), warm = warmOf(ctx.c), t = now / 1000;
      const k = [W, H, Math.floor(ctx.c * 4), ctx.kind].join('|');
      if (k !== key) { key = k; build(ctx); grade(bg, dark, warm); }
      B.copy(bg);
      const { u, hz, sea1 } = G;
      G.moonX = 0;
      if (ctx.night) {
        const mx = Math.round(W * 0.7), my = Math.round(H * 0.16), mr = Math.round(5 * u);
        for (let y = -mr * 3; y <= mr * 3; y++) for (let x = -mr * 3; x <= mr * 3; x++) { const d = Math.hypot(x, y); if (d > mr && d < mr * 3 && B.m[(my + y) * W + mx + x]) B.blend(mx + x, my + y, hex('#c8d0f0'), 0.12 * (1 - (d - mr) / (mr * 2)) * (th(mx + x, my + y) + 0.5)); }
        moon(B, mx, my, mr, ctx.moon, ctx.sky[0]);
        G.moonX = mx;
      } else if (ctx.kind === 'clear' || ctx.kind === 'part') sun(B, Math.round(W * 0.3), Math.round(H * 0.18), Math.round(4 * u), hex('#fff4c8'), hex('#ffd98a'));
      stars(B, 0, 0, W, hz, dark, now, 9);
      clouds(B, 0, Math.round(H * 0.06), W, Math.round(H * 0.38), ctx, now, 6, 33, 0.7);
      // Şehir ışıkları ve sudaki yansımaları.
      if (dark > 0.2) {
        for (const p of city) {
          if (Math.sin(t * 0.7 + p.ph) > 0.97) continue;
          B.set(p.x, p.y, mix(B.get(p.x, p.y), p.c, Math.min(1, dark * 1.4) * p.k));
          if (p.y > hz - 14 && hash(p.ph) < 0.35) { const ry = hz + (hz - p.y) + Math.round(Math.sin(t * 2 + p.x) * 1); if (ry < sea1) B.blend(p.x + Math.round(Math.sin(t * 3 + p.y) * 0.6), ry, p.c, 0.35 * dark); }
        }
        for (const [x, y, kind] of G.bridge) glow(B, x, y, kind ? hex('#ffe0a0') : hex('#ff3a3a'), kind ? 0.8 * dark : (Math.floor(now / 800) % 2 ? dark : 0.2), kind ? 1 : 1);
      }
      // Ay yolu: ayın altında suda kırık kırık parlayan çizgiler.
      if (ctx.night && G.moonX) for (let y = hz + 1; y < H; y++) { const w = 1 + Math.floor((y - hz) / 4); for (let i = -w; i <= w; i++) if (hash(i * 7 + y * 13 + Math.floor(t * 3)) < 0.45) B.blend(G.moonX + i + Math.round(Math.sin(t * 2 + y) * 1), y, hex('#f4ecc8'), 0.55 * (1 - Math.abs(i) / (w + 1))); }
      // Su parıltısı, vapur.
      for (let x = 0; x < W; x++) { const v = Math.sin(x * 0.4 + t * 1.3) + Math.sin(x * 0.11 - t * 0.7); if (v > 1.45) B.blend(x, hz + 2 + ((x * 7) % (sea1 - hz - 2)), dark > 0.5 ? hex('#ffd890') : WHITE, 0.3); }
      if (!ferry && r() < 0.003) ferry = { x: -26 };
      if (ferry) {
        ferry.x += 0.12;
        const fx0 = Math.round(ferry.x), fy = hz + Math.round(4 * u);
        spr(B, ['.......kk.........', '....wwwwwwwwww....', '..wwywwywwywwyww..', 'bbbbbbbbbbbbbbbbbb', '.bbbbbbbbbbbbbbbb.'], fx0, fy - 4, pal({ k: '#2a2a2a', w: '#e8e8e8', y: dark > 0.3 ? '#ffd870' : '#5a7a9a', b: '#2a2a3a' }));
        if (ferry.x > W + 4) ferry = null;
      }
      // Uçaklar: gece yanıp sönen ışık, gündüz küçük gövde.
      if (planes.length < 1 && r() < 0.004) planes.push({ x: -4, y: H * (0.06 + r() * 0.2), sp: 0.35 });
      for (const p of planes) {
        p.x += p.sp; p.y -= 0.02;
        if (dark > 0.4) { if (Math.floor(now / 500) % 2) B.sky(Math.round(p.x), Math.round(p.y), hex('#ff4a4a')); if (Math.floor(now / 500 + 1) % 3 === 0) B.sky(Math.round(p.x) + 2, Math.round(p.y), WHITE); }
        else spr(B, ['..k..', 'kkkkk', '..k..'], Math.round(p.x), Math.round(p.y), pal({ k: '#e8eaf0' }));
      }
      planes = planes.filter((p) => p.x < W + 6);
      // Balkon (katman), kedi korkulukta.
      T.clear();
      balcony(T, ctx, now);
      const catX = Math.round(W * 0.56), catY = G.rail - 12;
      const asleep = !ctx.playing && dark > 0.85 && !ctx.focusing;
      if (asleep) catSleep(T, kit, catX, catY + 6, ctx.coat, { breathe: Math.floor(now / 1600) % 2, rim: hex('#c8d0f0') });
      else catSit(T, kit, catX, catY, ctx.coat, { bob: ctx.bob, tilt: ctx.tilt, tail: ctx.tail, rim: hex('#c8d0f0') });
      T.over(B, dark * 0.6, warm);
      if (dark > 0.2) for (const [bx, by] of G.bulbs) glow(B, bx, by, hex('#ffd27a'), Math.min(1, dark * 1.4), 2);
      // Kapıdan sızan sıcak ışık ve çayın buharı.
      if (dark > 0.2) pointLight(B, 2, G.floor - 6, 30, hex('#ffc070'), 0.7 * dark, 0.8);
      if (frame % 3 === 0 && now - teaAt < 60000 * 3) steam.push({ x: G.tea[0] + r() * 2, y: G.tea[1], life: 22 });
      for (const s of steam) { s.life--; s.y -= 0.3; s.x += Math.sin(t * 3 + s.y * 0.5) * 0.25; B.blend(s.x, s.y, WHITE, 0.35 * (s.life / 22)); }
      steam = steam.filter((s) => s.life > 0);
      ownPrecip(B, ctx, now);
      clock = ledClock(B, kit, W - 23, G.rail + 4, now, now < dateUntil);
      if (ctx.beat && Math.random() < 0.3) fx.push({ g: 'note', x: catX + 6, y: catY - 8, life: 20, c: ctx.acc || HEART, vx: 0.1 });
      fx = floaters(B, fx, kit, frame);
      draw.cat = { x: catX, y: catY };
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(clock, nx, ny)) { dateUntil = ctx.now + 4000; return; }
      teaAt = ctx.now;
      const c = draw.cat || { x: W / 2, y: H / 2 };
      fx.push({ g: 'heart', x: c.x + 3, y: c.y - 6, life: 24, c: HEART, vx: 0 });
      if (!planes.length) planes.push({ x: -4, y: H * 0.12, sp: 0.5 });
    }
    return { draw, click, title: 'Gece balkonu: tıkla, çay tazelensin · saate tıkla: tarih' };
  }

  PS.register('insa', insa);
  PS.register('balkon', balkon);
  // pixelfx efektini sahnede sürdürmek için küçük sarmalayıcı (MasaFx yoksa hiçbir şey çizmez).
  function live(name, seed) {
    let f = null, last = 0;
    return (B, x, y, k, s, now) => {
      if (!window.MasaFx) return false;
      if (!f) f = window.MasaFx.make(name, { seed });
      if (!f) return false;
      f.update(last ? Math.min(0.1, (now - last) / 1000) : 0);
      last = now;
      f.paint(B, x, y, k, s);
      return true;
    };
  }

  // ════════════════════════════════════════════════════════════════════════════════════
  // BAHÇE: çitle çevrili tarla, kırmızı ahır, korkuluk ve kargalar. Üç sırada domates, mısır, ayçiçeği, kabak; son 7
  // günün odak turlarıyla büyür (evre 0–5). Mevsim gerçek aydan: ilkbaharda filiz ve çiçek, yazın dolgun, sonbaharda
  // hasat (kabaklar turuncu, mısır sararır), kışın toprak karla örtülü. Yağmurda su birikintileri. Gündüz kelebekler.
  // Tıklayınca sulama: kova suyu döker, bitkiler sevinir; kargalar havalanır.
  // ════════════════════════════════════════════════════════════════════════════════════
  function bahce(kit) {
    let W = 0, H = 0, B = null, bg = null, T = null, key = '', G = null;
    const r = rng(1881);
    let fx = [], clock = null, dateUntil = 0, crows = [], drops = [], happy = 0, butterflies = [];

    function geo() {
      const u = H / 100;
      return { u, hz: Math.round(H * 0.46), fence: Math.round(H * 0.58), rows: [0.66, 0.8, 0.95].map((f) => Math.round(H * f)), barnX: Math.round(W * 0.03), scareX: Math.round(W * 0.42) };
    }
    function build(ctx, seas) {
      bg = Buf(W, H);
      const { u, hz, fence, rows, barnX } = G;
      dgrad(bg, 0, W - 1, 0, hz, skyCols(ctx.sky), true, true);
      const winter = seas === 'winter';
      const hill1 = winter ? hex('#c8d0d8') : seas === 'autumn' ? hex('#8a8a4a') : hex('#6a9a4a'), hill2 = winter ? hex('#e0e6ee') : seas === 'autumn' ? hex('#a08a42') : hex('#7aaa52');
      for (let x = 0; x < W; x++) {
        const a = Math.round(hz - 4 * u - noise(x * 0.02, 2) * 10 * u), b = Math.round(hz + 2 * u - noise(x * 0.035, 5) * 6 * u);
        for (let y = a; y < H; y++) bg.set(x, y, mix(hill1, ctx.sky[1], 0.35));
        for (let y = b; y < H; y++) bg.set(x, y, hill2);
      }
      // uzak ağaç sırası
      for (let x = 0; x < W; x += 5) { const tx = x + Math.floor(hash(x) * 4), ty = Math.round(hz + 2 * u - noise(tx * 0.035, 5) * 6 * u); for (let j = 0; j < 4; j++) for (let i = -2 + (j > 2 ? 1 : 0); i <= 2 - (j > 2 ? 1 : 0); i++) bg.set(tx + i, ty - j, winter ? hex('#8a9098') : shade(hill2, 0.3)); }
      // tarla toprağı: sıralar halinde, her sıranın önünde karık
      const soil = winter ? [hex('#e8eef4'), hex('#d0d8e2')] : [hex('#7a5232'), hex('#5e3e24')];
      for (let y = fence + 2; y < H; y++) for (let x = 0; x < W; x++) {
        const furrow = rows.some((ry) => y >= ry - 1 && y <= ry + 1);
        const c = furrow ? soil[1] : soil[0];
        bg.set(x, y, hash(x * 7 + y * 13) < 0.08 ? (winter ? WHITE : tint(c, 0.15)) : c);
      }
      for (let y = fence - 2; y < fence + 2; y++) for (let x = 0; x < W; x++) bg.set(x, y, winter ? hex('#f4f6fa') : hex('#5a8a3a'));
      // çit
      const wood = hex('#a87a4a'), woodD = hex('#6a4a2a');
      for (let x = 0; x < W; x++) { bg.set(x, fence - 7, wood); bg.set(x, fence - 4, wood); bg.set(x, fence - 3, woodD); }
      for (let x = 2; x < W; x += 9) for (let y = fence - 10; y < fence + 1; y++) { bg.set(x, y, wood); bg.set(x + 1, y, woodD); }
      // ahır: kırmızı, beyaz çerçeve, çatı, kapı
      const bw = Math.round(30 * u), bh = Math.round(20 * u), by = fence - 2, bx = barnX;
      for (let y = by - bh; y < by; y++) for (let x = bx; x < bx + bw; x++) bg.set(x, y, (x - bx) % 4 === 0 ? hex('#8a2a22') : hex('#b83a2e'));
      for (let j = 0; j < Math.round(bw / 2) + 2; j++) for (let x = bx - 2 + j; x < bx + bw + 2 - j; x++) bg.set(x, by - bh - 1 - Math.round(j * 0.6), winter && j > 1 ? hex('#f0f4f8') : hex('#4a3a3a'));
      const dx = bx + Math.round(bw / 2) - 5;
      for (let y = by - Math.round(11 * u); y < by; y++) for (let x = dx; x < dx + 10; x++) bg.set(x, y, x === dx || x === dx + 9 || y === by - Math.round(11 * u) ? hex('#f0e8d8') : (x - dx === y - (by - Math.round(11 * u)) || x - dx === by - y) ? hex('#f0e8d8') : hex('#7a2a20'));
      for (let y = by - bh + 3; y < by - bh + 8; y++) for (let x = bx + Math.round(bw / 2) - 3; x < bx + Math.round(bw / 2) + 3; x++) bg.set(x, y, hex('#f0e8d8'));
      G.barn = { x: bx, y: by - bh, w: bw, h: bh, win: [bx + Math.round(bw / 2) - 2, by - bh + 4] };
      // ayçiçekleri ve kabaklar durağan değil (büyür, mevsime göre değişir): katmanda.
    }
    // Bitkiler: tür, evre (0-5), mevsim, sevinç zıplaması.
    function plant(T2, kind, x, y, stage, seas, now, k) {
      const sway = Math.round(Math.sin(now / 900 + k) * (stage > 2 ? 1 : 0));
      const green = seas === 'autumn' ? hex('#8a8a32') : hex('#4a8a32'), green2 = seas === 'autumn' ? hex('#a89a3a') : hex('#6aaa3a');
      const lift = happy > now ? -Math.round(Math.abs(Math.sin((now + k * 90) / 120))) : 0;
      y += lift;
      if (seas === 'winter') {
        if (kind === 'kabak' || kind === 'domates') { for (let i = -2; i <= 2; i++) for (let j = 0; j < 3; j++) if (Math.abs(i) + j < 4) T2.set(x + i, y - j, j === 2 || Math.abs(i) === 2 ? hex('#5a8a5a') : hex('#8ab88a')); T2.set(x, y - 3, WHITE); T2.set(x - 1, y - 3, WHITE); }
        else { T2.set(x, y, hex('#7a6a4a')); T2.set(x, y - 1, hex('#7a6a4a')); }
        return;
      }
      const s = seas === 'spring' ? Math.min(stage, 2) : stage;
      const h = Math.round((2 + s * 3.2) * G.u * 0.9);
      if (kind === 'misir') {
        for (let j = 0; j < h; j++) T2.set(x + (j > h * 0.6 ? sway : 0), y - j, j % 4 === 0 ? green2 : green);
        for (let j = 3; j < h; j += 4) { const d = j % 8 ? 1 : -1; T2.set(x + d, y - j, green2); T2.set(x + d * 2, y - j + 1, green2); }
        if (s >= 4) for (let j = 0; j < 4; j++) { T2.set(x + 1, y - Math.round(h * 0.5) - j, seas === 'autumn' ? hex('#e0b040') : hex('#f0d050')); }
        if (s >= 3) { T2.set(x + sway, y - h - 1, hex('#d8b860')); T2.set(x + sway + 1, y - h - 2, hex('#d8b860')); }
      } else if (kind === 'aycicegi') {
        for (let j = 0; j < h + 2; j++) T2.set(x + (j > h * 0.6 ? sway : 0), y - j, green);
        T2.set(x - 1, y - Math.round(h * 0.4), green2); T2.set(x + 1, y - Math.round(h * 0.55), green2);
        if (s >= 3) {
          const cx = x + sway, cy = y - h - 3;
          for (let a = 0; a < TAU; a += TAU / 10) { T2.set(cx + Math.round(Math.cos(a) * 3), cy + Math.round(Math.sin(a) * 3), seas === 'autumn' ? hex('#c89a2a') : hex('#ffd23a')); T2.set(cx + Math.round(Math.cos(a) * 2.4), cy + Math.round(Math.sin(a) * 2.4), hex('#f0b020')); }
          for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) T2.set(cx + i, cy + j, (i + j) % 2 ? hex('#5a3a1a') : hex('#3a2410'));
        }
      } else if (kind === 'domates') {
        for (let j = 0; j < h + 3; j++) T2.set(x + 2, y - j, hex('#a8885a')); // destek çubuğu
        for (let j = 0; j < h; j++) { T2.set(x + (j % 3 === 0 ? -1 : 0) + (j > h / 2 ? sway : 0), y - j, green); if (j % 3 === 1) T2.set(x + 1, y - j, green2); }
        if (s >= 3) for (let i = 0; i < s - 1; i++) { const fy = y - 2 - i * 3, fx0 = x + (i % 2 ? 1 : -2); const c = seas === 'spring' ? hex('#ffe060') : s >= 5 || seas === 'autumn' ? hex('#e03a2a') : hex('#8ac040'); T2.set(fx0, fy, c); T2.set(fx0 + 1, fy, c); T2.set(fx0, fy + 1, shade(c, 0.2)); T2.set(fx0 + 1, fy - 1, tint(c, 0.4)); }
      } else {
        // kabak: yayılan yapraklar, mevsimde iri turuncu kabak
        for (let i = -3; i <= 3; i++) { T2.set(x + i, y, green); if (Math.abs(i) < 3 && s > 1) T2.set(x + i, y - 1, i % 2 ? green2 : green); }
        if (s >= 3) {
          const R = Math.min(4, s - 1), c = seas === 'autumn' || s >= 5 ? hex('#e8801a') : hex('#c8c040');
          for (let j = -R; j <= 0; j++) for (let i = -R - 1; i <= R + 1; i++) if ((i * i) / ((R + 1) ** 2) + (j * j) / (R * R) <= 1) T2.set(x + 4 + i, y + j, (i + 6) % 3 === 0 ? shade(c, 0.2) : i < 0 ? tint(c, 0.15) : c);
          T2.set(x + 4, y - R - 1, hex('#5a6a2a'));
        }
      }
    }

    function draw(ctx) {
      const { now, frame } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); T = Layer(W, H); G = geo(); key = ''; }
      const dark = darkOf(ctx.c), warm = warmOf(ctx.c), t = now / 1000;
      const seas = ctx.kind === 'snow' ? 'winter' : season(ctx.month);
      const k = [W, H, Math.floor(ctx.c * 4), ctx.kind, seas].join('|');
      if (k !== key) { key = k; build(ctx, seas); grade(bg, dark, warm); }
      B.copy(bg);
      const { u, rows, fence, scareX } = G;
      if (ctx.night) moon(B, Math.round(W * 0.78), Math.round(H * 0.12), Math.round(3.5 * u), ctx.moon, ctx.sky[0]);
      else if (ctx.kind === 'clear' || ctx.kind === 'part') { const a = clamp((ctx.c - 6.5) / 12); sun(B, Math.round(W * (0.15 + a * 0.7)), Math.round(H * 0.32 - Math.sin(a * Math.PI) * H * 0.24), Math.round(4.5 * u), hex('#fff4c8'), hex('#ffd98a')); }
      stars(B, 0, 0, W, G.hz, dark, now, 13);
      clouds(B, 0, Math.round(H * 0.04), W, Math.round(H * 0.32), ctx, now, 6, 41);
      T.clear();
      // Bitkiler: arka sıradan öne.
      const KINDS = [['misir', 'aycicegi'], ['domates', 'misir'], ['kabak', 'domates']];
      rows.forEach((ry, ri) => {
        const step = Math.round((12 - ri * 1.5) * u * 0.9);
        for (let x = Math.round(G.barn.x + G.barn.w + 6 * u) - ri * 4, i = 0; x < W - 4; x += step, i++) plant(T, KINDS[ri][i % 2], x, ry - 1, ctx.stage, seas, now, ri * 31 + i);
      });
      // Korkuluk: çapraz sopa, şapka, yamalı gömlek.
      const sx = scareX, sy = rows[0] - 2;
      for (let j = 0; j < Math.round(22 * u); j++) T.set(sx, sy - j, hex('#7a5a3a'));
      const ay = sy - Math.round(16 * u);
      for (let i = -7; i <= 7; i++) T.set(sx + i, ay, hex('#7a5a3a'));
      for (let j = 1; j < 7; j++) for (let i = -4 + (j > 4 ? 1 : 0); i <= 4 - (j > 4 ? 1 : 0); i++) T.set(sx + i, ay + j, (i + j) % 5 === 0 ? hex('#d8c040') : hex('#4a6aa8'));
      for (let i = -6; i <= 6; i++) T.set(sx + i, ay + 1, hex('#4a6aa8'));
      for (let j = -5; j <= -1; j++) for (let i = -2; i <= 2; i++) T.set(sx + i, ay + j, hex('#e8d090'));
      T.set(sx - 1, ay - 3, hex('#2a2a2a')); T.set(sx + 1, ay - 3, hex('#2a2a2a'));
      for (let i = -4; i <= 4; i++) T.set(sx + i, ay - 6, hex('#8a6a3a'));
      for (let j = 7; j < 10; j++) for (let i = -2; i <= 2; i++) T.set(sx + i, ay - j, hex('#8a6a3a'));
      for (let i = -3; i <= 3; i += 2) T.set(sx + i, ay + 7, hex('#e8d090'));
      // Kargalar: korkuluğun kolunda ve tarlada; ürkünce uçar.
      if (!crows.length) for (let i = 0; i < 3; i++) crows.push({ x: sx - 6 + i * 6, y: ay - 1, fly: 0, home: [sx - 6 + i * 6, ay - 1] });
      for (const c of crows) {
        if (c.fly) { c.x += c.vx; c.y -= 0.4; c.fly--; if (!c.fly) { c.x = c.home[0]; c.y = c.home[1]; c.back = now + 4000; } }
        if (c.back && now < c.back) continue;
        const peck = !c.fly && Math.floor(now / 700 + c.home[0]) % 5 === 0;
        spr(T, c.fly ? (Math.floor(now / 120) % 2 ? ['k...k', '.kkk.', '..k..'] : ['.....', 'kkkkk', '..k..']) : peck ? ['.kk', 'kkkk', '.k.y'] : ['..kk', '.kkky', 'kkk..', '.k...'], Math.round(c.x), Math.round(c.y) - 3, pal({ k: '#1a1a24', y: '#e8a020' }));
      }
      // Sulama damlaları ve yağmur birikintileri.
      for (const d of drops) { d.vy += 0.15; d.y += d.vy; T.blend(d.x, d.y, hex('#a8d8ff'), 0.8); }
      drops = drops.filter((d) => d.y < d.to);
      if (wet(ctx.kind)) for (let i = 0; i < 6; i++) { const px = Math.round(hash(i * 17) * W), py = rows[i % 3] + 2; for (let q = -3; q <= 3; q++) T.blend(px + q, py, mix(ctx.sky[1], hex('#8ab0d0'), 0.5), 0.7); }
      // Kedi ahırın kapısında.
      const catX = G.barn.x + Math.round(G.barn.w / 2) - 5, catY = fence - 14;
      const asleep = dark > 0.75 && !ctx.playing;
      if (asleep) catSleep(T, kit, catX, catY + 6, ctx.coat, { breathe: Math.floor(now / 1600) % 2, rim: hex('#ffcf8a') });
      else catSit(T, kit, catX, catY, ctx.coat, { bob: ctx.bob, tilt: ctx.tilt, tail: ctx.tail, rim: hex('#ffcf8a') });
      T.over(B, dark, warm);
      // Gündüz kelebekler (pixelfx), gece ahır penceresi ve ateş böcekleri pixelfx katmanından.
      if (!ctx.night && (seas === 'spring' || seas === 'summer') && !wet(ctx.kind)) {
        if (!butterflies.length) for (let i = 0; i < 2; i++) butterflies.push({ x: W * (0.5 + i * 0.25), y: rows[0] - 14, ph: i * 3, f: live('butterfly', 5 + i) });
        for (const b of butterflies) { b.x += Math.sin(t * 0.5 + b.ph) * 0.4; b.y = rows[0] - 14 + Math.sin(t * 0.8 + b.ph) * 6; b.f(B, b.x, b.y, 0.6, 4, now); }
      }
      if (dark > 0.3) { const [wx, wy] = G.barn.win; for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) B.set(wx - 1 + i, wy + j, hex('#ffc870')); pointLight(B, wx + 2, wy + 10, 16, hex('#ffc870'), 0.6 * dark); }
      ownPrecip(B, ctx, now);
      clock = ledClock(B, kit, W - 23, 2, now, now < dateUntil);
      if (ctx.beat && Math.random() < 0.3) fx.push({ g: 'note', x: catX + 6, y: catY - 8, life: 20, c: ctx.acc || HEART, vx: 0.1 });
      fx = floaters(B, fx, kit, frame);
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(clock, nx, ny)) { dateUntil = ctx.now + 4000; return; }
      happy = ctx.now + 2500;
      for (let i = 0; i < 26; i++) drops.push({ x: nx - 6 + r() * 12, y: Math.max(2, ny - 18) + r() * 4, vy: r() * 0.4, to: G.rows[2] });
      for (const c of crows) if (!c.fly) { c.fly = 40; c.vx = (r() - 0.3) * 1.6; }
      fx.push({ g: 'heart', x: clamp(nx - 2, 1, W - 6), y: clamp(ny - 8, 1, H - 6), life: 22, c: HEART, vx: 0 });
    }
    return { draw, click, title: 'Bahçe: odak turlarınla büyür, mevsimle değişir · tıkla: sula · saate tıkla: tarih' };
  }

  // ════════════════════════════════════════════════════════════════════════════════════
  // DAĞ TIRMANIŞI: karlı zirveli büyük dağ, zikzak patika; dağcının yüksekliği Claude'un 5 saatlik limitinin
  // kullanılan yüzdesi (bağlı değilse bugünkü ekran süresinin 8 saate oranı). Zirveye varınca bayrak dikilir.
  // Eteklerde ana kamp çadırları ve dua bayrakları, çam ağaçları; yamaçta süzülen bulutlar, kartal; gece kampta ateş.
  // Tıklayınca dağcı el sallar, vadide yankı.
  // ════════════════════════════════════════════════════════════════════════════════════
  function dag(kit) {
    let W = 0, H = 0, B = null, bg = null, T = null, key = '', G = null;

    let fx = [], clock = null, dateUntil = 0, pos = -1, waveUntil = 0, eagle = 0, echo = null;

    function geo() {
      const u = H / 100, px = Math.round(W * 0.6), py = Math.round(H * 0.07), base = Math.round(H * 0.86);
      // Patika: kamp → zirve, yamaçta sağa sola kıvrılır.
      const pts = [], n = 7;
      const camp = [Math.round(W * 0.18), base - 2];
      for (let i = 0; i <= n; i++) {
        const f = i / n, y = Math.round(camp[1] + (py + 3 - camp[1]) * f);
        const half = (y - py) * 1.25, x = i === n ? px : i === 0 ? camp[0] : Math.round(px + (i % 2 ? -1 : 1) * half * (0.55 - f * 0.25));
        pts.push([x, y]);
      }
      const seg = [];
      let total = 0;
      for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); total += l; }
      return { u, px, py, base, pts, seg, total, camp };
    }
    const at = (p) => {
      let d = clamp(p) * G.total;
      for (let i = 0; i < G.seg.length; i++) {
        if (d <= G.seg[i] || i === G.seg.length - 1) { const f = clamp(d / G.seg[i]), a = G.pts[i], b = G.pts[i + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.sign(b[0] - a[0]) || 1]; }
        d -= G.seg[i];
      }
      return G.pts[G.pts.length - 1];
    };
    function build(ctx, seas) {
      bg = Buf(W, H);
      const { u, px, py, base, pts } = G;
      dgrad(bg, 0, W - 1, 0, base, skyCols(ctx.sky), true, true);
      // Arka sıradağlar: dolu silüet, tepede tek sıra açık kenar ve karlı sivri doruklar; uzaktaki daha soluk.
      for (const [yy, col, s, hz2, amp] of [[0.36, '#7a8aaa', 3, 0.55, 16], [0.5, '#4a5a78', 6, 0.3, 12]]) {
        const c = mix(hex(col), ctx.sky[1], hz2), edge = tint(c, 0.25), snow = mix(WHITE, c, 0.25);
        // tepe noktaları: üçgen dağlar
        const peaks = [];
        for (let x = -20, i = 0; x < W + 20; i++) { const w = (14 + hash(s * 31 + i) * 22) * u * 1.4; peaks.push([x + w / 2, H * yy - (0.4 + hash(s * 7 + i) * 0.6) * amp * u, w]); x += w * 0.7; }
        const top = (x) => { let m = H; for (const [cx, cy, w] of peaks) { const d = Math.abs(x - cx) / (w / 2); if (d < 1) m = Math.min(m, cy + d * (H * yy - cy) + noise(x * 0.3, s) * 1.5); } return Math.round(Math.min(m, H * yy)); };
        for (let x = 0; x < W; x++) {
          const t0 = top(x);
          for (let y = t0; y < base; y++) {
            const peakish = t0 < H * yy - amp * u * 0.45;
            let col2 = y === t0 ? edge : y < t0 + 3 && peakish ? snow : c;
            if (y > t0 && (x + y) % 2 === 0 && (y - t0) > (base - t0) * 0.6) col2 = shade(c, 0.1);
            bg.set(x, y, col2);
          }
        }
      }
      // Ana dağ: sırt çizgisi ortada; sol yamaç güneşte, sağ yamaç gölgede; kar başlığının alt kenarı tırtıklı.
      const snowLine = H * (seas === 'winter' ? 0.62 : seas === 'summer' ? 0.32 : 0.44);
      const rock = [hex('#a8927a'), hex('#8a7662'), hex('#6a5a4e'), hex('#4a3e38'), hex('#352c2a')];
      const snowC = [hex('#ffffff'), hex('#e4ecf6'), hex('#b8c6dc'), hex('#90a0bc')];
      for (let y = py; y < base; y++) {
        const half = (y - py) * 1.25 + noise(y * 0.15, 2) * 3 * u;
        const spine = px + Math.round(Math.sin((y - py) * 0.18) * 2.5 * u + (y - py) * 0.38 + noise(y * 0.4, 3) * 2);
        for (let x = Math.round(px - half); x <= Math.round(px + half); x++) {
          if (x < 0 || x >= W) continue;
          const sx = x - spine, lit = sx < 0;
          const jag = noise(x * 0.35, 9) * 7 * u + (hash(Math.floor(x / 3)) < 0.4 ? 2 : 0);
          const sn = y < snowLine + jag - 4 * u;
          const rel = Math.abs(sx) / Math.max(1, half);
          let c;
          if (sn) c = lit ? snowC[rel > 0.8 ? 1 : 0] : snowC[rel < 0.25 ? 2 : 3];
          else {
            // kaya: ışıkta açık, gölgede koyu; sırta yakın en açık / en koyu; dik çatlaklar
            const k = lit ? (rel < 0.3 ? 0 : rel < 0.7 ? 1 : 2) : (rel < 0.3 ? 4 : 3);
            c = rock[k];
            const gully = Math.abs(((x * 0.7 + y * 0.35) % 11) - 5.5) < 0.6 && hash(Math.floor(x / 6) + y) < 0.5;
            if (gully) c = rock[Math.min(4, k + 1)];
            if (y > snowLine + jag && y < snowLine + jag + 2 && hash(x * 3) < 0.6) c = lit ? snowC[1] : snowC[3]; // eriyen kar lekeleri
          }
          if (Math.abs(sx) === 0 && !sn) c = rock[lit ? 0 : 3];
          bg.set(x, y, c);
        }
      }
      // dağın kenar çizgisi (koyu dış hat)
      for (let y = py; y < base; y++) {
        const half = (y - py) * 1.25 + noise(y * 0.15, 2) * 3 * u;
        bg.set(Math.round(px - half) - 1, y, shade(mix(hex('#4a5a78'), ctx.sky[1], 0.3), 0.3));
        bg.set(Math.round(px + half) + 1, y, shade(mix(hex('#4a5a78'), ctx.sky[1], 0.3), 0.3));
      }
      // Patika (kesik çizgi) ve çam ağaçları, kamp.
      for (let i = 1; i < pts.length; i++) line(bg, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], (f) => (Math.floor(f * 40) % 2 ? hex('#d8c8a8') : hex('#b8a888')));
      for (let x = 0; x < W; x++) for (let y = base; y < H; y++) bg.set(x, y, seas === 'winter' ? hex('#e8eef4') : y === base ? hex('#6a9a4a') : hex('#4a7a3a'));
      for (let i = 0; i < 26; i++) {
        const tx = Math.round(hash(i * 13) * W), ty = base + Math.round(hash(i * 7) * (H - base - 2)), th0 = Math.round((6 + hash(i) * 6) * u);
        if (Math.abs(tx - G.camp[0]) < 14 * u) continue;
        for (let j = 0; j < th0; j++) { const w = Math.round((th0 - j) * 0.35); for (let q = -w; q <= w; q++) bg.set(tx + q, ty - j, q < 0 ? hex('#2a5a3a') : hex('#1e4a30')); if (seas === 'winter' && j % 3 === 0 && w > 0) bg.set(tx - w, ty - j, WHITE); }
        bg.set(tx, ty + 1, hex('#4a3020'));
      }
      // çadırlar ve dua bayrakları
      const [cx, cy] = G.camp;
      for (const [ox, col] of [[-10, '#e8701a'], [4, '#e8c030']]) for (let j = 0; j < 6; j++) for (let i = -j; i <= j; i++) bg.set(cx + ox + i, cy - 6 + j, i === 0 && j > 2 ? hex('#3a2a1a') : i < 0 ? hex(col) : shade(hex(col), 0.25));
      for (let x = cx - 14; x <= cx + 14; x++) { const y = cy - 12 + Math.round(Math.sin(((x - cx + 14) / 28) * Math.PI) * 3); bg.set(x, y, hex('#8a7a6a')); if ((x - cx) % 3 === 0) { const c = ['#3a6ad8', '#f4f4f4', '#d83a3a', '#3aa85a', '#f0c030'][Math.abs(x - cx) % 5]; bg.set(x, y + 1, hex(c)); bg.set(x, y + 2, hex(c)); bg.set(x + 1, y + 1, hex(c)); } }
      for (let y = cy - 14; y < cy; y++) { bg.set(cx - 14, y, hex('#5a4a3a')); bg.set(cx + 14, y, hex('#5a4a3a')); }
    }
    function climber(T2, x, y, dir, step, wave) {
      const X = Math.round(x), Y = Math.round(y);
      const P = (i, j, c) => T2.set(dir > 0 ? X - 2 + i : X + 2 - i, Y - 9 + j, c);
      const red = hex('#d83a2a'), pack = hex('#3a5a8a');
      P(1, 0, hex('#e8c030')); P(2, 0, hex('#e8c030')); P(3, 0, hex('#e8c030')); // bere
      P(1, 1, hex('#f0c8a0')); P(2, 1, hex('#f0c8a0')); P(3, 1, hex('#f0c8a0'));
      for (let j = 2; j <= 5; j++) { P(1, j, red); P(2, j, red); P(3, j, shade(red, 0.2)); P(0, j, pack); }
      P(0, 1, pack);
      if (wave) { P(4, 1 - (Math.floor(Date.now() / 200) % 2), hex('#f0c8a0')); P(4, 2, red); } else P(4, 3 + (step % 2), hex('#f0c8a0'));
      // baston
      for (let j = 3; j <= 9; j++) P(5, j, hex('#8a8a8a'));
      const s = step % 2;
      P(1 + s, 6, hex('#2a3448')); P(3 - s, 6, hex('#2a3448')); P(1 + s, 7, hex('#2a3448')); P(3 - s, 7, hex('#2a3448')); P(1 + s, 8, hex('#3a2a1a')); P(3 - s, 8, hex('#3a2a1a'));
    }
    function progress(ctx) {
      const lim = ctx.state?.claude?.limits?.five_hour?.used_percentage;
      if (typeof lim === 'number') return { p: clamp(lim / 100), label: `%${Math.round(lim)}` };
      const secs = (ctx.state?.today || []).reduce((a, x) => a + (x.secs || 0), 0);
      return { p: clamp(secs / (8 * 3600)), label: `${Math.floor(secs / 3600)}S ${Math.floor((secs % 3600) / 60)}DK` };
    }

    function draw(ctx) {
      const { now, frame } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); T = Layer(W, H); G = geo(); key = ''; }
      const dark = darkOf(ctx.c), warm = warmOf(ctx.c), t = now / 1000;
      const seas = ctx.kind === 'snow' ? 'winter' : season(ctx.month);
      const k = [W, H, Math.floor(ctx.c * 4), ctx.kind, seas].join('|');
      if (k !== key) { key = k; build(ctx, seas); grade(bg, dark, warm); }
      B.copy(bg);
      const { u, px, py } = G;
      if (ctx.night) moon(B, Math.round(W * 0.88), Math.round(H * 0.14), Math.round(3.5 * u), ctx.moon, ctx.sky[0]);
      else if (ctx.kind === 'clear' || ctx.kind === 'part') sun(B, Math.round(W * 0.2), Math.round(H * 0.16), Math.round(4.5 * u), hex('#fff4c8'), hex('#ffd98a'));
      stars(B, 0, 0, W, Math.round(H * 0.6), dark, now, 17);
      clouds(B, 0, Math.round(H * 0.04), W, Math.round(H * 0.25), ctx, now, 5, 51, 0.6);
      const { p, label } = progress(ctx);
      pos = pos < 0 ? p : pos + (p - pos) * 0.04;
      const [cx, cy, dir] = at(pos);
      T.clear();
      // Zirvede bayrak (varınca), dağcı.
      if (pos > 0.985) { for (let j = 0; j < 9; j++) T.set(px, py - j, hex('#5a5a5a')); for (let j = 0; j < 4; j++) for (let i = 1; i <= 6 - j; i++) T.set(px + i + Math.round(Math.sin(t * 4 + i) * 0.5), py - 8 + j, i + j < 3 ? WHITE : hex('#e03a2a')); }
      const moving = Math.abs(p - pos) > 0.002;
      climber(T, cx, cy, dir, Math.floor(moving ? now / 200 : now / 900), now < waveUntil || pos > 0.985);
      // Kartal: tepede daireler çizer.
      if (!ctx.night) { eagle += 0.015; const ex = px + Math.cos(eagle) * 28 * u, ey = py + 8 * u + Math.sin(eagle) * 6 * u; spr(T, Math.floor(now / 300) % 2 ? ['kk.kk', '..k..'] : ['.....', 'kkkkk'], Math.round(ex), Math.round(ey), pal({ k: '#3a2a20' })); }
      T.over(B, dark, warm);
      // Önden geçen yamaç bulutu.
      const cl = ((t * 2) % (W + 80)) - 40;
      for (let y = -3; y <= 3; y++) for (let x = -24; x <= 24; x++) if ((x * x) / 576 + (y * y) / 9 < 1) B.blend(cl + x, H * 0.5 + y + Math.sin(x * 0.3) * 1.5, mix(WHITE, ctx.sky[0], dark * 0.7), 0.35 * (1 - (x * x) / 576));
      // Gece kamp ateşi.
      if (dark > 0.3) { const [kx, ky] = G.camp; pointLight(B, kx - 3, ky - 2, 18, hex('#ff9a3a'), dark); for (let i = 0; i < 3; i++) B.set(kx - 4 + i, ky - 2 - (hash(i + Math.floor(now / 150)) < 0.5 ? 1 : 0), hex('#ffb040')); }
      ownPrecip(B, ctx, now);
      // Etiket: dağcının yanında yükseklik.
      const tx = clamp(Math.round(cx + 6), 2, W - textW(label) - 2), ty = clamp(Math.round(cy - 14), 2, H - 8);
      text(B, kit, label, tx, ty, hex('#fff4c0'), hex('#1a1424'));
      if (pos > 0.985) { const s = 'ZIRVE!'; text(B, kit, s, Math.round(px - textW(s) / 2), py + Math.round(10 * u), Math.floor(now / 300) % 2 ? hex('#fff4a0') : hex('#ffb040'), hex('#1a1424')); }
      if (echo && now < echo.until) { const a = (now - echo.t0) / 1500; for (let i = 0; i < 3; i++) if (a > i * 0.3) text(B, kit, 'HEY', Math.round(echo.x + i * 14 * u), Math.round(echo.y - i * 3), mix(WHITE, ctx.sky[1], i * 0.3), hex('#1a1424')); }
      clock = ledClock(B, kit, W - 23, 2, now, now < dateUntil);
      fx = floaters(B, fx, kit, frame);
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(clock, nx, ny)) { dateUntil = ctx.now + 4000; return; }
      waveUntil = ctx.now + 2500;
      const [cx, cy] = at(pos);
      echo = { t0: ctx.now, until: ctx.now + 2200, x: cx + 10, y: cy - 22 };
    }
    return { draw, click, title: 'Dağ tırmanışı: dağcı Claude limitinle (yoksa ekran sürenle) tırmanır · tıkla: el salla · saate tıkla: tarih' };
  }

  PS.register('bahce', bahce);
  PS.register('dag', dag);
  // ════════════════════════════════════════════════════════════════════════════════════
  // KÜTÜPHANE: iki yanda tavana kadar kitaplık, ortada kemerli pencere (dışarıda gerçek gök ve hava; yağmurda
  // camdan damlalar süzülür). Önde masa: mum (pixelfx), sayfaları kendiliğinden dönen açık kitap, hokka ve tüy
  // kalem, buharı tüten çay; kitap yığınının üstünde kedi. Ders saatindeysen açık kitabın başlığında dersin adı.
  // Gündüz pencereden ışık huzmesi ve içinde uçuşan toz, gece mum ışığı. Tıklayınca sayfa çevrilir.
  // ════════════════════════════════════════════════════════════════════════════════════
  const SPINES = ['#7a2a2a', '#2a4a7a', '#3a6a3a', '#8a6a2a', '#5a3a6a', '#2a5a5a', '#9a4a2a', '#3a3a4a', '#a88a4a', '#6a2a3a'].map(hex);
  function kutuphane(kit) {
    let W = 0, H = 0, B = null, bg = null, T = null, key = '', G = null;
    const r = rng(1600);
    let fx = [], clock = null, cal = null, dateUntil = 0, flipAt = 0, dust = [], streaks = [], steam = [], candle = live('candle', 3);

    function geo() {
      const u = H / 100, wx0 = Math.round(W * 0.38), wx1 = Math.round(W * 0.62), wy0 = Math.round(H * 0.08), wy1 = Math.round(H * 0.62), desk = Math.round(H * 0.8);
      return { u, wx0, wx1, wy0, wy1, desk, arc: Math.round((wx1 - wx0) / 2) };
    }
    const inWin = (x, y) => {
      const { wx0, wx1, wy0, wy1, arc } = G, cx = (wx0 + wx1) / 2;
      if (x < wx0 || x > wx1 || y > wy1) return false;
      if (y >= wy0 + arc) return y >= wy0;
      return Math.hypot(x - cx, y - (wy0 + arc)) <= arc;
    };
    function build(ctx) {
      bg = Buf(W, H);
      const { u, wx0, wx1, wy0, wy1, desk } = G;
      // duvar: koyu ahşap lambri
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) bg.set(x, y, (x % 14 === 0) ? hex('#3a2418') : y % 30 === 0 ? hex('#4a2e1e') : hex('#5a3a26'));
      // pencere: dışarısı gök + çatılar
      const sky = skyCols(ctx.sky);
      for (let y = wy0; y <= wy1; y++) for (let x = wx0; x <= wx1; x++) if (inWin(x, y)) bg.sky(x, y, sky[Math.min(3, Math.floor(((y - wy0) / (wy1 - wy0)) * 4 + th(x, y) * 0.6))]);
      const roof = mix(hex('#2a2a3a'), ctx.sky[1], 0.35);
      for (let x = wx0; x <= wx1; x++) { const top = Math.round(wy1 - 6 * u - noise(x * 0.25, 3) * 6 * u - (hash(Math.floor(x / 6)) < 0.3 ? 3 * u : 0)); for (let y = top; y <= wy1; y++) if (inWin(x, y)) bg.set(x, y, (y - top) % 4 === 0 && hash(x * 3 + y) < 0.3 ? mix(roof, hex('#ffc870'), 0.6) : roof); }
      // pencere çerçevesi: kemer, kayıtlar, denizlik
      const fr = hex('#2a1810'), fr2 = hex('#7a5a3a');
      for (let y = wy0 - 3; y <= wy1 + 3; y++) for (let x = wx0 - 3; x <= wx1 + 3; x++) {
        if (inWin(x, y)) continue;
        let near = false;
        for (let d = 1; d <= 3 && !near; d++) for (const [ax, ay] of [[d, 0], [-d, 0], [0, d], [0, -d]]) if (inWin(x + ax, y + ay)) near = true;
        if (near) bg.set(x, y, y < (wy0 + wy1) / 2 ? fr2 : shade(fr2, 0.25));
      }
      const cx = Math.round((wx0 + wx1) / 2);
      for (let y = wy0; y <= wy1; y++) if (inWin(cx, y)) bg.set(cx, y, fr);
      for (let x = wx0; x <= wx1; x++) for (const yy of [Math.round(wy0 + (wy1 - wy0) * 0.45), Math.round(wy0 + (wy1 - wy0) * 0.75)]) if (inWin(x, yy)) bg.set(x, yy, fr);
      for (let x = wx0 - 5; x <= wx1 + 5; x++) { bg.set(x, wy1 + 3, hex('#9a7a5a')); bg.set(x, wy1 + 4, hex('#6a4a32')); }
      // kitaplıklar: raflar ve kitaplar
      const shelves = (x0, x1) => {
        for (let y = 0; y < desk; y++) for (let x = x0; x <= x1; x++) bg.set(x, y, x === x0 || x === x1 ? hex('#3a2416') : hex('#2a1a10'));
        const sh = Math.round(14 * u);
        for (let sy = Math.round(4 * u) + sh; sy < desk; sy += sh) {
          for (let x = x0; x <= x1; x++) { bg.set(x, sy, hex('#8a5a34')); bg.set(x, sy + 1, hex('#5a3a22')); }
          let x = x0 + 2;
          while (x < x1 - 2) {
            const k = Math.floor(hash(x * 7 + sy) * 1000);
            if (hash(k) < 0.07) { // küçük eşya: kum saati, bitki, kafatası yerine küre
              const kind = k % 3;
              if (kind === 0) spr(bg, ['kkkk', '.yy.', '..y.', '.yy.', 'kkkk'], x, sy - 5, pal({ k: '#8a6a3a', y: '#e8c870' }));
              else if (kind === 1) spr(bg, ['.g.g', 'gggg', '.gg.', '.tt.', '.tt.'], x, sy - 5, pal({ g: '#4a8a3a', t: '#b8603a' }));
              else spr(bg, ['.bb.', 'bgbb', 'bbgb', '.bb.', '.kk.'], x, sy - 5, pal({ b: '#3a6aa8', g: '#5a9a4a', k: '#8a6a3a' }));
              x += 6; continue;
            }
            const bw = 2 + (k % 3), bh = Math.round(sh * (0.55 + hash(k * 3) * 0.35)), c = SPINES[k % SPINES.length], lean = hash(k * 5) < 0.06;
            for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
              const xx = x + i + (lean ? Math.floor(j / 4) : 0);
              let col = i === 0 ? tint(c, 0.12) : i === bw - 1 ? shade(c, 0.25) : c;
              if ((j === 2 || j === bh - 3) && k % 3 === 0) col = hex('#d8b860');
              bg.set(xx, sy - 1 - j, col);
            }
            x += bw + (hash(k * 9) < 0.15 ? 1 : 0);
          }
        }
      };
      shelves(0, Math.round(W * 0.3)); shelves(Math.round(W * 0.7), W - 1);
      // masa
      for (let y = desk; y < H; y++) for (let x = 0; x < W; x++) bg.set(x, y, y === desk ? hex('#a8784a') : y === desk + 1 ? hex('#8a5a34') : (x + y * 3) % 23 === 0 ? hex('#5a3420') : hex('#6a4028'));
      // hokka ve tüy kalem, kitap yığını
      const ix = Math.round(W * 0.66), iy = desk;
      spr(bg, ['.kk.', 'kkkk', 'kkkk'], ix, iy - 3, pal({ k: '#1a1a2a' }));
      for (let j = 0; j < 10; j++) bg.set(ix + 2 + Math.floor(j / 3), iy - 3 - j, j > 5 ? hex('#f0f0f4') : hex('#d8d8e0'));
      const sx = Math.round(W * 0.76);
      for (let b = 0; b < 4; b++) { const c = SPINES[(b * 3) % SPINES.length], w = Math.round(22 * u) - b * 2, bx = sx + b; for (let j = 0; j < 3; j++) for (let i = 0; i < w; i++) bg.set(bx + i, desk - 1 - b * 3 - j, j === 0 ? tint(c, 0.15) : i === 0 || i === w - 1 ? shade(c, 0.3) : j === 1 ? hex('#e8e0c8') : c); }
      G.stackTop = desk - 13; G.stackX = sx + 3;
    }
    // Açık kitap: iki sayfa, satırlar; çevrilen sayfa yay çizer.
    function book(T2, ctx, now) {
      const { u, desk } = G, w = Math.round(28 * u), h = Math.round(13 * u), cx = Math.round(W * 0.5), y0 = desk - h + 2;
      const paper = hex('#f0e6cc'), paper2 = hex('#d8ccae'), ink = hex('#7a6a5a');
      for (let j = 0; j < h; j++) for (let i = -w; i <= w; i++) {
        const curve = Math.round((Math.abs(i) / w) ** 2 * -2);
        T2.set(cx + i, y0 + j + curve, Math.abs(i) < 2 ? paper2 : j === h - 1 ? hex('#8a2a2a') : paper);
      }
      const head = ctx.state?.classes?.current?.short || ctx.state?.classes?.current?.name || '';
      if (head) text(T2, kit, String(head).slice(0, 8), cx - w + 4, y0 + 2, hex('#8a2a2a'));
      for (let side = -1; side <= 1; side += 2) for (let l = 0; l < 5; l++) {
        const ly = y0 + (head && side < 0 ? 9 : 3) + l * 3;
        if (ly > y0 + h - 3) break;
        for (let i = 4; i < w - 3; i++) if (hash(i * 7 + l * 31 + side + Math.floor(flipAt / 1000)) < 0.8) T2.set(cx + side * i, ly, ink);
      }
      // dönen sayfa
      const a = (now - flipAt) / 900;
      if (a >= 0 && a < 1) {
        const ang = a * Math.PI;
        for (let i = 0; i < w; i++) {
          const x = Math.round(cx + Math.cos(ang) * i), lift = Math.round(Math.sin(ang) * i * 0.45);
          for (let j = 0; j < h - 1; j++) T2.set(x, y0 + j - lift, a < 0.5 ? paper : paper2);
        }
      }
    }

    function draw(ctx) {
      const { now, frame } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); T = Layer(W, H); G = geo(); key = ''; dust = Array.from({ length: 26 }, () => ({ x: r(), y: r(), ph: r() * 9 })); }
      const dark = darkOf(ctx.c), warm = warmOf(ctx.c), t = now / 1000;
      const k = [W, H, Math.floor(ctx.c * 4), ctx.kind].join('|');
      if (k !== key) { key = k; build(ctx); grade(bg, Math.max(dark, 0.25) * 0.9, warm); }
      B.copy(bg);
      const { u, wx0, wx1, wy0, wy1, desk } = G;
      if (ctx.night) moon(B, Math.round(wx0 + (wx1 - wx0) * 0.7), wy0 + Math.round(12 * u), Math.round(3 * u), ctx.moon, ctx.sky[0]);
      stars(B, wx0, wy0, wx1, wy1, dark, now, 19);
      clouds(B, wx0, wy0 + 4, wx1, Math.round((wy0 + wy1) / 2), ctx, now, 3, 61, 0.5);
      // Camda süzülen damlalar.
      if (wet(ctx.kind)) {
        if (streaks.length < 14 && r() < 0.3) streaks.push({ x: wx0 + r() * (wx1 - wx0), y: wy0 + r() * 10, v: 0.2 + r() * 0.5 });
        for (const s of streaks) { s.y += s.v; for (let j = 0; j < 3; j++) if (inWin(Math.round(s.x), Math.round(s.y - j))) B.blend(s.x, s.y - j, hex('#e0ecff'), 0.5 - j * 0.15); }
        streaks = streaks.filter((s) => s.y < wy1);
      }
      T.clear();
      book(T, ctx, now);
      // çay fincanı
      const tx = Math.round(W * 0.34), ty = desk;
      spr(T, ['.wwwwww..', 'wttttttww', 'wttttttw.w', '.wwwwww.w.', '..wwww...'.slice(0, 9)].map((s) => s.padEnd(10, '.')), tx, ty - 5, pal({ w: '#f0ece4', t: '#8a3a1a' }));
      for (let i = -2; i < 10; i++) T.set(tx + i, ty - 1 + 1, hex('#e0dcd4'));
      // kedi kitap yığınında
      const catX = G.stackX, catY = G.stackTop - 6;
      if (dark > 0.6 && !ctx.playing) catSleep(T, kit, catX, catY + 6, ctx.coat, { breathe: Math.floor(now / 1600) % 2, rim: hex('#ffcf8a') });
      else catSit(T, kit, catX + 2, catY - 1, ctx.coat, { bob: ctx.bob, tilt: ctx.tilt, tail: ctx.tail, rim: hex('#ffcf8a') });
      T.over(B, Math.max(dark, 0.25) * 0.9, warm);
      // Gündüz pencereden huzme ve toz; gece mum ışığı.
      const day = 1 - dark;
      if (day > 0.2 && !wet(ctx.kind)) {
        for (let y = wy1; y < H; y++) { const off = (y - wy1) * 0.8; for (let x = Math.round(wx0 + off); x < wx1 + off; x++) B.blend(x, y, hex('#fff4d0'), 0.07 * day * (th(x, y) + 0.5)); }
        for (const d of dust) { const x = wx0 + d.x * (wx1 - wx0) + (d.y * (H - wy1)) * 0.8 + Math.sin(t * 0.4 + d.ph) * 3, y = wy1 + d.y * (H - wy1 - 4) + Math.sin(t * 0.3 + d.ph * 2) * 2; B.blend(x, y, hex('#fffbe8'), 0.6 * day); }
      }
      const cx0 = Math.round(W * 0.38) - Math.round(14 * u), cy0 = desk;
      for (let j = 0; j < Math.round(7 * u); j++) for (let i = 0; i < 3; i++) B.set(cx0 + i, cy0 - 1 - j, i === 0 ? hex('#fff8e8') : i === 2 ? hex('#d8d0c0') : hex('#f0e8d8'));
      for (let i = -2; i < 5; i++) B.set(cx0 + i, cy0 - 1, hex('#b8903a'));
      const flame = Math.min(1, 0.35 + dark);
      pointLight(B, cx0 + 1, cy0 - 10, 50, hex('#ffb860'), flame, 0.9);
      if (dark > 0.3) { pointLight(B, cx0 + 1, cy0 - 6, 30, hex('#ffc070'), dark, 1); pointLight(B, cx0 + 1, cy0 - 4, 14, hex('#ffd890'), dark, 1); }
      if (!candle(B, cx0 + 1, cy0 - Math.round(7 * u), 1, 3, now)) { B.set(cx0 + 1, cy0 - 8 - Math.round(7 * u) + 7, hex('#ffd27a')); }
      // çay buharı
      if (frame % 3 === 0) steam.push({ x: tx + 3 + r() * 3, y: ty - 6, life: 22 });
      for (const s of steam) { s.life--; s.y -= 0.28; s.x += Math.sin(t * 3 + s.y * 0.5) * 0.2; B.blend(s.x, s.y, WHITE, 0.3 * (s.life / 22)); }
      steam = steam.filter((s) => s.life > 0);
      // otomatik sayfa çevirme
      if (now - flipAt > 9000 + hash(Math.floor(now / 9000)) * 6000) flipAt = now;
      cal = calLeaf(B, kit, wx1 + 6, wy0 + 4, ctx);
      clock = ledClock(B, kit, Math.round(W * 0.3) - 22, desk - 11, now, now < dateUntil);
      if (ctx.beat && Math.random() < 0.3) fx.push({ g: 'note', x: catX + 6, y: catY - 8, life: 20, c: ctx.acc || HEART, vx: 0.1 });
      fx = floaters(B, fx, kit, frame);
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(clock, nx, ny) || inRect(cal, nx, ny)) { dateUntil = ctx.now + 4000; return; }
      flipAt = ctx.now;
      fx.push({ g: 'heart', x: G.stackX + 4, y: G.stackTop - 14, life: 22, c: HEART, vx: 0 });
    }
    return { draw, click, title: 'Kütüphane: ders saatinde açık kitapta dersin adı · tıkla: sayfa çevir · saate tıkla: tarih' };
  }

  // ════════════════════════════════════════════════════════════════════════════════════
  // DENİZALTI: perçinli bölme, büyük ve küçük lomboz. Denizaltı yavaşça dalıp çıkar (derinlik göstergesi):
  // sığda ışık huzmeleri ve balık sürüleri, derinde karanlık, kar gibi yağan parçacıklar, fener balığı, denizanası.
  // Dipte yosunlar, kayalar ve geçip giden batık gemi; ara sıra dev balina süzülür. Panelde sonar ve LED saat.
  // Gece iç ışıklar kırmızıya döner. Tıklayınca sonar çalar, balıklar dağılır, balina gelir.
  // ════════════════════════════════════════════════════════════════════════════════════
  function denizalti(kit) {
    let W = 0, H = 0, B = null, bg = null, T = null, key = '', G = null;
    const r = rng(20000);
    let fx = [], clock = null, dateUntil = 0, snow = [], whale = null, nextWhale = Date.now() + 25000, ping = -1e9, bubbles = [], school = live('fishSchool', 8), jelly = live('jellyfish', 9);

    function geo() {
      const u = H / 100;
      return { u, p1: { x: Math.round(W * 0.36), y: Math.round(H * 0.47), r: Math.round(H * 0.38) }, p2: { x: Math.round(W * 0.72), y: Math.round(H * 0.36), r: Math.round(H * 0.17) }, panel: Math.round(H * 0.7) };
    }
    const inP = (x, y) => { for (const p of [G.p1, G.p2]) if (Math.hypot(x - p.x, y - p.y) <= p.r) return p; return null; };
    function build(redNight) {
      bg = Buf(W, H);
      const { p1, p2, panel } = G;
      const plate = [hex('#2a4a4e'), hex('#3a5e62'), hex('#4a7276'), hex('#1a3236')];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const px = x % 30, pyy = y % 20;
        let c = plate[1];
        if (px === 0 || pyy === 0) c = plate[3]; else if (px === 1 || pyy === 1) c = plate[2];
        if ((px === 4 || px === 26) && (pyy === 4 || pyy === 16)) c = plate[2];
        if (hash(x * 13 + y * 7) < 0.03) c = mix(c, plate[0], 0.6);
        bg.set(x, y, c);
      }
      // borular (üstte ve sağda)
      for (let x = 0; x < W; x++) { bg.set(x, 3, hex('#8a6a3a')); bg.set(x, 4, hex('#c89a4a')); bg.set(x, 5, hex('#6a4a2a')); if (x % 40 === 10) for (let j = 2; j < 7; j++) bg.set(x, j, hex('#5a5a62')); }
      for (let y = 6; y < panel; y++) { bg.set(W - 8, y, hex('#6a6a72')); bg.set(W - 7, y, hex('#9a9aa2')); bg.set(W - 6, y, hex('#4a4a52')); }
      // lombozlar: pirinç çerçeve ve cıvatalar
      for (const p of [p1, p2]) {
        for (let y = -p.r - 6; y <= p.r + 6; y++) for (let x = -p.r - 6; x <= p.r + 6; x++) {
          const d = Math.hypot(x, y);
          if (d <= p.r || d > p.r + 5) continue;
          bg.set(p.x + x, p.y + y, d > p.r + 4 ? hex('#3a2a14') : y < -x * 0.3 ? hex('#e8c060') : d > p.r + 2 ? hex('#a88030') : hex('#c89a40'));
        }
        for (let a = 0; a < TAU; a += TAU / 10) { const x = Math.round(p.x + Math.cos(a) * (p.r + 3)), y = Math.round(p.y + Math.sin(a) * (p.r + 3)); bg.set(x, y, hex('#fff0b0')); bg.set(x + 1, y + 1, hex('#6a4a1a')); }
      }
      // panel: sonar ekranı, derinlik göstergesi
      for (let y = panel; y < H; y++) for (let x = 0; x < W; x++) bg.set(x, y, y === panel ? hex('#7a8a8e') : y === panel + 1 ? hex('#5a6a6e') : hex('#2a3438'));
      G.sonar = { x: Math.round(W * 0.66), y: panel + Math.round((H - panel) / 2) + 1, r: Math.round((H - panel) / 2) - 3 };
      G.gauge = { x: Math.round(W * 0.84), y: G.sonar.y, r: G.sonar.r - 1 };
      for (const g of [G.sonar, G.gauge]) for (let y = -g.r - 1; y <= g.r + 1; y++) for (let x = -g.r - 1; x <= g.r + 1; x++) { const d = Math.hypot(x, y); if (d <= g.r + 1) bg.set(g.x + x, g.y + y, d > g.r ? hex('#c89a40') : g === G.sonar ? hex('#0a2a1a') : hex('#e8e4d8')); }
      for (let i = 0; i < 6; i++) { const lx = Math.round(W * 0.08) + i * 6; bg.set(lx, panel + 5, hex('#1a1a1a')); bg.set(lx + 1, panel + 5, hex('#1a1a1a')); }
      if (redNight) { grade(bg, 0.5, 0); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!inP(x, y)) bg.blend(x, y, hex('#ff3a2a'), 0.08); }
    }
    function sea(B2, depth, now, dark) {
      const t = now / 1000, { u } = G;
      const shallow = clamp(1 - depth / 120), top = mix(hex('#04101e'), mix(hex('#2a8ab0'), hex('#0e3a5a'), dark * 0.7), shallow), bot = mix(hex('#020810'), mix(hex('#0e4a6a'), hex('#08202e'), dark * 0.7), shallow);
      for (const p of [G.p1, G.p2]) for (let y = p.y - p.r; y <= p.y + p.r; y++) for (let x = p.x - p.r; x <= p.x + p.r; x++) {
        if (Math.hypot(x - p.x, y - p.y) > p.r) continue;
        const f = (y - (p.y - p.r)) / (2 * p.r);
        B2.sky(x, y, f + th(x, y) * 0.25 > 0.6 ? bot : mix(top, bot, f * 0.6));
      }
      // ışık huzmeleri (sığda, gündüz)
      if (shallow > 0.3 && dark < 0.7) for (let i = 0; i < 4; i++) {
        const bx = G.p1.x - G.p1.r + ((i * 37 + t * 3) % (G.p1.r * 2 + 20)) - 10;
        for (let y = G.p1.y - G.p1.r; y < G.p1.y + G.p1.r; y++) { const x = Math.round(bx + (y - G.p1.y) * 0.35); for (let q = 0; q < 3; q++) if (inP(x + q, y)) B2.blend(x + q, y, hex('#c8f0ff'), 0.07 * shallow * (1 - dark)); }
      }
      // dip: kayalar, yosunlar, batık gemi (yavaşça kayar)
      const floorY = (x) => Math.round(G.p1.y + G.p1.r * 0.62 + noise((x + t * 2) * 0.08, 4) * 6 * u - (1 - clamp((depth - 30) / 60)) * 30 * u);
      for (let x = G.p1.x - G.p1.r; x <= G.p1.x + G.p1.r; x++) {
        const fy = floorY(x);
        for (let y = fy; y <= G.p1.y + G.p1.r; y++) if (inP(x, y)) B2.set(x, y, mix(hex('#5a5040'), bot, 0.5 + (y - fy) * 0.03));
        const kx = Math.floor(x + t * 2);
        if (hash(kx * 3) < 0.12) for (let j = 0; j < 4 + hash(kx) * 10; j++) { const yy = fy - j, xx = x + Math.round(Math.sin(t * 1.5 + j * 0.4 + kx) * (j / 6)); if (inP(xx, yy)) B2.set(xx, yy, mix(hex('#3a7a3a'), bot, 0.4)); }
      }
      const wreckX = Math.round(G.p1.x + G.p1.r - ((t * 2) % (G.p1.r * 6)));
      const wy = floorY(wreckX) + 2;
      for (let j = 0; j < 9; j++) for (let i = -12 + Math.floor(j / 2); i <= 14 - j; i++) if (inP(wreckX + i, wy - j)) B2.set(wreckX + i, wy - j, mix(hex('#4a3a2a'), bot, 0.45));
      for (let j = 0; j < 18; j++) if (inP(wreckX + 2, wy - 9 - j)) B2.set(wreckX + 2, wy - 9 - j, mix(hex('#4a3a2a'), bot, 0.45));
    }

    function draw(ctx) {
      const { now, frame } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); T = Layer(W, H); G = geo(); key = ''; snow = Array.from({ length: 60 }, () => ({ x: r() * W, y: r() * H, v: 0.05 + r() * 0.1 })); }
      const dark = darkOf(ctx.c), t = now / 1000, redNight = ctx.hour >= 23 || ctx.hour < 6.5;
      const k = [W, H, redNight].join('|');
      if (k !== key) { key = k; build(redNight); }
      B.copy(bg);
      const depth = 60 + Math.sin(t / 90) * 50;
      sea(B, depth, now, dark);
      const { p1 } = G;
      // Canlılar: balık sürüsü (sığda), denizanası, fener balığı (derinde), balina.
      if (depth < 80) school(B, p1.x + Math.sin(t * 0.2) * p1.r * 0.4 + (now - ping < 3000 ? (now - ping) / 30 : 0), p1.y - p1.r * 0.25, 0.8, 2, now);
      jelly(B, G.p2.x + Math.sin(t * 0.3) * 6, G.p2.y + Math.cos(t * 0.25) * 4, 0.9, 4, now);
      if (depth > 70) {
        const ax = Math.round(p1.x - p1.r * 0.5 + ((t * 4) % (p1.r * 2.2))), ay = Math.round(p1.y + Math.sin(t * 0.7) * 6);
        spr(B, ['......l...', '.....k....', '..kkkkkk..', '.kkKKkkkk.', 'kkwkkkkkkkk', 'kktkkkkkk.', '.kkkkkkk..'], ax, ay - 4, pal({ k: '#2a2a3a', K: '#3a3a4a', w: '#ffffff', t: '#e8e8f0', l: '#8affd0' }));
        glow(B, ax + 6, ay - 4, hex('#8affd0'), 0.9, 3);
      }
      if (!whale && now > nextWhale) { whale = { x: p1.x + p1.r + 50, y: p1.y - p1.r * 0.2 }; nextWhale = now + 90000 + r() * 120000; }
      if (whale) {
        whale.x -= 0.25;
        const wx = whale.x, wy = whale.y + Math.sin(t * 0.5) * 3, L = p1.r * 1.6;
        for (let i = 0; i < L; i++) {
          const f = i / L, hh = Math.sin(Math.min(1, f * 1.4) * Math.PI) * p1.r * 0.28 * (f < 0.85 ? 1 : (1 - f) * 6);
          for (let j = -hh; j <= hh * 0.7; j++) { const X = Math.round(wx + i), Y = Math.round(wy + j); if (inP(X, Y)) B.set(X, Y, j > hh * 0.2 ? hex('#8a9aa8') : mix(hex('#2a3a4e'), hex('#1a2838'), f)); }
        }
        for (let j = -6; j <= 6; j++) for (let i = 0; i < 5 - Math.abs(j) / 2; i++) { const X = Math.round(wx + L + i), Y = Math.round(wy - 4 + j); if (inP(X, Y)) B.set(X, Y, hex('#2a3a4e')); }
        if (inP(Math.round(wx + 8), Math.round(wy - 2))) B.set(wx + 8, wy - 2, hex('#e8eef4'));
        if (wx + L + 8 < p1.x - p1.r) whale = null;
      }
      // kar gibi parçacıklar ve kabarcıklar
      for (const s of snow) { s.y += s.v; if (s.y > H) s.y = 0; if (inP(Math.round(s.x), Math.round(s.y))) B.blend(s.x, s.y, hex('#d8e8f0'), 0.25 + clamp(depth / 120) * 0.4); }
      if (frame % 5 === 0) bubbles.push({ x: p1.x - p1.r * 0.6 + r() * p1.r * 1.2, y: p1.y + p1.r, v: 0.4 + r() * 0.4 });
      for (const b of bubbles) { b.y -= b.v; b.x += Math.sin(t * 3 + b.y * 0.2) * 0.2; if (inP(Math.round(b.x), Math.round(b.y))) { B.blend(b.x, b.y, WHITE, 0.6); B.blend(b.x + 1, b.y - 1, WHITE, 0.3); } }
      bubbles = bubbles.filter((b) => b.y > p1.y - p1.r);
      // camda yansıma
      for (const p of [G.p1, G.p2]) for (let i = 0; i < p.r * 0.6; i++) { const a = Math.PI * 1.15 + (i / (p.r * 0.6)) * 0.6; B.blend(p.x + Math.cos(a) * (p.r - 3), p.y + Math.sin(a) * (p.r - 3), WHITE, 0.25); }
      // Sonar: dönen tarama, yankılar; derinlik ibresi.
      const S2 = G.sonar, sweep = t * 2;
      for (let q = 0; q < 18; q++) { const a = sweep - q * 0.05; for (let d = 1; d < S2.r; d++) B.blend(S2.x + Math.cos(a) * d, S2.y + Math.sin(a) * d, hex('#3aff8a'), 0.5 * (1 - q / 18)); }
      for (let i = 0; i < 4; i++) { const a = hash(i + Math.floor(t / 6)) * TAU, d = hash(i * 7 + Math.floor(t / 6)) * (S2.r - 2); if (((sweep - a) % TAU + TAU) % TAU < 1.5) B.set(S2.x + Math.cos(a) * d, S2.y + Math.sin(a) * d, hex('#aaffcc')); }
      const pr = (now - ping) / 40;
      if (pr < S2.r) for (let a = 0; a < TAU; a += 0.15) B.blend(S2.x + Math.cos(a) * pr, S2.y + Math.sin(a) * pr, hex('#aaffcc'), 0.8);
      const Gg = G.gauge, ga = Math.PI * 0.8 + clamp(depth / 120) * Math.PI * 1.4;
      for (let d = 0; d < Gg.r - 1; d++) B.set(Gg.x + Math.cos(ga) * d, Gg.y + Math.sin(ga) * d, hex('#c03a2a'));
      text(B, kit, `${Math.round(depth)}M`, Gg.x - Gg.r - 18, Gg.y - 2, hex('#e8c060'));
      // panel ışıkları
      for (let i = 0; i < 6; i++) { const on = Math.sin(t * 2 + i * 1.3) > (ctx.beat ? -0.5 : 0); B.set(Math.round(W * 0.08) + i * 6, G.panel + 5, on ? [hex('#ff5a5a'), hex('#5aff8a'), hex('#ffd25a')][i % 3] : hex('#2a2a2a')); }
      // kedi panelin üstünde
      T.clear();
      const catX = Math.round(W * 0.06), catY = G.panel - 12;
      if (!ctx.playing && ctx.night) catSleep(T, kit, catX, catY + 6, ctx.coat, { breathe: Math.floor(now / 1600) % 2, rim: hex('#8ad0e0') });
      else catSit(T, kit, catX, catY, ctx.coat, { bob: ctx.bob, tilt: ctx.tilt, tail: ctx.tail, rim: hex('#8ad0e0') });
      T.over(B, redNight ? 0.4 : 0.1, 0);
      clock = ledClock(B, kit, Math.round(W * 0.42), G.panel + 5, now, now < dateUntil);
      if (ctx.beat && Math.random() < 0.3) fx.push({ g: 'note', x: catX + 6, y: catY - 8, life: 20, c: ctx.acc || HEART, vx: 0.1 });
      fx = floaters(B, fx, kit, frame);
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(clock, nx, ny)) { dateUntil = ctx.now + 4000; return; }
      ping = ctx.now;
      if (!whale) nextWhale = ctx.now + 1500;
      fx.push({ g: 'heart', x: Math.round(W * 0.06) + 3, y: G.panel - 18, life: 22, c: HEART, vx: 0 });
    }
    return { draw, click, title: 'Denizaltı: tıkla, sonar çalsın (balina gelir) · saate tıkla: tarih' };
  }

  PS.register('kutuphane', kutuphane);
  PS.register('denizalti', denizalti);
  // scenes4.js (panoramalar, gezgin) aynı parçaları kullanır.
  PS.lib3 = { stars, clouds, glow, Layer, person, newPerson, ownPrecip, wetReflect, live };
})();
