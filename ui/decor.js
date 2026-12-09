// Özel gün süsleri: pixel kartın üst kenarından sarkan şerit (her sahnede ve odada aynı yerde).
// Hangi gün olduğu ana süreçte hesaplanır (store.decorOf → state.decor): dogum, bayram, milli, ramazan, kandil (fenerler, Ramazan'la aynı), yilbasi, sevgili.
// draw(set, W, H, kind, now, k): set(x, y, [r,g,b]) tampona piksel koyar; k = bir süs pikselinin tampon pikseli
// (iki kat sık ızgaralı sahnelerde 2, süs her sahnede aynı iri görünsün).
(() => {
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));
  const ROPE = hex('#3a3346');
  const PAL = {
    yilbasi: ['#e8473f', '#f2c14e', '#4fb477', '#4f8fe8', '#f08bd0'].map(hex),
    bayram: ['#e8473f', '#f2c14e', '#4fb477', '#4f8fe8', '#b67be0'].map(hex),
    milli: ['#e30a17', '#f4f1ec'].map(hex),
    dogum: ['#f6a5c0', '#a5d8f6', '#f9e28a', '#b8f0c2', '#d5b8f6'].map(hex),
    sevgili: ['#e8475f', '#f590a8', '#c92a4a'].map(hex),
  };
  const GOLD = hex('#e8b04a'), LANTERN = hex('#c8463d'), GLOW = hex('#ffe2a0'), MOON = hex('#f4e7b0');
  const HEART = ['.##.##.', '#######', '.#####.', '..###..', '...#...'];

  // İp: kart boyunca sarkan kavisler (her aralık bir kavis).
  function rope(set, W, span, sag) {
    const ys = [];
    for (let x = 0; x < W; x++) {
      const t = (x % span) / span;
      const y = 1 + Math.round(sag * Math.sin(Math.PI * t));
      ys[x] = y;
      set(x, y, ROPE);
    }
    return ys;
  }

  function draw(set0, W0, H0, kind, now, k = 1) {
    if (!kind || W0 < 24 || H0 < 16) return;
    const set = k === 1 ? set0 : (x, y, c) => { for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) set0(x * k + i, y * k + j, c); };
    const W = Math.floor(W0 / k);
    if (kind === 'yilbasi') {
      // Yanıp sönen renkli ampuller: her ampul kendi sırasıyla.
      const ys = rope(set, W, 18, 2);
      const step = Math.floor(now / 600);
      for (let x = 2; x < W - 1; x += 4) {
        const n = (x - 2) / 4;
        const c = PAL.yilbasi[(n + step) % PAL.yilbasi.length];
        const on = (n * 7 + step) % 5 !== 0;
        const y = ys[x] + 1;
        set(x, y, on ? c : mix(c, ROPE, 0.6));
        set(x, y + 1, on ? mix(c, [255, 255, 255], 0.35) : mix(c, ROPE, 0.6));
      }
      return;
    }
    if (kind === 'ramazan' || kind === 'kandil') {
      // Sarkan küçük fenerler + sağ üstte hilal.
      const ys = rope(set, W, 22, 1);
      for (let x = 6, n = 0; x < W - 10; x += 14, n++) {
        const drop = 2 + (n % 2) * 2, y0 = ys[x] + 1;
        for (let y = y0; y < y0 + drop; y++) set(x, y, ROPE);
        const top = y0 + drop;
        set(x, top, GOLD);
        const glow = mix(GLOW, LANTERN, (Math.sin(now / 400 + n * 1.7) + 1) / 4);
        for (let j = 1; j <= 3; j++) for (let i = -1; i <= 1; i++) set(x + i, top + j, i === 0 ? glow : LANTERN);
        set(x, top + 4, GOLD);
      }
      const mx = W - 6, my = 4;
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
        const inA = i * i + j * j <= 5, inB = (i - 1) * (i - 1) + (j + 0.5) * (j + 0.5) <= 3.2;
        if (inA && !inB) set(mx + i, my + j, MOON);
      }
      return;
    }
    if (kind === 'sevgili') {
      const ys = rope(set, W, 20, 2);
      for (let x = 4, n = 0; x < W - 7; x += 10, n++) {
        const c = PAL.sevgili[n % PAL.sevgili.length], y0 = ys[x] + 1 + Math.round(Math.sin(now / 500 + n));
        HEART.forEach((row, j) => [...row].forEach((v, i) => { if (v === '#') set(x - 3 + i, y0 + j, c); }));
      }
      return;
    }
    // Bayrak şeridi (bayram, milli, doğum günü): ipten sarkan üçgenler, rüzgârda hafifçe sallanır.
    const pal = PAL[kind] || PAL.bayram;
    const ys = rope(set, W, 16, 2);
    for (let x = 1, n = 0; x < W - 4; x += 5, n++) {
      const c = pal[n % pal.length], y0 = ys[x + 2] + 1;
      const sway = Math.round(Math.sin(now / 450 + n * 0.9) * 0.6);
      for (let j = 0; j < 4; j++) {
        const half = 2 - Math.floor(j * 0.7);
        for (let i = -half; i <= half; i++) set(x + 2 + i + (j > 1 ? sway : 0), y0 + j, j === 0 ? mix(c, ROPE, 0.15) : c);
      }
    }
    if (kind === 'dogum') {
      // Konfeti: yavaşça düşen birkaç renkli nokta.
      const H = Math.floor(H0 / k);
      for (let n = 0; n < 14; n++) {
        const x = (n * 37 + 11) % W, sp = 0.004 + (n % 5) * 0.0015;
        const y = Math.floor(((now * sp + n * 23) % (H + 10)) - 5);
        if (y > 6) set(x + Math.round(Math.sin(now / 300 + n)), y, pal[n % pal.length]);
      }
    }
  }

  window.MasaDecor = { draw };
})();
