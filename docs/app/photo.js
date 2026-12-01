// Kendi fotoğrafından pixel resim: duvar kağıdı (flow.js STYLES.foto) ve pixel odadaki poster (pixel.js).
// Fotoğraf ana süreçten küçültülmüş PNG baytları olarak gelir (photo:get). Burada blok sayısına küçültülür, renkleri
// azaltılır (kendi renkleri k-ortalamayla ya da seçilen paletin renk geçişiyle), istenirse Bayer deseniyle titreştirilir.
(() => {
  // Duvar kağıdında yatayda kaç blok.
  const BLOCKS = { ince: 320, orta: 200, kaba: 120 };
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  // Renk geçişi paletleri: koyudan açığa. "tema" seçili renk temasının duvar kağıdı renklerinden kurulur.
  const RAMPS = {
    gameboy: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'],
    sepya: ['#1e140e', '#4a3121', '#8a5a3b', '#c99a6b', '#f3e2c3'],
    gece: ['#070a1f', '#141d48', '#2f3f86', '#5f78c8', '#a9bcff', '#ffe3a1'],
  };
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  let bitmap = null, id = '', loading = '';
  const listeners = new Set();
  const cache = new Map(); // anahtar → tuval

  async function sync(state) {
    const want = state?.settings?.photo?.id || '';
    if (want === id || want === loading) return;
    loading = want;
    let bmp = null;
    if (want) {
      try {
        const bytes = await window.masa.photoGet();
        if (bytes) bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      } catch { bmp = null; }
    }
    if (loading !== want) return;
    loading = '';
    bitmap?.close?.();
    bitmap = bmp;
    id = bmp ? want : '';
    cache.clear();
    for (const fn of listeners) fn();
  }

  // Bir rengi paletteki en yakın renge.
  function nearest(pal, r, g, b) {
    let best = 0, bd = Infinity;
    for (let k = 0; k < pal.length; k++) {
      const p = pal[k];
      const d = (r - p[0]) ** 2 * 0.3 + (g - p[1]) ** 2 * 0.59 + (b - p[2]) ** 2 * 0.11;
      if (d < bd) { bd = d; best = k; }
    }
    return pal[best];
  }

  // k-ortalama (aynı fotoğrafta hep aynı sonuç: başlangıç parlaklığa göre eşit aralıklı seçilir).
  function kmeans(px, k) {
    const n = px.length / 4;
    const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => lum(px.subarray(a * 4, a * 4 + 3)) - lum(px.subarray(b * 4, b * 4 + 3)));
    let cent = Array.from({ length: k }, (_, j) => { const i = idx[Math.floor(((j + 0.5) / k) * n)] * 4; return [px[i], px[i + 1], px[i + 2]]; });
    const step = Math.max(1, Math.floor(n / 24000)); // büyük resimde örnekle
    for (let it = 0; it < 10; it++) {
      const sum = cent.map(() => [0, 0, 0, 0]);
      for (let i = 0; i < n; i += step) {
        const o = i * 4;
        let best = 0, bd = Infinity;
        for (let j = 0; j < k; j++) {
          const c = cent[j];
          const d = (px[o] - c[0]) ** 2 + (px[o + 1] - c[1]) ** 2 + (px[o + 2] - c[2]) ** 2;
          if (d < bd) { bd = d; best = j; }
        }
        const s = sum[best];
        s[0] += px[o]; s[1] += px[o + 1]; s[2] += px[o + 2]; s[3]++;
      }
      cent = cent.map((c, j) => (sum[j][3] ? sum[j].slice(0, 3).map((v) => v / sum[j][3]) : c));
    }
    return cent.map((c) => c.map(Math.round));
  }

  // Koyudan açığa sıralı birkaç renkten n adımlık geçiş.
  function ramp(stops, n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1)) * (stops.length - 1);
      const a = Math.min(stops.length - 2, Math.floor(t));
      out.push(lerp(stops[a], stops[a + 1], t - a).map(Math.round));
    }
    return out;
  }

  // Fotoğrafı bw×bh bloğa küçültüp renklerini azaltır. theme: duvar kağıdının 5 rengi ("tema" paleti için).
  function pixelate(bw, bh, opts = {}, theme = null) {
    if (!bitmap || bw < 2 || bh < 2) return null;
    const colors = opts.colors || 12;
    const palette = opts.palette || 'kendi';
    const key = [id, bw, bh, colors, palette, opts.dither ? 1 : 0, palette === 'tema' && theme ? theme.flat().map(Math.round).join(',') : ''].join('|');
    if (cache.has(key)) return cache.get(key);
    const c = document.createElement('canvas');
    c.width = bw; c.height = bh;
    const g = c.getContext('2d', { willReadFrequently: true });
    // Kırpma: hedefin en-boy oranına göre ortadan (cover).
    const sw = bitmap.width, sh = bitmap.height;
    const scale = Math.max(bw / sw, bh / sh);
    const cw = bw / scale, ch = bh / scale;
    // Kademeli küçültme: tek adımda büyük oranla küçültmek pürüzlü olur.
    let src = bitmap, sx = (sw - cw) / 2, sy = (sh - ch) / 2, w = cw, h = ch;
    while (w / bw > 2.2) {
      const t = document.createElement('canvas');
      t.width = Math.max(bw, Math.round(w / 2)); t.height = Math.max(bh, Math.round(h / 2));
      const tg = t.getContext('2d');
      tg.imageSmoothingQuality = 'high';
      tg.drawImage(src, sx, sy, w, h, 0, 0, t.width, t.height);
      src = t; sx = 0; sy = 0; w = t.width; h = t.height;
    }
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, sx, sy, w, h, 0, 0, bw, bh);
    const img = g.getImageData(0, 0, bw, bh);
    const px = img.data;
    const spread = 255 / colors;
    const dith = (x, y) => (opts.dither ? (BAYER[y & 3][x & 3] / 16 - 0.47) : 0);

    if (palette === 'kendi' || palette === 'pastel') {
      let pal = kmeans(px, colors);
      if (palette === 'pastel') pal = pal.map((col) => lerp(col, [255, 246, 240], 0.38).map(Math.round));
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
        const o = (y * bw + x) * 4, d = dith(x, y) * spread * 0.9;
        const col = nearest(pal, px[o] + d, px[o + 1] + d, px[o + 2] + d);
        px[o] = col[0]; px[o + 1] = col[1]; px[o + 2] = col[2]; px[o + 3] = 255;
      }
    } else {
      // Renk geçişi: her blok parlaklığına göre geçişteki bir renge.
      let stops = RAMPS[palette]?.map(hex);
      if (!stops) stops = (theme || [[20, 20, 40], [60, 60, 110], [120, 110, 200], [200, 170, 230], [250, 235, 220]]).slice().sort((a, b) => lum(a) - lum(b));
      const steps = palette === 'gameboy' ? 4 : colors;
      const pal = ramp(stops, steps);
      let lo = 255, hi = 0;
      for (let i = 0; i < px.length; i += 4) { const l = lum(px.subarray(i, i + 3)); lo = Math.min(lo, l); hi = Math.max(hi, l); }
      const span = Math.max(1, hi - lo);
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
        const o = (y * bw + x) * 4;
        const t = (lum(px.subarray(o, o + 3)) - lo) / span;
        const k = Math.max(0, Math.min(steps - 1, Math.round(t * (steps - 1) + dith(x, y))));
        const col = pal[k];
        px[o] = col[0]; px[o + 1] = col[1]; px[o + 2] = col[2]; px[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    if (cache.size > 12) cache.delete(cache.keys().next().value);
    cache.set(key, c);
    return c;
  }

  // Duvar kağıdı boyutunda: blok sayısı ayardan, yükseklik ekran oranından.
  function forScreen(W, H, opts, theme) {
    const bw = BLOCKS[opts?.block] || BLOCKS.orta;
    return pixelate(bw, Math.max(2, Math.round((bw * H) / W)), opts, theme);
  }

  window.MasaPhoto = {
    sync,
    ready: () => !!bitmap,
    id: () => id,
    onChange: (fn) => listeners.add(fn),
    pixelate,
    forScreen,
    // Odadaki poster (9×9): ayarda açıksa ve fotoğraf yüklendiyse.
    poster: (state) => (bitmap && state?.settings?.photo?.poster ? pixelate(9, 9, { ...state.settings.photo, dither: false }) : null),
    BLOCKS,
  };
})();
