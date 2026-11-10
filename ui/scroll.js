// Günün şiiri kartının arkası: pixel art parşömen rulosu. Odadaki gibi küçük bir tuvale piksel piksel çizilir,
// tam sayı ölçekle büyütülür. Üstte ve altta sarılı rulo ve tahta topuzlar, yıpranmış kenarlar, şiire göre değişen
// lekeler; sağ altta pirinç tabaklı bir mum: alevi titrer, ışığı parşömene vurur (ışık titretmeli/dithered).
// Kartın yazıları HTML'de, bu tuvalin üstünde. --px (bir pikselin CSS boyu) kartın iç boşluklarını ayarlar.
// Kapalı rulo (3.26.5): kart kapalıyken üstte çubuk, altta kalın sarılı kâğıt, ortada kurdele ve mum mührü çizilir.
// Açılırken kart uzar; alttaki rulo aşağı iner ve kâğıt açıldıkça incelir (kalınlık açılma oranına göre).
// Oran kartın yüksekliğinden: data-roll varken p = (yükseklik - data-h0) / (data-h1 - data-h0); yoksa tam açık.
// --rollB: alttaki rulonun CSS yüksekliği, yazı onun altına taşmasın diye (scene.css).
// Ebru teması da burada: kartın kenarında yavaşça akan ebru (renk düzeni şiire göre); ortadaki sayfa CSS'te.
// Defter ve gece temaları yalnız CSS, tuval çizilmez.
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

  // Parşömen tonları: açıktan koyuya; en koyusu yanık kenar.
  const PAPER = ['#f4e4bf', '#ead3a2', '#dcbd86', '#c49e64', '#a47c47'].map(hex);
  const BURN = hex('#7a5530');
  const WOOD = hex('#6b4228'), WOOD_HI = hex('#9a6640'), WOOD_LO = hex('#43281a');
  const BRASS = hex('#b8862f'), BRASS_HI = hex('#e8c46a'), BRASS_LO = hex('#7d5a1f');
  const WAX = hex('#f3ead6'), WAX_LO = hex('#d6c7a8'), WICK = hex('#3a2a1f');
  const FLAME_CORE = hex('#fff7cf'), FLAME = hex('#ffc35a'), FLAME_TIP = hex('#ff7d36');
  const LIGHT = hex('#ffd98e');
  const SEAL = hex('#a3262a'), SEAL_LO = hex('#6e1416'), SEAL_HI = hex('#d4504a'), RIBBON = hex('#8e1f22'), RIBBON_HI = hex('#b83a36');
  const ROLL = 6; // rulo yüksekliği (native piksel)
  // Ebru renk düzenleri: lacivert-turkuaz, bordo-altın, yeşil-toprak.
  const EBRU = [
    ['#1d3a6b', '#2f7591', '#efe3c8', '#b5523b', '#e0b04e', '#264f7d'],
    ['#6b1f2a', '#b8873a', '#f1e4c6', '#2d4a5e', '#9c3b33', '#d9b467'],
    ['#2f4a35', '#7a9a5c', '#efe4c9', '#8c5a2b', '#c7a14a', '#3f6b5a'],
  ].map((p) => p.map(hex));

  function start(canvas, card) {
    const base = document.createElement('canvas');
    const native = document.createElement('canvas');
    let W = 0, H = 0, S = 2, seed = 1, built = '';
    let thick = ROLL, p = 1; // alttaki rulonun kalınlığı (native piksel) ve açılma oranı
    let frame = 0;

    const P = (g, x, y, c) => { g.fillStyle = css(c); g.fillRect(x, y, 1, 1); };

    function candleAt() { return { x: W - 12, y: H - thick }; }
    const lit = () => p > 0.97; // mum yalnız rulo tam açılınca yanar

    // Açılma oranı ve alttaki rulonun kalınlığı (kapalıyken çubuğun altındaki her şey sarılı kâğıt).
    function rollState(rect, dpr) {
      if (card.dataset.roll !== '1') return { p: 1, thick: ROLL };
      const h0 = Number(card.dataset.h0) || 0, h1 = Number(card.dataset.h1) || 0;
      const k = h1 > h0 ? clamp((rect.height - h0) / (h1 - h0)) : 0;
      const closed = Math.max(ROLL + 4, Math.round((h0 * dpr) / S) - ROLL);
      return { p: k, thick: Math.round(closed + (ROLL - closed) * k) };
    }

    function build() {
      base.width = W; base.height = H;
      const g = base.getContext('2d');
      g.clearRect(0, 0, W, H);
      const r = rng(seed);
      // Lekeler: şiire göre 4 yumuşak leke, biri hafif kahve halkası.
      // Lekelerin yeri tam açık kâğıda göre seçilir (açılırken yerinde kalsın, kaymasın).
      const full = Number(card.dataset.h1) ? Math.round((Number(card.dataset.h1) * devicePixelRatio) / S) : H;
      const stains = Array.from({ length: 4 }, () => ({ x: 4 + r() * (W - 8), y: ROLL + 3 + r() * (full - ROLL * 2 - 6), rad: 5 + r() * 9, k: 0.25 + r() * 0.35 }));
      const ring = { x: 10 + r() * (W - 30), y: ROLL + 6 + r() * Math.max(1, full - ROLL * 2 - 16), rad: 4 + r() * 3 };
      const tornL = Array.from({ length: H }, () => r()), tornR = Array.from({ length: H }, () => r());
      // Gövde.
      const bottom = H - thick;
      for (let y = ROLL; y < bottom; y++) {
        for (let x = 2; x < W - 2; x++) {
          const edge = Math.min(x - 2, W - 3 - x, (y - ROLL) * 1.6, (bottom - 1 - y) * 1.6);
          let v = 0.55 * clamp(1 - edge / 9) + 0.12; // kenara doğru koyulaşır
          for (const s of stains) { const d = Math.hypot(x - s.x, (y - s.y) * 1.3); if (d < s.rad) v += s.k * (1 - d / s.rad) ** 2; }
          const dr = Math.hypot(x - ring.x, y - ring.y);
          if (Math.abs(dr - ring.rad) < 0.7) v += 0.22;
          if (y === ROLL || y === ROLL + 1) v += y === ROLL ? 0.5 : 0.25; // rulonun gölgesi
          if (y === bottom - 1) v += 0.35;
          const lv = clamp(v, 0, 0.999) * (PAPER.length - 1);
          const lo = Math.floor(lv);
          const idx = lv - lo > th(x, y) ? lo + 1 : lo;
          P(g, x, y, PAPER[Math.min(PAPER.length - 1, idx)]);
        }
        // Yıpranmış yan kenarlar: bazı satırlarda bir piksel içeri yanık.
        if (tornL[y] < 0.3) { g.clearRect(2, y, 1, 1); P(g, 3, y, BURN); } else if (tornL[y] < 0.55) P(g, 2, y, BURN);
        if (tornR[y] < 0.3) { g.clearRect(W - 3, y, 1, 1); P(g, W - 4, y, BURN); } else if (tornR[y] < 0.55) P(g, W - 3, y, BURN);
      }
      // Rulolar: sarılı kâğıt (silindir gölgesi) ve iki uçta tahta topuz. Alttaki rulo kalınsa silindir gölgesi
      // kalınlığa yayılır, sarım katları ince çizgilerle görünür; topuzlar rulonun ortasında, çubuk boyunda kalır.
      const roll = (y0, n) => {
        for (let j = 0; j < n; j++) {
          const t = n > 1 ? j / (n - 1) : 0.5;
          const lv = clamp(Math.abs(t - 0.38) * 2.1, 0, 1) * (PAPER.length - 1);
          for (let x = 3; x < W - 3; x++) {
            const lo = Math.floor(lv);
            let idx = lv - lo > th(x, y0 + j) ? lo + 1 : lo;
            const wrap = n > ROLL && (x * 2 + j * 5) % 23 === 0 && j > 1 && j < n - 2; // sarım katları
            if ((x + j) % 9 === 0 && j > 1 && j < n - 2 && n <= ROLL) idx = Math.min(4, idx + 1);
            P(g, x, y0 + j, wrap ? mix(PAPER[Math.min(4, idx)], PAPER[4], 0.55) : PAPER[Math.min(4, idx)]);
          }
        }
        const ky = y0 + Math.round((n - ROLL) / 2);
        for (const kx of [0, W - 3]) {
          for (let j = 1; j < ROLL - 1; j++) for (let i = 0; i < 3; i++) P(g, kx + i, ky + j, j === 1 ? WOOD_HI : j === ROLL - 2 ? WOOD_LO : WOOD);
          P(g, kx + 1, ky, WOOD_LO); P(g, kx + 1, ky + ROLL - 1, WOOD_LO);
        }
      };
      roll(0, ROLL);
      roll(H - thick, thick);
      // Kurdele ve mum mührü: yalnız kapalıyken (açılmaya başlayınca mühür kalkar).
      if (p < 0.06) {
        const cx = Math.floor(W / 2), cy = Math.round(ROLL + (H - ROLL) / 2) - 1;
        for (let y = 0; y < H; y++) for (let i = -2; i < 2; i++) P(g, cx + i, y, i === -2 ? RIBBON_HI : i === 1 ? SEAL_LO : RIBBON);
        const R = 6;
        for (let y = -R; y <= R; y++) {
          for (let x = -R; x <= R; x++) {
            const d = Math.hypot(x, y * 1.05) + (((x * 7 + y * 3) & 3) === 0 ? 0.35 : 0); // kenarı biraz düzensiz
            if (d > R) continue;
            let col = d > R - 1.2 ? SEAL_LO : SEAL;
            if (d < R - 1.2 && x + y < -3 && d > 2) col = SEAL_HI;
            if (d <= 2.2 && d > 1.2) col = SEAL_LO; // ortadaki baskı halkası
            P(g, cx + x, cy + y, col);
          }
        }
        P(g, cx, cy, SEAL_HI);
      }
      if (!lit()) return;
      // Mum: pirinç tabak, mum gövdesi, damlalar (alev ve ışık her karede).
      const c = candleAt();
      for (let i = 0; i < 9; i++) { P(g, c.x - 1 + i, c.y - 1, i === 0 || i === 8 ? BRASS_LO : BRASS); P(g, c.x - 1 + i, c.y - 2, i > 0 && i < 8 ? BRASS_HI : BRASS); }
      P(g, c.x + 8, c.y - 3, BRASS); P(g, c.x + 8, c.y - 4, BRASS_LO); // tabak kulpu
      for (let y = c.y - 10; y < c.y - 2; y++) for (let i = 2; i <= 4; i++) P(g, c.x + i, y, i === 4 ? WAX_LO : WAX);
      P(g, c.x + 2, c.y - 9, WAX_LO); P(g, c.x + 1, c.y - 4, WAX); P(g, c.x + 5, c.y - 7, WAX_LO);
      P(g, c.x + 3, c.y - 11, WICK);
    }

    let ebruT = 0;
    function drawEbru(rect, dpr) {
      // Yumuşak (pikselsiz) desen: küçük tuvalde hesaplanır, büyütülürken yumuşatılır. Altı karede bir ilerler.
      const w = Math.ceil((rect.width * dpr) / 4), h = Math.ceil((rect.height * dpr) / 4);
      if (native.width !== w || native.height !== h) { native.width = w; native.height = h; }
      if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
        canvas.width = Math.round(rect.width * dpr); canvas.height = Math.round(rect.height * dpr);
        canvas.style.width = `${rect.width}px`; canvas.style.height = `${rect.height}px`;
      }
      ebruT += 0.05;
      const r = rng(seed);
      const pal = EBRU[Math.floor(r() * EBRU.length)];
      const s1 = r() * 6.3, s2 = r() * 6.3, s3 = r() * 6.3;
      const drops = Array.from({ length: 3 }, () => ({ x: r(), y: r(), k: 0.6 + r() * 0.6 }));
      const g = native.getContext('2d');
      const img = g.createImageData(w, h);
      const d = img.data;
      const t = ebruT;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const u = x / w, v = y / h;
          let a = v * 4.2 + 0.9 * Math.sin(u * 6.3 + t * 0.35 + s1) + 0.45 * Math.sin(v * 12 + u * 4 - t * 0.22 + s2);
          a += 0.35 * Math.sin((u + 0.3 * Math.sin(v * 4 + t * 0.15)) * 9 + s3);
          for (const p of drops) {
            const dd = Math.hypot(u - p.x, (v - p.y) * 1.3);
            a += p.k * Math.exp(-dd * dd * 18) * Math.sin(dd * 34 - t * 0.4);
          }
          const f = a - Math.floor(a);
          const pos = f * pal.length;
          const i0 = Math.floor(pos) % pal.length, i1 = (i0 + 1) % pal.length;
          const k = clamp((pos - Math.floor(pos) - 0.78) / 0.22); // renkler arasında ince geçiş damarı
          const c = mix(pal[i0], pal[i1], k);
          const o = (y * w + x) * 4;
          d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
      const out = canvas.getContext('2d');
      out.imageSmoothingEnabled = true;
      out.imageSmoothingQuality = 'high';
      out.drawImage(native, 0, 0, canvas.width, canvas.height);
    }

    function draw() {
      if (card.hidden || card.classList.contains('off') || document.hidden) return;
      const theme = card.dataset.theme || 'parsomen';
      if (theme !== 'parsomen' && theme !== 'ebru') return;
      const rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = devicePixelRatio;
      if (theme === 'ebru') {
        if (frame++ % 6 === 0 || built !== 'ebru') { built = 'ebru'; drawEbru(rect, dpr); }
        return;
      }
      if (built === 'ebru') built = '';
      S = Math.max(2, Math.round((rect.width * dpr) / 110));
      const w = Math.ceil((rect.width * dpr) / S), h = Math.ceil((rect.height * dpr) / S);
      ({ p, thick } = rollState(rect, dpr));
      card.style.setProperty('--rollB', `${(thick * S) / dpr}px`);
      const key = `${w}x${h}|${seed}|${thick}|${p < 0.06 ? 0 : 1}|${lit() ? 1 : 0}`;
      if (key !== built) {
        W = w; H = h;
        native.width = W; native.height = H;
        canvas.width = W * S; canvas.height = H * S;
        canvas.style.width = `${(W * S) / dpr}px`;
        canvas.style.height = `${(H * S) / dpr}px`;
        card.style.setProperty('--px', `${S / dpr}px`);
        build();
        built = key;
      }
      frame++;
      const g = native.getContext('2d');
      g.clearRect(0, 0, W, H);
      g.drawImage(base, 0, 0);
      if (!lit()) {
        const out0 = canvas.getContext('2d');
        out0.imageSmoothingEnabled = false;
        out0.clearRect(0, 0, canvas.width, canvas.height);
        out0.drawImage(native, 0, 0, W * S, H * S);
        return;
      }
      // Mum ışığı: alevin çevresinde parşömen sıcak tona kayar, titreşimle nefes alır.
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
      // Alev: üç-dört piksel, hafif sallanır, arada uzar.
      const sway = Math.round(Math.sin(frame * 0.6) * 0.6);
      const tall = frame % 7 < 2 ? 1 : 0;
      P(g, fx, fy + 1, FLAME_CORE);
      P(g, fx, fy, FLAME);
      P(g, fx + sway, fy - 1, FLAME);
      if (tall || flick > 0.9) P(g, fx + sway, fy - 2, FLAME_TIP);
      if (frame % 3 === 0) P(g, fx + (sway || 1), fy + 1, FLAME);
      const out = canvas.getContext('2d');
      out.imageSmoothingEnabled = false;
      out.clearRect(0, 0, canvas.width, canvas.height);
      out.drawImage(native, 0, 0, W * S, H * S);
    }

    new ResizeObserver(() => { built = ''; draw(); }).observe(card);
    setInterval(draw, 125);
    return {
      // Her şiirde lekeler başka yerde.
      setText(text) { const s = hash(text); if (s !== seed) { seed = s; built = ''; draw(); } },
      redraw() { built = ''; draw(); },
    };
  }

  window.PoemScroll = { start };
})();
