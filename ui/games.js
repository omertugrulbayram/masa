// Pixel kartta kendi kendine oynayan küçük oyunlar: Kedi koşusu, Tuğla kırma, Yılan.
// Kimse dokunmazken oyun kendini oynar (OTO); karta tıklayınca kontrol sende (SEN), oyun bitince yine kendine döner.
// Üst şeritte: solda OTO/SEN, ortada skor ve senin rekorun (bu bilgisayarda saklanır), sağda saat (tıklayınca tarih).
// Oyunlar saniyede 30 kare çizilir (öteki sahneler 10). scenes.js'ten sonra, pixel.js'ten önce yüklenir.
(() => {
  const PS = window.PixelScenes;
  if (!PS) return;
  const { hex, mix, clamp, pal, rng, hash, Buf, spr, dgrad, skyCols, grade, moon, sun, catPaint, text, textW, inRect, timeStr, dateStr, darkOf } = PS.lib;

  // Rekor yalnız sen oynarken güncellenir (otomatik oyun rekor kırmaz).
  const best = (id, v) => {
    const k = `masa.oyun.${id}`;
    try {
      if (v == null) return Number(localStorage.getItem(k)) || 0;
      localStorage.setItem(k, String(v));
    } catch { /* depolama yoksa rekor bu oturumluk */ }
    return v || 0;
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
      const tip = 'TIKLA VE OYNA', w = textW(tip);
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
  const burst = (list, x, y, c, n = 8) => { for (let i = 0; i < n; i++) list.push({ x, y, vx: (Math.random() - 0.5) * 1.6, vy: -Math.random() * 1.4, c, life: 10 + Math.random() * 10 }); };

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
      if (!g.auto && g.score > g.hi) g.hi = best('kosu', g.score);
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
          burst(parts, f.x - dist, f.y, hex('#ffd23a'), 6);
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
    return { draw, click, peek: () => ({ ...g }), fps: 30, title: 'Kedi koşusu: tıkla, zıpla (havada bir kez daha)' };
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
    let mouseX = null, lastMove = 0, stuckAt = 0, overAt = 0, aim = 0, flash = -1;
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
      if (!g.auto) { if (mouseX != null) target = mouseX; } else if (!ball.stuck) target = landing() + aim;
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
          if (lives <= 0) { g.over = true; overAt = now; if (!g.auto && g.score > g.hi) g.hi = best('tugla', g.score); return; }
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
    return { draw, click, move, peek: () => ({ ...g }), fps: 30, title: 'Tuğla kırma: tıkla, oyna; raket fareyi izler' };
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
      if (!g.auto && g.score > g.hi) g.hi = best('yilan', g.score);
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
        burst(parts, ox + nx * CELL + 2, oy + ny * CELL + 2, golden ? hex('#ffd23a') : hex('#ff5a4a'), 8);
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
    return { draw, click, peek: () => ({ ...g }), fps: 30, title: 'Yılan: tıkladığın yöne döner' };
  }

  PS.register('kosu', kosu);
  PS.register('tugla', tugla);
  PS.register('yilan', yilan);
})();
