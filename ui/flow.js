// Masa duvar kağıdı: tarz (motif) × tema (renk paleti), saate ve havaya göre.
(() => {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t);
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const css = (c, a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`;

  // Saat: zemin koyu, zemin açık, şerit koyu, şerit açık, parıltı
  const KEYS = [
    [0, '#070a22', '#141c52', '#26358f', '#5f7de8', '#7fe0ea'],
    [5, '#0b0e2c', '#272763', '#4a3fa8', '#a58bf0', '#ffb3cf'],
    [7, '#34408f', '#9a8fe0', '#c56fae', '#ffc0b3', '#fff0d2'],
    [10, '#0d57c4', '#6fbcf8', '#0f62d8', '#6cc4ff', '#effaff'],
    [15, '#0c50bd', '#67b3f6', '#1565dc', '#7fd0ff', '#fff4fa'],
    [18, '#3a1d80', '#d9598f', '#b02f8e', '#ff8d5e', '#ffe0a0'],
    [20, '#141244', '#46278c', '#6a2fa6', '#e0568f', '#ffb08a'],
    [22, '#080b28', '#1a1c5c', '#2b2e96', '#6a5ae0', '#58d6e0'],
    [24, '#070a22', '#141c52', '#26358f', '#5f7de8', '#7fe0ea'],
  ].map(([h, ...c]) => ({ h, c: c.map(hex) }));

  // Koyu tema: gün boyu karanlık kalır, saatle yalnızca şeritlerin tonu kayar.
  const DARK = [
    [0, '#04050a', '#0a0d1a', '#141a36', '#283368', '#5a7cb4'],
    [6, '#05050b', '#0e0d1d', '#1d1838', '#382c66', '#8c76b8'],
    [12, '#04060b', '#0a101d', '#12203a', '#223e68', '#6a94c0'],
    [18, '#06050b', '#120b1b', '#26132f', '#4f2756', '#b07a96'],
    [24, '#04050a', '#0a0d1a', '#141a36', '#283368', '#5a7cb4'],
  ].map(([h, ...c]) => ({ h, c: c.map(hex) }));

  // Ek temalar: koyu zeminli (kartlar koyu temadaki gibi), saatle şerit tonu ve parıltı kayar.
  // Kimlikler store.js THEMES ve index.html'deki seçimle aynı olmalı (test denetler).
  const day = (rows) => rows.concat([[24, ...rows[0].slice(1)]]).map(([h, ...c]) => ({ h, c: c.map(hex) }));
  const PALETTES = {
    flow: KEYS,
    dark: DARK,
    ocean: day([
      [0, '#02080d', '#061a24', '#0b3344', '#1d6f80', '#5fc4c8'],
      [7, '#041019', '#0c2c3a', '#11506a', '#3a9fb0', '#a8ece4'],
      [13, '#03111c', '#0b3346', '#0f5c78', '#34b0c4', '#c8fbf2'],
      [19, '#050b16', '#10203a', '#173f66', '#3d7fa8', '#f2c79a'],
    ]),
    ember: day([
      [0, '#070403', '#140a06', '#3a1608', '#8a3a12', '#e09a4a'],
      [8, '#080504', '#1a0e07', '#4a1e0a', '#a9521a', '#f5c27a'],
      [14, '#080504', '#1c1008', '#55260c', '#c0661e', '#ffd99a'],
      [19, '#070303', '#1a0907', '#4f160c', '#b8401c', '#ffb070'],
    ]),
    forest: day([
      [0, '#030705', '#08140d', '#0f2a1b', '#2a5a3a', '#8ec9a0'],
      [7, '#040806', '#0c1c12', '#173b25', '#4a7f48', '#e6e2a8'],
      [13, '#040906', '#0d2014', '#1a472b', '#4f9a5a', '#d8f0b0'],
      [19, '#050706', '#14180f', '#2e3a1c', '#7a7a34', '#f0c890'],
    ]),
    aurora: day([
      [0, '#03040b', '#081024', '#0e3a3f', '#3ec28e', '#c4a6ff'],
      [8, '#04060c', '#0b1428', '#163049', '#3d8ea0', '#b8e8ff'],
      [16, '#05050d', '#120f2c', '#2b2356', '#5a6ad0', '#9ff0d0'],
      [21, '#03040b', '#0a0f26', '#103e44', '#45d39a', '#d0a0ff'],
    ]),
    rose: day([
      [0, '#08040a', '#1a0a1a', '#3d1230', '#8a3460', '#e8a0b0'],
      [8, '#0a0508', '#241020', '#5a1e3c', '#c0567a', '#ffd0c0'],
      [14, '#0b0609', '#2a1224', '#6a2444', '#d86a88', '#ffe2d2'],
      [19, '#0a0408', '#26091c', '#621a3a', '#e0606a', '#ffc08a'],
    ]),
    mono: day([
      [0, '#050506', '#0e0f12', '#1c1e24', '#3a3e48', '#aab0bc'],
      [12, '#060607', '#121317', '#24272e', '#4a4f5a', '#d6dae2'],
    ]),
    dusk: day([
      [0, '#0a0612', '#1a0d26', '#4a1a44', '#a0405a', '#f0a070'],
      [8, '#0c0710', '#26112a', '#6a2650', '#e0685a', '#ffd08a'],
      [14, '#0d0812', '#2c1430', '#7a2e58', '#f07a5a', '#ffe0a0'],
      [19, '#0b0510', '#2a0e28', '#74204c', '#f0604a', '#ffc070'],
    ]),
    lavender: day([
      [0, '#06050e', '#141230', '#2e2866', '#6a5ec0', '#cfc4ff'],
      [8, '#08070f', '#1c1838', '#3e3684', '#8a7ee0', '#e8e0ff'],
      [14, '#090810', '#201c40', '#463e90', '#9a8ef0', '#f2ecff'],
      [19, '#08060f', '#1e1636', '#4a3080', '#a070d0', '#ffd0f0'],
    ]),
    sand: day([
      [0, '#080604', '#1a140c', '#40301c', '#8a6a40', '#e0c290'],
      [8, '#0a0805', '#241a10', '#5a4226', '#b88a52', '#f6e2b8'],
      [14, '#0b0905', '#2a2012', '#6a4e2c', '#cca066', '#fff0cc'],
      [19, '#0a0604', '#26160c', '#62381e', '#c47a44', '#ffd09a'],
    ]),
    mint: day([
      [0, '#030807', '#0a1c19', '#10403a', '#36a088', '#b8f0e0'],
      [8, '#040a09', '#0c241f', '#14544a', '#4fc0a0', '#d0fff0'],
      [14, '#040b0a', '#0e2a24', '#186052', '#5ad0ae', '#e0fff6'],
      [19, '#040908', '#10221e', '#1e4e48', '#5ab0a0', '#f0e0c0'],
    ]),
  };

  function palette(hour, theme) {
    const keys = PALETTES[theme] || DARK;
    let i = 0;
    while (keys[i + 1].h <= hour && i < keys.length - 2) i++;
    const a = keys[i], b = keys[i + 1];
    const t = ease(clamp((hour - a.h) / (b.h - a.h)));
    return a.c.map((col, k) => mix(col, b.c[k], t));
  }

  // ── Arka plan tarzları ──
  // Her tarz aynı 5 renkli paleti (deep, soft, inkA, inkB, shine) kullanır; renk temayla ve saatle değişir.
  // Kimlikler store.js WALL_STYLES ile aynı olmalı (test denetler). Rastgelelik sabit tohumlu: her çizim aynı görünür.
  const TAU = Math.PI * 2;

  function seeded(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Değer gürültüsü (0..1) ve katmanlı hâli.
  function hash2(x, y, s) {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function noise(x, y, s = 1) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = ease(xf), v = ease(yf);
    const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }
  function fbm(x, y, s = 1, oct = 4) {
    let sum = 0, amp = 0.5, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) { sum += amp * noise(x * f, y * f, s + i * 17); norm += amp; amp *= 0.5; f *= 2.03; }
    return sum / norm;
  }

  function backdrop(ctx, W, H, p) {
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, css(p.soft));
    bg.addColorStop(0.55, css(mix(p.soft, p.deep, 0.55)));
    bg.addColorStop(1, css(p.deep));
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
  }
  function halo(ctx, W, H, p, x, y, r, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, css(mix(p.inkB, p.shine, 0.5), a * (p.dark ? 0.45 : 1)));
    g.addColorStop(1, css(p.inkB, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  // Güneş ya da ay yayı: saat 6–19 arası güneş, öbür saatler ay. Döner: {x, y, sun}.
  function skyBody(W, H, hour, lift = 0.5) {
    const sun = hour >= 6.5 && hour < 19;
    const f = sun ? (hour - 6.5) / 12.5 : ((hour + 24 - 19) % 24) / 11.5;
    return { x: W * (0.12 + 0.76 * f), y: H * (0.62 - Math.sin(Math.PI * clamp(f)) * lift), sun };
  }
  function ridgePath(ctx, W, H, y, step = 6) {
    ctx.beginPath();
    ctx.moveTo(-step, H + 2);
    for (let x = -step; x <= W + step; x += step) ctx.lineTo(x, y(x / W));
    ctx.lineTo(W + step, H + 2);
    ctx.closePath();
  }
  function shadowed(ctx, H, deep, a, fn) {
    ctx.save();
    ctx.shadowColor = css(mix(deep, [0, 0, 0], 0.5), a);
    ctx.shadowBlur = H * 0.03;
    ctx.shadowOffsetY = -H * 0.006;
    fn();
    ctx.restore();
  }
  // Pixel tarzları küçük tuvalde çizilir, keskin büyütülür.
  function pixelated(ctx, W, H, rows, draw) {
    const h = rows, w = Math.round((W / H) * h);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    draw(g, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, 0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
  }
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  const th = (x, y) => (BAYER[y & 3][x & 3] + 0.5) / 16;
  const dot = (g, x, y, c) => { g.fillStyle = css(c); g.fillRect(x, y, 1, 1); };

  const STYLES = {
    // Akışkan ipek: arka arkaya dizilen ince tabakalar tek bir dalga boyunca yelpazelenir.
    ipek(ctx, W, H, p) {
      backdrop(ctx, W, H, p);
      halo(ctx, W, H, p, W * 0.3, H * 0.62, W * (0.42 + p.near * 0.16), 0.5 + p.near * 0.3);
      const SHEETS = 22, STEP = 8;
      const spine = (u) => H * (0.8 - 0.46 * u + 0.17 * Math.sin(u * Math.PI * 1.9 + 0.55));
      const envelope = (u) => {
        const s = Math.sin(Math.PI * (u * 1.28 + 0.14));
        return H * (0.05 + (0.46 + p.near * 0.14) * s * s);
      };
      const curve = (i, u) => {
        const k = i / SHEETS - 0.5;
        const drift = Math.sin(u * 4.2 + i * 0.28) * H * 0.012 * (1 + Math.abs(k) * 3);
        return spine(u) + k * envelope(u + k * 0.1) + drift;
      };
      for (let i = 0; i < SHEETS; i++) {
        const t = i / (SHEETS - 1);
        const path = new Path2D();
        path.moveTo(-STEP, curve(i, 0));
        for (let x = 0; x <= W + STEP; x += STEP) path.lineTo(x, curve(i, x / W));
        for (let x = W + STEP; x >= -STEP; x -= STEP) path.lineTo(x, curve(i + 1.35, x / W));
        path.closePath();
        const g = ctx.createLinearGradient(0, 0, W, 0);
        const wave = Math.sin(t * Math.PI);
        const body = mix(p.inkA, p.inkB, ease(t));
        const lit = mix(body, p.shine, 0.3 + wave * 0.5);
        const shift = lerp(0.18, 0.6, t);
        g.addColorStop(0, css(mix(body, p.deep, 0.25), 0.82));
        g.addColorStop(shift * 0.6, css(body, 0.9));
        g.addColorStop(shift, css(lit, 0.96));
        g.addColorStop(Math.min(0.97, shift + 0.26), css(body, 0.9));
        g.addColorStop(1, css(mix(body, p.deep, 0.38), 0.82));
        shadowed(ctx, H, p.deep, 0.34, () => { ctx.fillStyle = g; ctx.fill(path); });
        const edge = ctx.createLinearGradient(0, 0, W, 0);
        edge.addColorStop(0, css(p.shine, 0));
        edge.addColorStop(shift, css(p.shine, p.dark ? 0.32 : 0.55));
        edge.addColorStop(1, css(p.shine, 0.04));
        ctx.strokeStyle = edge;
        ctx.lineWidth = Math.max(1, H / 900);
        ctx.beginPath();
        ctx.moveTo(-STEP, curve(i, 0));
        for (let x = 0; x <= W + STEP; x += STEP) ctx.lineTo(x, curve(i, x / W));
        ctx.stroke();
      }
    },

    // Dalgalar: üst üste binen yatay dalga şeritleri, arkadakiler açık, öndekiler koyu.
    dalga(ctx, W, H, p) {
      backdrop(ctx, W, H, p);
      halo(ctx, W, H, p, W * 0.7, H * 0.3, W * 0.5, 0.45);
      const N = 11;
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1);
        const base = H * (0.3 + t * 0.66);
        const amp = H * (0.025 + 0.02 * Math.sin(i * 1.7));
        const f = 1.4 + (i % 3) * 0.45, ph = i * 1.31;
        const y = (u) => base + amp * Math.sin(u * TAU * f + ph) + amp * 0.45 * Math.sin(u * TAU * f * 2.3 + ph * 2);
        const col = mix(mix(p.inkB, p.shine, 0.35 * (1 - t)), mix(p.inkA, p.deep, 0.5), ease(t));
        ridgePath(ctx, W, H, y);
        const g = ctx.createLinearGradient(0, base - amp, 0, H);
        g.addColorStop(0, css(col));
        g.addColorStop(1, css(mix(col, p.deep, 0.5)));
        shadowed(ctx, H, p.deep, 0.4, () => { ctx.fillStyle = g; ctx.fill(); });
        ctx.strokeStyle = css(p.shine, p.dark ? 0.14 * (1 - t) + 0.04 : 0.3);
        ctx.lineWidth = Math.max(1, H / 1000);
        ctx.beginPath();
        for (let x = -6; x <= W + 6; x += 6) (x < 0 ? ctx.moveTo(x, y(x / W)) : ctx.lineTo(x, y(x / W)));
        ctx.stroke();
      }
    },

    // Kâğıt tepeler: kesilmiş kâğıt gibi yumuşak tepe katmanları, gökte güneş ya da ay.
    tepe(ctx, W, H, p) {
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, css(p.deep));
      sky.addColorStop(0.7, css(mix(p.soft, p.inkB, 0.35)));
      sky.addColorStop(1, css(mix(p.inkB, p.shine, 0.4)));
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);
      const b = skyBody(W, H, p.hour, 0.4);
      halo(ctx, W, H, p, b.x, b.y, H * 0.5, 0.6);
      ctx.fillStyle = css(mix(p.shine, [255, 255, 255], 0.4), 0.92);
      ctx.beginPath(); ctx.arc(b.x, b.y, H * 0.05, 0, TAU); ctx.fill();
      const r = seeded(77);
      const N = 6;
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1);
        const base = H * (0.5 + t * 0.4);
        const a1 = H * (0.06 + r() * 0.06), a2 = H * (0.02 + r() * 0.03);
        const f1 = 0.8 + r() * 1.2, f2 = 2 + r() * 2.5, p1 = r() * TAU, p2 = r() * TAU;
        const y = (u) => base - a1 * Math.sin(u * TAU * f1 * 0.5 + p1) - a2 * Math.sin(u * TAU * f2 * 0.5 + p2);
        const col = mix(mix(p.inkB, p.soft, 0.4), mix(p.inkA, p.deep, 0.7), t);
        ridgePath(ctx, W, H, y);
        shadowed(ctx, H, p.deep, 0.55, () => { ctx.fillStyle = css(col); ctx.fill(); });
      }
    },

    // Kum tepeleri: keskin sırtlı kumullar, bir yüzü ışıkta bir yüzü gölgede.
    kumul(ctx, W, H, p) {
      backdrop(ctx, W, H, p);
      const b = skyBody(W, H, p.hour, 0.45);
      halo(ctx, W, H, p, b.x, b.y, H * 0.6, 0.55);
      const r = seeded(41);
      const N = 4;
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1);
        const base = H * (0.5 + t * 0.42);
        const a = H * (0.1 + r() * 0.08), f = 0.7 + r() * 0.8, ph = r() * TAU;
        // Sırt: sinüsün mutlak değeri sivri tepe verir.
        const ridge = (u) => base - a * (1 - Math.abs(Math.sin(u * Math.PI * f + ph))) - H * 0.015 * Math.sin(u * 7 + i);
        const lit = mix(mix(p.inkB, p.shine, 0.45 - t * 0.3), p.deep, t * 0.45);
        const shade = mix(lit, p.deep, 0.45);
        ridgePath(ctx, W, H, ridge);
        ctx.save();
        shadowed(ctx, H, p.deep, 0.4, () => { ctx.fillStyle = css(lit); ctx.fill(); });
        ctx.clip();
        const dx = W * 0.16, dy = 0;
        ctx.beginPath();
        ctx.moveTo(-6, ridge(0));
        for (let x = -6; x <= W + 6; x += 6) ctx.lineTo(x, ridge(x / W));
        for (let x = W + 6; x >= -6; x -= 6) ctx.lineTo(x, ridge((x - dx) / W) + dy);
        ctx.closePath();
        const g = ctx.createLinearGradient(0, base - a, 0, base + H * 0.1);
        g.addColorStop(0, css(shade, 0.95));
        g.addColorStop(1, css(shade, 0.5));
        ctx.fillStyle = g;
        ctx.fill();
        ctx.restore();
      }
    },

    // Topografik: gürültü haritasının eş yükselti çizgileri (marching squares).
    topo(ctx, W, H, p) {
      backdrop(ctx, W, H, p);
      halo(ctx, W, H, p, W * 0.35, H * 0.55, W * 0.55, 0.4);
      const cols = 192, rows = Math.round(cols * (H / W));
      const sx = W / cols, sy = H / rows;
      const v = [];
      for (let j = 0; j <= rows; j++) {
        const row = [];
        for (let i = 0; i <= cols; i++) row.push(fbm(i / 38, j / 38, 5, 4));
        v.push(row);
      }
      const LEVELS = 18;
      for (let l = 1; l < LEVELS; l++) {
        const lv = 0.18 + (l / LEVELS) * 0.66;
        const major = l % 4 === 0;
        const t = l / LEVELS;
        ctx.strokeStyle = css(mix(p.inkB, p.shine, t * 0.8), (major ? 0.7 : 0.4) * (p.dark ? 1 : 1.2));
        ctx.lineWidth = Math.max(1, H / (major ? 520 : 1100));
        ctx.beginPath();
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
          const a = v[j][i], b = v[j][i + 1], c = v[j + 1][i + 1], d = v[j + 1][i];
          const idx = (a > lv ? 8 : 0) | (b > lv ? 4 : 0) | (c > lv ? 2 : 0) | (d > lv ? 1 : 0);
          if (idx === 0 || idx === 15) continue;
          const x = i * sx, y = j * sy;
          const T = [x + sx * ((lv - a) / (b - a)), y];
          const R = [x + sx, y + sy * ((lv - b) / (c - b))];
          const B = [x + sx * ((lv - d) / (c - d)), y + sy];
          const L = [x, y + sy * ((lv - a) / (d - a))];
          const seg = {
            1: [L, B], 2: [B, R], 3: [L, R], 4: [T, R], 5: [L, T, B, R], 6: [T, B], 7: [L, T],
            8: [L, T], 9: [T, B], 10: [T, R, L, B], 11: [T, R], 12: [L, R], 13: [B, R], 14: [L, B],
          }[idx];
          for (let k = 0; k < seg.length; k += 2) { ctx.moveTo(seg[k][0], seg[k][1]); ctx.lineTo(seg[k + 1][0], seg[k + 1][1]); }
        }
        ctx.stroke();
      }
    },

    // Halkalar: suya düşen damla gibi iç içe halkalar, iki merkez.
    halka(ctx, W, H, p) {
      backdrop(ctx, W, H, p);
      const centers = [[W * 0.72, H * 0.62, 26], [W * 0.18, H * 0.2, 12]];
      for (const [cx, cy, n] of centers) {
        const step = H * 0.055;
        for (let i = n; i >= 1; i--) {
          const t = i / n;
          const col = mix(mix(p.inkB, p.shine, 0.5 * (1 - t)), mix(p.inkA, p.deep, 0.3), t);
          ctx.beginPath();
          ctx.arc(cx, cy, i * step, 0, TAU);
          shadowed(ctx, H, p.deep, 0.45, () => { ctx.fillStyle = css(col, 0.55 + 0.45 * (1 - t)); ctx.fill(); });
          ctx.strokeStyle = css(p.shine, 0.12 * (1 - t) + 0.03);
          ctx.lineWidth = Math.max(1, H / 1200);
          ctx.stroke();
        }
      }
    },

    // Çokgen: titretilmiş noktalardan üçgen ağ; renk köşegen boyunca akar, her yüz biraz farklı ışık alır.
    cokgen(ctx, W, H, p) {
      const r = seeded(19);
      const cols = 18, rows = Math.max(6, Math.round(cols * (H / W)));
      const pts = [];
      for (let j = 0; j <= rows; j++) {
        const row = [];
        for (let i = 0; i <= cols; i++) {
          const edgeX = i === 0 || i === cols, edgeY = j === 0 || j === rows;
          row.push([(i + (edgeX ? 0 : (r() - 0.5) * 0.8)) * (W / cols), (j + (edgeY ? 0 : (r() - 0.5) * 0.8)) * (H / rows)]);
        }
        pts.push(row);
      }
      const colorAt = (x, y, k) => {
        const u = clamp(x / W * 0.6 + (1 - y / H) * 0.4 + (fbm(x / W * 3, y / H * 3, 3, 2) - 0.5) * 0.4);
        const base = u < 0.5 ? mix(p.deep, p.inkA, u * 2) : mix(p.inkA, p.inkB, (u - 0.5) * 2);
        return mix(base, k > 0 ? p.shine : p.deep, Math.abs(k) * 0.35);
      };
      const tri = (a, b, c) => {
        const x = (a[0] + b[0] + c[0]) / 3, y = (a[1] + b[1] + c[1]) / 3;
        const col = css(colorAt(x, y, (r() - 0.45) * 0.8));
        ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineTo(...c); ctx.closePath(); ctx.fill(); ctx.stroke();
      };
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const a = pts[j][i], b = pts[j][i + 1], c = pts[j + 1][i + 1], d = pts[j + 1][i];
        if ((i + j) % 2) { tri(a, b, c); tri(a, c, d); } else { tri(a, b, d); tri(b, c, d); }
      }
      halo(ctx, W, H, p, W * 0.75, H * 0.25, W * 0.4, 0.25);
    },

    // Işık lekeleri: odak dışı şehir ışıkları gibi yumuşak daireler.
    isik(ctx, W, H, p) {
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, css(p.deep));
      bg.addColorStop(1, css(mix(p.soft, p.deep, 0.4)));
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
      const r = seeded(63);
      for (let i = 0; i < 58; i++) {
        const big = i < 12;
        const x = r() * W, y = H * (0.15 + r() * 0.85);
        const rad = H * (big ? 0.08 + r() * 0.1 : 0.015 + r() * 0.05);
        const col = mix(p.inkB, p.shine, r());
        const a = big ? 0.06 + r() * 0.08 : 0.12 + r() * 0.22;
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, css(col, a * 0.8));
        g.addColorStop(0.8, css(col, a));
        g.addColorStop(1, css(col, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill();
        if (!big && r() < 0.4) {
          ctx.strokeStyle = css(col, a * 0.8);
          ctx.lineWidth = Math.max(1, rad * 0.06);
          ctx.beginPath(); ctx.arc(x, y, rad * 0.86, 0, TAU); ctx.stroke();
        }
      }
    },

    // Yıldızlı gök: çapraz Samanyolu, binlerce yıldız, altta tepe silueti.
    yildiz(ctx, W, H, p) {
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, css(mix(p.deep, [0, 0, 0], 0.3)));
      bg.addColorStop(1, css(p.soft));
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
      const r = seeded(7);
      const band = (x) => H * (0.95 - (x / W) * 0.85);
      for (let i = 0; i < 9; i++) {
        const x = W * (i / 8), y = band(x) + (r() - 0.5) * H * 0.1, rad = H * (0.16 + r() * 0.14);
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, css(mix(p.inkB, p.shine, r() * 0.6), 0.26));
        g.addColorStop(1, css(p.inkB, 0));
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
      const n = Math.round((W * H) / 520);
      for (let i = 0; i < n; i++) {
        let x = r() * W, y = r() * H;
        if (r() < 0.55) { x = r() * W; y = band(x) + (r() + r() + r() - 1.5) * H * 0.12; }
        const big = r() < 0.03;
        ctx.fillStyle = `rgba(255,255,255,${big ? 0.95 : 0.3 + r() * 0.6})`;
        ctx.beginPath(); ctx.arc(x, y, Math.max(0.6, H * (big ? 0.0022 : 0.0007 + r() * 0.0011)), 0, TAU); ctx.fill();
      }
      const hill = (u) => H * (0.86 - 0.05 * Math.sin(u * 3.1 + 0.4) - 0.03 * Math.sin(u * 9.3));
      ridgePath(ctx, W, H, hill);
      ctx.fillStyle = css(mix(p.deep, [0, 0, 0], 0.55));
      ctx.fill();
    },

    // Pixel manzara: titretilmiş gök, güneş ya da ay, üç sıra dağ, önde çam ağaçları.
    pixel(ctx, W, H, p) {
      pixelated(ctx, W, H, 180, (g, w, h) => {
        const top = p.deep, bot = mix(p.inkB, p.shine, 0.45);
        const bands = 7;
        for (let y = 0; y < h; y++) {
          const v = (y / (h * 0.75)) * (bands - 1);
          const lo = Math.min(bands - 1, Math.floor(v)), f = v - lo;
          for (let x = 0; x < w; x++) {
            const idx = Math.min(bands - 1, f > th(x, y) ? lo + 1 : lo);
            dot(g, x, y, mix(top, bot, idx / (bands - 1)));
          }
        }
        const b = skyBody(w, h, p.hour, 0.45);
        const bx = Math.round(b.x), by = Math.round(b.y * 0.7);
        for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) {
          const d = Math.hypot(x, y);
          if (d <= 5) dot(g, bx + x, by + y, b.sun ? mix(p.shine, [255, 255, 255], 0.5) : [240, 236, 214]);
          else if (d <= 8 && th(bx + x, by + y) < 0.35) dot(g, bx + x, by + y, mix(p.shine, bot, 0.4));
        }
        if (!b.sun) {
          const r = seeded(3);
          for (let i = 0; i < 90; i++) dot(g, Math.floor(r() * w), Math.floor(r() * h * 0.5), [255, 255, 255].map((c) => c * (0.5 + r() * 0.5)));
        }
        const layers = 3;
        for (let l = 0; l < layers; l++) {
          const t = l / (layers - 1);
          const col = mix(mix(bot, p.inkA, 0.5), mix(p.deep, [0, 0, 0], 0.3), t);
          const hi = mix(col, p.shine, 0.18);
          const base = h * (0.62 + t * 0.14);
          for (let x = 0; x < w; x++) {
            const yy = Math.round(base - h * (0.18 - t * 0.06) * fbm(x / (40 - t * 14), l * 3, 11 + l, 3));
            for (let y = yy; y < h; y++) dot(g, x, y, y === yy ? hi : col);
            if (l === 0 && yy < base - h * 0.11) for (let y = yy; y < yy + 3 && y < base - h * 0.1; y++) dot(g, x, y, mix([240, 244, 255], col, (y - yy) * 0.25));
          }
        }
        const r = seeded(29);
        const tree = mix(p.deep, [0, 0, 0], 0.55);
        for (let x = 0; x < w; x += 3 + Math.floor(r() * 5)) {
          const th2 = 6 + Math.floor(r() * 9), base = h - 1 - Math.floor(r() * 6);
          for (let j = 0; j < th2; j++) {
            const half = Math.floor((j / th2) * 3.2);
            for (let i = -half; i <= half; i++) dot(g, x + i, base - th2 + j, tree);
          }
          for (let y = base; y < h; y++) dot(g, x, y, tree);
        }
      });
    },

    // Pixel şehir: üç sıra bina, akşam ve gece pencereler yanar.
    sehir(ctx, W, H, p) {
      pixelated(ctx, W, H, 180, (g, w, h) => {
        const top = p.deep, bot = mix(p.inkB, p.shine, 0.4);
        for (let y = 0; y < h; y++) {
          const v = (y / h) * 6, lo = Math.floor(v), f = v - lo;
          for (let x = 0; x < w; x++) dot(g, x, y, mix(top, bot, Math.min(6, f > th(x, y) ? lo + 1 : lo) / 6));
        }
        const b = skyBody(w, h, p.hour, 0.5);
        const bx = Math.round(b.x), by = Math.round(b.y * 0.6);
        for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) if (Math.hypot(x, y) <= 4.6) dot(g, bx + x, by + y, b.sun ? mix(p.shine, [255, 255, 255], 0.5) : [240, 236, 214]);
        const lit = !b.sun || p.hour > 17.5 || p.hour < 7;
        const glow = [255, 207, 110];
        for (let l = 0; l < 3; l++) {
          const r = seeded(50 + l);
          const t = l / 2;
          const col = mix(mix(bot, p.inkA, 0.6), mix(p.deep, [0, 0, 0], 0.45), t);
          const edge = mix(col, p.shine, 0.15);
          for (let x = -2; x < w;) {
            const bw = 6 + Math.floor(r() * 12), bh = Math.round(h * (0.12 + r() * (0.32 - t * 0.1)) + t * 10);
            const y0 = h - bh;
            for (let i = 0; i < bw; i++) for (let y = y0; y < h; y++) dot(g, x + i, y, y === y0 ? edge : col);
            if (r() < 0.3) for (let y = y0 - 5; y < y0; y++) dot(g, x + Math.floor(bw / 2), y, col);
            if (l > 0) for (let y = y0 + 3; y < h - 2; y += 3) for (let i = 2; i < bw - 2; i += 3) {
              if (r() < (lit ? 0.4 : 0.06)) { dot(g, x + i, y, mix(glow, col, l === 1 ? 0.45 : 0.1)); dot(g, x + i, y + 1, mix(glow, col, l === 1 ? 0.6 : 0.3)); }
            }
            x += bw + Math.floor(r() * 3);
          }
        }
      });
    },

    // Yarım ton: matbaa noktaları; büyüklükleri yumuşak bir dalgayla değişir.
    nokta(ctx, W, H, p) {
      ctx.fillStyle = css(mix(p.deep, p.soft, 0.3));
      ctx.fillRect(0, 0, W, H);
      const s = H / 46;
      for (let y = s / 2, j = 0; y < H + s; y += s, j++) for (let x = (j % 2) * s / 2; x < W + s; x += s) {
        const u = x / W, v = y / H;
        const k = clamp(0.5 + 0.5 * Math.sin(u * 5.2 + Math.sin(v * 3.4) * 1.6) * Math.cos(v * 4.1 - u * 1.3) + (fbm(u * 2, v * 2, 9, 2) - 0.5) * 0.6);
        const rad = s * 0.48 * k;
        if (rad < s * 0.05) continue;
        ctx.fillStyle = css(mix(mix(p.inkA, p.inkB, u), p.shine, k * 0.5), 0.9);
        ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill();
      }
    },

    // Yumuşak geçiş: birkaç büyük renk lekesi birbirine karışır; en sade tarz.
    sade(ctx, W, H, p) {
      backdrop(ctx, W, H, p);
      const blobs = [[0.15, 0.2, 0.7, p.inkA], [0.85, 0.3, 0.6, p.inkB], [0.6, 0.9, 0.75, mix(p.inkB, p.shine, 0.4)], [0.3, 0.75, 0.5, p.inkA]];
      for (const [x, y, r, c] of blobs) {
        const g = ctx.createRadialGradient(W * x, H * y, 0, W * x, H * y, W * r);
        g.addColorStop(0, css(c, p.dark ? 0.75 : 0.8));
        g.addColorStop(1, css(c, 0));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
    },

    // Retro şeritler: sol alttan yükselen kalın, iç içe renk yayları.
    retro(ctx, W, H, p) {
      backdrop(ctx, W, H, p);
      const cx = W * 0.08, cy = H * 1.05, N = 6, wdt = H * 0.075;
      const cols = [p.shine, mix(p.shine, p.inkB, 0.5), p.inkB, mix(p.inkB, p.inkA, 0.5), p.inkA, mix(p.inkA, p.deep, 0.4)];
      for (let i = 0; i < N; i++) {
        const rad = H * 0.55 + (N - 1 - i) * wdt;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, Math.PI, TAU);
        ctx.lineWidth = wdt * 0.82;
        ctx.strokeStyle = css(cols[i], 0.92);
        shadowed(ctx, H, p.deep, 0.35, () => ctx.stroke());
      }
      const sun = H * 0.36;
      ctx.beginPath(); ctx.arc(cx, cy, sun, Math.PI, TAU);
      ctx.fillStyle = css(mix(p.shine, [255, 255, 255], 0.3), 0.95);
      ctx.fill();
    },

    // Ebru: suda dağılan boya gibi iç içe kıvrılan renkler (gürültüyle alan bükme).
    ebru(ctx, W, H, p) {
      const w = Math.min(560, W), h = Math.round(w * (H / W));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      const img = g.createImageData(w, h);
      const d = img.data;
      const stops = [p.deep, p.inkA, p.inkB, p.shine, p.inkB, p.inkA];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const u = (x / w) * 3, v = (y / w) * 3;
        const qx = fbm(u, v, 1, 3), qy = fbm(u + 5.2, v + 1.3, 2, 3);
        const rx = fbm(u + 3.5 * qx + 1.7, v + 3.5 * qy + 9.2, 3, 3), ry = fbm(u + 3.5 * qx + 8.3, v + 3.5 * qy + 2.8, 4, 3);
        const k = fbm(u + 3.2 * rx, v + 3.2 * ry, 6, 3);
        const t = clamp((k - 0.25) / 0.5) * (stops.length - 1);
        const i = Math.min(stops.length - 2, Math.floor(t));
        const col = mix(stops[i], stops[i + 1], ease(t - i));
        const o = (y * w + x) * 4;
        d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(c, 0, 0, W, H);
      if (p.dark) { ctx.fillStyle = css(p.deep, 0.25); ctx.fillRect(0, 0, W, H); }
    },

    // Boğaz: İstanbul silueti. Solda tarihî yarımadanın camileri (kartların kapatmadığı taraf), ortada uzakta köprü ve
    // Anadolu yakası, suda Kız Kulesi ve saate göre geçen bir vapur, sağda Galata. Akşam pencereler, köprü ve minare
    // şerefeleri yanar, ışıklar suya vurur; gündüz martılar uçar.
    bogaz(ctx, W, H, p) {
      const b = skyBody(W, H, p.hour, 0.42);
      const lit = !b.sun || p.hour > 17.6 || p.hour < 7.2;
      const warm = mix([255, 205, 120], p.shine, 0.2);
      const horizon = H * 0.7;
      const s = H / 100; // ölçü birimi: ekran yüksekliğinin yüzde biri
      const lights = []; // [x, y, parlaklık]: suya yansıyacak ışıklar
      const rim = css(mix(p.shine, [255, 255, 255], 0.3), p.dark ? 0.22 : 0.35);

      // Gökyüzü, yıldızlar, güneş/ay.
      const sky = ctx.createLinearGradient(0, 0, 0, horizon);
      sky.addColorStop(0, css(p.deep));
      sky.addColorStop(0.72, css(mix(p.soft, p.inkB, 0.3)));
      sky.addColorStop(1, css(mix(p.inkB, p.shine, 0.45)));
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, horizon + 2);
      if (lit) {
        const r = seeded(19);
        for (let i = 0; i < 160; i++) {
          const z = 0.6 + r() * 1.3;
          ctx.fillStyle = css(mix(p.shine, [255, 255, 255], 0.5), (0.15 + r() * 0.55) * (b.sun ? 0.35 : 1));
          ctx.fillRect(r() * W, r() * horizon * 0.62, z, z);
        }
      }
      halo(ctx, W, H, p, b.x, b.y, H * 0.48, 0.55);
      ctx.fillStyle = css(mix(p.shine, [255, 255, 255], 0.45), 0.92);
      ctx.beginPath(); ctx.arc(b.x, b.y, H * 0.038, 0, TAU); ctx.fill();
      if (!lit) {
        // Martılar: birkaç ince "v".
        const r = seeded(31);
        ctx.strokeStyle = css(mix(p.deep, p.inkA, 0.4), 0.7);
        ctx.lineWidth = Math.max(1, s * 0.18);
        ctx.lineCap = 'round';
        for (let i = 0; i < 7; i++) {
          const x = W * (0.08 + r() * 0.5), y = H * (0.14 + r() * 0.28), w = s * (0.8 + r() * 0.9);
          ctx.beginPath(); ctx.moveTo(x - w, y - w * 0.35); ctx.quadraticCurveTo(x - w * 0.4, y - w * 0.55, x, y); ctx.quadraticCurveTo(x + w * 0.4, y - w * 0.55, x + w, y - w * 0.35); ctx.stroke();
        }
      }

      const far = mix(mix(p.inkB, p.soft, 0.55), p.deep, 0.3);
      const mid = mix(mix(p.inkA, p.deep, 0.55), p.soft, 0.12);
      const near = mix(p.deep, [0, 0, 0], 0.35);

      // Anadolu yakası: alçak tepeler, Çamlıca kulesi.
      const hill = (u) => horizon - s * (2.4 + 1.6 * Math.sin(u * 7.1 + 0.4) + 1.1 * Math.sin(u * 15.3 + 1.2) + (u > 0.5 && u < 0.62 ? 2.4 * Math.sin(Math.PI * (u - 0.5) / 0.12) : 0));
      ctx.fillStyle = css(far);
      ctx.beginPath();
      ctx.moveTo(W * 0.3, horizon + 1);
      for (let x = W * 0.3; x <= W + 6; x += 6) ctx.lineTo(x, hill(x / W));
      ctx.lineTo(W + 6, horizon + 1);
      ctx.closePath();
      ctx.fill();
      const tx = W * 0.56, ty = hill(0.56);
      ctx.fillRect(tx - s * 0.25, ty - s * 9, s * 0.5, s * 9);
      ctx.fillRect(tx - s * 0.7, ty - s * 6.6, s * 1.4, s * 1.6);
      if (lit) { ctx.fillStyle = css([255, 90, 80], 0.9); ctx.fillRect(tx - s * 0.25, ty - s * 9.4, s * 0.5, s * 0.5); }

      // Köprü: iki kule, asma kablo, askılar, tabliye. Akşam tabliye ve kablo ışıkları.
      const bx0 = W * 0.36, bx1 = W * 0.62, deck = horizon - s * 1.6, top = deck - s * 7.5;
      const span = (u) => top + (deck - s * 0.6 - top) * 4 * u * (1 - u); // kulelerin arasında sarkan kablo
      ctx.strokeStyle = css(mix(far, p.shine, 0.25), 0.9);
      ctx.lineWidth = Math.max(1, s * 0.22);
      ctx.beginPath(); ctx.moveTo(W * 0.3, deck); ctx.lineTo(W * 0.68, deck); ctx.stroke();
      ctx.lineWidth = Math.max(1, s * 0.5);
      for (const x of [bx0, bx1]) { ctx.beginPath(); ctx.moveTo(x, horizon); ctx.lineTo(x, top); ctx.stroke(); }
      ctx.lineWidth = Math.max(1, s * 0.16);
      ctx.beginPath();
      ctx.moveTo(W * 0.3, deck);
      ctx.lineTo(bx0, top);
      for (let i = 1; i <= 40; i++) ctx.lineTo(lerp(bx0, bx1, i / 40), span(i / 40));
      ctx.lineTo(W * 0.68, deck);
      ctx.stroke();
      ctx.lineWidth = Math.max(0.6, s * 0.07);
      for (let i = 1; i < 30; i++) {
        const u = i / 30;
        const x = lerp(bx0, bx1, u);
        ctx.beginPath(); ctx.moveTo(x, span(u)); ctx.lineTo(x, deck); ctx.stroke();
      }
      if (lit) {
        for (let i = 0; i <= 40; i++) {
          const u = i / 40, x = lerp(bx0, bx1, u);
          ctx.fillStyle = css(mix(p.shine, [255, 255, 255], 0.4), 0.75);
          ctx.fillRect(x - s * 0.12, span(u) - s * 0.12, s * 0.24, s * 0.24);
          if (i % 2 === 0) { ctx.fillStyle = css(warm, 0.8); ctx.fillRect(x - s * 0.1, deck - s * 0.3, s * 0.2, s * 0.2); }
          if (i % 5 === 0) lights.push([x, deck, 0.35]);
        }
      }

      // Su: ufuktan aşağı koyulaşır.
      const sea = ctx.createLinearGradient(0, horizon, 0, H);
      sea.addColorStop(0, css(mix(mix(p.inkB, p.shine, 0.3), p.deep, 0.35)));
      sea.addColorStop(1, css(mix(p.deep, [0, 0, 0], 0.25)));
      ctx.fillStyle = sea;
      ctx.fillRect(0, horizon, W, H - horizon);

      // Tarihî yarımada: kara, evler, iki büyük cami.
      const land = (u) => horizon - s * (3.2 + 1.2 * Math.sin(u * 9 + 1) + 0.6 * Math.sin(u * 23));
      const landEnd = 0.35;
      ctx.fillStyle = css(mid);
      ctx.beginPath();
      ctx.moveTo(-4, horizon + 1);
      for (let x = -4; x <= W * landEnd; x += 5) ctx.lineTo(x, land(x / W));
      ctx.quadraticCurveTo(W * (landEnd + 0.02), horizon - s * 1.5, W * (landEnd + 0.045), horizon + 1);
      ctx.closePath();
      ctx.fill();
      const houses = (x0, x1, base, seed, col) => {
        const r = seeded(seed);
        for (let x = x0; x < x1;) {
          const w = s * (1.6 + r() * 2.4), h = s * (1.4 + r() * 2.6), y = base(x / W);
          ctx.fillStyle = css(mix(col, p.deep, r() * 0.25));
          ctx.fillRect(x, y - h, w, h + s);
          ctx.beginPath(); ctx.moveTo(x - s * 0.2, y - h); ctx.lineTo(x + w / 2, y - h - s * 0.8); ctx.lineTo(x + w + s * 0.2, y - h); ctx.fill();
          if (lit) {
            for (let wy = y - h + s * 0.7; wy < y - s * 0.4; wy += s * 1.1) for (let wx = x + s * 0.45; wx < x + w - s * 0.5; wx += s * 0.9) {
              if (r() < 0.45) { ctx.fillStyle = css(warm, 0.55 + r() * 0.4); ctx.fillRect(wx, wy, s * 0.4, s * 0.45); if (r() < 0.12) lights.push([wx, y, 0.25]); }
            }
          }
          x += w + s * r() * 0.6;
        }
      };
      houses(-s, W * 0.33, (u) => land(u) + s * 1.2, 41, mix(mid, p.deep, 0.15));

      // Cami: gövde, kasnak, ana kubbe, yarım kubbeler, küçük kubbeler, minareler (şerefe, külah, alem).
      const mosque = (cx, base, k, minarets) => {
        ctx.fillStyle = css(mid);
        ctx.fillRect(cx - 10 * k, base - 5 * k, 20 * k, 5 * k + s);
        const dome = (x, y, r, sy = 1) => { ctx.beginPath(); ctx.ellipse(x, y, r, r * sy, 0, Math.PI, TAU); ctx.fill(); };
        for (const d of [-7.5, -4.5, 4.5, 7.5]) dome(cx + d * k, base - 5 * k, 1.4 * k, 0.8);
        dome(cx - 4.6 * k, base - 5 * k, 3.8 * k, 0.75);
        dome(cx + 4.6 * k, base - 5 * k, 3.8 * k, 0.75);
        ctx.fillRect(cx - 5.2 * k, base - 8 * k, 10.4 * k, 3.2 * k);
        dome(cx, base - 8 * k, 5.6 * k, 0.78);
        // Kubbelerin üstüne ince ışık çizgisi.
        ctx.strokeStyle = rim;
        ctx.lineWidth = Math.max(1, k * 0.25);
        ctx.beginPath(); ctx.ellipse(cx, base - 8 * k, 5.6 * k, 5.6 * k * 0.78, 0, Math.PI * 1.08, Math.PI * 1.7); ctx.stroke();
        ctx.fillRect(cx - 0.12 * k, base - 14.4 * k, 0.24 * k, 2.2 * k);
        ctx.beginPath(); ctx.arc(cx, base - 14.6 * k, 0.45 * k, 0, TAU); ctx.fill();
        for (const [mx, mh] of minarets) {
          const x = cx + mx * k, h = mh * k, w = 0.75 * k;
          ctx.fillStyle = css(mid);
          ctx.fillRect(x - w / 2, base - h, w, h + s);
          for (const f of [0.62, 0.8]) {
            ctx.fillRect(x - w, base - h * f, w * 2, k * 0.45);
            if (lit) { ctx.fillStyle = css(warm, 0.9); ctx.fillRect(x - w, base - h * f - k * 0.18, w * 2, k * 0.2); ctx.fillStyle = css(mid); }
          }
          ctx.beginPath(); ctx.moveTo(x - w * 0.62, base - h); ctx.lineTo(x, base - h - 3.2 * k); ctx.lineTo(x + w * 0.62, base - h); ctx.fill();
          ctx.fillRect(x - 0.08 * k, base - h - 4.2 * k, 0.16 * k, 1.2 * k);
          if (lit) lights.push([x, base, 0.5]);
        }
        if (lit) {
          // Akşam kubbe aydınlatması: alttan sıcak bir hâle.
          const g = ctx.createRadialGradient(cx, base - 6 * k, 0, cx, base - 6 * k, 12 * k);
          g.addColorStop(0, css(warm, 0.2));
          g.addColorStop(1, css(warm, 0));
          ctx.fillStyle = g;
          ctx.fillRect(cx - 12 * k, base - 18 * k, 24 * k, 18 * k);
        }
      };
      const k = s * 0.62;
      mosque(W * 0.11, land(0.11) + s * 0.6, k * 0.95, [[-11, 18], [11, 18], [-14, 14], [14, 14]]);
      mosque(W * 0.26, land(0.26) + s * 0.6, k, [[-11.5, 19], [11.5, 19], [-15.5, 15], [15.5, 15], [-19, 15], [19, 15]]);

      // Galata: sağda tepe, evler, kule.
      const gal = (u) => horizon - s * (2 + 5.5 * Math.sin(Math.PI * clamp((u - 0.62) / 0.5)) + 0.5 * Math.sin(u * 31));
      ctx.fillStyle = css(mid);
      ctx.beginPath();
      ctx.moveTo(W * 0.6, horizon + 1);
      for (let x = W * 0.6; x <= W + 5; x += 5) ctx.lineTo(x, gal(x / W));
      ctx.lineTo(W + 5, horizon + 1);
      ctx.closePath();
      ctx.fill();
      houses(W * 0.62, W + s, (u) => gal(u) + s * 1.2, 57, mix(mid, p.deep, 0.1));
      const gx = W * 0.72, gy = gal(0.72) + s;
      ctx.fillStyle = css(mid);
      ctx.fillRect(gx - s * 1.5, gy - s * 13, s * 3, s * 13);
      ctx.fillRect(gx - s * 1.85, gy - s * 13.6, s * 3.7, s * 1);
      ctx.beginPath(); ctx.moveTo(gx - s * 1.75, gy - s * 13.6); ctx.lineTo(gx, gy - s * 18.5); ctx.lineTo(gx + s * 1.75, gy - s * 13.6); ctx.fill();
      ctx.strokeStyle = rim; ctx.lineWidth = Math.max(1, s * 0.15);
      ctx.beginPath(); ctx.moveTo(gx - s * 1.75, gy - s * 13.6); ctx.lineTo(gx, gy - s * 18.5); ctx.stroke();
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = lit ? css(warm, 0.9) : css(mix(mid, p.shine, 0.25));
        ctx.fillRect(gx - s * 1.1 + i * s * 0.85, gy - s * 12.7, s * 0.45, s * 1.1);
      }
      if (lit) lights.push([gx, gy, 0.5]);

      // Kız Kulesi: suyun ortasında küçük kayalık, yapı ve kule.
      const kx = W * 0.47, ky = horizon + s * 5.5;
      ctx.fillStyle = css(near);
      ctx.beginPath(); ctx.ellipse(kx, ky, s * 5.5, s * 1.1, 0, Math.PI, TAU); ctx.fill();
      ctx.fillRect(kx - s * 3.6, ky - s * 3, s * 7.2, s * 3);
      ctx.fillRect(kx - s * 0.9, ky - s * 7.5, s * 1.8, s * 4.5);
      ctx.fillRect(kx - s * 1.15, ky - s * 7.9, s * 2.3, s * 0.5);
      ctx.beginPath(); ctx.moveTo(kx - s * 1, ky - s * 7.9); ctx.lineTo(kx, ky - s * 10.3); ctx.lineTo(kx + s * 1, ky - s * 7.9); ctx.fill();
      ctx.fillRect(kx - s * 0.05, ky - s * 11.4, s * 0.1, s * 1.2);
      if (lit) {
        ctx.fillStyle = css(warm, 0.95);
        for (let i = -1; i <= 1; i++) ctx.fillRect(kx + i * s * 2 - s * 0.25, ky - s * 2.1, s * 0.5, s * 0.8);
        ctx.fillRect(kx - s * 0.3, ky - s * 6.6, s * 0.6, s * 0.9);
        lights.push([kx, ky, 0.7]);
      }

      // Işıkların ve güneşin/ayın suya vuran yansımaları: titrek kısa çizgiler.
      const r = seeded(83);
      const ripple = (x, y0, len, col, a, spread) => {
        for (let y = y0 + s * 0.6; y < Math.min(H, y0 + len); y += s * (0.55 + r() * 0.5)) {
          const f = 1 - (y - y0) / len;
          const w = s * (0.6 + r() * spread) * (0.6 + f);
          ctx.fillStyle = css(col, a * f * (0.5 + r() * 0.5));
          ctx.fillRect(x - w / 2 + (r() - 0.5) * s * 0.8, y, w, Math.max(1, s * 0.16));
        }
      };
      if (b.y < horizon) ripple(b.x, horizon, H * 0.28, mix(p.shine, [255, 255, 255], 0.4), lit ? 0.55 : 0.75, 6);
      for (const [x, y, a] of lights) ripple(x, Math.max(y, horizon), s * 14 * (0.6 + a), warm, a, 1.6);
      // Suyun yüzeyinde rastgele ince parıltılar.
      for (let i = 0; i < 220; i++) {
        const y = horizon + Math.pow(r(), 1.6) * (H - horizon);
        const w = s * (0.6 + r() * 2.4) * (0.5 + (y - horizon) / (H - horizon));
        ctx.fillStyle = css(mix(p.inkB, p.shine, 0.5), 0.05 + r() * 0.12);
        ctx.fillRect(r() * W, y, w, Math.max(1, s * 0.12));
      }

      // Vapur: saate göre soldan sağa geçer (yaklaşık 45 dakikada bir); arkasında köpük izi, akşam pencereleri yanar.
      // Gece yarısından sabah 06:30'a kadar sefer yok.
      if (p.hour < 6.5) return;
      const L = s * 17;
      const vx = ((p.hour * 60) / 45 % 1) * (W + L * 2) - L, vy = H * 0.84;
      const hull = mix(p.deep, [0, 0, 0], 0.45);
      const white = mix([236, 232, 222], p.soft, p.dark ? 0.35 : 0.15);
      // Köpük izi: kıçtan geriye iki kola ayrılan, giderek incelen kısa çizgiler.
      const foam = mix(p.shine, [255, 255, 255], 0.55);
      for (let i = 0; i < 16; i++) {
        const f = 1 - i / 16;
        for (const side of [-1, 1]) {
          const w = s * (2.6 - i * 0.08) * (0.7 + r() * 0.5);
          ctx.fillStyle = css(foam, 0.4 * f * (0.6 + r() * 0.4));
          ctx.fillRect(vx - L * 0.48 - i * s * 1.7 - w, vy + s * 0.45 + side * i * s * 0.16, w, Math.max(1, s * 0.16));
        }
      }
      // Gövdenin suya düşen gölgesi: aşağı doğru solar.
      const sh = ctx.createLinearGradient(0, vy + s * 0.6, 0, vy + s * 2.6);
      sh.addColorStop(0, css(hull, 0.4));
      sh.addColorStop(1, css(hull, 0));
      ctx.fillStyle = sh;
      ctx.fillRect(vx - L * 0.44, vy + s * 0.6, L * 0.82, s * 2);
      ctx.fillStyle = css(hull);
      ctx.beginPath();
      ctx.moveTo(vx - L * 0.5, vy - s * 1.8);
      ctx.lineTo(vx + L * 0.5, vy - s * 1.8);
      ctx.quadraticCurveTo(vx + L * 0.47, vy + s * 0.2, vx + L * 0.38, vy + s * 0.6);
      ctx.lineTo(vx - L * 0.44, vy + s * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = css(white);
      ctx.fillRect(vx - L * 0.4, vy - s * 4.2, L * 0.76, s * 2.4);
      ctx.fillRect(vx - L * 0.3, vy - s * 5.6, L * 0.5, s * 1.4);
      ctx.fillStyle = css(hull);
      ctx.fillRect(vx - L * 0.05, vy - s * 8.3, s * 1.5, s * 2.8);
      ctx.fillStyle = css(white);
      ctx.fillRect(vx - L * 0.05, vy - s * 7.5, s * 1.5, s * 0.45);
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = lit ? css(warm, 0.95) : css(mix(hull, p.inkB, 0.35));
        ctx.fillRect(vx - L * 0.36 + i * L * 0.08, vy - s * 3.6, s * 0.75, s * 0.9);
      }
      if (lit) ripple(vx, vy + s * 0.6, s * 9, warm, 0.45, 3);
    },
  };

  // Kendi fotoğrafın (ui/photo.js): bloklara bölünmüş, renkleri azaltılmış fotoğraf; istenirse saate göre ışık.
  // Fotoğraf yoksa ya da henüz yüklenmediyse ipek çizilir.
  STYLES.foto = (ctx, W, H, p) => {
    const opts = p.photo || {};
    const pic = window.MasaPhoto?.forScreen(W, H, opts, [p.deep, p.soft, p.inkA, p.inkB, p.shine]);
    if (!pic) return STYLES.ipek(ctx, W, H, p);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pic, 0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    if (opts.light === false) return;
    const h = p.hour;
    const veil = h < 5.5 || h >= 21.5 ? 'rgba(8,10,34,.46)' : h < 7.5 ? 'rgba(255,186,140,.12)' : h >= 19.5 ? 'rgba(60,40,120,.28)' : h >= 17 ? 'rgba(255,150,90,.13)' : '';
    if (!veil) return;
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, W, H);
  };

  function render(ctx, W, H, view) {
    const dark = view.theme !== 'flow';
    let [deep, soft, inkA, inkB, shine] = palette(view.hour, view.theme);
    if (view.heat > 0) {
      const hot = [255, 84, 46];
      inkA = mix(inkA, hot, view.heat * 0.6);
      inkB = mix(inkB, [255, 150, 90], view.heat * 0.7);
      shine = mix(shine, [255, 214, 170], view.heat * 0.6);
      soft = mix(soft, [190, 60, 50], view.heat * 0.5);
    }
    const p = { deep, soft, inkA, inkB, shine, dark, near: view.near || 0, hour: view.hour, photo: view.photo };
    (STYLES[view.style] || STYLES.ipek)(ctx, W, H, p);

    weatherFx(ctx, W, H, view);

    const full = ctx.getImageData(0, 0, W, H);
    const f = full.data;
    let seed = 12345;
    for (let i = 0; i < f.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const n = ((seed >>> 24) / 255 - 0.5) * 2.6;
      f[i] += n; f[i + 1] += n; f[i + 2] += n;
    }
    ctx.putImageData(full, 0, 0);
  }

  // Hava efektleri duvar kağıdına bir kez çizilir; animasyon yok, işlemciye yük bindirmez.
  function weatherFx(ctx, W, H, v) {
    const k = v.wx;
    if (!k || k === 'none') return;
    const day = Math.floor(Date.now() / 86400000);
    const r = seeded(day * 13 + k.length * 7);
    const veil = (c) => { ctx.fillStyle = c; ctx.fillRect(0, 0, W, H); };

    if (v.night && (k === 'clear' || k === 'part')) {
      for (let i = 0; i < 170; i++) {
        const x = r() * W, y = H * r() ** 1.6, rad = H * (0.0005 + r() * 0.0012);
        ctx.fillStyle = `rgba(255,255,255,${0.18 + r() * 0.5})`;
        ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (k === 'part' || k === 'cloud') {
      if (k === 'cloud') veil('rgba(130,136,156,.06)');
      for (let i = 0; i < (k === 'cloud' ? 7 : 3); i++) {
        const x = r() * W, y = r() * H * 0.5, rad = H * (0.25 + r() * 0.25);
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, `rgba(205,210,228,${k === 'cloud' ? 0.07 : 0.04})`);
        g.addColorStop(1, 'rgba(205,210,228,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
    }
    if (k === 'fog') {
      veil('rgba(170,176,196,.08)');
      for (let i = 0; i < 6; i++) {
        const y = H * (0.3 + i * 0.12 + r() * 0.04), bh = H * (0.08 + r() * 0.08);
        const g = ctx.createLinearGradient(0, y - bh, 0, y + bh);
        g.addColorStop(0, 'rgba(205,210,226,0)');
        g.addColorStop(0.5, `rgba(205,210,226,${0.09 + r() * 0.07})`);
        g.addColorStop(1, 'rgba(205,210,226,0)');
        ctx.fillStyle = g; ctx.fillRect(0, y - bh, W, bh * 2);
      }
    }
    if (k === 'rain' || k === 'storm') {
      veil(k === 'storm' ? 'rgba(10,12,26,.18)' : 'rgba(14,18,34,.1)');
      ctx.lineCap = 'round';
      const n = Math.round((W * H) / (k === 'storm' ? 4200 : 7000));
      for (let i = 0; i < n; i++) {
        const x = r() * W, y = r() * H, len = H * (0.015 + r() * 0.03);
        ctx.strokeStyle = `rgba(205,218,255,${0.05 + r() * 0.12})`;
        ctx.lineWidth = Math.max(1, H / 1300);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - len * 0.18, y + len); ctx.stroke();
      }
      // Camdaki damlalar: altta ışık, üstte gölge, küçük bir parlama.
      const drops = Math.round((W * H) / 24000);
      for (let i = 0; i < drops; i++) {
        const x = r() * W, y = r() * H, rad = H * (0.002 + r() ** 2 * 0.01);
        if (r() < 0.15) {
          ctx.strokeStyle = 'rgba(255,255,255,.05)';
          ctx.lineWidth = rad * 0.5;
          ctx.beginPath(); ctx.moveTo(x, y - rad); ctx.lineTo(x + rad * 0.2, y - rad * (4 + r() * 6)); ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255,255,255,.045)';
        ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
        ctx.lineWidth = Math.max(1, rad * 0.16);
        ctx.strokeStyle = 'rgba(255,255,255,.2)';
        ctx.beginPath(); ctx.arc(x, y, rad * 0.82, Math.PI * 0.05, Math.PI * 0.55); ctx.stroke();
        ctx.strokeStyle = 'rgba(0,0,0,.2)';
        ctx.beginPath(); ctx.arc(x, y, rad * 0.9, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.38)';
        ctx.beginPath(); ctx.arc(x - rad * 0.38, y - rad * 0.42, rad * 0.11, 0, Math.PI * 2); ctx.fill();
      }
      if (k === 'storm') {
        let x = W * (0.55 + r() * 0.35), y = 0;
        const pts = [[x, y]];
        while (y < H * 0.55) { y += H * (0.03 + r() * 0.04); x += (r() - 0.5) * H * 0.06; pts.push([x, y]); }
        for (const [w, a] of [[H / 110, 0.04], [H / 600, 0.2]]) {
          ctx.strokeStyle = `rgba(225,230,255,${a})`;
          ctx.lineWidth = w;
          ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.stroke();
        }
      }
    }
    if (k === 'snow') {
      veil('rgba(220,226,242,.04)');
      for (let i = 0; i < Math.round((W * H) / 9000); i++) {
        ctx.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.55})`;
        ctx.beginPath(); ctx.arc(r() * W, r() * H, H * (0.0012 + r() * 0.003), 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 26; i++) {
        const x = r() * W, y = r() * H, rad = H * (0.008 + r() * 0.014);
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, `rgba(255,255,255,${0.06 + r() * 0.08})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    }
  }

  function wxKind(w) {
    if (!w) return 'none';
    const c = w.code;
    if (c === 0) return 'clear';
    if (c <= 2) return 'part';
    if (c === 3) return 'cloud';
    if (c <= 48) return 'fog';
    if (c <= 67) return 'rain';
    if (c <= 77) return 'snow';
    if (c <= 82) return 'rain';
    if (c <= 86) return 'snow';
    return 'storm';
  }

  function viewFrom(state, debug) {
    const now = new Date();
    const hour = now.getHours() + now.getMinutes() / 60;
    const next = state?.dates.find((d) => d.left >= 0);
    const live = state?.live;
    const temp = Math.max(live?.temp?.value ?? -1, live?.gpuTemp ?? -1);
    const limit = state?.settings.tempLimit ?? 90;
    const days = next ? next.left : null;
    const near = days == null ? 0.1 : ease(1 - Math.min(Math.max(days, 0), 365) / 365);
    const theme = PALETTES[state?.settings.theme] ? state.settings.theme : 'dark';
    const style = STYLES[state?.settings.wallStyle] ? state.settings.wallStyle : 'ipek';
    const wx = state?.settings.wxWall === false ? 'none' : wxKind(state?.weather);
    const night = state?.weather ? !state.weather.isDay : hour < 6.5 || hour >= 19;
    const photo = state?.settings.photo || null;
    return { hour, near, heat: clamp((temp - (limit - 15)) / 15), theme, style, wx, night, photo, ...debug };
  }

  // Fotoğraf tarzında fotoğraf, seçenekleri ve yüklenip yüklenmediği de çizimi değiştirir.
  const photoKey = (v) => (v.style === 'foto' && v.photo ? [v.photo.id, v.photo.block, v.photo.palette, v.photo.colors, v.photo.dither, v.photo.light, window.MasaPhoto?.id() || ''].join(',') : '');
  const keyOf = (v) => [v.style, v.theme, v.wx, v.night, Math.floor(v.hour * 4), Math.round(v.near * 20), Math.round(v.heat * 4), photoKey(v)].join('|');

  window.Flow = { render, viewFrom, keyOf, themes: Object.keys(PALETTES), styles: Object.keys(STYLES) };
})();
