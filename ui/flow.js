// Akışkan ipek: arka arkaya dizilen ince tabakalar tek bir dalga boyunca yelpazelenir.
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
  };

  function palette(hour, theme) {
    const keys = PALETTES[theme] || DARK;
    let i = 0;
    while (keys[i + 1].h <= hour && i < keys.length - 2) i++;
    const a = keys[i], b = keys[i + 1];
    const t = ease(clamp((hour - a.h) / (b.h - a.h)));
    return a.c.map((col, k) => mix(col, b.c[k], t));
  }

  const SHEETS = 22;
  const STEP = 8;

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
    const near = view.near;

    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, css(soft));
    bg.addColorStop(0.55, css(mix(soft, deep, 0.55)));
    bg.addColorStop(1, css(deep));
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const halo = ctx.createRadialGradient(W * 0.3, H * 0.62, 0, W * 0.3, H * 0.62, W * (0.42 + near * 0.16));
    halo.addColorStop(0, css(mix(inkB, shine, 0.5), (0.5 + near * 0.3) * (dark ? 0.45 : 1)));
    halo.addColorStop(1, css(inkB, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);

    // Tabakaların ortak dalgası; zarf daraldıkça şeritler bir araya toplanır.
    const spine = (u) => H * (0.8 - 0.46 * u + 0.17 * Math.sin(u * Math.PI * 1.9 + 0.55));
    const envelope = (u) => {
      const s = Math.sin(Math.PI * (u * 1.28 + 0.14));
      return H * (0.05 + (0.46 + near * 0.14) * s * s);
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
      const body = mix(inkA, inkB, ease(t));
      const lit = mix(body, shine, 0.3 + wave * 0.5);
      const shift = lerp(0.18, 0.6, t);
      g.addColorStop(0, css(mix(body, deep, 0.25), 0.82));
      g.addColorStop(shift * 0.6, css(body, 0.9));
      g.addColorStop(shift, css(lit, 0.96));
      g.addColorStop(Math.min(0.97, shift + 0.26), css(body, 0.9));
      g.addColorStop(1, css(mix(body, deep, 0.38), 0.82));

      ctx.save();
      ctx.shadowColor = css(mix(deep, [0, 0, 0], 0.45), 0.34);
      ctx.shadowBlur = H * 0.03;
      ctx.shadowOffsetY = -H * 0.006;
      ctx.fillStyle = g;
      ctx.fill(path);
      ctx.restore();

      const edge = ctx.createLinearGradient(0, 0, W, 0);
      edge.addColorStop(0, css(shine, 0));
      edge.addColorStop(shift, css(shine, dark ? 0.32 : 0.55));
      edge.addColorStop(1, css(shine, 0.04));
      ctx.strokeStyle = edge;
      ctx.lineWidth = Math.max(1, H / 900);
      ctx.beginPath();
      ctx.moveTo(-STEP, curve(i, 0));
      for (let x = 0; x <= W + STEP; x += STEP) ctx.lineTo(x, curve(i, x / W));
      ctx.stroke();
    }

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

  function seeded(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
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
    const wx = state?.settings.wxWall === false ? 'none' : wxKind(state?.weather);
    const night = state?.weather ? !state.weather.isDay : hour < 6.5 || hour >= 19;
    return { hour, near, heat: clamp((temp - (limit - 15)) / 15), theme, wx, night, ...debug };
  }

  const keyOf = (v) => [v.theme, v.wx, v.night, Math.floor(v.hour * 4), Math.round(v.near * 20), Math.round(v.heat * 4)].join('|');

  window.Flow = { render, viewFrom, keyOf, themes: Object.keys(PALETTES) };
})();
