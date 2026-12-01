// Pixel kartta kendi kendine oynayan küçük oyunlar: Kedi koşusu, Tuğla kırma, Yılan.
// Kimse dokunmazken oyun kendini oynar (OTO); karta tıklayınca kontrol sende (SEN), oyun bitince yine kendine döner.
// Üst şeritte: solda OTO/SEN, ortada skor ve senin rekorun (bu bilgisayarda saklanır), sağda saat (tıklayınca tarih).
// Oyunlar saniyede 30 kare çizilir (öteki sahneler 10). scenes.js'ten sonra, pixel.js'ten önce yüklenir.
(() => {
  const PS = window.PixelScenes;
  if (!PS) return;
  const { hex, mix, clamp, pal, rng, hash, noise, TAU, Buf, spr, dgrad, skyCols, grade, moon, sun, catPaint, text, textW, inRect, timeStr, dateStr, darkOf } = PS.lib;

  // Rekor yalnız sen oynarken güncellenir (otomatik oyun rekor kırmaz). Ayrıca bu haftanın en iyisi tutulur
  // (Ayarlar → Görünüm'deki rekor tablosu). Hafta pazartesi başlar.
  const weekOf = (now) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toDateString(); };
  const best = (id, v) => {
    const k = `masa.oyun.${id}`;
    try {
      if (v == null) return Number(localStorage.getItem(k)) || 0;
      localStorage.setItem(k, String(v));
      const wk = weekOf(Date.now()), w = JSON.parse(localStorage.getItem(`${k}.hafta`) || 'null');
      if (!w || w.w !== wk || v > w.s) localStorage.setItem(`${k}.hafta`, JSON.stringify({ w: wk, s: v }));
    } catch { /* depolama yoksa rekor bu oturumluk */ }
    return v || 0;
  };
  // Haftalık tabloya giren skor: rekor kırılmasa da bu haftanın en iyisiyse yazılır.
  const weekly = (id, v) => {
    if (!v) return;
    try {
      const k = `masa.oyun.${id}.hafta`, wk = weekOf(Date.now()), w = JSON.parse(localStorage.getItem(k) || 'null');
      if (!w || w.w !== wk || v > w.s) localStorage.setItem(k, JSON.stringify({ w: wk, s: v }));
    } catch { /* yok say */ }
  };
  const INK = hex('#ffffff'), SHADOW = hex('#140f1e');

  function hud(B, kit, now, g) {
    const W = B.w;
    const showDate = now < g.dateUntil;
    const t = showDate ? dateStr(now) : timeStr(now);
    const tx = W - textW(t) - 3;
    text(B, kit, t, tx, 2, showDate ? hex('#8fd3ff') : hex('#ffe9b0'), SHADOW);
    g.clockRect = { x: tx - 1, y: 1, w: textW(t) + 3, h: 8 };
    const sc = String(g.score), hi = `EN ${g.hi}`;
    let x = Math.round(W / 2 - (textW(sc) + 5 + textW(hi)) / 2);
    x = text(B, kit, sc, x, 2, INK, SHADOW) + 4;
    text(B, kit, hi, x, 2, hex('#ffd23a'), SHADOW);
    if (!g.auto) text(B, kit, 'SEN', 14, 2, hex('#7cf08a'), SHADOW);
    else if (Math.floor(now / 700) % 2) text(B, kit, 'OTO', 14, 2, hex('#a8b4d8'), SHADOW);
    // Otomatik oynarken ara sıra ipucu.
    if (g.auto && !g.over && now % 9000 < 2600) {
      const tip = 'TIKLA YA DA OKLA OYNA', w = textW(tip);
      const bx = Math.round(W / 2 - w / 2);
      for (let j = 0; j < 9; j++) for (let i = -3; i < w + 3; i++) B.blend(bx + i, B.h - 11 + j, hex('#140f1e'), 0.6);
      text(B, kit, tip, bx, B.h - 9, hex('#ffffff'));
    }
  }
  // Ortada kutu: oyun bitti, skor.
  function banner(B, kit, title, sub) {
    const w = Math.max(textW(title), textW(sub)) + 8, h = 17;
    const x = Math.round(B.w / 2 - w / 2), y = Math.round(B.h / 2 - h / 2);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) B.set(x + i, y + j, j === 0 || i === 0 || i === w - 1 || j === h - 1 ? hex('#ffd23a') : hex('#1e1830'));
    text(B, kit, title, Math.round(B.w / 2 - textW(title) / 2), y + 3, INK);
    text(B, kit, sub, Math.round(B.w / 2 - textW(sub) / 2), y + 10, hex('#ffd23a'));
  }
  function sparks(B, list) {
    for (const p of list) {
      p.x += p.vx; p.y += p.vy; p.vy += 0.06; p.life--;
      B.set(p.x, p.y, p.life > 6 ? p.c : mix(p.c, hex('#000000'), 0.4));
    }
    return list.filter((p) => p.life > 0);
  }
  // Patlama: eski parçacıklar + pixelfx efekti (ui/arena.js MasaFx): kıvılcım, toplama ışıltısı ya da su sıçraması.
  const burst = (list, x, y, c, n = 8, kind = 'hitSpark') => {
    for (let i = 0; i < n; i++) list.push({ x, y, vx: (Math.random() - 0.5) * 1.6, vy: -Math.random() * 1.4, c, life: 10 + Math.random() * 10 });
    window.MasaFx?.burst(kind, Math.round(x), Math.round(y));
  };

  // ════════════════════════════════════════════════════════════════════════════════════
  // KEDİ KOŞUSU: senin kedin gece/gündüz şehir çatılarında koşar; bacaların ve antenlerin üstünden, çatı
  // aralıklarından atlar, balık toplar. Tıkla: zıpla (havadayken bir kez daha: çift zıplama). Gittikçe hızlanır.
  // ════════════════════════════════════════════════════════════════════════════════════
  const RUN = [
    ['.........k.k', 'k........kkk', '.k.kkkkkkkkk', '..kkkkkkkkk.', '..kkkkkkkk..', '..k.k...k.k.'],
    ['.........k.k', '.k.......kkk', 'k..kkkkkkkkk', '..kkkkkkkkk.', '..kkkkkkkk..', '...kk...kk..'],
    ['.........k.k', 'k........kkk', '.k.kkkkkkkkk', '..kkkkkkkkk.', '..kkkkkkkk..', '.k....k..k..'],
  ];
  const JUMP = ['.........k.k', 'kk.......kkk', '..kkkkkkkkkk', '.kkkkkkkkkk.', 'k.kkkkkkk...', '.........k..'];
  const FISH = ['.ff.f', 'fffff', '.ff.f'];
  const ROOF = [['#a8442c', '#c8604a', '#8a5a44'], ['#3a4a6a', '#5a6a8a', '#6a6a7a'], ['#b0603a', '#d08a5a', '#9a7a5a'], ['#7a3a3a', '#9a5a5a', '#5a6a5a']].map((a) => a.map(hex));

  function kosu(kit) {
    let W = 0, H = 0, B = null;
    const r = rng(4242);
    const g = { score: 0, hi: best('kosu'), auto: true, dateUntil: 0, clockRect: null, over: false };
    let dist = 0, speed = 1.35, roofs = [], obs = [], fishes = [], parts = [], fishN = 0, deadAt = 0, lazyUntil = 0, pendingJump = 0;
    const CX = 22;
    const cat = { y: 0, vy: 0, ground: true, jumps: 0 };

    const roofAt = (wx) => roofs.find((f) => wx >= f.x0 && wx <= f.x1);
    function fill() {
      while (roofs[roofs.length - 1].x1 < dist + W + 60) {
        const last = roofs[roofs.length - 1];
        const diff = clamp(dist / 6000);
        // Her bölüm geçilebilir: yükselen çatıya boşluk kısa, engeller çatı başından ve sonundan uzak.
        const top = Math.round(clamp(last.top + (r() - 0.5) * 12, H * 0.5, H - 9));
        const gap = 6 + Math.floor(r() * ((top < last.top ? 3 : 7) + diff * (top < last.top ? 3 : 8)));
        const w = 30 + Math.floor(r() * 46);
        const x0 = last.x1 + gap;
        roofs.push({ x0, x1: x0 + w, top, k: Math.floor(r() * ROOF.length), seed: Math.floor(r() * 1e6) });
        if (w > 36 && r() < 0.7) {
          const baca = r() < 0.6;
          obs.push({ x: x0 + 16 + Math.floor(r() * (w - 30)), top, baca, w: baca ? 5 : 3, h: baca ? 6 : 8 });
        }
        if (r() < 0.55) { const fx0 = x0 + 4 + Math.floor(r() * Math.max(1, w - 16)); for (let i = 0; i < 3; i++) fishes.push({ x: fx0 + i * 5, y: top - 9 - (i === 1 ? 2 : 0) }); }
      }
      roofs = roofs.filter((f) => f.x1 > dist - 30);
      obs = obs.filter((o) => o.x > dist - 30);
      fishes = fishes.filter((f) => f.x > dist - 30 && !f.got);
    }
    function reset(auto) {
      dist = 0; speed = 1.35; fishN = 0; parts = []; obs = []; fishes = [];
      roofs = [{ x0: -20, x1: 100, top: Math.round(H * 0.72), k: 0, seed: 1 }];
      fill();
      Object.assign(cat, { y: roofs[0].top, vy: 0, ground: true, jumps: 0 });
      g.auto = auto; g.score = 0; g.over = false;
    }
    function jump() {
      if (cat.ground) { cat.vy = -3.3; cat.jumps = 1; cat.ground = false; } else if (cat.jumps < 2) { cat.vy = -2.9; cat.jumps = 2; }
    }
    function die(now, why) {
      if (g.over) return;
      g.over = true; g.why = why; deadAt = now; cat.vy = -2.5;
      if (!g.auto) weekly('kosu', g.score); if (!g.auto && g.score > g.hi) g.hi = best('kosu', g.score);
    }
    // Fizik benzetimi: verilen karelerde zıplanırsa kedi ölür mü? (yere indikten 4 kare sonrasına kadar bakar)
    function sim(jumpAt, horizon = 60) {
      let y = cat.y, vy = cat.vy, ground = cat.ground, jumps = cat.jumps, d = dist, landed = -1;
      for (let i = 0; i < horizon; i++) {
        if (jumpAt.includes(i)) { if (ground) { vy = -3.3; jumps = 1; ground = false; } else if (jumps < 2) { vy = -2.9; jumps = 2; } }
        d += speed;
        const prevY = y, was = ground;
        vy = Math.min(vy + 0.22, 4); y += vy;
        const under = roofAt(d + CX + 3) || roofAt(d + CX + 9);
        ground = false;
        if (under && vy >= 0 && prevY <= under.top + 1 && y >= under.top) { y = under.top; vy = 0; ground = true; jumps = 0; if (!was && landed < 0) landed = i; }
        const ahead = roofAt(d + CX + 11);
        if ((ahead && ahead !== under && y > ahead.top + 2) || y > H + 6) return i;
        for (const o of obs) { const sx = o.x - d; if (sx < CX + 10 && sx + o.w > CX + 2 && y > o.top - o.h + 1 && y - 6 < o.top) return i; }
        if (landed >= 0 && i >= landed + 4) return -1;
      }
      return -1;
    }
    // Otomatik oyun: koşmaya devam tehlikeliyse güvenli bir zıplama (gerekirse havada ikincisiyle) arar; yoksa bekler.
    function ai(now) {
      if (now < lazyUntil) return;
      if (Math.random() < 0.0006) { lazyUntil = now + 450; return; } // ara sıra dalgınlık: otomatik oyun da arada bir kaybeder
      const run = sim([]);
      if (run < 0) return;
      const plans = cat.ground ? [[0], ...[6, 9, 12, 15, 18, 21, 24].map((k) => [0, k])] : cat.jumps < 2 ? [[0]] : [];
      let bestPlan = null, bestT = run;
      for (const pl of plans) {
        const t = sim(pl);
        if (t < 0) { bestPlan = pl; break; }
        if (t > bestT) { bestT = t; bestPlan = pl; }
      }
      // Güvenli plan yoksa ve tehlike çok yakınsa yine de en uzun yaşatan planı dene.
      if (bestPlan && (sim(bestPlan) < 0 || run <= 2)) { jump(); if (bestPlan[1]) pendingJump = bestPlan[1]; }
    }
    function step(now) {
      if (g.over) { cat.vy += 0.25; cat.y += cat.vy; if (now - deadAt > 2600) reset(true); return; }
      speed = 1.35 + clamp(dist / 6000) * 1.1;
      dist += speed;
      fill();
      if (g.auto) {
        if (pendingJump > 0 && --pendingJump === 0) jump(); // planlı ikinci zıplama
        else if (pendingJump <= 0) ai(now);
      }
      const prevY = cat.y;
      cat.vy = Math.min(cat.vy + 0.22, 4);
      cat.y += cat.vy;
      const under = roofAt(dist + CX + 3) || roofAt(dist + CX + 9);
      cat.ground = false;
      if (under && cat.vy >= 0 && prevY <= under.top + 1 && cat.y >= under.top) { cat.y = under.top; cat.vy = 0; cat.ground = true; cat.jumps = 0; }
      const ahead = roofAt(dist + CX + 11);
      if (ahead && ahead !== under && cat.y > ahead.top + 2) die(now, 'duvar');
      if (cat.y > H + 6) die(now, 'boşluk');
      for (const o of obs) {
        const sx = o.x - dist;
        if (sx < CX + 10 && sx + o.w > CX + 2 && cat.y > o.top - o.h + 1 && cat.y - 6 < o.top) die(now, 'engel');
      }
      for (const f of fishes) {
        if (!f.got && Math.abs(f.x - (dist + CX + 6)) < 5 && Math.abs(f.y - (cat.y - 3)) < 5) {
          f.got = true; fishN++;
          burst(parts, f.x - dist, f.y, hex('#ffd23a'), 6, 'collectBurst');
        }
      }
      g.score = Math.floor(dist / 8) + fishN * 5;
    }

    function draw(ctx) {
      const { now, frame } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); reset(true); }
      step(now);
      const dark = darkOf(ctx.c);
      dgrad(B, 0, W - 1, 0, H - 1, skyCols(ctx.sky), true, true);
      if (ctx.night) {
        for (let i = 0; i < W * 0.35; i++) { const x = Math.floor(hash(i * 5 + 1) * W), y = Math.floor(hash(i * 5 + 2) * H * 0.5); if ((frame + i * 9) % 90 > 3) B.sky(x, y, hash(i) < 0.3 ? hex('#c9d2ff') : hex('#ffffff')); }
        moon(B, Math.round(W * 0.72), 12, 4, ctx.moon, ctx.sky[0]);
      } else sun(B, Math.round(W * 0.72), 12, 3, hex('#fff4c8'), hex('#ffd98a'));
      const lights = [];
      // Uzak ve orta şehir silueti (yavaş kayar), gece pencereler yanar.
      const layer = (k, base, col, hMin, hVar, win) => {
        for (let x = 0; x < W; x++) {
          const wx = x + dist * k, b = Math.floor(wx / 9);
          const top = Math.round(base - hMin - hash(b * 7 + k * 100) * hVar);
          for (let y = top; y < H; y++) {
            B.set(x, y, col);
            if (win && dark > 0.4 && Math.floor(wx) % 3 === 1 && y % 3 === 1 && y > top + 1 && hash(b * 31 + y * 7) < 0.35) lights.push([x, y]);
          }
        }
      };
      layer(0.12, H * 0.66, mix(ctx.sky[1], hex('#2a3050'), 0.55), 6, 14, true);
      layer(0.35, H * 0.78, mix(ctx.sky[1], hex('#1e2238'), 0.7), 4, 12, true);
      // Çatılar: kiremit sırası, cephe, pencereler.
      for (const f of roofs) {
        const [tile, tileHi, wall] = ROOF[f.k];
        for (let x = Math.max(0, Math.floor(f.x0 - dist)); x <= Math.min(W - 1, Math.ceil(f.x1 - dist)); x++) {
          const wx = Math.round(x + dist), edge = wx - f.x0 < 1 || f.x1 - wx < 1;
          for (let y = f.top; y < H; y++) {
            let c = y === f.top ? tileHi : y === f.top + 1 ? tile : y === f.top + 2 ? mix(tile, hex('#000000'), 0.3) : wall;
            if (edge && y > f.top + 1) c = mix(wall, hex('#000000'), 0.3);
            const u = wx - f.x0, v = y - f.top - 5;
            if (v >= 0 && u > 2 && f.x1 - wx > 2 && u % 7 < 3 && v % 6 < 3) {
              const on = dark > 0.4 && hash(f.seed + Math.floor(u / 7) * 13 + Math.floor(v / 6) * 7) < 0.45;
              if (on) lights.push([x, y]); else c = mix(wall, hex('#1a1824'), 0.6);
            }
            B.set(x, y, c);
          }
        }
      }
      for (const o of obs) {
        const sx = Math.round(o.x - dist);
        if (sx < -6 || sx > W) continue;
        if (o.baca) {
          for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) B.set(sx + i, o.top - 1 - j, j === o.h - 1 ? hex('#6a6a70') : (j + (i > 2 ? 1 : 0)) % 3 === 0 ? hex('#7a3a2a') : hex('#a8503a'));
          if (frame % 3 === 0) parts.push({ x: sx + 2, y: o.top - o.h - 1, vx: -0.3, vy: -0.25, c: mix(hex('#b8b8c0'), hex('#4a4a58'), dark), life: 18 });
        } else {
          for (let j = 0; j < o.h; j++) B.set(sx + 1, o.top - 1 - j, hex('#8a8a96'));
          for (const j of [o.h - 2, o.h - 5]) for (let i = 0; i < 3; i++) B.set(sx + i, o.top - 1 - j, hex('#b0b0bc'));
          if (Math.floor(now / 500) % 2) B.set(sx + 1, o.top - o.h - 1, hex('#ff4a4a'));
        }
      }
      grade(B, dark * 0.7, 0);
      for (const [x, y] of lights) B.set(x, y, hex('#ffcf6e'));
      for (const f of fishes) {
        const sx = Math.round(f.x - dist);
        if (sx > -6 && sx < W) spr(B, FISH, sx - 2, Math.round(f.y + Math.sin(now / 300 + f.x) * 0.8) - 1, pal({ f: '#ffa04a' }));
      }
      // Kedi: koşu kareleri, havada zıplama; ölünce ters döner.
      const rows = g.over ? [...JUMP].reverse() : cat.ground ? RUN[Math.floor(frame / 3) % 3] : JUMP;
      const cy = Math.round(cat.y) - rows.length;
      const cells = new Set();
      rows.forEach((row, j) => [...row].forEach((v, i) => { if (v === 'k') cells.add(`${CX + i},${cy + j}`); }));
      catPaint(B, cells, ctx.coat, mix(hex('#c8d0e8'), hex('#ffcf8a'), dark), null);
      if (!g.over) B.set(CX + 10, cy + 1, ctx.coat.light ? hex('#2a2230') : hex('#ffd23a'));
      parts = sparks(B, parts);
      hud(B, kit, now, g);
      if (g.over) banner(B, kit, 'OYUN BITTI', `SKOR ${g.score}`);
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(g.clockRect, nx, ny)) { g.dateUntil = ctx.now + 4000; return; }
      if (g.over) { reset(false); return; }
      g.auto = false;
      jump();
    }
    function key(k, down, now, repeat) {
      if (!['up', 'act'].includes(k)) return false;
      if (!down || repeat) return true;
      if (g.over) reset(false); else { g.auto = false; jump(); }
      return true;
    }
    return { draw, click, key, peek: () => ({ ...g }), fps: 30, title: 'Kedi koşusu: tıkla ya da ↑ / Boşluk: zıpla (havada bir kez daha)' };
  }

  // ════════════════════════════════════════════════════════════════════════════════════
  // TUĞLA KIRMA: fareyi kartın üstünde gezdir, raket onu izler; tıkla: topu at. Her seviye başka desen
  // (dolu, dama, piramit, kalp, şerit); üçüncü seviyeden sonra üst sıra iki vuruşluk metal. Üç can.
  // ════════════════════════════════════════════════════════════════════════════════════
  const BRICK_COL = ['#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#4dabf7', '#9775fa'].map(hex);
  const HEART = ['.xx.xx.', 'xxxxxxx', 'xxxxxxx', '.xxxxx.', '..xxx..'];
  const PATTERNS = [
    () => true,
    (c, r) => (c + r) % 2 === 0,
    (c, r, n) => Math.abs(c - (n - 1) / 2) <= r + 0.6,
    (c, r, n) => { const o = c - Math.floor(n / 2) + 3; return o >= 0 && o < 7 && HEART[r][o] === 'x'; },
    (c, r) => r % 2 === 0 || c % 3 === 1,
  ];
  function tugla(kit) {
    let W = 0, H = 0, B = null;
    const g = { score: 0, hi: best('tugla'), auto: true, dateUntil: 0, clockRect: null, over: false };
    let bricks = [], paddle = { x: 0, w: 16 }, ball = null, lives = 3, level = 0, parts = [], trail = [];
    let mouseX = null, lastMove = 0, stuckAt = 0, overAt = 0, aim = 0, flash = -1, keyDir = 0;
    const TOP = 9;
    const sp = () => Math.min(2.5, 1.55 + level * 0.12);

    function layout() {
      const cols = Math.floor((W - 4) / 9), ox = Math.floor((W - cols * 9 + 1) / 2);
      const pat = PATTERNS[level % PATTERNS.length];
      bricks = [];
      for (let rr = 0; rr < 5; rr++) for (let c = 0; c < cols; c++) {
        if (pat(c, rr, cols)) bricks.push({ x: ox + c * 9, y: TOP + 3 + rr * 4, c: BRICK_COL[(rr + level) % BRICK_COL.length], hp: level >= 2 && rr === 0 ? 2 : 1 });
      }
      if (!bricks.length) for (let c = 0; c < cols; c++) bricks.push({ x: ox + c * 9, y: TOP + 3, c: BRICK_COL[0], hp: 1 });
      ball = { x: paddle.x, y: H - 7, vx: 0, vy: 0, stuck: true };
      stuckAt = -1; // ilk karede şimdiki zamanla dolar
    }
    function newGame(auto) {
      level = 0; lives = 3; g.score = 0; g.auto = auto; g.over = false; parts = [];
      paddle.x = W / 2;
      layout();
    }
    function launch() {
      if (!ball.stuck) return;
      const a = (Math.random() - 0.5) * 0.8;
      ball.vx = Math.sin(a) * sp(); ball.vy = -Math.cos(a) * sp(); ball.stuck = false;
    }
    // Topun raket hizasına nereye ineceğini duvar sekmeleriyle hesaplar.
    function landing() {
      let x = ball.x, y = ball.y, vx = ball.vx, vy = ball.vy;
      for (let i = 0; i < 400 && y < H - 6; i++) {
        x += vx; y += vy;
        if (x < 1) { x = 1; vx = Math.abs(vx); }
        if (x > W - 3) { x = W - 3; vx = -Math.abs(vx); }
        if (y < TOP + 1) { y = TOP + 1; vy = Math.abs(vy); }
      }
      return x + 1;
    }
    function step(now) {
      if (g.over) { if (now - overAt > 2600) newGame(true); return; }
      if (!g.auto && now - lastMove > 10000) g.auto = true;
      let target = paddle.x;
      if (!g.auto) { if (keyDir) { target = paddle.x + keyDir * 3; lastMove = now; } else if (mouseX != null) target = mouseX; } else if (!ball.stuck) target = landing() + aim;
      const max = g.auto ? 4 : 8;
      paddle.x = clamp(paddle.x + clamp(target - paddle.x, -max, max), paddle.w / 2 + 1, W - paddle.w / 2 - 1);
      if (ball.stuck) {
        if (stuckAt < 0) stuckAt = now;
        ball.x = paddle.x; ball.y = H - 7;
        if (g.auto && now - stuckAt > 900) launch();
        return;
      }
      trail.unshift([ball.x, ball.y]); trail = trail.slice(0, 4);
      const n = Math.ceil(sp() / 0.5);
      for (let i = 0; i < n; i++) {
        ball.x += ball.vx / n; ball.y += ball.vy / n;
        if (ball.x < 1) { ball.x = 1; ball.vx = Math.abs(ball.vx); }
        if (ball.x > W - 3) { ball.x = W - 3; ball.vx = -Math.abs(ball.vx); }
        if (ball.y < TOP + 1) { ball.y = TOP + 1; ball.vy = Math.abs(ball.vy); }
        const py = H - 4;
        if (ball.vy > 0 && ball.y + 2 >= py && ball.y + 2 <= py + 2 && ball.x + 2 >= paddle.x - paddle.w / 2 && ball.x <= paddle.x + paddle.w / 2) {
          const off = clamp((ball.x + 1 - paddle.x) / (paddle.w / 2), -1, 1) * 1.05;
          ball.vx = Math.sin(off) * sp(); ball.vy = -Math.cos(off) * sp(); ball.y = py - 2;
          // Otomatik oyun bir sonraki inişte topu biraz kaydırarak karşılar; %5 ihtimalle hiç yetişemez.
          aim = (Math.random() - 0.5) * 10 + (Math.random() < 0.05 ? (Math.random() < 0.5 ? -30 : 30) : 0);
        }
        for (const b of bricks) {
          if (ball.x + 2 <= b.x || ball.x >= b.x + 8 || ball.y + 2 <= b.y || ball.y >= b.y + 3) continue;
          const ox = Math.min(ball.x + 2 - b.x, b.x + 8 - ball.x), oy = Math.min(ball.y + 2 - b.y, b.y + 3 - ball.y);
          if (ox < oy) ball.vx = -ball.vx; else ball.vy = -ball.vy;
          b.hp--;
          if (b.hp <= 0) { b.dead = true; g.score += 10; burst(parts, b.x + 4, b.y + 1, b.c, 7); } else burst(parts, b.x + 4, b.y + 1, hex('#d8dce8'), 3);
          break;
        }
        bricks = bricks.filter((b) => !b.dead);
        if (ball.y > H) {
          lives--;
          if (lives <= 0) { g.over = true; overAt = now; if (!g.auto) weekly('tugla', g.score); if (!g.auto && g.score > g.hi) g.hi = best('tugla', g.score); return; }
          ball = { x: paddle.x, y: H - 7, vx: 0, vy: 0, stuck: true }; stuckAt = now; trail = [];
          return;
        }
      }
      if (!bricks.length) { level++; g.score += 50; layout(); }
    }
    function draw(ctx) {
      const { now, frame } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); newGame(true); }
      step(now);
      const top = mix(ctx.sky[0], hex('#0c0c18'), 0.62), bot = mix(ctx.sky[1], hex('#0a0a12'), 0.82);
      dgrad(B, 0, W - 1, 0, H - 1, [top, mix(top, bot, 0.5), bot], false, true);
      for (let y = TOP + 2; y < H; y += 6) for (let x = 2; x < W; x += 6) B.blend(x, y, hex('#ffffff'), 0.06);
      for (let x = 0; x < W; x++) for (let y = 0; y < TOP; y++) B.blend(x, y, hex('#000000'), 0.35);
      if (ctx.beat && bricks.length) flash = Math.floor(Math.random() * bricks.length);
      bricks.forEach((b, i) => {
        const metal = b.hp > 1;
        const base = metal ? hex('#9aa0b4') : b.c;
        for (let j = 0; j < 3; j++) for (let k = 0; k < 8; k++) {
          let c = j === 0 ? mix(base, INK, 0.35) : j === 2 ? mix(base, hex('#000000'), 0.3) : base;
          if (k === 0 && j < 2) c = mix(base, INK, 0.2);
          if (k === 7) c = mix(base, hex('#000000'), 0.2);
          if (metal && j === 1 && (k === 1 || k === 6)) c = hex('#e8ecf6');
          if (i === flash) c = mix(c, INK, 0.6);
          B.set(b.x + k, b.y + j, c);
        }
      });
      if (frame % 3 === 0) flash = -1;
      // Raket ve top (iz bırakır).
      const px0 = Math.round(paddle.x - paddle.w / 2), py = H - 4;
      for (let k = 0; k < paddle.w; k++) {
        const end = k < 2 || k >= paddle.w - 2;
        B.set(px0 + k, py, end ? hex('#ff8a5c') : hex('#eef0fa'));
        B.set(px0 + k, py + 1, end ? hex('#c0503a') : hex('#8a90b8'));
      }
      trail.forEach(([x, y], i) => { B.blend(x, y, hex('#ffe9b0'), 0.35 - i * 0.08); B.blend(x + 1, y + 1, hex('#ffe9b0'), 0.3 - i * 0.07); });
      for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) B.set(ball.x + k, ball.y + j, j === 0 && k === 0 ? INK : hex('#ffe9b0'));
      for (let i = 0; i < lives; i++) { B.set(3 + i * 4, H - 2, hex('#ff6b6b')); B.set(4 + i * 4, H - 2, hex('#ff6b6b')); }
      parts = sparks(B, parts);
      hud(B, kit, now, g);
      if (g.over) banner(B, kit, 'OYUN BITTI', `SKOR ${g.score}`);
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(g.clockRect, nx, ny)) { g.dateUntil = ctx.now + 4000; return; }
      if (g.over) { newGame(false); lastMove = ctx.now; return; }
      g.auto = false; lastMove = ctx.now;
      if (nx != null) mouseX = nx;
      launch();
    }
    function move(nx, ny, now) {
      mouseX = nx;
      if (nx != null && !g.auto) lastMove = now;
    }
    function key(k, down, now, repeat) {
      if (k === 'left' || k === 'right') {
        const d = k === 'left' ? -1 : 1;
        if (down) { keyDir = d; mouseX = null; g.auto = false; lastMove = now; } else if (keyDir === d) keyDir = 0;
        return true;
      }
      if (k === 'up' || k === 'act') {
        if (down && !repeat) { if (g.over) newGame(false); else { g.auto = false; lastMove = now; launch(); } }
        return true;
      }
      return false;
    }
    return { draw, click, move, key, peek: () => ({ ...g }), fps: 30, title: 'Tuğla kırma: fare ya da ← → ile raket, tıkla ya da Boşluk: topu at' };
  }

  // ════════════════════════════════════════════════════════════════════════════════════
  // YILAN: elma ye, uza. Tıkla: yılanın başına göre tıkladığın yöne döner. Beşinci elma altın (3 puan, 3 boğum).
  // Otomatik oyun en kısa yoldan elmaya gider ama kuyruğuna ulaşamayacağı yerlere girmez.
  // ════════════════════════════════════════════════════════════════════════════════════
  const DIRS = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
  function yilan(kit) {
    let W = 0, H = 0, B = null;
    const g = { score: 0, hi: best('yilan'), auto: true, dateUntil: 0, clockRect: null, over: false };
    const CELL = 4;
    let cols = 0, rows = 0, ox = 0, oy = 0, snake = [], dir = DIRS[0], queue = [], food = null, golden = false, eaten = 0, last = 0, overAt = 0, grow = 0, parts = [];
    const key = (x, y) => y * cols + x;
    const inside = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows;

    function placeFood() {
      const busy = new Set(snake.map((s) => key(s.x, s.y)));
      const free = [];
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (!busy.has(key(x, y))) free.push({ x, y });
      food = free.length ? free[Math.floor(Math.random() * free.length)] : null;
      golden = eaten > 0 && eaten % 5 === 4;
    }
    function reset(auto) {
      const my = Math.floor(rows / 2);
      snake = [{ x: 5, y: my }, { x: 4, y: my }, { x: 3, y: my }];
      dir = DIRS[0]; queue = []; eaten = 0; grow = 0;
      g.score = 0; g.auto = auto; g.over = false;
      placeFood();
    }
    // Serbest hücre sayısı (kuyruk ucu boşalacağı için serbest sayılır).
    function flood(sx, sy, body) {
      const busy = new Set(body.slice(0, -1).map((s) => key(s.x, s.y)));
      const seen = new Set([key(sx, sy)]), q = [[sx, sy]];
      while (q.length) {
        const [x, y] = q.pop();
        for (const d of DIRS) {
          const nx = x + d.x, ny = y + d.y, k = key(nx, ny);
          if (inside(nx, ny) && !busy.has(k) && !seen.has(k)) { seen.add(k); q.push([nx, ny]); }
        }
      }
      return seen.size;
    }
    function distField() {
      const busy = new Set(snake.slice(0, -1).map((s) => key(s.x, s.y)));
      const dist = new Map();
      if (!food) return dist;
      dist.set(key(food.x, food.y), 0);
      const q = [[food.x, food.y]];
      for (let i = 0; i < q.length; i++) {
        const [x, y] = q[i];
        for (const d of DIRS) {
          const nx = x + d.x, ny = y + d.y, k = key(nx, ny);
          if (inside(nx, ny) && !busy.has(k) && !dist.has(k)) { dist.set(k, dist.get(key(x, y)) + 1); q.push([nx, ny]); }
        }
      }
      return dist;
    }
    function aiDir() {
      const h = snake[0], field = distField();
      let bestD = dir, bestS = -Infinity;
      for (const d of DIRS) {
        if (d.x === -dir.x && d.y === -dir.y) continue;
        const nx = h.x + d.x, ny = h.y + d.y;
        if (!inside(nx, ny)) continue;
        const eat = food && nx === food.x && ny === food.y;
        const body = eat || grow ? snake : snake.slice(0, -1);
        if (body.some((s) => s.x === nx && s.y === ny)) continue;
        const next = [{ x: nx, y: ny }, ...body];
        const area = flood(nx, ny, next);
        const df = field.get(key(nx, ny));
        const s = (area >= next.length ? 10000 : area * 10) - (df ?? 500) + Math.random() * 0.5;
        if (s > bestS) { bestS = s; bestD = d; }
      }
      return bestD;
    }
    function die(now) {
      g.over = true; overAt = now;
      if (!g.auto) weekly('yilan', g.score); if (!g.auto && g.score > g.hi) g.hi = best('yilan', g.score);
    }
    function step(now) {
      if (g.over) { if (now - overAt > 2600) reset(true); return; }
      const stepMs = clamp(130 - snake.length * 1.5, 70, 130);
      if (now - last < stepMs) return;
      last = now;
      if (g.auto) dir = aiDir(); else if (queue.length) dir = queue.shift();
      const h = snake[0], nx = h.x + dir.x, ny = h.y + dir.y;
      const eat = food && nx === food.x && ny === food.y;
      const body = eat || grow ? snake : snake.slice(0, -1);
      if (!inside(nx, ny) || body.some((s) => s.x === nx && s.y === ny)) { die(now); return; }
      snake.unshift({ x: nx, y: ny });
      if (grow) grow--; else if (!eat) snake.pop();
      if (eat) {
        eaten++;
        g.score += golden ? 3 : 1;
        if (golden) grow += 2;
        burst(parts, ox + nx * CELL + 2, oy + ny * CELL + 2, golden ? hex('#ffd23a') : hex('#ff5a4a'), 8, 'collectBurst');
        placeFood();
      }
    }
    function draw(ctx) {
      const { now } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) {
        W = ctx.W; H = ctx.H; B = Buf(W, H);
        cols = Math.floor((W - 2) / CELL); rows = Math.floor((H - 10) / CELL);
        ox = Math.floor((W - cols * CELL) / 2); oy = H - rows * CELL - 1;
        reset(true);
      }
      step(now);
      const dark = darkOf(ctx.c) * 0.7;
      const night = (c) => mix(c, mix(c, hex('#0a1420'), 0.75), dark);
      const band = night(hex('#4a752c'));
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) B.set(x, y, band);
      const c1 = night(hex('#aad751')), c2 = night(hex('#a2d149'));
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) B.set(ox + x * CELL + i, oy + y * CELL + j, (x + y) % 2 ? c2 : c1);
      // Elma (altın elma parlar), ritimde zıplar.
      if (food) {
        const fx0 = ox + food.x * CELL, fy0 = oy + food.y * CELL - (ctx.beat || Math.floor(now / 400) % 5 === 0 ? 1 : 0);
        spr(B, ['..g.', 'rRrr', 'rrrr', '.rr.'], fx0, fy0, golden ? pal({ g: '#4a8a2a', r: '#e8b020', R: '#fff0a0' }) : pal({ g: '#4a8a2a', r: '#e8382a', R: '#ff9a8a' }));
      }
      // Yılan: baştan kuyruğa açılan mavi, başta gözler, ara sıra dil.
      const flashOut = g.over && Math.floor(now / 200) % 2;
      const len = snake.length;
      snake.forEach((s, i) => {
        const t = len > 1 ? i / (len - 1) : 0;
        const base = flashOut ? hex('#ffffff') : night(mix(hex('#5b8cff'), hex('#2f55c0'), t));
        const x0 = ox + s.x * CELL, y0 = oy + s.y * CELL;
        const end = i === 0 || i === len - 1;
        for (let j = 0; j < CELL; j++) for (let k = 0; k < CELL; k++) {
          if (end && (j === 0 || j === CELL - 1) && (k === 0 || k === CELL - 1)) {
            const prev = snake[i === 0 ? 1 : i - 1];
            if (prev) {
              const towards = (k === 0 && prev.x < s.x) || (k === CELL - 1 && prev.x > s.x) || (j === 0 && prev.y < s.y) || (j === CELL - 1 && prev.y > s.y);
              if (!towards) continue;
            }
          }
          B.set(x0 + k, y0 + j, j === 0 ? mix(base, INK, 0.2) : j === CELL - 1 ? mix(base, hex('#000000'), 0.2) : base);
        }
      });
      const h = snake[0];
      if (h && !g.over) {
        const hx = ox + h.x * CELL, hy = oy + h.y * CELL;
        const eyes = dir.x ? [[dir.x > 0 ? 2 : 1, 0], [dir.x > 0 ? 2 : 1, 3]] : [[0, dir.y > 0 ? 2 : 1], [3, dir.y > 0 ? 2 : 1]];
        for (const [ex, ey] of eyes) { B.set(hx + ex, hy + ey, INK); B.set(hx + ex + dir.x, hy + ey + dir.y, hex('#101018')); }
        if (now % 1600 < 200) B.set(hx + 1 + dir.x * 3 + (dir.x ? 0 : 1), hy + 1 + dir.y * 3 + (dir.y ? 0 : 1), hex('#ff3a5a'));
      }
      parts = sparks(B, parts);
      hud(B, kit, now, g);
      if (g.over) banner(B, kit, 'OYUN BITTI', `SKOR ${g.score}`);
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(g.clockRect, nx, ny)) { g.dateUntil = ctx.now + 4000; return; }
      if (g.over) { reset(false); return; }
      g.auto = false;
      const h = snake[0];
      const dx = nx - (ox + h.x * CELL + 2), dy = ny - (oy + h.y * CELL + 2);
      const cur = queue.length ? queue[queue.length - 1] : dir;
      const nd = cur.x ? (dy < 0 ? DIRS[3] : DIRS[1]) : (dx < 0 ? DIRS[2] : DIRS[0]);
      if (queue.length < 2) queue.push(nd);
    }
    function onKey(k, down, now, repeat) {
      if (!down) return ['up', 'down', 'left', 'right', 'act'].includes(k);
      if (k === 'act') { if (g.over && !repeat) reset(false); return true; }
      const nd = { right: DIRS[0], down: DIRS[1], left: DIRS[2], up: DIRS[3] }[k];
      if (!nd) return false;
      if (g.over) return true;
      g.auto = false;
      const cur = queue.length ? queue[queue.length - 1] : dir;
      if (!(nd.x === -cur.x && nd.y === -cur.y) && !(nd.x === cur.x && nd.y === cur.y) && queue.length < 2) queue.push(nd);
      return true;
    }
    return { draw, click, key: onKey, peek: () => ({ ...g }), fps: 30, title: 'Yılan: ok tuşları ya da tıkladığın yöne döner' };
  }

  // ════════════════════════════════════════════════════════════════════════════════════
  // UÇAN KEDİ: kanatlı kedin taş sütunların arasındaki boşluklardan geçer. Tıkla: kanat çırp.
  // ════════════════════════════════════════════════════════════════════════════════════
  const FLY = [
    ['.........k.k', 'k.....ww.kkk', '.k.kkwwwkkkk', '..kkkkkkkkk.', '..kkkkkkkk..', '...k.....k..'],
    ['.........k.k', 'k........kkk', '.k.kkkkkkkkk', '..kkkwwwkkk.', '..kkkkwwkk..', '...k.....k..'],
  ];
  function ucan(kit) {
    let W = 0, H = 0, B = null;
    const r = rng(1999);
    const g = { score: 0, hi: best('ucan'), auto: true, dateUntil: 0, clockRect: null, over: false };
    let y = 0, vy = 0, cols = [], dist = 0, overAt = 0, flapAt = 0, parts = [], lazyUntil = 0;
    const CX = 24, GAP = 21, SP = 1.1;
    function reset(auto) {
      y = H * 0.45; vy = 0; dist = 0; cols = []; parts = [];
      for (let i = 0; i < 4; i++) cols.push({ x: W + 20 + i * 52, gy: clamp(H * 0.35 + r() * H * 0.35, 25, H - 15), passed: false });
      g.auto = auto; g.score = 0; g.over = false;
    }
    function flap(now) { vy = -1.65; flapAt = now; }
    function die(now) { if (g.over) return; g.over = true; overAt = now; if (!g.auto) weekly('ucan', g.score); if (!g.auto && g.score > g.hi) g.hi = best('ucan', g.score); }
    function step(now) {
      if (g.over) { vy = Math.min(vy + 0.2, 3); y = Math.min(H - 4, y + vy); if (now - overAt > 2600) reset(true); return; }
      dist += SP;
      for (const c of cols) {
        c.x -= SP;
        if (!c.passed && c.x + 8 < CX) { c.passed = true; g.score++; burst(parts, CX + 6, y - 3, hex('#ffd23a'), 5, 'collectBurst'); }
      }
      if (cols[0].x < -10) { cols.shift(); const last = cols[cols.length - 1]; cols.push({ x: last.x + 52, gy: clamp(last.gy + (r() - 0.5) * H * 0.45, 25, H - 15), passed: false }); }
      if (g.auto && now > lazyUntil) {
        if (Math.random() < 0.0008) lazyUntil = now + 600;
        const next = cols.find((c) => c.x + 8 >= CX + 2) || cols[0];
        // Bir sonraki boşluğun ortasının biraz altında kalmaya çalışır; düşerken eşiği geçince çırpar.
        // Çırpış kediyi hep ~10 px kaldırır: boşluğun ortasının 6 px altına inince çırparsa tepe noktası boşlukta kalır.
        if (y >= next.gy + 6) flap(now);
      }
      vy = Math.min(vy + 0.14, 2.6);
      y += vy;
      if (y < 15) { y = 15; vy = 0; } // tavan: üst şeridin altında durur
      if (y > H - 2) die(now);
      for (const c of cols) {
        if (c.x < CX + 10 && c.x + 8 > CX + 2 && (y - 5 < c.gy - GAP / 2 || y > c.gy + GAP / 2)) die(now);
      }
    }
    function draw(ctx) {
      const { now } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); reset(true); }
      step(now);
      const dark = darkOf(ctx.c);
      dgrad(B, 0, W - 1, 0, H - 1, skyCols(ctx.sky), true, true);
      if (ctx.night) moon(B, Math.round(W * 0.7), 14, 4, ctx.moon, ctx.sky[0]);
      // Bulutlar (yavaş) ve uzak tepeler.
      for (let i = 0; i < 4; i++) {
        const cw = 16 + Math.floor(hash(i) * 10), cy = 12 + Math.floor(hash(i + 9) * H * 0.4);
        const cx = ((hash(i + 3) * 400 - dist * 0.3) % (W + cw) + W + cw) % (W + cw) - cw;
        for (let j = 0; j < 4; j++) for (let q = 0; q < cw; q++) if (((q - cw / 2) / (cw / 2)) ** 2 + ((j - 2.5) / 2) ** 2 < 1) B.blend(cx + q, cy + j, hex('#ffffff'), ctx.night ? 0.12 : 0.6);
      }
      for (let x = 0; x < W; x++) { const top = Math.round(H - 8 - noise((x + dist * 0.25) * 0.05, 4) * 8); for (let yy = top; yy < H; yy++) B.set(x, yy, mix(ctx.sky[1], hex('#2a5a3a'), 0.6)); }
      // Taş sütunlar: tuğla deseni, üstlerinde sarmaşık.
      for (const c of cols) {
        const x0 = Math.round(c.x), top = Math.round(c.gy - GAP / 2), bot = Math.round(c.gy + GAP / 2);
        for (let x = x0; x < x0 + 8; x++) for (let yy = 0; yy < H; yy++) {
          if (yy >= top && yy <= bot) continue;
          const edge = yy === top - 1 || yy === bot + 1;
          const brick = ((yy >> 1) + ((x - x0) > 3 ? (yy >> 2) % 2 : 0)) % 3 === 0;
          let col = edge ? hex('#d8cfb8') : brick ? hex('#8a7a66') : hex('#a89a82');
          if (x === x0) col = mix(col, hex('#ffffff'), 0.2);
          if (x === x0 + 7) col = mix(col, hex('#000000'), 0.25);
          B.set(x, yy, col);
        }
        for (let x = x0; x < x0 + 8; x += 2) { B.set(x, top - 2, hex('#4f8a3a')); B.set(x + 1, bot + 2 + (x % 3), hex('#4f8a3a')); }
      }
      grade(B, dark * 0.6, 0);
      // Kedi: kanatlar çırpınca iner kalkar, düşerken burnu aşağı.
      const rows = FLY[now - flapAt < 160 ? 0 : 1];
      const cells = new Set();
      const cy = Math.round(y) - rows.length;
      rows.forEach((row, j) => [...row].forEach((v, i) => { if (v === 'k') cells.add(`${CX + i},${cy + j + (vy > 1.5 && i > 8 ? 1 : 0)}`); }));
      catPaint(B, cells, ctx.coat, hex('#c8d0e8'), null);
      rows.forEach((row, j) => [...row].forEach((v, i) => { if (v === 'w') B.set(CX + i, cy + j, hex('#f4f6ff')); }));
      if (!g.over) B.set(CX + 10, cy + 1, ctx.coat.light ? hex('#2a2230') : hex('#ffd23a'));
      parts = sparks(B, parts);
      hud(B, kit, now, g);
      if (g.over) banner(B, kit, 'OYUN BITTI', `SKOR ${g.score}`);
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(g.clockRect, nx, ny)) { g.dateUntil = ctx.now + 4000; return; }
      if (g.over) { reset(false); return; }
      g.auto = false;
      flap(ctx.now);
    }
    function key(k, down, now, repeat) {
      if (!['up', 'act'].includes(k)) return false;
      if (!down || repeat) return true;
      if (g.over) reset(false); else { g.auto = false; flap(now); }
      return true;
    }
    return { draw, click, key, peek: () => ({ ...g }), fps: 30, title: 'Uçan kedi: tıkla ya da ↑ / Boşluk: kanat çırp' };
  }

  // ════════════════════════════════════════════════════════════════════════════════════
  // BALIK AVI: şamandıra batınca tıkla (oltaya tak), sonra sağdaki çubukta yeşil bölgeyi balığın üstünde tut:
  // fareyi basılı tutunca bölge yükselir, bırakınca iner. Çubuk dolunca balık senin; boşalırsa kaçar (3 hak).
  // ════════════════════════════════════════════════════════════════════════════════════
  const FISHES = [
    { n: 'HAMSI', c: '#a8c0d8', p: 1, hard: 0.6 }, { n: 'SAZAN', c: '#c8a050', p: 2, hard: 0.8 }, { n: 'LEVREK', c: '#b8c8d0', p: 3, hard: 1 },
    { n: 'ALABALIK', c: '#d88a7a', p: 4, hard: 1.15 }, { n: 'TURNA', c: '#8aa86a', p: 5, hard: 1.3 }, { n: 'YAYIN', c: '#6a6058', p: 8, hard: 1.6 },
  ];
  function balik(kit) {
    let W = 0, H = 0, B = null;
    const r = rng(777);
    const g = { score: 0, hi: best('balik'), auto: true, dateUntil: 0, clockRect: null, over: false };
    let aiMiss = false, phase = 'cast', phaseAt = 0, waitMs = 2000, fish = null, fy = 0.5, fv = 0, zone = 0.3, zv = 0, prog = 0.35, pressed = false, misses = 0, overAt = 0, last = null, aiHold = false, parts = [];
    const BAR_H = () => H - 14, ZONE = 0.26;
    function reset(auto) { g.auto = auto; g.score = 0; g.over = false; misses = 0; startCast(null); }
    function startCast(now) { phase = 'cast'; phaseAt = now; waitMs = 1500 + r() * 3000; aiMiss = r() < 0.06; } // otomatik oyun arada bir ısırığı kaçırır
    function hook(now) {
      phase = 'reel'; phaseAt = now; prog = 0.35; zone = 0.3; zv = 0; fy = 0.5; fv = 0;
      const pool = FISHES.filter((f, i) => i <= 2 + Math.floor(g.score / 12));
      fish = pool[Math.floor(r() * pool.length)];
    }
    function step(now) {
      if (g.over) { if (now - overAt > 2600) reset(true); return; }
      if (phaseAt == null) phaseAt = now;
      if (phase === 'cast' && now - phaseAt > waitMs) { phase = 'bite'; phaseAt = now; }
      if (phase === 'bite') {
        if (g.auto && now - phaseAt > 280 + r() * 60 && !aiMiss) hook(now);
        else if (now - phaseAt > 1100) { last = { n: 'KACTI', ok: false, at: now }; miss(now); }
      }
      if (phase === 'reel') {
        // Balık zıplayarak kaçmaya çalışır; zorluğu türüne göre.
        if (r() < 0.04 * fish.hard) fv = (r() - 0.5) * 0.06 * fish.hard;
        fy = clamp(fy + fv, 0.04, 0.96); if (fy <= 0.04 || fy >= 0.96) fv = -fv;
        if (g.auto) aiHold = zone + ZONE / 2 < fy - 0.02 + (Math.sin(now / 300) * 0.03) ? true : zone + ZONE / 2 > fy + 0.05 ? false : aiHold;
        const hold = g.auto ? aiHold : pressed;
        zv = clamp(zv + (hold ? 0.006 : -0.005), -0.035, 0.035);
        zone += zv;
        if (zone < 0) { zone = 0; zv = 0; }
        if (zone > 1 - ZONE) { zone = 1 - ZONE; zv = 0; }
        const inside = fy >= zone && fy <= zone + ZONE;
        prog = clamp(prog + (inside ? 0.008 : -0.006 * fish.hard));
        if (prog >= 1) {
          g.score += fish.p; last = { n: fish.n, ok: true, at: now, c: fish.c };
          burst(parts, W * 0.32, H * 0.55, hex(fish.c), 10, 'splash');
          if (!g.auto) weekly('balik', g.score); if (!g.auto && g.score > g.hi) g.hi = best('balik', g.score);
          startCast(now);
        } else if (prog <= 0) { last = { n: 'KACTI', ok: false, at: now }; miss(now); }
      }
    }
    function miss(now) {
      misses++;
      if (misses >= 3) { g.over = true; overAt = now; if (!g.auto) weekly('balik', g.score); if (!g.auto && g.score > g.hi) g.hi = best('balik', g.score); return; }
      startCast(now);
    }
    function draw(ctx) {
      const { now, frame } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); reset(true); }
      step(now);
      const dark = darkOf(ctx.c);
      const hz = Math.round(H * 0.4);
      dgrad(B, 0, W - 1, 0, hz, skyCols(ctx.sky), true, true);
      if (ctx.night) moon(B, Math.round(W * 0.55), 14, 3, ctx.moon, ctx.sky[0]);
      for (let x = 0; x < W; x++) { const top = Math.round(hz - 2 - noise(x * 0.08, 3) * 6); for (let y = top; y < hz; y++) B.set(x, y, mix(ctx.sky[1], hex('#1e3a2a'), 0.75)); }
      dgrad(B, 0, W - 1, hz, H - 1, [mix(ctx.sky[1], hex('#2a5a6a'), 0.5), hex('#1e4a5a'), hex('#123440')], false, true);
      for (let x = 0; x < W; x++) if (Math.sin(x * 0.6 + now / 600) + Math.sin(x * 0.17 - now / 900) > 1.4) B.blend(x, hz + 3 + ((x * 7) % 12), hex('#ffffff'), 0.25);
      // İskele ve kedi (sağ altta), olta, şamandıra.
      const px0 = Math.round(W * 0.48), py = Math.round(H * 0.68);
      for (let x = px0; x < W - 22; x++) for (let y = py; y < py + 3; y++) B.set(x, y, y === py ? hex('#a8804e') : (x - px0) % 6 === 0 ? hex('#6a4a2e') : hex('#8a6440'));
      for (const x of [px0 + 3, px0 + 17]) for (let y = py + 3; y < H; y++) B.set(x, y, hex('#5a3e26'));
      grade(B, dark * 0.75, 0);
      const cx = px0 + 2, cyy = py - 12;
      const reeling = phase === 'reel';
      const sit = new Set();
      kit.CAT_SIT.forEach((row, j) => [...row].forEach((v, i) => { if (v === 'k') sit.add(`${cx + i + (j < kit.HEAD ? (reeling ? -1 : 0) : 0)},${cyy + j}`); }));
      for (const [i, j] of kit.TAILS[ctx.tail || 0]) sit.add(`${cx + i},${cyy + j}`);
      catPaint(B, sit, ctx.coat, hex('#c8d0e8'), null);
      const bobX = Math.round(W * 0.28), bobY = Math.round(H * 0.72);
      const bite = phase === 'bite';
      const tipX = cx - 12, tipY = cyy - 6 - (reeling ? 2 : 0);
      for (let i = 0; i <= 12; i++) { const u = i / 12; B.set(Math.round(cx + 2 + (tipX - cx - 2) * u), Math.round(cyy + 6 + (tipY - cyy - 6) * u - Math.sin(u * Math.PI) * 2 + u * u * (reeling ? 5 : bite ? 3 : 0)), hex('#5a3a22')); }
      const dip = bite ? 2 : reeling ? 1 + (frame % 2) : Math.round(Math.sin(now / 500) * 0.6);
      for (let i = 0; i <= 16; i++) { const u = i / 16; B.blend(tipX + (bobX - tipX) * u, tipY + (bobY + dip - 1 - tipY) * u + Math.sin(u * Math.PI) * (reeling ? 0 : 3), hex('#e8e8f0'), 0.55); }
      B.set(bobX, bobY - 1 + dip, hex('#ffffff')); B.set(bobX, bobY + dip, hex('#e83a2a'));
      if (bite) { text(B, kit, '!', cx + 4, cyy - 9, hex('#ffd23a'), hex('#1a1424')); if (frame % 4 === 0) parts.push({ x: bobX, y: bobY + 1, vx: (Math.random() - 0.5), vy: -0.6, c: hex('#d8eef4'), life: 8 }); }
      // Avlanma çubuğu (sağda): balık simgesi, yeşil bölge, ilerleme.
      if (reeling) {
        const bx = W - 18, by = 11, bh = BAR_H();
        for (let y = by - 1; y <= by + bh; y++) for (let x = bx - 1; x <= bx + 7; x++) B.set(x, y, x === bx - 1 || x === bx + 7 || y === by - 1 || y === by + bh ? hex('#d8b878') : hex('#1e2a3a'));
        const z0 = Math.round(by + (1 - zone - ZONE) * bh), z1 = Math.round(by + (1 - zone) * bh);
        const ok = fy >= zone && fy <= zone + ZONE;
        for (let y = z0; y < z1; y++) for (let x = bx; x < bx + 7; x++) B.set(x, y, ok ? hex('#6ad86a') : hex('#4a9a4a'));
        const fyy = Math.round(by + (1 - fy) * bh) - 1;
        spr(B, ['.ff.f', 'fFfff', '.ff.f'], bx + 1, fyy, pal({ f: fish.c, F: '#ffffff' }));
        const pbx = bx + 9, ph = Math.round(prog * bh);
        for (let y = 0; y < bh; y++) { B.set(pbx, by + bh - 1 - y, y < ph ? (prog > 0.7 ? hex('#6ad86a') : prog > 0.3 ? hex('#ffd23a') : hex('#ff6a5a')) : hex('#2a2a36')); B.set(pbx + 1, by + bh - 1 - y, y < ph ? hex('#ffffff') : hex('#2a2a36')); }
      }
      if (last && now - last.at < 1800) {
        const msg = last.ok ? last.n : 'KACTI!';
        text(B, kit, msg, Math.round(W * 0.3 - textW(msg) / 2), hz + 4, last.ok ? hex(last.c) : hex('#ff8a7a'), hex('#1a1424'));
      }
      for (let i = 0; i < 3; i++) { const c = i < 3 - misses ? hex('#ff6b6b') : hex('#3a3a46'); B.set(3 + i * 4, H - 2, c); B.set(4 + i * 4, H - 2, c); }
      parts = sparks(B, parts);
      hud(B, kit, now, g);
      if (g.over) banner(B, kit, 'OYUN BITTI', `SKOR ${g.score}`);
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(g.clockRect, nx, ny)) { g.dateUntil = ctx.now + 4000; return; }
      if (g.over) { reset(false); return; }
      g.auto = false;
      if (phase === 'bite') hook(ctx.now);
    }
    function press(down) { pressed = down; if (down) g.auto = false; }
    function key(k, down, now, repeat) {
      if (!['up', 'act'].includes(k)) return false;
      if (down && !repeat && g.over) { reset(false); return true; }
      if (down && !repeat && phase === 'bite') { g.auto = false; hook(now); }
      press(down);
      return true;
    }
    return { draw, click, press, key, peek: () => ({ ...g }), fps: 30, title: 'Balık avı: şamandıra batınca tıkla ya da Boşluk; sonra basılı tutarak yeşil bölgeyi balıkta tut' };
  }

  // ════════════════════════════════════════════════════════════════════════════════════
  // GÖKTAŞI: gemi fareyi izler ve kendiliğinden ateş eder; büyük taşlar vurulunca ikiye bölünür.
  // Ara sıra düşen yıldız üçlü atış verir. Taş gemiye çarparsa can gider (3 can). Tıkla: kontrolü al.
  // ════════════════════════════════════════════════════════════════════════════════════
  function gokta(kit) {
    let W = 0, H = 0, B = null;
    const r = rng(2077);
    const g = { score: 0, hi: best('gokta'), auto: true, dateUntil: 0, clockRect: null, over: false };
    let keyDir = 0, ship = 0, mouseX = null, lastMove = 0, rocks = [], shots = [], stars = [], parts = [], lives = 3, hurtUntil = 0, triple = 0, power = null, lastShot = 0, spawnAt = 0, overAt = 0, t0 = 0;
    function reset(auto) { ship = W / 2; rocks = []; shots = []; lives = 3; triple = 0; power = null; g.auto = auto; g.score = 0; g.over = false; t0 = 0; }
    function rockShape(size) { return Array.from({ length: 10 }, () => 0.75 + r() * 0.35).map((v) => v * size); }
    function spawn(now) {
      const size = r() < 0.6 ? 4 : 2.5;
      rocks.push({ x: 6 + r() * (W - 12), y: 6, vx: (r() - 0.5) * 0.3, vy: 0.25 + r() * 0.2 + Math.min(0.35, (now - t0) / 240000), size, shape: rockShape(size), rot: r() * TAU, vr: (r() - 0.5) * 0.05 });
    }
    function step(now) {
      if (!t0) t0 = now;
      if (g.over) { if (now - overAt > 2600) reset(true); return; }
      if (!g.auto && now - lastMove > 10000) g.auto = true;
      // Hedef: otomatikte en alçaktaki taşın altına geçer, yakındaki taştan kaçar.
      let target = ship;
      if (!g.auto) { if (keyDir) { target = ship + keyDir * 5; lastMove = now; } else if (mouseX != null) target = mouseX; } else {
        const low = rocks.filter((k) => k.y > 10).sort((a, b) => b.y - a.y)[0];
        if (low) target = low.x + low.vx * ((H - 6 - low.y) / Math.max(0.2, low.vy)) * 0.3;
        const threat = rocks.find((k) => k.y > H - 22 && Math.abs(k.x - ship) < k.size + 5);
        if (threat && threat.y > H - 14) target = ship + (ship < threat.x ? -12 : 12);
        if (power) target = power.x;
      }
      ship = clamp(ship + clamp(target - ship, -(g.auto ? 1.6 : 5), g.auto ? 1.6 : 5), 4, W - 5);
      if (now - spawnAt > Math.max(500, 1500 - (now - t0) / 200)) { spawnAt = now; spawn(now); }
      if (now - lastShot > 260) {
        lastShot = now;
        shots.push({ x: ship, y: H - 8, vx: 0 });
        if (now < triple) { shots.push({ x: ship - 1, y: H - 8, vx: -0.35 }); shots.push({ x: ship + 1, y: H - 8, vx: 0.35 }); }
      }
      for (const s of shots) { s.y -= 2.4; s.x += s.vx; }
      shots = shots.filter((s) => s.y > 9 && !s.dead);
      for (const k of rocks) {
        k.x += k.vx; k.y += k.vy; k.rot += k.vr;
        if (k.x < 3 || k.x > W - 4) k.vx = -k.vx;
        for (const s of shots) {
          if (!s.dead && Math.hypot(s.x - k.x, s.y - k.y) < k.size + 1) {
            s.dead = true; k.dead = true; g.score += k.size > 3 ? 5 : 10;
            burst(parts, k.x, k.y, hex('#c8a882'), 8);
            if (k.size > 3) for (const d of [-1, 1]) rocks.push({ x: k.x, y: k.y, vx: d * 0.35, vy: k.vy * 0.9, size: 2.5, shape: rockShape(2.5), rot: k.rot, vr: d * 0.08 });
            break;
          }
        }
        if (!k.dead && k.y > H - 9 && Math.abs(k.x - ship) < k.size + 3 && now > hurtUntil) {
          k.dead = true; lives--; hurtUntil = now + 1500;
          burst(parts, ship, H - 6, hex('#ff8a5c'), 12);
          if (lives <= 0) { g.over = true; overAt = now; if (!g.auto) weekly('gokta', g.score); if (!g.auto && g.score > g.hi) g.hi = best('gokta', g.score); }
        }
      }
      rocks = rocks.filter((k) => !k.dead && k.y < H + 6);
      if (!power && r() < 0.0015) power = { x: 8 + r() * (W - 16), y: 9 };
      if (power) {
        power.y += 0.35;
        if (power.y > H - 9 && Math.abs(power.x - ship) < 5) { triple = now + 6000; power = null; burst(parts, ship, H - 7, hex('#ffd23a'), 10); }
        else if (power.y > H) power = null;
      }
    }
    function draw(ctx) {
      const { now, frame } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); stars = Array.from({ length: 50 }, () => ({ x: r() * W, y: r() * H, z: 0.3 + r() * 0.7 })); reset(true); }
      step(now);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) B.set(x, y, mix(hex('#04050e'), hex('#12102a'), y / H));
      for (const s of stars) { s.y = (s.y + s.z * 0.5) % H; B.set(s.x, s.y, mix(hex('#3a4070'), hex('#ffffff'), s.z)); }
      // Uzakta gezegen.
      for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) if (x * x + y * y <= 49) B.set(W * 0.8 + x, 22 + y, mix(hex('#6a3a8a'), hex('#1a1030'), clamp((x + y) / 10 + 0.5)));
      for (const k of rocks) {
        const R2 = Math.ceil(k.size) + 1;
        for (let y = -R2; y <= R2; y++) for (let x = -R2; x <= R2; x++) {
          const a = Math.atan2(y, x) - k.rot, idx = ((Math.round((a / TAU) * 10) % 10) + 10) % 10;
          const d = Math.hypot(x, y);
          if (d > k.shape[idx]) continue;
          const l = (-x - y) / (k.size * 2) + 0.5;
          B.set(k.x + x, k.y + y, l > 0.7 ? hex('#c8b098') : l > 0.4 ? hex('#8a7462') : hex('#5a4a3e'));
        }
      }
      for (const s of shots) { B.set(s.x, s.y, hex('#fff2a0')); B.set(s.x, s.y + 1, hex('#ff9a3a')); }
      if (power) { const p = ['.y.', 'yYy', '.y.']; spr(B, p, Math.round(power.x) - 1, Math.round(power.y) - 1, pal({ y: '#ffd23a', Y: '#ffffff' })); }
      // Gemi: ok başı gövde, kokpit, motor alevi; hasar alınca yanıp söner.
      if (now > hurtUntil || frame % 4 < 2) {
        const sx = Math.round(ship) - 3, sy = H - 9;
        spr(B, ['...w...', '..wcw..', '.wwcww.', 'wwwwwww', 'r.r.r.r'], sx, sy, pal({ w: '#d8dce8', c: '#5ac8ff', r: '#ff5a5a' }));
        B.set(ship, H - 3 + (frame % 2), hex('#ffb347'));
      }
      for (let i = 0; i < lives; i++) { B.set(3 + i * 4, H - 2, hex('#ff6b6b')); B.set(4 + i * 4, H - 2, hex('#ff6b6b')); }
      if (now < triple) text(B, kit, 'X3', 3, H - 9, hex('#ffd23a'));
      parts = sparks(B, parts);
      hud(B, kit, now, g);
      if (g.over) banner(B, kit, 'OYUN BITTI', `SKOR ${g.score}`);
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(g.clockRect, nx, ny)) { g.dateUntil = ctx.now + 4000; return; }
      if (g.over) { reset(false); lastMove = ctx.now; return; }
      g.auto = false; lastMove = ctx.now;
      if (nx != null) mouseX = nx;
    }
    function move(nx, ny, now) { mouseX = nx; if (nx != null && !g.auto) lastMove = now; }
    function key(k, down, now, repeat) {
      if (k === 'left' || k === 'right') {
        const d = k === 'left' ? -1 : 1;
        if (down) { keyDir = d; mouseX = null; g.auto = false; lastMove = now; } else if (keyDir === d) keyDir = 0;
        return true;
      }
      if (k === 'act' || k === 'up') { if (down && !repeat && g.over) reset(false); else if (down) { g.auto = false; lastMove = now; } return true; }
      return false;
    }
    return { draw, click, move, key, peek: () => ({ ...g }), fps: 30, title: 'Göktaşı: fare ya da ← → ile gemi, kendiliğinden ateş eder' };
  }

  // ════════════════════════════════════════════════════════════════════════════════════
  // 2048: aynı sayılar birleşir. Tıkla: ızgaranın ortasına göre tıkladığın yöne kaydırır.
  // Otomatik oyun iki hamle ileriye bakar (köşe stratejisi).
  // ════════════════════════════════════════════════════════════════════════════════════
  const TILE = { 2: '#4a5a8a', 4: '#4a6aa8', 8: '#3a8ab8', 16: '#2aa8a8', 32: '#3ab87a', 64: '#7ac84a', 128: '#c8b83a', 256: '#e89a3a', 512: '#e8703a', 1024: '#e84a5a', 2048: '#c84aa8', 4096: '#8a4ae8' };
  function slide(grid, dir) {
    // dir: 0 sol, 1 sağ, 2 yukarı, 3 aşağı. Yeni ızgara, kazanılan puan, değişti mi.
    const g2 = grid.map((row) => row.slice());
    let gain = 0, moved = false;
    for (let i = 0; i < 4; i++) {
      const line = [];
      for (let j = 0; j < 4; j++) {
        const [r, c] = dir < 2 ? [i, dir === 0 ? j : 3 - j] : [dir === 2 ? j : 3 - j, i];
        if (g2[r][c]) line.push(g2[r][c]);
      }
      const out = [];
      for (let k = 0; k < line.length; k++) {
        if (line[k] === line[k + 1]) { out.push(line[k] * 2); gain += line[k] * 2; k++; } else out.push(line[k]);
      }
      for (let j = 0; j < 4; j++) {
        const [r, c] = dir < 2 ? [i, dir === 0 ? j : 3 - j] : [dir === 2 ? j : 3 - j, i];
        const v = out[j] || 0;
        if (g2[r][c] !== v) moved = true;
        g2[r][c] = v;
      }
    }
    return { grid: g2, gain, moved };
  }
  function evalGrid(grid) {
    let empty = 0, mono = 0, max = 0, smooth = 0;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const v = grid[r][c];
      if (!v) empty++;
      max = Math.max(max, v);
      if (c < 3 && v && grid[r][c + 1]) smooth -= Math.abs(Math.log2(v) - Math.log2(grid[r][c + 1]));
      if (r < 3 && v && grid[r + 1][c]) smooth -= Math.abs(Math.log2(v) - Math.log2(grid[r + 1][c]));
    }
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) mono += grid[r][c] >= grid[r][c + 1] ? 1 : -1;
    for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) mono += grid[r][c] >= grid[r + 1][c] ? 1 : -1;
    const corner = grid[0][0] === max ? 3 : 0;
    return empty * 2.7 + mono * 0.6 + smooth * 0.4 + corner * Math.log2(max || 2);
  }
  function sayi(kit) {
    let W = 0, H = 0, B = null;
    const g = { score: 0, hi: best('sayi'), auto: true, dateUntil: 0, clockRect: null, over: false };
    let grid = [], lastMove = 0, overAt = 0, pop = null, gx = 0, gy = 0;
    const TW = 16, TH = 11;
    const empties = (gr) => { const out = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (!gr[r][c]) out.push([r, c]); return out; };
    function add() {
      const e = empties(grid);
      if (!e.length) return;
      const [r, c] = e[Math.floor(Math.random() * e.length)];
      grid[r][c] = Math.random() < 0.9 ? 2 : 4;
      pop = { r, c, at: Date.now() };
    }
    function reset(auto) { grid = [0, 1, 2, 3].map(() => [0, 0, 0, 0]); add(); add(); g.auto = auto; g.score = 0; g.over = false; }
    function move(dir, now) {
      const res = slide(grid, dir);
      if (!res.moved) return false;
      grid = res.grid; g.score += res.gain; add();
      if (![0, 1, 2, 3].some((d) => slide(grid, d).moved)) { g.over = true; overAt = now; if (!g.auto) weekly('sayi', g.score); if (!g.auto && g.score > g.hi) g.hi = best('sayi', g.score); }
      return true;
    }
    function aiDir() {
      let bestD = 0, bestV = -Infinity;
      for (let d = 0; d < 4; d++) {
        const a = slide(grid, d);
        if (!a.moved) continue;
        // Ortalama: rastgele yeni taşın birkaç olası yeri; her biri için en iyi ikinci hamle.
        const e = empties(a.grid).slice(0, 6);
        let sum = 0;
        for (const [r, c] of e) {
          const gg = a.grid.map((row) => row.slice()); gg[r][c] = 2;
          let b2 = -Infinity;
          for (let d2 = 0; d2 < 4; d2++) { const b = slide(gg, d2); if (b.moved) b2 = Math.max(b2, evalGrid(b.grid) + b.gain * 0.01); }
          sum += b2 === -Infinity ? -50 : b2;
        }
        const v = (e.length ? sum / e.length : evalGrid(a.grid)) + a.gain * 0.01;
        if (v > bestV) { bestV = v; bestD = d; }
      }
      return bestD;
    }
    function draw(ctx) {
      const { now } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); reset(true); }
      if (g.over) { if (now - overAt > 3000) reset(true); }
      else if (g.auto && now - lastMove > 420) { lastMove = now; move(aiDir(), now); }
      const dark = darkOf(ctx.c) * 0.6;
      const night = (c) => mix(c, mix(c, hex('#0a0a18'), 0.7), dark);
      dgrad(B, 0, W - 1, 0, H - 1, [night(hex('#2a2440')), night(hex('#1a1830'))], false, true);
      gx = Math.round(W / 2 - (4 * (TW + 1) + 1) / 2); gy = H - (4 * (TH + 1) + 1) - 1;
      for (let y = gy; y < gy + 4 * (TH + 1) + 1; y++) for (let x = gx; x < gx + 4 * (TW + 1) + 1; x++) B.set(x, y, night(hex('#141224')));
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
        const v = grid[r][c], x0 = gx + 1 + c * (TW + 1), y0 = gy + 1 + r * (TH + 1);
        const base = v ? hex(TILE[v] || '#e8e8f0') : hex('#2a2840');
        const popping = pop && pop.r === r && pop.c === c && Date.now() - pop.at < 160;
        for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) {
          let col = j === 0 ? mix(base, INK, 0.25) : j === TH - 1 ? mix(base, hex('#000000'), 0.3) : base;
          if (popping) col = mix(col, INK, 0.5);
          B.set(x0 + i, y0 + j, night(col));
        }
        if (v) { const s = v >= 10000 ? `${Math.floor(v / 1000)}K` : String(v); text(B, kit, s, x0 + Math.floor((TW - textW(s)) / 2), y0 + 3, INK); }
      }
      // Yan süs: en büyük taş ve hamle ipucu.
      const max = Math.max(...grid.flat());
      text(B, kit, 'EN', 4, 18, hex('#a8b4d8')); text(B, kit, String(max), 4, 25, hex(TILE[max] || '#ffffff'));
      hud(B, kit, now, g);
      if (g.over) banner(B, kit, 'OYUN BITTI', `SKOR ${g.score}`);
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(g.clockRect, nx, ny)) { g.dateUntil = ctx.now + 4000; return; }
      if (g.over) { reset(false); return; }
      g.auto = false;
      const cx = gx + (4 * (TW + 1)) / 2, cy = gy + (4 * (TH + 1)) / 2;
      const dx = nx - cx, dy = (ny - cy) * ((TW + 1) / (TH + 1));
      move(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 0 : 1) : (dy < 0 ? 2 : 3), ctx.now);
    }
    function key(k, down, now, repeat) {
      if (!down) return ['up', 'down', 'left', 'right', 'act'].includes(k);
      if (k === 'act') { if (g.over && !repeat) reset(false); return true; }
      const d = { left: 0, right: 1, up: 2, down: 3 }[k];
      if (d == null) return false;
      if (g.over || repeat) return true;
      g.auto = false;
      move(d, now);
      return true;
    }
    return { draw, click, key, peek: () => ({ ...g }), fps: 30, title: '2048: ok tuşları ya da ızgaranın tıkladığın yanına kaydırır' };
  }

  PS.register('kosu', kosu);
  PS.register('tugla', tugla);
  PS.register('yilan', yilan);
  PS.register('ucan', ucan);
  PS.register('balik', balik);
  PS.register('gokta', gokta);
  PS.register('sayi', sayi);

  // Ayar penceresi için: her oyunun rekoru ve bu haftanın en iyisi (aynı file:// kökeni, aynı localStorage).
  const GAME_IDS = ['kosu', 'tugla', 'yilan', 'ucan', 'balik', 'gokta', 'sayi'];
  window.MasaGames = {
    ids: GAME_IDS,
    records: () => GAME_IDS.map((id) => {
      let week = 0;
      try { const w = JSON.parse(localStorage.getItem(`masa.oyun.${id}.hafta`) || 'null'); if (w && w.w === weekOf(Date.now())) week = w.s; } catch { /* yok */ }
      return { id, best: best(id), week };
    }),
  };
})();
