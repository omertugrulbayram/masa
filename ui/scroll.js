// Günün şiiri kartının arkası: pixel art rulo. Odadaki gibi küçük bir tuvale piksel piksel çizilir, tam sayı ölçekle
// büyütülür. Kart kapalıyken üstte çubuk, altta kalın sarılı kâğıt, ortada kurdele ve mühür görünür; açılırken kart
// uzar, alttaki rulo aşağı iner ve kâğıt açıldıkça incelir. Oran kartın yüksekliğinden gelir: data-roll varken
// p = (yükseklik - data-h0) / (data-h1 - data-h0), yoksa tam açık. --rollB: alttaki rulonun CSS yüksekliği (yazı
// onun altına taşmasın), --px: bir pikselin CSS boyu (kartın iç boşlukları).
// 3.26.7: 14 tema. Her temanın kâğıdı (5 ton, açıktan koyuya), kenarı, deseni, rulo topuzları, kurdelesi, mührü,
// mumu ve yazı renkleri THEMES'te; yazı renkleri karta CSS değişkeni olarak verilir (--pm-*), yazı tipi data-font ile.
(() => {
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * Math.min(1, Math.max(0, t))));
  const css = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  const th = (x, y) => (BAYER[y & 3][x & 3] + 0.5) / 16;
  function rng(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const hash = (s) => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h | 0; };

  const ROLL = 6; // çubuk ve açıkken alttaki rulonun yüksekliği (native piksel)
  const BRASS = ['#e8c46a', '#b8862f', '#7d5a1f'];
  const GOLD = ['#f3d58a', '#d4ae55', '#94742c'];
  const WOOD = ['#9a6640', '#6b4228', '#43281a'];
  // Temalar. paper: açıktan koyuya 5 ton; edge: burn (yanık, yırtık) | clean | deckle (el yapımı kâğıt, yumuşak
  // düzensiz); knob/ribbon/seal: [açık, orta, koyu]; ribbonStyle: ribbon | rope | string; seal: round | square | star;
  // pattern: kâğıdın deseni; text: yazı renkleri; font: serif | hand.
  const THEMES = {
    parsomen: { name: 'Parşömen', paper: ['#f4e4bf', '#ead3a2', '#dcbd86', '#c49e64', '#a47c47'], burn: '#7a5530', edge: 'burn', knob: WOOD,
      ribbon: ['#b83a36', '#8e1f22', '#6e1416'], seal: ['#d4504a', '#a3262a', '#6e1416'], stains: 4, ring: true, candle: true,
      text: { ink: '#3d2716', head: '#7a5532', by: '#8a3b22', shut: '#6b4628', shutBy: '#7a3a22' } },
    masa: { name: 'Gece mavisi', paper: ['#2c3253', '#262b47', '#20243c', '#1a1d31', '#131524'], edge: 'clean', knob: ['#e4e7f0', '#a9afbf', '#6b7184'],
      ribbon: ['#c3cbff', '#949ff2', '#5f6ac0'], seal: ['#d4c7ff', '#9f8af2', '#5e4cb5'], stains: 2, pattern: 'dust',
      text: { ink: '#eef0fa', head: '#a8b0d8', by: '#c4b5fd', shut: '#c9cee6', shutBy: '#c4b5fd' } },
    gece: { name: 'Yıldızlı gece', paper: ['#1e2656', '#1a214c', '#161b40', '#111535', '#0c0f28'], edge: 'clean', knob: GOLD,
      ribbon: GOLD, seal: ['#ffe39a', '#d9b04f', '#8f6d24'], seal2: 'star', stains: 0, pattern: 'stars', italic: true,
      text: { ink: '#f1dca8', head: '#bfae84', by: '#e9c981', shut: '#e9d4a0', shutBy: '#e9c981' } },
    ebru: { name: 'Ebru', paper: ['#f6eedb', '#efe3c8', '#e3d3b0', '#cdb88f', '#a8916b'], edge: 'clean', knob: GOLD,
      ribbon: ['#3a5d9a', '#1d3a6b', '#122648'], seal: ['#5a8bd0', '#1d3a6b', '#0f1f3d'], stains: 1, pattern: 'marble',
      text: { ink: '#2b2218', head: '#8c6a2a', by: '#7b2d26', shut: '#5a4520', shutBy: '#7b2d26' } },
    ferman: { name: 'Ferman', paper: ['#f8f0dc', '#f0e4c6', '#e4d3ac', '#cdb688', '#a88f62'], edge: 'clean', knob: BRASS,
      ribbon: ['#3f9a6a', '#21704a', '#144a30'], seal: ['#ffe08a', '#d4a640', '#8d6a1d'], seal2: 'star', stains: 1, pattern: 'frame',
      text: { ink: '#1d2b55', head: '#8a6a2a', by: '#9a2a22', shut: '#6e5422', shutBy: '#9a2a22' } },
    papirus: { name: 'Papirüs', paper: ['#e9d9a6', '#dcc98e', '#ccb577', '#b39a5c', '#8f7843'], edge: 'deckle', knob: ['#d6cf86', '#a39b52', '#66612f'],
      ribbon: ['#b08f5c', '#7d643c', '#4f3e24'], ribbonStyle: 'rope', seal: ['#6fd8cc', '#2a9d8f', '#1b665d'], stains: 2, pattern: 'fiber',
      text: { ink: '#3a2a14', head: '#6e5a2c', by: '#22766c', shut: '#5a4720', shutBy: '#22766c' } },
    washi: { name: 'Washi', paper: ['#f7f4ec', '#efeadd', '#e2dccb', '#cbc3ac', '#a59d86'], edge: 'deckle', knob: ['#5a5450', '#24201e', '#0e0c0b'],
      ribbon: ['#e0504a', '#c8302a', '#8a1d19'], ribbonStyle: 'string', seal: ['#e8625b', '#c8302a', '#8a1d19'], seal2: 'square', stains: 0, pattern: 'washi',
      text: { ink: '#1d1a18', head: '#7a6e62', by: '#c8302a', shut: '#4a433c', shutBy: '#c8302a' } },
    defter: { name: 'Defter', paper: ['#fbf8ef', '#f3efe2', '#e6e0cd', '#cfc7ae', '#a9a089'], edge: 'clean', knob: ['#8fb3ea', '#3f6fbf', '#28498a'],
      ribbon: ['#e06b67', '#c0504d', '#8e3532'], seal: ['#7fa6e0', '#3f6fbf', '#28498a'], stains: 0, pattern: 'lines', font: 'hand',
      text: { ink: '#22304f', head: '#c0504d', by: '#1f5fa8', shut: '#3a4a6a', shutBy: '#1f5fa8' } },
    hazine: { name: 'Hazine haritası', paper: ['#e7c98e', '#d9b475', '#c49a5a', '#a67a3f', '#7d5729'], burn: '#5a3a1c', edge: 'burn', knob: ['#7a5534', '#4f3420', '#2b1b10'],
      ribbon: ['#cfa970', '#98764a', '#5f4a2e'], ribbonStyle: 'rope', seal: ['#6a6a6a', '#2e2e2e', '#121212'], stains: 6, ring: true, candle: true, pattern: 'map',
      text: { ink: '#3b2410', head: '#6b4422', by: '#8a2a1a', shut: '#4a2e14', shutBy: '#8a2a1a' } },
    ayaz: { name: 'Ayaz', paper: ['#eef6fb', '#e2eef7', '#cfe1ee', '#b3cce0', '#8aaac4'], edge: 'clean', knob: ['#ffffff', '#c6d3de', '#8798a8'],
      ribbon: ['#a8dcf8', '#5aa9df', '#2f74a8'], seal: ['#cdebff', '#6fb7ea', '#2f6fa3'], seal2: 'star', stains: 0, pattern: 'snow',
      text: { ink: '#1b3550', head: '#5b7d99', by: '#2f74a8', shut: '#3d5a75', shutBy: '#2f74a8' } },
    sakura: { name: 'Sakura', paper: ['#fdf1f3', '#f9e3e8', '#f0cfd8', '#ddb0bd', '#b88896'], edge: 'deckle', knob: ['#8a5a4a', '#5e3a2e', '#3a231b'],
      ribbon: ['#f6a9c4', '#e27aa0', '#b04f74'], seal: ['#f7a1c0', '#d9548a', '#9a2f5c'], stains: 0, pattern: 'petals',
      text: { ink: '#4a2a35', head: '#a0607a', by: '#b04f74', shut: '#7a4a5a', shutBy: '#b04f74' } },
    orman: { name: 'Orman', paper: ['#eef1dc', '#e2e8c8', '#d0d9ad', '#b4c08a', '#8d9a62'], edge: 'deckle', knob: ['#8a6a44', '#5e4528', '#3a2a17'],
      ribbon: ['#8cba5e', '#5b8a3a', '#3a5e24'], ribbonStyle: 'rope', seal: ['#a6d276', '#5e9a3a', '#355e20'], stains: 2, pattern: 'leaves',
      text: { ink: '#22331a', head: '#5a6e3a', by: '#3f6b2a', shut: '#3e5228', shutBy: '#3f6b2a' } },
    kadife: { name: 'Kadife', paper: ['#741f30', '#681c2b', '#5a1826', '#4a131f', '#380e17'], edge: 'clean', knob: GOLD,
      ribbon: GOLD, seal: ['#ffe39a', '#d9b04f', '#8f6d24'], stains: 0, candle: true, pattern: 'velvet', italic: true,
      text: { ink: '#f6e3b6', head: '#d8b98a', by: '#ffd27a', shut: '#f0d8a6', shutBy: '#ffd27a' } },
    tebesir: { name: 'Kara tahta', paper: ['#31503f', '#2b4738', '#253e31', '#1f3429', '#172820'], edge: 'clean', knob: ['#c49558', '#8a6234', '#5a3e20'],
      ribbon: ['#f4f4ec', '#d6d6ca', '#a3a397'], seal: ['#fff3b8', '#e6cf6a', '#a18a2e'], stains: 0, pattern: 'chalk', font: 'hand',
      text: { ink: '#f2f2ea', head: '#cfd8c8', by: '#f5e6a8', shut: '#e6e9de', shutBy: '#f5e6a8' } },
  };
  for (const t of Object.values(THEMES)) {
    t.P = t.paper.map(hex);
    t.B = hex(t.burn || t.paper[4]);
    t.K = t.knob.map(hex); t.R = t.ribbon.map(hex); t.S = t.seal.map(hex);
  }
  const LIGHT = hex('#ffd98e');
  const WAX = hex('#f3ead6'), WAX_LO = hex('#d6c7a8'), WICK = hex('#3a2a1f');
  const FLAME_CORE = hex('#fff7cf'), FLAME = hex('#ffc35a'), FLAME_TIP = hex('#ff7d36');
  const BR = BRASS.map(hex);
  const EBRU = [
    ['#1d3a6b', '#2f7591', '#efe3c8', '#b5523b', '#e0b04e', '#264f7d'],
    ['#6b1f2a', '#b8873a', '#f1e4c6', '#2d4a5e', '#9c3b33', '#d9b467'],
    ['#2f4a35', '#7a9a5c', '#efe4c9', '#8c5a2b', '#c7a14a', '#3f6b5a'],
  ].map((p) => p.map(hex));

  function start(canvas, card, opts = {}) {
    const base = document.createElement('canvas');
    const native = document.createElement('canvas');
    let W = 0, H = 0, S = 2, seed = 1, built = '', textFor = '';
    let thick = ROLL, p = 1; // alttaki rulonun kalınlığı (native piksel) ve açılma oranı
    let frame = 0;
    let T = THEMES.parsomen;

    const P = (g, x, y, c) => { g.fillStyle = css(c); g.fillRect(x, y, 1, 1); };
    const candleAt = () => ({ x: W - 12, y: H - thick });
    const lit = () => p > 0.97 && T.candle; // mum yalnız rulo tam açılınca yanar

    // Yazı renkleri ve yazı tipi temadan (scene.css bunları kullanır).
    function applyText(id) {
      if (textFor === id) return;
      textFor = id;
      const t = T.text;
      for (const [k, v] of Object.entries({ ink: t.ink, head: t.head, by: t.by, shut: t.shut, 'shut-by': t.shutBy })) card.style.setProperty(`--pm-${k}`, v);
      card.dataset.font = T.font || 'serif';
      card.dataset.italic = T.italic ? '1' : '0';
    }

    function rollState(rect, dpr) {
      if (card.dataset.roll !== '1') return { p: 1, thick: ROLL };
      const h0 = Number(card.dataset.h0) || 0, h1 = Number(card.dataset.h1) || 0;
      const k = h1 > h0 ? clamp((rect.height - h0) / (h1 - h0)) : 0;
      const closed = Math.max(ROLL + 4, Math.round((h0 * dpr) / S) - ROLL);
      return { p: k, thick: Math.round(closed + (ROLL - closed) * k) };
    }

    // Kâğıdın tonuna desenin eklediği koyuluk (v'ye eklenir; eksi değer açar).
    function shade(x, y) {
      if (T.pattern === 'fiber') return (((x >> 1) % 3 === 0) ? 0.09 : 0) + (((y >> 1) % 4 === 0) ? 0.06 : 0) - (((x + 1) % 7 === 0) ? 0.05 : 0);
      if (T.pattern === 'velvet') return 0.16 * Math.sin(x * 0.21) ** 2 - 0.05;
      return 0;
    }

    // Desen: kâğıdın üstüne tohuma göre yerleşen küçük şekiller. Konumlar tam açık boya göre (açılırken kaymaz).
    function pattern(g, r, full, bottom) {
      const inside = (x, y) => x >= 3 && x < W - 3 && y >= ROLL + 1 && y < bottom - 1;
      const put = (x, y, c) => { if (inside(x, y)) P(g, x, y, c); };
      const n = (k) => Math.round((W * full) / k);
      const light = mix(T.P[0], [255, 255, 255], 0.5);
      switch (T.pattern) {
        case 'dust':
          for (let i = 0; i < n(55); i++) put(Math.floor(r() * W), Math.floor(r() * full), mix(T.P[0], [220, 226, 255], 0.25 + r() * 0.25));
          break;
        case 'stars':
          for (let i = 0; i < n(150); i++) {
            const x = Math.floor(r() * W), y = Math.floor(r() * full), c = r() < 0.3 ? hex('#ffe9b8') : hex('#dfe6ff');
            put(x, y, mix(T.P[0], c, 0.35 + r() * 0.45));
            if (r() < 0.1) { const b = mix(T.P[0], c, 0.55); put(x - 1, y, b); put(x + 1, y, b); put(x, y - 1, b); put(x, y + 1, b); }
          }
          break;
        case 'marble': {
          const pal = EBRU[Math.floor(r() * EBRU.length)];
          const s1 = r() * 6.3, s2 = r() * 6.3;
          for (let y = ROLL; y < bottom; y++) {
            for (let x = 2; x < W - 2; x++) {
              const band = Math.min(x - 2, W - 3 - x, y - ROLL, bottom - 1 - y);
              if (band > 4) continue;
              if (band === 4) { P(g, x, y, hex('#c9a240')); continue; }
              const a = Math.sin(x * 0.33 + Math.sin(y * 0.21 + s1) * 2.2) + 0.6 * Math.sin(y * 0.37 + x * 0.12 + s2);
              const f = (a * 0.5 + 2) % 1;
              P(g, x, y, pal[Math.floor(f * pal.length) % pal.length]);
            }
          }
          break;
        }
        case 'frame': {
          const gold = hex('#c9a240'), gold2 = hex('#e4c46e');
          for (let y = ROLL + 3; y < bottom - 3; y++) for (const x of [5, W - 6]) P(g, x, y, gold);
          for (let x = 5; x < W - 5; x++) for (const y of [ROLL + 3, bottom - 4]) if (y > ROLL + 2 && y < bottom - 2) P(g, x, y, gold);
          for (let y = ROLL + 5; y < bottom - 5; y++) for (const x of [7, W - 8]) if ((y & 1) === 0) P(g, x, y, gold2);
          for (const [cx, cy] of [[6, ROLL + 4], [W - 7, ROLL + 4], [6, bottom - 5], [W - 7, bottom - 5]]) {
            if (cy <= ROLL + 2 || cy >= bottom - 2) continue;
            for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) put(cx + dx, cy + dy, gold2);
          }
          break;
        }
        case 'lines': {
          // Çizgiler yazı satırlarının altında (satırlar --pm-lh aralıklı); solda kırmızı kenar.
          const first = card.querySelector('.pm-lines p');
          const top = first ? first.getBoundingClientRect().top - card.getBoundingClientRect().top : 30;
          const lh = (first && parseFloat(getComputedStyle(first).lineHeight)) || 22;
          const k = devicePixelRatio / S;
          const blue = hex('#b9cbea'), red = hex('#e7a2a0');
          for (let i = -1; i < 40; i++) {
            const y = Math.round((top + lh * (i + 1)) * k) - 1;
            if (y <= ROLL + 2) continue;
            for (let x = 3; x < W - 3; x++) put(x, y, blue);
          }
          for (let y = ROLL + 1; y < bottom - 1; y++) put(9, y, red);
          break;
        }
        case 'washi':
          for (let i = 0; i < n(40); i++) {
            let x = r() * W, y = r() * full;
            const dx = r() - 0.5, dy = (r() - 0.5) * 0.6, len = 3 + r() * 7, c = r() < 0.5 ? T.P[2] : mix(T.P[0], [255, 255, 255], 0.6);
            for (let j = 0; j < len; j++) { put(Math.round(x), Math.round(y), c); x += dx * 1.6; y += dy * 1.6; }
          }
          break;
        case 'map': {
          const red = mix(hex('#9a3a22'), T.P[1], 0.45); // yazının arkasında soluk kalsın
          let x = 8 + r() * 12, y = full * (0.55 + r() * 0.1);
          const ex = W - 16 - r() * 10, ey = full * (0.8 + r() * 0.06);
          for (let i = 0; i < 60; i++) {
            const t = i / 60;
            const px = Math.round(x + (ex - x) * t), py = Math.round(y + (ey - y) * t + Math.sin(t * 7 + seed) * 5);
            if (i % 4 < 2) put(px, py, red);
          }
          for (let d = -2; d <= 2; d++) { put(Math.round(ex) + d, Math.round(ey) + d, red); put(Math.round(ex) + d, Math.round(ey) - d, red); }
          // Pusula gülü sol üstte, soluk.
          const cx = W - 14, cy = ROLL + 12, c = T.P[3];
          for (let d = -4; d <= 4; d++) { put(cx + d, cy, c); put(cx, cy + d, c); }
          for (let d = -2; d <= 2; d++) { put(cx + d, cy + d, c); put(cx + d, cy - d, c); }
          break;
        }
        case 'snow':
          for (let i = 0; i < n(120); i++) {
            const x = Math.floor(r() * W), y = Math.floor(r() * full), c = [255, 255, 255];
            if (r() < 0.25) { for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) put(x + dx, y + dy, mix(T.P[1], c, dx || dy ? 0.75 : 1)); } else put(x, y, mix(T.P[2], c, 0.8));
          }
          break;
        case 'petals':
          for (let i = 0; i < n(170); i++) {
            const x = Math.floor(r() * W), y = Math.floor(r() * full);
            const c = mix(r() < 0.5 ? hex('#f4a6c0') : hex('#e98fb0'), T.P[0], 0.3);
            if (r() < 0.18) {
              for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(x + dx, y + dy, c);
              put(x, y, hex('#f7d36b'));
            } else { put(x, y, c); put(x + 1, y, mix(c, T.P[0], 0.4)); }
          }
          break;
        case 'leaves':
          for (let i = 0; i < n(230); i++) {
            const x = Math.floor(r() * W), y = Math.floor(r() * full), a = mix(hex('#7aa556'), T.P[0], 0.4), b = mix(hex('#4c7a33'), T.P[0], 0.35);
            const flip = r() < 0.5 ? 1 : -1;
            put(x, y, b); put(x + flip, y - 1, a); put(x + 2 * flip, y - 1, a); put(x + flip, y, a); put(x - flip, y + 1, mix(hex('#6a5434'), T.P[0], 0.4));
          }
          break;
        case 'chalk':
          for (let i = 0; i < n(55); i++) put(Math.floor(r() * W), Math.floor(r() * full), mix(T.P[0], [240, 240, 232], 0.2 + r() * 0.3));
          break;
        default:
      }
      return light;
    }

    // Rulo: sarılı kâğıt (silindir gölgesi) ve iki uçta topuz. Kalın rulo (kapalı) sarım katlarıyla.
    function roll(g, y0, n) {
      for (let j = 0; j < n; j++) {
        const t = n > 1 ? j / (n - 1) : 0.5;
        const lv = clamp(Math.abs(t - 0.38) * 2.1, 0, 1) * 4;
        for (let x = 3; x < W - 3; x++) {
          const lo = Math.floor(lv);
          let idx = lv - lo > th(x, y0 + j) ? lo + 1 : lo;
          const wrap = n > ROLL && (x * 2 + j * 5) % 23 === 0 && j > 1 && j < n - 2;
          if ((x + j) % 9 === 0 && j > 1 && j < n - 2 && n <= ROLL) idx = Math.min(4, idx + 1);
          P(g, x, y0 + j, wrap ? mix(T.P[Math.min(4, idx)], T.P[4], 0.55) : T.P[Math.min(4, idx)]);
        }
      }
      const ky = y0 + Math.round((n - ROLL) / 2);
      for (const kx of [0, W - 3]) {
        for (let j = 1; j < ROLL - 1; j++) for (let i = 0; i < 3; i++) P(g, kx + i, ky + j, j === 1 ? T.K[0] : j === ROLL - 2 ? T.K[2] : T.K[1]);
        P(g, kx + 1, ky, T.K[2]); P(g, kx + 1, ky + ROLL - 1, T.K[2]);
      }
    }

    // Kurdele ve mühür (yalnız kapalıyken).
    function seal(g) {
      const cx = Math.floor(W / 2), cy = Math.round(ROLL + (H - ROLL) / 2) - 1;
      const [hi, mid, lo] = T.R;
      const style = T.ribbonStyle || 'ribbon';
      for (let y = 0; y < H; y++) {
        if (style === 'string') { P(g, cx, y, mid); continue; }
        for (let i = -2; i < 2; i++) {
          let c = i === -2 ? hi : i === 1 ? lo : mid;
          if (style === 'rope') c = (y + i * 2 + 8) % 4 < 2 ? hi : (y + i * 2 + 8) % 4 === 2 ? mid : lo;
          P(g, cx + i, y, c);
        }
      }
      const [shi, smid, slo] = T.S;
      const shape = T.seal2 || 'round';
      const R = 6;
      for (let y = -R; y <= R; y++) {
        for (let x = -R; x <= R; x++) {
          let inS, d;
          if (shape === 'square') { d = Math.max(Math.abs(x), Math.abs(y)); inS = d <= R - 1; d += 1; }
          else if (shape === 'star') { d = Math.min(Math.max(Math.abs(x), Math.abs(y)) * 1.18, (Math.abs(x) + Math.abs(y)) * 0.86); inS = d <= R; }
          else { d = Math.hypot(x, y * 1.05) + (((x * 7 + y * 3) & 3) === 0 ? 0.35 : 0); inS = d <= R; }
          if (!inS) continue;
          let c = d > R - 1.2 ? slo : smid;
          if (d < R - 1.2 && x + y < -3 && d > 2) c = shi;
          if (shape === 'square') { if ((Math.abs(x) === 2 || Math.abs(y) === 2) && d < R - 1) c = shi; }
          else if (d <= 2.2 && d > 1.2) c = slo;
          P(g, cx + x, cy + y, c);
        }
      }
      P(g, cx, cy, shi);
    }

    function candle(g) {
      const c = candleAt();
      for (let i = 0; i < 9; i++) { P(g, c.x - 1 + i, c.y - 1, i === 0 || i === 8 ? BR[2] : BR[1]); P(g, c.x - 1 + i, c.y - 2, i > 0 && i < 8 ? BR[0] : BR[1]); }
      P(g, c.x + 8, c.y - 3, BR[1]); P(g, c.x + 8, c.y - 4, BR[2]);
      for (let y = c.y - 10; y < c.y - 2; y++) for (let i = 2; i <= 4; i++) P(g, c.x + i, y, i === 4 ? WAX_LO : WAX);
      P(g, c.x + 2, c.y - 9, WAX_LO); P(g, c.x + 1, c.y - 4, WAX); P(g, c.x + 5, c.y - 7, WAX_LO);
      P(g, c.x + 3, c.y - 11, WICK);
    }

    function build() {
      base.width = W; base.height = H;
      const g = base.getContext('2d');
      g.clearRect(0, 0, W, H);
      const r = rng(seed);
      // Lekeler ve desen tam açık kâğıda göre yerleşir (açılırken yerinde kalsın).
      const full = Number(card.dataset.h1) ? Math.round((Number(card.dataset.h1) * devicePixelRatio) / S) : H;
      const dark = T.P[0][0] + T.P[0][1] + T.P[0][2] < 300; // koyu kâğıtta lekeler daha hafif
      const stains = Array.from({ length: T.stains || 0 }, () => ({ x: 4 + r() * (W - 8), y: ROLL + 3 + r() * (full - ROLL * 2 - 6), rad: 5 + r() * 9, k: (0.25 + r() * 0.35) * (dark ? 0.5 : 1) }));
      const ring = { x: 10 + r() * (W - 30), y: ROLL + 6 + r() * Math.max(1, full - ROLL * 2 - 16), rad: 4 + r() * 3 };
      const tornL = Array.from({ length: H }, () => r()), tornR = Array.from({ length: H }, () => r());
      const bottom = H - thick;
      const edgeK = T.edge === 'burn' ? 0.55 : 0.3;
      for (let y = ROLL; y < bottom; y++) {
        for (let x = 2; x < W - 2; x++) {
          const edge = Math.min(x - 2, W - 3 - x, (y - ROLL) * 1.6, (bottom - 1 - y) * 1.6);
          let v = edgeK * clamp(1 - edge / 9) + 0.12 + shade(x, y);
          for (const s of stains) { const d = Math.hypot(x - s.x, (y - s.y) * 1.3); if (d < s.rad) v += s.k * (1 - d / s.rad) ** 2; }
          if (T.ring && Math.abs(Math.hypot(x - ring.x, y - ring.y) - ring.rad) < 0.7) v += 0.22;
          if (y === ROLL || y === ROLL + 1) v += y === ROLL ? 0.5 : 0.25; // çubuğun gölgesi
          if (y === bottom - 1) v += 0.35;
          const lv = clamp(v, 0, 0.999) * 4;
          const lo = Math.floor(lv);
          P(g, x, y, T.P[Math.min(4, lv - lo > th(x, y) ? lo + 1 : lo)]);
        }
        // Kenarlar: yanık/yırtık, el yapımı kâğıt gibi yumuşak düzensiz ya da düz ince koyu çizgi.
        if (T.edge === 'burn') {
          if (tornL[y] < 0.3) { g.clearRect(2, y, 1, 1); P(g, 3, y, T.B); } else if (tornL[y] < 0.55) P(g, 2, y, T.B);
          if (tornR[y] < 0.3) { g.clearRect(W - 3, y, 1, 1); P(g, W - 4, y, T.B); } else if (tornR[y] < 0.55) P(g, W - 3, y, T.B);
        } else if (T.edge === 'deckle') {
          if (tornL[y] < 0.35) g.clearRect(2, y, 1, 1);
          if (tornR[y] < 0.35) g.clearRect(W - 3, y, 1, 1);
        } else {
          P(g, 2, y, T.P[3]); P(g, W - 3, y, T.P[3]);
        }
      }
      pattern(g, r, full, bottom);
      roll(g, 0, ROLL);
      roll(g, H - thick, thick);
      if (p < 0.06) seal(g);
      if (lit()) candle(g);
    }

    function draw() {
      if (card.hidden || card.classList.contains('off') || document.hidden) return;
      const id = THEMES[card.dataset.theme] ? card.dataset.theme : 'parsomen';
      T = THEMES[id];
      applyText(id);
      const rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = devicePixelRatio;
      S = Math.max(2, Math.round((rect.width * dpr) / 110));
      const w = Math.ceil((rect.width * dpr) / S), h = Math.ceil((rect.height * dpr) / S);
      ({ p, thick } = rollState(rect, dpr));
      card.style.setProperty('--rollB', `${(thick * S) / dpr}px`);
      card.style.setProperty('--px', `${S / dpr}px`);
      const key = `${id}|${w}x${h}|${seed}|${thick}|${p < 0.06 ? 0 : 1}|${lit() ? 1 : 0}`;
      if (key !== built) {
        W = w; H = h;
        native.width = W; native.height = H;
        canvas.width = W * S; canvas.height = H * S;
        canvas.style.width = `${(W * S) / dpr}px`;
        canvas.style.height = `${(H * S) / dpr}px`;
        build();
        built = key;
      } else if (!lit()) return; // mumsuz temada her karede yeniden çizmeye gerek yok
      frame++;
      const g = native.getContext('2d');
      g.clearRect(0, 0, W, H);
      g.drawImage(base, 0, 0);
      if (lit()) {
        // Mum ışığı: alevin çevresinde kâğıt sıcak tona kayar, titreşimle nefes alır.
        const c = candleAt();
        const fx = c.x + 3, fy = c.y - 13;
        const flick = 0.75 + 0.25 * Math.sin(frame * 0.9) * Math.sin(frame * 0.37 + 1.3);
        const R = 22;
        const img = g.getImageData(0, 0, W, H);
        const d = img.data;
        for (let y = Math.max(0, fy - R); y < Math.min(H, fy + R); y++) {
          for (let x = Math.max(0, fx - R); x < Math.min(W, fx + R); x++) {
            const i = (y * W + x) * 4;
            if (!d[i + 3]) continue;
            const k = clamp(1 - Math.hypot(x - fx, (y - fy) * 1.15) / R) ** 2 * 0.42 * flick;
            if (k <= 0.02 || k < th(x, y) * 0.12) continue;
            d[i] = d[i] + (LIGHT[0] - d[i]) * k; d[i + 1] = d[i + 1] + (LIGHT[1] - d[i + 1]) * k; d[i + 2] = d[i + 2] + (LIGHT[2] - d[i + 2]) * k;
          }
        }
        g.putImageData(img, 0, 0);
        const sway = Math.round(Math.sin(frame * 0.6) * 0.6);
        const tall = frame % 7 < 2 ? 1 : 0;
        P(g, fx, fy + 1, FLAME_CORE);
        P(g, fx, fy, FLAME);
        P(g, fx + sway, fy - 1, FLAME);
        if (tall || flick > 0.9) P(g, fx + sway, fy - 2, FLAME_TIP);
        if (frame % 3 === 0) P(g, fx + (sway || 1), fy + 1, FLAME);
      }
      const out = canvas.getContext('2d');
      out.imageSmoothingEnabled = false;
      out.clearRect(0, 0, canvas.width, canvas.height);
      out.drawImage(native, 0, 0, W * S, H * S);
    }

    new ResizeObserver(() => { built = ''; draw(); }).observe(card);
    // Hafif modda (opts.lite()) yarı hızda. Kart kapalıyken ya da kartlar görünmezken (opts.sleeping()) çizilmez.
    const tick = () => {
      const off = !!opts.sleeping?.();
      if (!off) draw();
      setTimeout(tick, off ? 1000 : opts.lite?.() ? 250 : 125);
    };
    setTimeout(tick, 125);
    return {
      // Her şiirde lekeler ve desen başka yerde.
      setText(text) { const s = hash(text); if (s !== seed) { seed = s; built = ''; draw(); } },
      redraw() { built = ''; draw(); },
    };
  }

  window.PoemScroll = { start, THEMES: Object.fromEntries(Object.entries(THEMES).map(([id, t]) => [id, t.name])) };
})();
