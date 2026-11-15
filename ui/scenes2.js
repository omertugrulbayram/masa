// Pixel kartın ikinci sahne paketi: Uzay istasyonu, Karınca yuvası, Göl iskelesi.
// scenes.js'teki çizim araçlarını (PixelScenes.lib) kullanır; scenes.js'ten sonra, pixel.js'ten önce yüklenir.
(() => {
  const PS = window.PixelScenes;
  if (!PS) return;
  const { hex, mix, clamp, pal, th, rng, hash, noise, TAU, Buf, spr, dgrad, skyCols, grade, moon, sun, floaters, text, ledClock, inRect, darkOf, warmOf, season } = PS.lib;
  const HEART = hex('#ff7a9a');

  // ════════════════════════════════════════════════════════════════════════════════════
  // UZAY İSTASYONU: perçinli metal bölme, büyük lomboz. Dışarıda yavaş kayan yıldızlar, halkalı gezegen,
  // atmosferi parlayan mavi gezegen, ara sıra geçen uydu ve kuyruklu yıldız. İçeride kask takmış kedin süzülür;
  // altta kumanda paneli (ritimle yanıp sönen ışıklar, LED saat). Gece istasyon kırmızı gece ışığına geçer.
  // Tıklayınca kedi takla atar; saate tıklayınca tarih.
  // ════════════════════════════════════════════════════════════════════════════════════
  function uzay(kit) {
    let W = 0, H = 0, B = null, bg = null, key = '', G = null;
    const r = rng(808);
    let stars = [], fx = [], clock = null, dateUntil = 0, spinUntil = 0, sat = null, comet = null, leds = [];

    function geo() {
      const wx0 = Math.round(W * 0.06), wx1 = Math.round(W * 0.66), wy0 = Math.round(H * 0.08), wy1 = Math.round(H * 0.7);
      return { wx0, wx1, wy0, wy1, iw: wx1 - wx0, ih: wy1 - wy0, py: Math.round(H * 0.78) };
    }
    const inWin = (x, y) => {
      const { wx0, wx1, wy0, wy1 } = G, R = 6;
      if (x < wx0 || x >= wx1 || y < wy0 || y >= wy1) return false;
      const cx = clamp(x, wx0 + R, wx1 - 1 - R), cy = clamp(y, wy0 + R, wy1 - 1 - R);
      return Math.hypot(x - cx, y - cy) <= R + 0.3;
    };

    function build(nightLights) {
      bg = Buf(W, H);
      const { wx0, wx1, wy0, wy1, py } = G;
      const panel = [hex('#3a4252'), hex('#4a5366'), hex('#5c6680'), hex('#2a303c')];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const px = x % 24, pyy = y % 16;
        let c = panel[1];
        if (px === 0 || pyy === 0) c = panel[3];
        else if (px === 1 || pyy === 1) c = panel[2];
        if ((px === 3 || px === 21) && (pyy === 3 || pyy === 13)) c = panel[2];
        if (hash(x * 13 + y * 7) < 0.04) c = mix(c, panel[0], 0.5);
        bg.set(x, y, c);
      }
      // Sarı-siyah uyarı şeridi ve havalandırma ızgarası.
      for (let x = wx1 + 6; x < W - 2; x++) for (let y = H - 9; y < H - 6; y++) bg.set(x, y, ((x + y) >> 1) % 2 ? hex('#e8b830') : hex('#1a1a1e'));
      for (let y = 6; y < 18; y += 2) for (let x = wx1 + 8; x < wx1 + 20 && x < W - 2; x++) bg.set(x, y, hex('#22262e'));
      // Lombozun kalın çerçevesi ve cıvataları.
      for (let y = wy0 - 4; y < wy1 + 4; y++) for (let x = wx0 - 4; x < wx1 + 4; x++) {
        if (inWin(x, y)) continue;
        const cx = clamp(x, wx0 + 6, wx1 - 7), cy = clamp(y, wy0 + 6, wy1 - 7), d = Math.hypot(x - cx, y - cy);
        if (d <= 7.4) bg.set(x, y, hex('#15181e'));
        else if (d <= 9) bg.set(x, y, y < cy ? hex('#9aa4b8') : hex('#6a7488'));
        else if (d <= 10) bg.set(x, y, hex('#2a303c'));
      }
      for (const [x, y] of [[wx0 - 2, wy0 - 2], [wx1 + 1, wy0 - 2], [wx0 - 2, wy1 + 1], [wx1 + 1, wy1 + 1]]) { bg.set(x, y, hex('#d8dce6')); bg.set(x + 1, y + 1, hex('#3a4252')); }
      // Kumanda paneli.
      for (let y = py; y < H; y++) for (let x = 0; x < wx1 + 4; x++) bg.set(x, y, y === py ? hex('#7a849a') : y === py + 1 ? hex('#5a6278') : hex('#2a2f3a'));
      leds = [];
      for (let i = 0; i < 9; i++) leds.push({ x: 4 + i * 4, y: py + 4, c: [hex('#ff5a5a'), hex('#5aff8a'), hex('#5ac8ff'), hex('#ffd25a')][i % 4], ph: i * 0.7 });
      for (let i = 0; i < 4; i++) { const x = 6 + i * 8; bg.set(x, py + 8, hex('#c8ccd8')); bg.set(x + 1, py + 8, hex('#c8ccd8')); bg.set(x, py + 9, hex('#6a7080')); bg.set(x + 1, py + 9, hex('#6a7080')); }
      if (nightLights) { grade(bg, 0.55, 0); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) bg.blend(x, y, hex('#ff3a3a'), 0.08); }
      stars = Array.from({ length: Math.round((G.iw * G.ih) / 22) }, () => ({ x: r() * G.iw, y: r() * G.ih, z: 0.2 + r() * 0.8, tw: r() * 100 }));
    }

    function draw(ctx) {
      const { now, frame } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); G = geo(); key = ''; }
      const nightLights = ctx.hour >= 23 || ctx.hour < 6.5;
      const k = [W, H, nightLights].join('|');
      if (k !== key) { key = k; build(nightLights); }
      B.copy(bg);
      const t = now / 1000;
      const { wx0, wy0, iw, ih, wx1, wy1, py } = G;
      // Uzay: derin lacivert, kayan yıldızlar (yakın olanlar hızlı).
      for (let y = wy0; y < wy1; y++) for (let x = wx0; x < wx1; x++) if (inWin(x, y)) B.set(x, y, mix(hex('#04050e'), hex('#0e1030'), (y - wy0) / ih + noise(x * 0.05 + y * 0.03, 9) * 0.3));
      for (const s of stars) {
        const x = wx0 + ((s.x - t * 2.2 * s.z) % iw + iw) % iw, y = wy0 + s.y;
        if (!inWin(Math.round(x), Math.round(y))) continue;
        const tw = (frame + s.tw) % 70 < 3;
        B.set(x, y, mix(hex('#5a6290'), hex('#ffffff'), tw ? 0.3 : s.z));
      }
      // Halkalı gezegen (bantlar yavaşça döner) ve mavi gezegenin atmosferi.
      const pcx = wx0 + Math.round(iw * 0.3), pcy = wy0 + Math.round(ih * 0.38), pr = Math.max(6, Math.round(ih * 0.2));
      const ring = (front) => {
        for (let a = 0; a < TAU; a += 0.02) {
          const x = Math.round(pcx + Math.cos(a) * pr * 1.9), y = Math.round(pcy + Math.sin(a) * pr * 0.45);
          if ((Math.sin(a) > 0) !== front || !inWin(x, y)) continue;
          B.set(x, y, Math.cos(a * 3) > 0.6 ? hex('#e8d0a0') : hex('#b8986a'));
        }
      };
      ring(false);
      for (let y = -pr; y <= pr; y++) for (let x = -pr; x <= pr; x++) {
        const d = x * x + y * y;
        if (d > pr * pr || !inWin(pcx + x, pcy + y)) continue;
        const band = Math.sin((y / pr) * 7 + Math.sin((x + t * 1.5) * 0.25) * 0.4);
        let c = band > 0.3 ? hex('#e0a868') : band > -0.4 ? hex('#c88850') : hex('#f0c890');
        const lit = (-x * 0.6 - y * 0.4) / pr + 0.4;
        c = mix(c, hex('#1a1020'), clamp(0.55 - lit * 0.6 + (th(pcx + x, pcy + y) - 0.5) * 0.15));
        B.set(pcx + x, pcy + y, c);
      }
      ring(true);
      const ecx = wx1 - 4, ecy = wy1 + Math.round(ih * 0.25), er = Math.round(ih * 0.62);
      for (let y = wy0; y < wy1; y++) for (let x = wx0; x < wx1; x++) {
        if (!inWin(x, y)) continue;
        const d = Math.hypot(x - ecx, y - ecy);
        if (d > er + 1.5) continue;
        if (d > er) { B.blend(x, y, hex('#7ad0ff'), 0.6); continue; }
        const n = noise(x * 0.18 + t * 0.05, 3) + noise(y * 0.25, 4) * 0.5;
        let c = n > 0.85 ? hex('#4a8a3a') : hex('#1e5aa8');
        if (noise(x * 0.12 - t * 0.08 + y * 0.3, 6) > 0.72) c = hex('#e8f0ff');
        B.set(x, y, mix(c, hex('#040810'), clamp((x - ecx + er * 0.3) / er)));
      }
      // Uydu (yavaşça geçer, panelleri parlar) ve kuyruklu yıldız.
      if (!sat || sat.x > iw + 10) sat = { x: -10, y: 4 + r() * ih * 0.4 };
      sat.x += 0.08;
      const sx = Math.round(wx0 + sat.x), sy = Math.round(wy0 + sat.y);
      spr(B, ['bb.k.bb', 'bbkkkbb', 'bb.k.bb'], sx, sy, pal({ b: '#3a5ab8', k: '#c8ccd8' }));
      if (frame % 20 < 2) B.set(sx + 3, sy - 1, hex('#ff5a5a'));
      if (!comet && r() < 0.002) comet = { x: iw, y: r() * ih * 0.5, life: 40 };
      if (comet) {
        for (let i = 0; i < 8; i++) { const x = Math.round(wx0 + comet.x + i * 1.6), y = Math.round(wy0 + comet.y - i * 0.5); if (inWin(x, y)) B.blend(x, y, hex('#d8f0ff'), 1 - i / 8); }
        comet.x -= 1.4; comet.y += 0.45;
        if (--comet.life <= 0) comet = null;
      }
      // Camda yansıma.
      for (let i = 0; i < 7; i++) { const x = wx0 + 5 + i, y = wy0 + 12 - i; if (inWin(x, y)) B.blend(x, y, hex('#ffffff'), 0.18); }

      // Panel ışıkları (müzikte ritimle), LED saat.
      for (const l of leds) {
        const on = ctx.playing ? (ctx.beat ? hash(frame + l.x) < 0.7 : hash(Math.floor(frame / 3) + l.x) < 0.5) : Math.sin(t * 1.2 + l.ph) > 0;
        B.set(l.x, l.y, on ? l.c : mix(l.c, hex('#000000'), 0.7)); B.set(l.x + 1, l.y, on ? l.c : mix(l.c, hex('#000000'), 0.7));
      }
      clock = ledClock(B, kit, Math.min(wx1 - 21, 44), py + 3, now, now < dateUntil);
      // Süzülen bakım robotu: yuvarlak gövde, anten, tek göz. Tıklayınca takla atar; gece müzik yoksa gözü kısılır (uyku).
      const fx0 = Math.round(W * 0.8) - 6, fy0 = Math.round(H * 0.42 + Math.sin(t * 0.9) * 3);
      const spin = now < spinUntil;
      const asleep = !ctx.playing && !spin && ctx.night && !ctx.focusing;
      const blink = now % 4200 < 140, flipY = spin && Math.floor(now / 110) % 4 >= 2;
      const eye = asleep ? (Math.floor(now / 1600) % 2 ? '#2a5a6a' : '#3a7a8a') : blink ? '#c8ccd8' : '#7af0ff';
      const thr = Math.floor(now / 90) % 2 ? '#ffb040' : '#ff7030';
      const ROBOT = ['....a....', '....s....', '..bbbbb..', '.bBBBBBb.', 'bBBdddBBb', 'bBdeEedBb', 'bBBdddBBb', 'pBBBBBBBp', '.bbbbbbb.', '..t...t..'];
      const rows = flipY ? [...ROBOT].reverse() : ROBOT;
      spr(B, rows, fx0, fy0 - 6, pal({ a: ctx.beat || spin ? '#ff5a5a' : '#c84040', s: '#9aa0b0', b: '#8a90a8', B: '#d8dce8', d: '#2a3040', e: eye, E: asleep ? eye : '#ffffff', p: '#ffb040', t: thr }), spin && Math.floor(now / 110) % 2 === 1);
      if (spin && frame % 2 === 0) B.set(fx0 + 4 + Math.round((Math.random() - 0.5) * 12), fy0 - 2 + Math.round((Math.random() - 0.5) * 10), hex('#fff0a0'));
      if (ctx.beat && !asleep && Math.random() < 0.35) fx.push({ g: 'note', x: fx0 + 8, y: fy0 - 12, life: 20, c: ctx.acc || HEART, vx: 0.1 });
      if (asleep && frame % 16 === 0) fx.push({ g: 'z', x: fx0 + 6, y: fy0 - 8, life: 26, c: hex('#cfd3ea'), vx: 0.08 });
      draw.bot = { x: fx0 - 1, y: fy0 - 7, w: 11, h: 12 };
      fx = floaters(B, fx, kit, frame);
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(clock, nx, ny)) { dateUntil = ctx.now + 4000; return; }
      spinUntil = ctx.now + 1500;
      const b = draw.bot;
      if (b) window.MasaFx?.burst('hitSpark', b.x + 5, b.y + 6);
    }
    return { draw, click, title: 'Uzay istasyonu: tıkla, robot takla atsın · saate tıkla: tarih' };
  }

  // ════════════════════════════════════════════════════════════════════════════════════
  // KARINCA YUVASI: ahşap çerçeveli cam kutuda toprak kesiti. Üstte gerçek gök ve çimen; altta tüneller, odalar:
  // kraliçe, yumurtalar, kiler. Karıncalar tünellerde yürür, yüzeyden kırıntı taşır. Yuva bu haftaki odak
  // turlarıyla genişler (yeni odalar). Tıklayınca yüzeye kırıntı düşer, karıncalar alır. Çerçevede LED saat.
  // ════════════════════════════════════════════════════════════════════════════════════
  function karinca(kit) {
    let W = 0, H = 0, B = null, bg = null, key = '';
    const r = rng(31337);
    let nodes = [], edges = [], ants = [], crumbs = [], fx = [], clock = null, dateUntil = 0, gy = 0, store = 0;

    // Yuva planı: düğümler (giriş, kavşaklar, odalar) ve aralarındaki tüneller. Evre arttıkça odalar eklenir.
    function plan(stage) {
      const top = gy + 1, bot = H - 8;
      const N = (fx0, fy0, kind = 'way') => { nodes.push({ x: Math.round(W * fx0), y: Math.round(top + (bot - top) * fy0), kind }); return nodes.length - 1; };
      nodes = []; edges = [];
      const door = N(0.36, 0), a = N(0.33, 0.28), b = N(0.5, 0.42), c = N(0.22, 0.55), queen = N(0.52, 0.8, 'queen'), eggs = N(0.24, 0.86, 'eggs'), pantry = N(0.72, 0.5, 'pantry');
      edges.push([door, a], [a, b], [a, c], [b, queen], [c, eggs], [b, pantry]);
      if (stage >= 2) { const d = N(0.86, 0.78, 'pantry'); edges.push([pantry, d]); }
      if (stage >= 3) { const e = N(0.1, 0.3, 'way'), f = N(0.06, 0.72, 'eggs'); edges.push([c, e], [e, f]); }
      if (stage >= 4) { const g2 = N(0.66, 0.16, 'way'), door2 = N(0.74, 0, 'way'); edges.push([b, g2], [g2, door2]); }
      if (stage >= 5) { const h = N(0.38, 0.68, 'pantry'); edges.push([queen, h], [c, h]); }
    }
    const adj = (i) => edges.filter((e) => e.includes(i)).map((e) => (e[0] === i ? e[1] : e[0]));

    function build(ctx, dark, stage) {
      bg = Buf(W, H);
      gy = Math.round(H * 0.24);
      dgrad(bg, 0, W - 1, 0, gy, skyCols(ctx.sky), true, true);
      if (ctx.night) moon(bg, Math.round(W * 0.8), 6, 3, ctx.moon, ctx.sky[0]);
      else sun(bg, Math.round(W * 0.8), 6, 3, hex('#fff4c8'), hex('#ffd98a'));
      // Toprak: katmanlar, çakıl, kökler.
      const soil = [hex('#6a4a30'), hex('#5a3c26'), hex('#4a301e'), hex('#3a2416')];
      for (let y = gy; y < H; y++) for (let x = 0; x < W; x++) {
        const layer = clamp(Math.floor(((y - gy) / (H - gy)) * 3.4 + (noise(x * 0.08, 2) - 0.5) * 0.8 + (th(x, y) - 0.5) * 0.4), 0, 3);
        bg.set(x, y, soil[layer]);
      }
      for (let i = 0; i < W * 0.8; i++) {
        const x = Math.floor(r() * W), y = gy + 3 + Math.floor(r() * (H - gy - 3));
        bg.set(x, y, [hex('#8a7a6a'), hex('#a09080'), hex('#6a5a4a')][Math.floor(r() * 3)]);
      }
      for (const rx of [0.15, 0.58, 0.9]) {
        let x = W * rx, y = gy;
        for (let i = 0; i < 18; i++) { x += (r() - 0.5) * 1.6; y += 0.9; bg.set(x, y, hex('#a08060')); if (i % 5 === 3) bg.set(x + 1, y + 1, hex('#a08060')); }
      }
      // Tüneller ve odalar.
      plan(stage);
      const hole = hex('#1e130c'), holeHi = hex('#2e1e14');
      for (const [i, j] of edges) {
        const a = nodes[i], b = nodes[j], n = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
        for (let s = 0; s <= n; s++) {
          const x = a.x + ((b.x - a.x) * s) / n + Math.sin(s * 0.4 + i) * 0.8, y = a.y + ((b.y - a.y) * s) / n;
          for (let q = -1; q <= 1; q++) bg.set(x, y + q, q === -1 ? holeHi : hole);
        }
      }
      for (const nd of nodes) {
        if (nd.kind === 'way') continue;
        const rw = nd.kind === 'queen' ? 7 : 6, rh = 3;
        for (let y = -rh; y <= rh; y++) for (let x = -rw; x <= rw; x++) if ((x / rw) ** 2 + (y / rh) ** 2 <= 1) bg.set(nd.x + x, nd.y + y, y === -rh ? holeHi : hole);
        if (nd.kind === 'eggs') for (let i = 0; i < 6; i++) { bg.set(nd.x - 4 + i * 1.6, nd.y + 1 + (i % 2), hex('#f4efe0')); }
      }
      // Çimen ve yüzey.
      for (let x = 0; x < W; x++) {
        bg.set(x, gy, hex('#3a6a2a')); bg.set(x, gy + 1, hex('#4a3020'));
        const h = Math.floor(hash(x * 7) * 4);
        for (let j = 1; j <= h; j++) bg.set(x, gy - j, j === h ? hex('#8ac85a') : hex('#4f8a3a'));
      }
      const door = nodes[0];
      for (let q = -2; q <= 2; q++) { bg.set(door.x + q, gy, hex('#1e130c')); bg.set(door.x + q, gy - 1, q === 0 ? hex('#1e130c') : hex('#7a5a3a')); }
      // Ahşap çerçeve ve cam yansıması.
      const wood = [hex('#5a3a22'), hex('#8a5a34'), hex('#a8784a')];
      for (let y = 0; y < H; y++) for (const x of [0, 1, W - 2, W - 1]) bg.set(x, y, x === 1 || x === W - 1 ? wood[0] : wood[2]);
      for (let x = 0; x < W; x++) for (let y = H - 6; y < H; y++) bg.set(x, y, y === H - 6 ? wood[2] : (x + y * 3) % 9 === 0 ? wood[0] : wood[1]);
      grade(bg, dark * 0.75, warmOf(ctx.c));
      for (let i = 0; i < 12; i++) { bg.blend(6 + i, gy + 14 - i, hex('#ffffff'), 0.1); bg.blend(9 + i, gy + 14 - i, hex('#ffffff'), 0.06); }
      // Kraliçe (büyük, kanatsız) odasında.
      const qn = nodes.find((n) => n.kind === 'queen');
      spr(bg, ['.kk.kkkk.', 'kKkkkKkkk', '.k.k.k.k.'], qn.x - 4, qn.y - 1, pal({ k: '#1a1010', K: '#5a3a2a' }));
    }

    function newAnt() {
      return { from: 0, to: adj(0)[0] ?? 0, u: r(), sp: 0.04 + r() * 0.03, carry: false };
    }
    function draw(ctx) {
      const { now, frame } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); key = ''; }
      const dark = darkOf(ctx.c);
      const k = [W, H, Math.floor(ctx.c * 6), ctx.stage].join('|');
      if (k !== key) {
        key = k; build(ctx, dark, ctx.stage);
        while (ants.length < 9 + ctx.stage * 2) ants.push(newAnt());
        for (const a of ants) if (a.from >= nodes.length || a.to >= nodes.length) Object.assign(a, newAnt());
      }
      B.copy(bg);
      // Kırıntılar: yüzeye düşer; bir karınca alıp kilere taşır.
      if (r() < 0.004 && crumbs.length < 4) crumbs.push({ x: 4 + r() * (W - 8), y: 0, vy: 0.3, c: [hex('#e8c060'), hex('#8ac85a'), hex('#f4efe0')][Math.floor(r() * 3)], taken: false });
      for (const c of crumbs) { if (c.y < gy - 1) c.y = Math.min(gy - 1, c.y + c.vy); if (!c.taken) B.set(c.x, c.y, c.c); }
      // Karıncalar düğümden düğüme yürür; kırıntı varsa girişe çıkıp alır, kilere götürür.
      for (const a of ants) {
        const A = nodes[a.from], Bn = nodes[a.to];
        if (!A || !Bn) continue;
        a.u += a.sp * (ctx.beat ? 1.8 : 1) / Math.max(1, Math.hypot(Bn.x - A.x, Bn.y - A.y) / 10);
        if (a.u >= 1) {
          a.u = 0; a.from = a.to;
          const opts = adj(a.from);
          const want = a.carry ? 'pantry' : crumbs.some((c) => !c.taken && c.y >= gy - 1) ? 'door' : '';
          let next = opts[Math.floor(r() * opts.length)];
          if (want) {
            // Hedefe en yakın komşu (düğüm 0 giriş).
            const goal = want === 'door' ? nodes[0] : nodes.find((n) => n.kind === 'pantry');
            next = opts.reduce((p, q) => (Math.hypot(nodes[q].x - goal.x, nodes[q].y - goal.y) < Math.hypot(nodes[p].x - goal.x, nodes[p].y - goal.y) ? q : p), opts[0]);
          }
          if (a.from === 0 && !a.carry) {
            const c = crumbs.find((q) => !q.taken && q.y >= gy - 1);
            if (c) { c.taken = true; a.carry = c.c; }
          }
          if (a.carry && nodes[a.from].kind === 'pantry') { a.carry = false; store++; }
          a.to = next ?? a.from;
        }
        const x = A.x + (Bn.x - A.x) * a.u, y = A.y + (Bn.y - A.y) * a.u;
        const legs = frame % 2;
        B.set(x, y, hex('#120a08')); B.set(x + 1, y, hex('#120a08')); B.set(x - 1, y, hex('#2a1a12'));
        B.set(x + (legs ? 1 : -1), y + 1, hex('#2a1a12'));
        if (a.carry) B.set(x + 1, y - 1, a.carry);
      }
      crumbs = crumbs.filter((c) => !c.taken);
      // Kilerde biriken yiyecek (bu oturumda taşınan).
      const pn = nodes.find((n) => n.kind === 'pantry');
      for (let i = 0; i < Math.min(10, store); i++) B.set(pn.x - 4 + (i % 5) * 2, pn.y + 1 - Math.floor(i / 5), [hex('#e8c060'), hex('#8ac85a')][i % 2]);
      clock = ledClock(B, kit, W - 24, H - 10, now, now < dateUntil);
      fx = floaters(B, fx, kit, frame);
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(clock, nx, ny)) { dateUntil = ctx.now + 4000; return; }
      for (let i = 0; i < 3; i++) crumbs.push({ x: clamp(nx + (r() - 0.5) * 6, 3, W - 4), y: 0, vy: 0.4 + r() * 0.2, c: [hex('#e8c060'), hex('#8ac85a'), hex('#f4efe0')][i], taken: false });
    }
    return { draw, click, title: 'Karınca yuvası: tıkla, kırıntı at · saate tıkla: tarih' };
  }

  // ════════════════════════════════════════════════════════════════════════════════════
  // GÖL İSKELESİ: gölde iskelenin ucunda kedin olta tutar. Şamandıra sallanır; balık vurunca batar, kedi çeker,
  // balık havada parlayıp kovaya düşer (bugün tutulanlar kovada sayılır). Uzakta orman ve suda yansıması,
  // sazlar, kayık, ördekler; gece ateş böcekleri ve ay. Tıklayınca hemen çeker. Olta kutusunda LED saat.
  // ════════════════════════════════════════════════════════════════════════════════════
  function iskele(kit) {
    let W = 0, H = 0, B = null, bg = null, key = '', G = null;
    const r = rng(4711);
    let fx = [], clock = null, dateUntil = 0, ripples = [], flies = [], ducks = null;
    const ANGLER = { skin: hex('#dca57c'), hair: hex('#6a6a70'), top: hex('#4a7a5a'), bot: hex('#3a3a48'), hat: true, tall: 0, bag: null, um: null };
    let phase = 'wait', phaseAt = 0, nextBite = 0, fishArc = null, caught = 0, dayKey = '';

    function geo() {
      const hz = Math.round(H * 0.42);
      return { hz, px0: Math.round(W * 0.55), pierY: Math.round(H * 0.62), bobX: Math.round(W * 0.3), bobY: Math.round(H * 0.7) };
    }
    function build(ctx, dark, warm, seas) {
      bg = Buf(W, H);
      const { hz, px0, pierY } = G;
      dgrad(bg, 0, W - 1, 0, hz, skyCols(ctx.sky), true, true);
      // Uzak orman tepeleri ve sudaki yansıması.
      const forest = mix(ctx.sky[1], hex(seas === 'autumn' ? '#5a3a1a' : seas === 'winter' ? '#5a6a7a' : '#1e3a2a'), 0.75);
      const ridge = (x) => Math.round(hz - 3 - noise(x * 0.07, 5) * 7 - (hash(Math.floor(x / 3)) < 0.5 ? 1 : 0));
      for (let x = 0; x < W; x++) for (let y = ridge(x); y < hz; y++) bg.set(x, y, forest);
      const water = [mix(ctx.sky[1], hex('#2a5a6a'), 0.5), mix(ctx.sky[1], hex('#1e4a5a'), 0.65), hex('#163a48')];
      dgrad(bg, 0, W - 1, hz, H - 1, water, false, true);
      for (let x = 0; x < W; x++) { const h = hz - ridge(x); for (let j = 0; j < h; j++) if ((j + x) % 2 === 0) bg.blend(x, hz + j, forest, 0.45 - j * 0.03); }
      // Sazlar (solda ön planda).
      for (let i = 0; i < 9; i++) {
        const x = 2 + i * 2 + Math.floor(hash(i) * 2), h = 8 + Math.floor(hash(i * 3) * 8);
        for (let j = 0; j < h; j++) bg.set(x + (j > h * 0.7 ? 1 : 0), H - 1 - j, hex('#3a5a2a'));
        if (i % 3 === 0) { bg.set(x + 1, H - h - 1, hex('#6a3a1e')); bg.set(x + 1, H - h, hex('#6a3a1e')); bg.set(x + 1, H - h + 1, hex('#5a2e14')); }
      }
      // İskele: tahtalar ve kazıklar (sağdan göle uzanır).
      const plank = [hex('#6a4a2e'), hex('#8a6440'), hex('#a8804e')];
      for (let x = px0; x < W; x++) {
        for (let y = pierY; y < pierY + 3; y++) bg.set(x, y, y === pierY ? plank[2] : (x - px0) % 6 === 0 ? plank[0] : plank[1]);
        if ((x - px0) % 14 === 2) for (let y = pierY + 3; y < H; y++) { bg.set(x, y, plank[0]); bg.set(x + 1, y, mix(plank[0], hex('#000000'), 0.3)); }
      }
      // Kova ve olta kutusu iskelede.
      spr(bg, ['kkkkk', 'kgggk', 'kgggk', '.kkk.'], px0 + 18, pierY - 4, pal({ k: '#5a6a7a', g: '#8a9aaa' }));
      grade(bg, dark, warm);
    }

    function draw(ctx) {
      const { now, frame } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); G = geo(); key = ''; flies = Array.from({ length: 7 }, () => ({ x: r() * W, y: H * (0.3 + r() * 0.4), ph: r() * TAU })); }
      const dark = darkOf(ctx.c), warm = warmOf(ctx.c), seas = ctx.kind === 'snow' ? 'winter' : season(ctx.month);
      const k = [W, H, Math.floor(ctx.c * 6), seas].join('|');
      if (k !== key) { key = k; build(ctx, dark, warm, seas); }
      B.copy(bg);
      const t = now / 1000;
      const { hz, px0, pierY, bobX, bobY } = G;
      const day = new Date(now).toDateString();
      if (day !== dayKey) { dayKey = day; caught = 0; }
      // Gök: ay/güneş ve sudaki yansıması.
      if (ctx.night) {
        moon(B, Math.round(W * 0.2), 8, 3, ctx.moon, ctx.sky[0]);
        for (let y = hz + 2; y < hz + 14; y += 2) B.blend(Math.round(W * 0.2) + Math.round(Math.sin(t * 2 + y) * 1.2), y, hex('#f3efd6'), 0.4);
      } else if (ctx.kind === 'clear' || ctx.kind === 'part') {
        const a = clamp((ctx.c - 6.75) / 11);
        sun(B, Math.round(W * (0.1 + a * 0.5)), Math.round(hz - 4 - Math.sin(a * Math.PI) * hz * 0.6), 3, hex('#fff4c8'), hex('#ffd98a'));
      }
      // Su parıltısı.
      for (let x = 0; x < W; x++) { const v = Math.sin(x * 0.5 + t * 1.6) + Math.sin(x * 0.13 - t); if (v > 1.4) B.blend(x, hz + 3 + ((x * 7) % 10), hex('#ffffff'), 0.25); }
      // Kayık: uzakta yavaşça süzülür.
      const bx = Math.round(((t * 0.8) % (W + 30)) - 15), by = hz + 4;
      spr(B, ['..k...', '..kw..', 'bbbbbb', '.bbbb.'], bx, by - 2, pal({ k: '#3a2a1e', w: '#e8e0d0', b: dark > 0.5 ? '#2a2018' : '#7a4a2a' }));
      // Ördekler (gündüz, ara sıra geçer).
      if (!ctx.night) {
        if (!ducks || ducks.x > W + 12) ducks = r() < 0.004 ? { x: -12 } : ducks && ducks.x <= W + 12 ? ducks : null;
        if (ducks) { ducks.x += 0.15; for (let i = 0; i < 3; i++) { const dx = Math.round(ducks.x) - i * 5, dy = hz + 9 + i; spr(B, ['.gk', 'bbb'], dx, dy, pal({ g: '#2a7a3a', k: '#e8a020', b: '#8a6a4a' })); } }
      }
      // Balık tutma döngüsü: bekle → ısırık (şamandıra batar) → çek → balık kovaya.
      if (!nextBite) nextBite = now + 4000 + r() * 6000;
      if (phase === 'wait' && now > nextBite) { phase = 'bite'; phaseAt = now; }
      if (phase === 'bite' && now - phaseAt > 900) reel(now);
      if (phase === 'reel' && now - phaseAt > 1100) { phase = 'wait'; nextBite = now + 6000 + r() * 9000; caught++; window.MasaFx?.burst('splash', px0 + 19, pierY - 4); }
      const bobDip = phase === 'bite' ? (Math.floor(now / 120) % 2 ? 2 : 1) : Math.round(Math.sin(t * 2) * 0.6);
      if (phase !== 'reel') {
        B.set(bobX, bobY - 1 + bobDip, hex('#ffffff')); B.set(bobX, bobY + bobDip, hex('#e83a2a'));
        if (phase === 'bite' && frame % 3 === 0) ripples.push({ x: bobX, y: bobY + 1, r: 0.5, life: 10 });
      }
      // Balıkçı iskelenin ucunda ayakta, olta elinde (kamış yay gibi bükülür).
      const cx = px0 + 2, cy = pierY - 12;
      const lib3 = window.PixelScenes.lib3;
      if (lib3) lib3.person(B, cx - 2, pierY, ANGLER, 0, -1, { still: true });
      const tipX = cx - 12, tipY = cy - 6 - (phase === 'reel' ? 3 : 0);
      const bend = phase === 'bite' ? 3 : phase === 'reel' ? 5 : 0;
      for (let i = 0; i <= 12; i++) { const u = i / 12; B.set(Math.round(cx + 2 + (tipX - cx - 2) * u), Math.round(cy + 6 + (tipY - cy - 6) * u + Math.sin(u * Math.PI) * -2 + u * u * bend), hex('#5a3a22')); }
      if (phase !== 'reel') {
        const n = 16;
        for (let i = 0; i <= n; i++) { const u = i / n; B.blend(tipX + (bobX - tipX) * u, tipY + (bobY + bobDip - 1 - tipY) * u + Math.sin(u * Math.PI) * 3, hex('#e8e8f0'), 0.55); }
      }
      if (fishArc) {
        const u = (now - fishArc.t0) / 1000;
        if (u >= 1) fishArc = null;
        else {
          const x = bobX + (px0 + 20 - bobX) * u, y = bobY - Math.sin(u * Math.PI) * 18 + (pierY - 4 - bobY) * u;
          spr(B, ['.ff.f', 'fFfff', '.ff.f'], Math.round(x) - 2, Math.round(y) - 1, pal({ f: fishArc.c, F: '#ffffff' }));
          if (frame % 2) B.set(x + 3, y - 2, hex('#ffffff'));
        }
      }
      // Kovadaki balıklar (bugün tutulan).
      for (let i = 0; i < Math.min(caught, 6); i++) B.set(px0 + 19 + (i % 3), pierY - 4 - Math.floor(i / 3), [hex('#c8d8e8'), hex('#e8a040')][i % 2]);
      // Halkalar, ateş böcekleri, yağış.
      for (const rp of ripples) {
        rp.r += 0.25; rp.life--;
        for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; B.blend(rp.x + Math.cos(a) * rp.r, rp.y + Math.sin(a) * rp.r * 0.4, hex('#d8eef4'), (rp.life / 12) * 0.5); }
      }
      ripples = ripples.filter((rp) => rp.life > 0);
      if (dark > 0.5 && ctx.kind !== 'rain' && ctx.kind !== 'snow') {
        for (const f of flies) {
          f.x += Math.sin(t * 0.8 + f.ph) * 0.2; f.y += Math.cos(t * 0.6 + f.ph) * 0.12;
          if (Math.sin(t * 2.4 + f.ph * 3) > 0.3) B.set(f.x, f.y, hex('#e8ff8a'));
        }
      }
      if (PS.fx?.weather) {
        // yağış pixelfx katmanında; burada yalnız suda halkalar
        if ((ctx.kind === 'rain' || ctx.kind === 'storm') && Math.random() < 0.7) ripples.push({ x: r() * W, y: hz + 3 + r() * (H - hz - 4), r: 0.3, life: 8 });
      } else if (ctx.kind === 'rain' || ctx.kind === 'storm') {
        if (Math.random() < 0.7) ripples.push({ x: r() * W, y: hz + 3 + r() * (H - hz - 4), r: 0.3, life: 8 });
        for (let i = 0; i < 18; i++) { const x = (hash(i * 7 + Math.floor(t * 30)) * W), y = (hash(i * 3 + Math.floor(t * 30)) * H); B.blend(x, y, hex('#dbe4ff'), 0.5); B.blend(x - 0.3, y - 1, hex('#dbe4ff'), 0.3); }
      } else if (ctx.kind === 'snow') {
        for (let i = 0; i < 30; i++) B.set((hash(i) * W + Math.sin(t + i) * 2) % W, (hash(i * 5) * H + t * 6 * (0.5 + hash(i * 9))) % H, hex('#f4f6ff'));
      }
      // Olta kutusu: kapağında LED saat.
      const tbx = Math.min(W - 24, px0 + 26), tby = pierY - 9;
      for (let j = 0; j < 9; j++) for (let i = -1; i < 22; i++) B.set(tbx + i, tby + j, hex('#2a5a3a'));
      clock = ledClock(B, kit, tbx, tby - 1, now, now < dateUntil);
      if (caught) text(B, kit, String(caught), px0 + 18, pierY - 11, hex('#ffffff'), hex('#1a1424'));
      if (ctx.beat && Math.random() < 0.3) fx.push({ g: 'note', x: cx + 4, y: cy - 6, life: 20, c: ctx.acc || HEART, vx: 0.1 });
      fx = floaters(B, fx, kit, frame);
      return B;
    }
    function reel(now) {
      phase = 'reel'; phaseAt = now;
      fishArc = { t0: now, c: ['#c8d8e8', '#e8a040', '#a8c060', '#d87a6a'][Math.floor(r() * 4)] };
      ripples.push({ x: G.bobX, y: G.bobY + 1, r: 0.5, life: 14 });
      window.MasaFx?.burst('splash', G.bobX, G.bobY + 2);
    }
    function click(nx, ny, ctx) {
      if (inRect(clock, nx, ny)) { dateUntil = ctx.now + 4000; return; }
      if (phase !== 'reel') reel(ctx.now);
    }
    return { draw, click, title: 'Göl iskelesi: tıkla, oltayı çek · saate tıkla: tarih' };
  }

  PS.register('uzay', uzay);
  PS.register('karinca', karinca);
  PS.register('iskele', iskele);
})();
