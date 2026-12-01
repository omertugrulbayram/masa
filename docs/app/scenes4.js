// Pixel kartın dördüncü sahne paketi: geniş karta göre kurulan panoramalar ve bütün sahnelerde kartın dibinden
// geçen gezgin.
// - İstanbul panoraması: soldan sağa siluet (cami, Galata, Beyazıt kulesi, köprü), Boğaz, vapurlar, martılar, rıhtım.
//   Kart genişledikçe siluete yeni yapılar katılır; dar kartta cami ile Galata kalır.
// - Kervan yolu: kum tepeleri, Selçuklu kervansarayı, vaha; gündüz kervan geçer, gece kervansarayın önünde konaklar.
// - Gezgin (PixelScenes.walker): kedi ya da deveyle yolcu, ara sıra kartın bir ucundan öbürüne yürür; tıklanınca durur.
// scenes3.js'ten sonra, pixel.js'ten önce yüklenir; çizim araçları PixelScenes.lib ve lib3'ten.
// Sahneler eski sahnelerle aynı iri ızgarada (kart ≈60 satır) tasarlandı; yükseklik artarsa yapılar k ile büyür.
(() => {
  const PS = window.PixelScenes;
  if (!PS || !PS.lib3) return;
  const { hex, mix, clamp, pal, th, rng, hash, noise, Buf, spr, dgrad, skyCols, grade, pointLight, moon, sun, floaters, line, ledClock, inRect, darkOf, warmOf } = PS.lib;
  const { stars, clouds, glow, Layer, person, newPerson, ownPrecip, live } = PS.lib3;
  const HEART = hex('#ff7a9a');
  const BLACK = hex('#000000'), WHITE = hex('#ffffff');
  const shade = (c, k) => mix(c, BLACK, k), tint = (c, k) => mix(c, WHITE, k);
  const lum = (d, i) => d[i] * 0.3 + d[i + 1] * 0.55 + d[i + 2] * 0.15;

  // Su: üstteki görüntünün titrek yansıması. Parlak pikseller (gece ışıkları) daha güçlü yansır.
  function reflect(B, y0, y1, k, lightK, now) {
    const { w, d } = B;
    for (let y = y0; y < y1; y++) {
      const sy = 2 * y0 - y - 1;
      if (sy < 0) break;
      const fall = 1 - (y - y0) / (y1 - y0 + 6);
      const wob = Math.sin(y * 1.3 + now / 340) * 1.4 + Math.sin(y * 0.5 - now / 610);
      for (let x = 0; x < w; x++) {
        const sx = clamp(Math.round(x + wob), 0, w - 1), si = (sy * w + sx) * 4, i = (y * w + x) * 4;
        if ((x + y + (now >> 9)) % 7 === 0) continue; // kırık yansıma: aralarda su rengi kalır
        const a = Math.min(0.85, fall * (k + (lum(d, si) / 255) * lightK) * (0.6 + th(x, y) * 0.4));
        d[i] += (d[si] - d[i]) * a; d[i + 1] += (d[si + 1] - d[i + 1]) * a; d[i + 2] += (d[si + 2] - d[i + 2]) * a;
      }
    }
  }

  // ════════════════════════════════════════════════════════════════════════════════════
  // İSTANBUL PANORAMASI: Haliç ağzından karşı kıyı. Siluette yapıların sırası kart genişliğine göre: dar kartta cami ve
  // Galata, genişledikçe köprü, Yeni Cami, Beyazıt kulesi. Gece camiler ve Galata ışıklandırılır, köprünün ışıkları
  // renk değiştirir, Beyazıt kulesinin tepesi havaya göre yanar (mavi açık, yeşil yağmur, sarı sis, kırmızı kar).
  // Denizde vapurlar iki yönde geçer, martılar uçar; rıhtımda balıkçılar oltalarını sallar, kedi oturur.
  // Tıklayınca vapur düdük çalar: yeni vapur çıkar, martılar havalanır.
  // ════════════════════════════════════════════════════════════════════════════════════
  const FACADES = ['#d8b890', '#c89878', '#e0d0b0', '#b8a088', '#d8a888', '#c8c0a8', '#a8b0a0', '#e8c8a0'].map(hex);
  const ORDER = ['yeni', 'cami', 'beyazit', 'galata', 'kopru']; // soldan sağa
  const PICK = ['cami', 'galata', 'kopru', 'yeni', 'beyazit']; // kart genişledikçe bu sırayla eklenir
  const BEYAZIT = { clear: '#5aa8ff', part: '#5aa8ff', cloud: '#5aa8ff', rain: '#4ad86a', storm: '#4ad86a', fog: '#ffd84a', snow: '#ff4a4a' };

  function panorama(kit) {
    let W = 0, H = 0, B = null, bg = null, raw = null, T = null, key = '', G = null;
    const r = rng(1923);
    let ferries = [], gulls = [], gullAway = 0, fx = [], clock = null, dateUntil = 0, nextFerry = 0, nextGull = 0, hornAt = 0;
    let lit = null, wins = [], lamps = [], deck = [], tops = [];

    function geo() {
      const k = clamp(H / 60, 0.85, 1.8);
      const hz = Math.round(H * 0.64), quay = H - Math.max(4, Math.round(4 * k));
      const n = clamp(Math.round(W / 62), 2, 5);
      const picks = PICK.slice(0, n).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
      const marks = picks.map((id, i) => ({ id, x: Math.round(((i + 0.5) * W) / n + (hash(i * 17 + n) - 0.5) * 8) }));
      const fishers = [];
      for (let i = 0; i < Math.max(1, Math.floor(W / 95)); i++) fishers.push({ x: Math.round(W * (0.45 + i * (0.5 / Math.max(1, Math.floor(W / 95))))), p: newPerson(rng(40 + i)), ph: i * 2.1 });
      // Güneş/ay ilk iki yapının arasında (minarelerin arkasına düşmesin).
      const sunX = Math.round((marks[0].x + marks[1].x) / 2);
      return { k, hz, quay, marks, fishers, sunX, catX: Math.round(W * 0.2), kiz: Math.round(W * (n >= 3 ? 0.62 : 0.86)) };
    }

    // Işıklandırılan pikseller (gece raw'dan sıcak ışıkla geri gelir).
    const put = (x, y, c, on) => { x = Math.round(x); y = Math.round(y); bg.set(x, y, c); if (on && x >= 0 && y >= 0 && x < W && y < H) lit[y * W + x] = 1; };

    function houses(ctx) {
      const { k, hz } = G, rr = rng(77);
      // Arka sıra: tepe silueti ve üstünde küçük evler (uzak, puslu).
      const hill = (x) => Math.round(hz - (7 + noise(x * 0.035, 3) * 9) * k);
      const hc = mix(hex('#5a6a7a'), ctx.sky[1], 0.5);
      for (let x = 0; x < W; x++) for (let y = hill(x); y <= hz; y++) bg.set(x, y, hc);
      for (let x = 1; x < W - 1; x += 2) for (let y = hill(x) + 1; y < hz - 2; y += 2) {
        if (hash(x * 31 + y * 7) > 0.32) continue;
        bg.set(x, y, mix(FACADES[(x + y) % FACADES.length], hc, 0.55));
        if (hash(x + y * 13) < 0.45) wins.push({ x, y, c: hash(x * 3 + y) < 0.2 ? hex('#f0f0ff') : hex('#ffcc78'), ph: hash(x * 7 + y) * 100, far: 1 });
      }
      // Ön sıra: kıyıdaki evler, kiremit çatı, pencere sıraları.
      let x = -3;
      while (x < W) {
        const w = Math.round((5 + rr() * 6) * k), h = Math.round((5 + rr() * 8) * k), c = mix(FACADES[Math.floor(rr() * FACADES.length)], ctx.sky[1], 0.18);
        const top = hz - h;
        for (let j = top; j <= hz; j++) for (let i = 0; i < w; i++) bg.set(x + i, j, i === w - 1 ? shade(c, 0.22) : i === 0 ? tint(c, 0.12) : c);
        const roof = hex('#a8503a'), roof2 = hex('#8a3e2c');
        for (let i = -1; i <= w; i++) { bg.set(x + i, top - 1, (i + x) % 3 ? roof : roof2); if (i >= 1 && i < w - 1) bg.set(x + i, top - 2, roof2); }
        for (let j = top + 2; j < hz - 1; j += 3) for (let i = 1; i < w - 1; i += 2) {
          bg.set(x + i, j, shade(c, 0.45));
          if (hash(x * 17 + i * 5 + j * 3) < 0.55) wins.push({ x: x + i, y: j, c: hash(i + j * 7 + x) < 0.15 ? hex('#e8f0ff') : hex('#ffc870'), ph: hash(x + i * 11 + j) * 100 });
        }
        x += w + (rr() < 0.25 ? 1 : 0);
      }
    }

    function mosque(cx, s, ctx, kind) {
      const { k, hz } = G, u = k * s;
      const stone = mix(hex('#ddd4c2'), ctx.sky[1], 0.12), lead = mix(hex('#8e96a8'), ctx.sky[1], 0.1), gold = hex('#d8b04a');
      const w = Math.round(32 * u), baseH = Math.round(6 * u), x0 = cx - (w >> 1), by = hz - baseH;
      for (let y = by; y <= hz; y++) for (let x = x0; x < x0 + w; x++) put(x, y, x === x0 + w - 1 ? shade(stone, 0.2) : y === by ? tint(stone, 0.2) : stone, 1);
      for (let x = x0 + 2; x < x0 + w - 2; x += 3) { put(x, by + 2, shade(stone, 0.4), 1); put(x, by + 3, shade(stone, 0.4), 1); }
      const dome = (dcx, dcy, R) => {
        for (let y = -R; y <= 0; y++) for (let x = -R; x <= R; x++) {
          if (x * x + y * y > R * R + R * 0.6) continue;
          const c = x < -R * 0.3 && y < -R * 0.4 ? tint(lead, 0.22) : x > R * 0.4 ? shade(lead, 0.22) : lead;
          put(dcx + x, dcy + y, c, 1);
        }
        put(dcx, dcy - R - 1, gold, 1); put(dcx, dcy - R - 2, gold, 1);
      };
      // yarım kubbeler, kasnak, ana kubbe
      const R = Math.round(8 * u), rh = Math.round(4 * u);
      dome(cx - Math.round(w * 0.3), by, rh); dome(cx + Math.round(w * 0.3), by, rh);
      const dy = by - Math.round(2 * u);
      for (let y = dy; y < by; y++) for (let x = cx - R - 1; x <= cx + R + 1; x++) put(x, y, (x - cx) % 3 === 0 && y === dy + 1 ? shade(stone, 0.4) : stone, 1);
      dome(cx, dy, R);
      // minareler: ince gövde, şerefeler, kurşun külah
      const mins = kind === 'cami' ? [-(w >> 1) + 1, -(w >> 1) + Math.round(5 * u), (w >> 1) - Math.round(5 * u) - 1, (w >> 1) - 2] : [-(w >> 1) + 1, (w >> 1) - 2];
      mins.forEach((ox, i) => {
        const mx = cx + ox, inner = kind === 'cami' && (i === 1 || i === 2), hm = Math.round((inner ? 24 : 30) * u), top = hz - hm;
        for (let y = top; y <= hz; y++) { put(mx, y, tint(stone, 0.1), 1); put(mx + 1, y, shade(stone, 0.18), 1); }
        const levels = inner ? 2 : 3;
        for (let L = 1; L <= levels; L++) { const yy = top + Math.round((hm * 0.55 * L) / (levels + 1)) + 2; for (let x = mx - 1; x <= mx + 2; x++) put(x, yy, shade(stone, 0.12), 1); }
        const ch = Math.round(5 * u);
        for (let j = 0; j < ch; j++) { put(mx, top - 1 - j, j > ch * 0.5 ? lead : tint(lead, 0.15), 1); if (j < ch * 0.5) put(mx + 1, top - 1 - j, shade(lead, 0.15), 1); }
        put(mx, top - ch - 1, gold, 1);
        tops.push([mx, top + Math.round(hm * 0.2)]);
      });
    }

    function galata(cx, ctx) {
      const { k, hz } = G;
      const stone = mix(hex('#d4bf98'), ctx.sky[1], 0.1), slate = mix(hex('#3e4a62'), ctx.sky[1], 0.12);
      const rw = Math.max(3, Math.round(3.5 * k)), hB = Math.round(22 * k), top = hz - hB, hill = Math.round(5 * k);
      // tepenin üstünde: altı ön sıra evlere gömülü
      for (let y = top; y <= hz - hill + 4; y++) for (let i = -rw; i <= rw; i++) {
        const c = i <= -rw + 1 ? tint(stone, 0.14) : i >= rw - 1 ? shade(stone, 0.26) : i >= rw - 2 ? shade(stone, 0.12) : stone;
        put(cx + i, y - hill + 4, c, 1);
      }
      const t0 = top - hill + 4;
      for (let y = t0 + 8; y < hz - hill; y += 5) for (const i of [-2, 0, 2]) { if (Math.abs(i) >= rw) continue; put(cx + i, y, shade(stone, 0.5), 1); put(cx + i, y + 1, shade(stone, 0.5), 1); wins.push({ x: cx + i, y, c: hex('#ffc870'), ph: 3 + i, always: 0.5 }); }
      // seyir balkonu ve üst kat (gece hep yanar)
      for (let i = -rw - 1; i <= rw + 1; i++) { put(cx + i, t0 + 4, hex('#5a4a3a'), 1); if (i % 2 === 0) put(cx + i, t0 + 3, hex('#5a4a3a'), 1); }
      for (let y = t0; y < t0 + 3; y++) for (let i = -rw; i <= rw; i++) { put(cx + i, y, i % 2 ? shade(stone, 0.55) : stone, 1); if (i % 2) wins.push({ x: cx + i, y, c: hex('#ffd890'), ph: i, always: 1 }); }
      // külah
      const hc = Math.round(10 * k);
      for (let j = 0; j < hc; j++) {
        const half = Math.round(rw * (1 - j / hc));
        for (let i = -half; i <= half; i++) put(cx + i, t0 - 1 - j, i > 0 ? shade(slate, 0.25) : i < 0 && j < hc * 0.6 ? tint(slate, 0.15) : slate, 1);
      }
      put(cx, t0 - hc - 1, hex('#c8a040'), 1); put(cx, t0 - hc - 2, hex('#c8a040'), 1);
      G.galataTop = [cx, t0 - hc - 2];
    }

    function beyazit(cx, ctx) {
      const { k, hz } = G, stone = mix(hex('#e0d8c8'), ctx.sky[1], 0.1);
      const h = Math.round(28 * k), top = hz - h;
      for (let y = top; y <= hz; y++) for (let i = -1; i <= 1; i++) put(cx + i, y, i === 1 ? shade(stone, 0.22) : i === -1 ? tint(stone, 0.1) : stone, 1);
      for (let y = top - 4; y < top; y++) for (let i = -2; i <= 2; i++) put(cx + i, y, Math.abs(i) === 2 ? shade(stone, 0.12) : shade(stone, 0.45), 1);
      for (let i = -3; i <= 3; i++) put(cx + i, top, shade(stone, 0.1), 1);
      for (let j = 1; j <= 3; j++) for (let i = -(3 - j); i <= 3 - j; i++) put(cx + i, top - 4 - j, hex('#6a7084'), 1);
      G.beyazit = [cx, top - 2];
    }

    function bridge(cx, ctx) {
      const { k, hz } = G, steel = mix(hex('#6a7288'), ctx.sky[1], 0.45);
      const bw = Math.min(110, Math.round(W * 0.34)), x0 = cx - (bw >> 1), x1 = cx + (bw >> 1), dy = hz - Math.round(4 * k), tH = Math.round(16 * k);
      const t1 = x0 + Math.round(bw * 0.22), t2 = x1 - Math.round(bw * 0.22);
      for (let x = x0; x <= x1; x++) { bg.set(x, dy, steel); if (x % 5 === 0) deck.push([x, dy]); }
      for (const tx of [t1, t2]) for (let y = dy - tH; y <= hz; y++) { bg.set(tx, y, steel); bg.set(tx + 1, y, shade(steel, 0.2)); }
      for (let x = x0; x <= x1; x++) {
        let y;
        if (x < t1) y = dy - Math.round(((x - x0) / (t1 - x0)) * (tH - 1));
        else if (x > t2) y = dy - Math.round(((x1 - x) / (x1 - t2)) * (tH - 1));
        else { const f = (x - t1) / (t2 - t1); y = dy - tH + 1 + Math.round(Math.sin(f * Math.PI) * (tH - 3)); }
        bg.set(x, y, shade(steel, 0.1));
        if (x > t1 && x < t2 && x % 3 === 0) for (let yy = y + 1; yy < dy; yy++) if (hash(x * 7 + yy) < 0.5) bg.blend(x, yy, steel, 0.5);
      }
      G.towers = [[t1, dy - tH], [t2, dy - tH]];
    }

    function kiz(cx, ctx) {
      const { k, hz, quay } = G, base = hz + Math.round((quay - hz) * 0.32), stone = hex('#e4dccc');
      const rock = hex('#5a5048');
      for (let i = -6; i <= 6; i++) for (let j = 0; j <= 1 + (Math.abs(i) < 4 ? 1 : 0); j++) bg.set(cx + i, base - j + 1, j === 0 ? shade(rock, 0.2) : rock);
      for (let y = base - Math.round(4 * k); y < base; y++) for (let i = -5; i <= 5; i++) put(cx + i, y, i === 5 ? shade(stone, 0.2) : y === base - Math.round(4 * k) ? hex('#7a3a2a') : stone, 1);
      const th2 = Math.round(10 * k);
      for (let y = base - th2; y < base; y++) for (let i = -1; i <= 1; i++) put(cx + i, y, i === 1 ? shade(stone, 0.2) : stone, 1);
      for (let j = 0; j < 3; j++) for (let i = -(2 - j); i <= 2 - j; i++) put(cx + i, base - th2 - 1 - j, hex('#4a5a6a'), 1);
      put(cx, base - th2 - 4, hex('#c8a040'), 1);
      G.kizTop = [cx, base - th2 + 1];
    }

    function quayStrip() {
      const { quay, k } = G;
      const top = hex('#c8c0b0'), st = hex('#8e887c'), mort = hex('#5e5a52');
      for (let y = quay; y < H; y++) for (let x = 0; x < W; x++) {
        const row = y - quay, off = (row >> 1) % 2 ? 4 : 0;
        bg.set(x, y, row === 0 ? top : row === 1 ? tint(st, 0.1) : (x + off) % 8 === 0 ? mort : shade(st, (row - 1) * 0.06 + hash(((x + off) >> 3) * 13 + row) * 0.08));
      }
      // babalar ve fenerler
      for (let x = 14; x < W - 4; x += 38) { bg.set(x, quay - 1, hex('#2a2a30')); bg.set(x + 1, quay - 1, hex('#3a3a42')); bg.set(x, quay - 2, hex('#3a3a42')); bg.set(x + 1, quay - 2, hex('#4a4a54')); }
      const lh = Math.round(11 * k);
      for (let x = 32; x < W - 10; x += 62) {
        for (let y = quay - lh; y < quay; y++) bg.set(x, y, hex('#2a2c34'));
        bg.set(x - 1, quay - 1, hex('#2a2c34')); bg.set(x + 1, quay - 1, hex('#2a2c34'));
        for (let i = -1; i <= 1; i++) { bg.set(x + i, quay - lh - 1, hex('#2a2c34')); bg.set(x + i, quay - lh, hex('#f0e0b0')); }
        lamps.push([x, quay - lh]);
      }
    }

    function build(ctx) {
      bg = Buf(W, H); lit = new Uint8Array(W * H); wins = []; lamps = []; deck = []; tops = []; G.towers = null; G.beyazit = null; G.kizTop = null; G.galataTop = null;
      const { hz, quay } = G;
      dgrad(bg, 0, W - 1, 0, hz, skyCols(ctx.sky), true, true);
      houses(ctx);
      for (const m of G.marks) {
        if (m.id === 'cami') mosque(m.x, 1, ctx, 'cami');
        else if (m.id === 'yeni') mosque(m.x, 0.78, ctx, 'yeni');
        else if (m.id === 'galata') galata(m.x, ctx);
        else if (m.id === 'beyazit') beyazit(m.x, ctx);
        else if (m.id === 'kopru') bridge(m.x, ctx);
      }
      // Boğaz
      const sea = [mix(ctx.sky[1], hex('#3a6a8a'), 0.45), mix(ctx.sky[1], hex('#28587a'), 0.65), hex('#1e4a6a'), hex('#183e5c')];
      dgrad(bg, 0, W - 1, hz + 1, quay - 1, sea, false, true);
      if (G.kiz) kiz(G.kiz, ctx);
      quayStrip();
      raw = Buf(W, H); raw.copy(bg);
    }

    function ferrySprite(T2, f, dark) {
      const rows = ['......kk..............', '......yy..............', '...wwwwwwwwwwwwwwww...', '..wnwwnwwnwwnwwnwwnw..', 'bbbbbbbbbbbbbbbbbbbbbb', '.bbbbbbbbbbbbbbbbbbbb.', '..rrrrrrrrrrrrrrrrrr..'];
      const p = pal({ k: '#1a1a1a', y: '#e8d8a0', w: '#eeeeea', n: '#4a6a8a', b: '#24283a', r: '#8a2a2a' });
      spr(T2, rows, Math.round(f.x), f.y - 6, p, f.dir < 0);
      f.lights = rows[3].split('').map((ch, i) => (ch === 'n' ? Math.round(f.x) + (f.dir < 0 ? 21 - i : i) : -1)).filter((x) => x >= 0);
      void dark;
    }

    function draw(ctx) {
      const { now, frame } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); T = Layer(W, H); G = geo(); key = ''; ferries = []; }
      const dark = darkOf(ctx.c), warm = warmOf(ctx.c), t = now / 1000;
      const kk = [W, H, Math.floor(ctx.c * 4), ctx.kind].join('|');
      if (kk !== key) { key = kk; build(ctx); grade(bg, dark * 0.92, warm); }
      B.copy(bg);
      const { k, hz, quay } = G;
      if (ctx.night) moon(B, G.sunX, Math.round(H * 0.14), Math.max(3, Math.round(4 * k)), ctx.moon, ctx.sky[0]);
      else if (ctx.kind === 'clear' || ctx.kind === 'part') sun(B, G.sunX, Math.round(H * 0.16), Math.round(3.5 * k), hex('#fff4c8'), hex('#ffd98a'));
      stars(B, 0, 0, W, hz, dark, now, 23);
      clouds(B, 0, Math.round(H * 0.04), W, Math.round(H * 0.34), ctx, now, Math.max(4, Math.round(W / 40)), 51, 0.6);
      // Gece: camiler, kuleler ışıklandırılır; pencereler yanar.
      if (dark > 0.15) {
        const kl = Math.min(1, dark * 1.3);
        for (let i = 0; i < W * H; i++) {
          if (!lit[i]) continue;
          const j = i * 4;
          B.d[j] += (Math.min(255, raw.d[j] * 0.95 + 30) - B.d[j]) * kl * 0.8;
          B.d[j + 1] += (Math.min(255, raw.d[j + 1] * 0.82 + 14) - B.d[j + 1]) * kl * 0.8;
          B.d[j + 2] += (raw.d[j + 2] * 0.5 - B.d[j + 2]) * kl * 0.8;
        }
        for (const w of wins) {
          const on = w.always ?? (Math.sin(t * 0.02 + w.ph) > -0.2 ? 1 : 0);
          if (!on) continue;
          B.set(w.x, w.y, mix(B.get(w.x, w.y), w.c, kl * (w.far ? 0.7 : 0.95) * on));
        }
        for (const [x, y] of tops) B.set(x, y, mix(B.get(x, y), hex('#fff0c0'), kl));
        // köprü: sırayla renk değiştiren ışıklar, kulelerde kırmızı uyarı
        deck.forEach(([x, y], i) => {
          const hue = (t * 0.15 + i * 0.05) % 1, c = hue < 0.33 ? mix(hex('#ff5a8a'), hex('#5a8aff'), hue * 3) : hue < 0.66 ? mix(hex('#5a8aff'), hex('#5affc8'), (hue - 0.33) * 3) : mix(hex('#5affc8'), hex('#ff5a8a'), (hue - 0.66) * 3);
          glow(B, x, y, c, kl * 0.85, 1);
        });
        if (G.towers) for (const [x, y] of G.towers) glow(B, x, y, hex('#ff3a3a'), Math.floor(now / 700) % 2 ? kl : kl * 0.25, 1);
        for (const [x, y] of lamps) { glow(B, x, y, hex('#ffd890'), kl, 2); pointLight(B, x, y + 3, 14, hex('#ffc070'), 0.6 * kl, 1, 0, quay - 3, W, H); }
        if (G.kizTop) glow(B, G.kizTop[0], G.kizTop[1], hex('#ffe8a0'), (Math.sin(t * 2) + 1) / 2 * kl, 2);
      }
      if (G.beyazit) glow(B, G.beyazit[0], G.beyazit[1], hex(BEYAZIT[ctx.kind] || '#5aa8ff'), Math.max(0.35, Math.min(1, dark * 1.3)), 1);
      // Deniz: siluetin ve ışıkların yansıması, parıltılar.
      reflect(B, hz + 1, quay, 0.16 + dark * 0.1, dark * 0.9, now);
      for (let x = 0; x < W; x++) { const v = Math.sin(x * 0.37 + t * 1.2) + Math.sin(x * 0.13 - t * 0.6); if (v > 1.5) B.blend(x, hz + 2 + ((x * 7) % Math.max(1, quay - hz - 3)), dark > 0.5 ? hex('#ffd890') : WHITE, 0.32); }
      if (ctx.night) { const mx = G.sunX; for (let y = hz + 1; y < quay; y++) { const w = 1 + ((y - hz) >> 2); for (let i = -w; i <= w; i++) if (hash(i * 7 + y * 13 + Math.floor(t * 3)) < 0.4) B.blend(mx + i + Math.round(Math.sin(t * 2 + y)), y, hex('#f4ecc8'), 0.5 * (1 - Math.abs(i) / (w + 1))); } }

      // Hareketliler katmanda (gece rengi uygulanır): vapurlar, martılar, balıkçılar, kedi.
      T.clear();
      const lanes = [hz + Math.round((quay - hz) * 0.42), hz + Math.round((quay - hz) * 0.8)];
      if (now > nextFerry && ferries.length < 1 + (W > 220 ? 1 : 0) + (W > 400 ? 1 : 0)) {
        const dir = r() < 0.5 ? 1 : -1, lane = Math.floor(r() * 2);
        ferries.push({ x: dir > 0 ? -24 : W + 2, y: lanes[lane], lane, dir, sp: lane ? 0.16 : 0.1 });
        nextFerry = now + 9000 + r() * 16000;
      }
      ferries.sort((a, b) => a.lane - b.lane);
      for (const f of ferries) {
        f.x += f.sp * f.dir;
        // dümen suyu
        for (let i = 1; i < 14; i++) { const wx = Math.round(f.x + (f.dir > 0 ? -i : 21 + i)); if (hash(i * 3 + (frame >> 1)) < 0.6 - i * 0.04) B.blend(wx, f.y + 1 + (i % 3 === 0 ? 1 : 0), WHITE, 0.45 - i * 0.03); }
        f.y = lanes[f.lane] + (Math.floor(t * 1.5 + f.x) % 2 ? 0 : 0);
        ferrySprite(T, f, dark);
      }
      ferries = ferries.filter((f) => f.x > -26 && f.x < W + 4);
      // martılar
      if (now > nextGull && gulls.length < Math.max(3, Math.round(W / 50)) && dark < 0.75) { gulls.push({ x: r() < 0.5 ? -3 : W + 2, y: H * (0.12 + r() * 0.3), vx: (r() < 0.5 ? 1 : -1) * (0.25 + r() * 0.2), ph: r() * 6 }); nextGull = now + 2500 + r() * 6000; }
      for (const g of gulls) {
        if (g.x < -3 && g.vx < 0) g.vx = -g.vx;
        g.x += g.vx; g.y += Math.sin(t * 1.4 + g.ph) * 0.12 + (g.vy || 0);
        if (g.vy) g.vy *= 0.94;
        const up = Math.floor(t * 4 + g.ph) % 2, x = Math.round(g.x), y = Math.round(g.y);
        const c = hex('#f4f4f0'), c2 = hex('#9aa0a8');
        if (up) { T.set(x - 1, y - 1, c2); T.set(x, y, c); T.set(x + 1, y, c); T.set(x + 2, y - 1, c2); }
        else { T.set(x - 1, y + 1, c2); T.set(x, y, c); T.set(x + 1, y, c); T.set(x + 2, y + 1, c2); }
      }
      gulls = gulls.filter((g) => g.x > -6 && g.x < W + 6 && g.y > -4);
      // balıkçılar: rıhtımda ayakta, olta denize
      for (const f of G.fishers) {
        person(T, f.x, quay, f.p, 0, 1, { still: true });
        const hx = f.x + 4, hy = quay - 7, sway = Math.sin(t * 0.8 + f.ph);
        const tx = hx + 7, ty = hy - 7 + Math.round(sway);
        line(T, hx, hy, tx, ty, hex('#3a2a1a'));
        const fy = quay - 3 + (Math.floor(t * 1.2 + f.ph) % 2);
        for (let y = ty + 1; y < fy; y++) if ((y + frame) % 9) T.set(tx + Math.round(((y - ty) / (fy - ty)) * 2), y, hex('#d0d4d8'));
        T.set(tx + 2, fy, hex('#e83a2a'));
      }
      // Rıhtımda baba (bağlama direği) ve üstünde martı.
      const cx = G.catX, cy = quay - 12;
      spr(T, ['.bbbbb.', 'bBBBBBb', '.bBBBb.', '..bBb..', '..bBb..'], cx, quay - 5, pal({ b: '#2a2a30', B: '#4a4a54' }));
      if (now > gullAway) {
        const look = Math.floor(now / 3000) % 3 === 1;
        spr(T, ['..ww...', look ? '.kwwy..' : 'ywkw...', '.wwwwgg', '..wwwgg', '...y.y.'].map((s) => s.padEnd(7, '.')), cx, quay - 10, pal({ w: '#f4f4f0', k: '#1a1a1a', y: '#e8a030', g: '#9aa0a8' }));
      }
      T.over(B, dark * 0.85, warm);
      // vapur pencereleri gece yanar
      if (dark > 0.3) for (const f of ferries) for (const x of f.lights || []) B.set(x, f.y - 3, mix(B.get(x, f.y - 3), hex('#ffd070'), Math.min(1, dark * 1.3)));
      if (now - hornAt < 1600) { const f = ferries[ferries.length - 1]; if (f) fx.push({ g: 'note', x: Math.round(f.x) + (f.dir > 0 ? 6 : 14), y: f.y - 10, life: 16, c: WHITE, vx: 0.05 }); hornAt = now - 1600; }
      ownPrecip(B, ctx, now);
      clock = ledClock(B, kit, W - 23, 2, now, now < dateUntil);
      if (ctx.beat && now > gullAway && Math.random() < 0.2) fx.push({ g: 'note', x: cx + 2, y: cy - 2, life: 20, c: ctx.acc || HEART, vx: -0.1 });
      fx = floaters(B, fx, kit, frame);
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(clock, nx, ny)) { dateUntil = ctx.now + 4000; return; }
      hornAt = ctx.now;
      nextFerry = Math.min(nextFerry, ctx.now);
      for (let i = 0; i < 4; i++) gulls.push({ x: G.catX + 4 + i * 3, y: G.quay - 6, vx: (i % 2 ? 1 : -1) * (0.3 + i * 0.05), ph: i, vy: -0.6 });
      gullAway = ctx.now + 9000;
    }
    return { draw, click, title: 'İstanbul panoraması: tıkla, vapur düdüğü · saate tıkla: tarih' };
  }

  // ════════════════════════════════════════════════════════════════════════════════════
  // KERVAN YOLU: kum tepeleri, uzakta mor dağlar. Solda Selçuklu kervansarayı (taç kapı, burçlar, gece meşaleler),
  // sağda hurmalı vaha. Gündüz develerin kervanı yolcunun peşinde soldan sağa geçer; gece kervansarayın önünde
  // develer çöker, ateş yanar, gök yıldızla dolar. Tıklayınca deve çanı çalar, kervan hızlanır.
  // ════════════════════════════════════════════════════════════════════════════════════
  const CAMEL = [
    '................hh..',
    '...............hhhh.',
    '...............hhhhh',
    '...............hh...',
    '..............hh....',
    '.......pp.....hh....',
    '......pppp...hh.....',
    '....pprrrrpp.hh.....',
    '...bbbbbbbbbbbb.....',
    '..bbbbbbbbbbbbb.....',
    '.tbbbbbbbbbbbbb.....',
    '.t.dddddddddddd.....',
  ];
  const LEGS = [
    ['...bb......bb.......', '...bb......bb.......', '..b..b....b..b......', '..b..b....b..b......', '..b..b....b..b......', '..k..k....k..k......'],
    ['...bb......bb.......', '...bb......bb.......', '...bb......bb.......', '...bb......bb.......', '...bb......bb.......', '...kk......kk.......'],
  ];
  const CAMEL_REST = [
    '................hh..',
    '...............hhhh.',
    '...............hhhhh',
    '...............hh...',
    '.......pp.....hh....',
    '......pppp...hh.....',
    '....pprrrrpp.hh.....',
    '...bbbbbbbbbbbb.....',
    '..bbbbbbbbbbbbbb....',
    '.tbbbbbbbbbbbbbbb...',
    'bbddddddddddddddd...',
  ];
  const RUGS = [['#b8402e', '#e0b040'], ['#3a5a9a', '#e8d070'], ['#3a7a4a', '#e0a040'], ['#7a3a6a', '#f0c060'], ['#c87a2a', '#3a2a5a']].map((p) => p.map(hex));
  // Sprite'ın çevresine 1 piksel koyu çizgi (kumla karışmasın).
  const INK = hex('#5a3820');
  function outline(T2, rows, x, y) {
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1]]) rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') T2.set(x + i + dx, y + j + dy, INK); }));
  }
  function camel(T2, x, y, rug, legs, o = {}) {
    const p = { h: hex('#c8945a'), b: hex('#c8945a'), d: hex('#a87444'), t: hex('#8a5a34'), p: rug[0], r: rug[1], k: hex('#4a3020') };
    if (o.rest) { outline(T2, CAMEL_REST, x, y - CAMEL_REST.length + 1); spr(T2, CAMEL_REST, x, y - CAMEL_REST.length + 1, p); T2.set(x + 18, y - 9, hex('#2a1a10')); return; }
    const all = [...CAMEL, ...LEGS[legs]];
    outline(T2, all, x, y - all.length + 1);
    spr(T2, all, x, y - all.length + 1, p);
    const top = y - all.length + 1;
    for (let i = 4; i < 15; i++) T2.set(x + i, top + 8, hex('#dcaa70')); // sırt ışığı
    T2.set(x + 18, top + 1, hex('#2a1a10')); // göz
    if (o.bell) { const s = o.bell; T2.set(x + 15 + s, top + 6, hex('#e8c040')); T2.set(x + 15 + s, top + 7, hex('#b8901a')); }
    if (o.rider) {
      const rx = x + 8, ry = top + 1;
      for (let j = 0; j < 4; j++) { T2.set(rx, ry + j + 1, o.rider.top); T2.set(rx + 1, ry + j + 1, shade(o.rider.top, 0.2)); }
      T2.set(rx, ry, o.rider.skin); T2.set(rx + 1, ry, o.rider.skin); T2.set(rx, ry - 1, hex('#f0ece0')); T2.set(rx + 1, ry - 1, hex('#f0ece0')); T2.set(rx - 1, ry - 1, hex('#d8d4c8'));
    }
  }

  function kervan(kit) {
    let W = 0, H = 0, B = null, bg = null, T = null, key = '', G = null;
    const r = rng(1229);
    let fx = [], clock = null, dateUntil = 0, cx0 = -60, wait = 0, rushUntil = 0, ringAt = 0, sand = [];
    const torchFx = [live('torch', 11), live('torch', 12)], fire = live('campfire', 13);
    const lead = newPerson(rng(5)), rider = newPerson(rng(9));
    lead.hat = true; lead.top = hex('#e8e0d0'); rider.top = hex('#3a5a9a');

    function geo() {
      const k = clamp(H / 60, 0.85, 1.8);
      const path = H - Math.max(4, Math.round(5 * k)), hz = Math.round(H * 0.5);
      const kw = Math.round(Math.min(56, Math.max(38, W * 0.2)) * Math.min(1.3, k)), kx = Math.round(W * 0.04);
      const n = clamp(Math.round(W / 70), 2, 6);
      return { k, path, hz, kx, kw, gate: kx + (kw >> 1), oasis: W >= 150 ? Math.round(W * 0.86) : 0, n, camp: kx + kw + 6 };
    }
    const dune = (x, base, amp, f, s) => Math.round(base - noise(x * f, s) * amp - noise(x * f * 2.7, s + 5) * amp * 0.3);

    function build(ctx) {
      bg = Buf(W, H);
      const { k, path, hz, kx, kw } = G, night = darkOf(ctx.c);
      const sky = skyCols(ctx.sky);
      dgrad(bg, 0, W - 1, 0, path, sky, true, true);
      // uzak dağlar
      const mtn = mix(hex('#8a6a7a'), ctx.sky[1], 0.45), mtn2 = mix(hex('#7a5464'), ctx.sky[1], 0.3);
      for (let x = 0; x < W; x++) {
        const t1 = Math.round(hz - (4 + noise(x * 0.025, 2) * 11) * k), t2 = Math.round(hz + 2 - (2 + noise(x * 0.05, 8) * 6) * k);
        for (let y = t1; y < H; y++) bg.set(x, y, y === t1 ? tint(mtn, 0.12) : mtn);
        for (let y = t2; y < H; y++) bg.set(x, y, mtn2);
      }
      // Kum tepeleri: güneşe bakan yamaç açık, öbürü gölgeli (eğim birkaç piksel üzerinden: düzlükte şerit olmasın),
      // tepe çizgisi parlak; yakındakinde rüzgâr çizgileri.
      const sunLeft = ctx.c < 12.5;
      const layers = [
        { base: hz + Math.round(8 * k), amp: 8 * k, f: 0.034, s: 3, c: mix(hex('#d89a58'), ctx.sky[1], 0.18) },
        { base: hz + Math.round(15 * k), amp: 9 * k, f: 0.026, s: 9, c: mix(hex('#e2a764'), ctx.sky[1], 0.07) },
        { base: path - Math.round(1 * k), amp: 6 * k, f: 0.019, s: 15, c: hex('#ecb674') },
      ];
      layers.forEach((L, li) => {
        const top = (x) => dune(x, L.base, L.amp, L.f, L.s);
        for (let x = 0; x < W; x++) {
          const t0 = top(x), sl = top(x + 3) - top(x - 3);
          const lit = sl >= 2 ? !sunLeft : sl <= -2 ? sunLeft : null;
          const face = lit === null ? L.c : lit ? tint(L.c, 0.12) : shade(L.c, 0.17);
          const band = Math.round((3 + Math.abs(sl)) * k);
          for (let y = t0; y < H; y++) {
            let c = y === t0 ? tint(L.c, 0.28) : y - t0 <= band ? face : L.c;
            if (li === 2 && y > t0 + 1 && (y + Math.round(Math.sin(x * 0.18) * 1.5)) % 4 === 0 && th(x, y) < 0.55) c = shade(c, 0.07);
            bg.set(x, y, c);
          }
        }
      });
      // yol
      for (let x = 0; x < W; x++) for (let y = path - 1; y < H; y++) {
        const edge = y === path - 1 || y === H - 1;
        bg.set(x, y, edge ? hex('#d8a868') : hash(x * 7 + y * 13) < 0.06 ? hex('#c89858') : hex('#f0cc94'));
      }
      for (let x = 3; x < W; x += 11) if (hash(x) < 0.7) { bg.set(x, path + 1, hex('#a88050')); bg.set(x + 1, path + 1, hex('#b88e5c')); }
      // kervansaray: bal rengi kesme taş, koyu dış çizgi, sağ yüz gölgede
      const stone = hex('#c48c5c'), stone2 = hex('#a8744a'), hi = hex('#dcaa78'), ink = hex('#4a2c1c'), wh = Math.round(19 * k), top = path - wh;
      // arkadaki küçük kubbe
      const dR = Math.round(4 * k), dcx = kx + Math.round(kw * 0.72);
      for (let y = -dR - 1; y <= 0; y++) for (let x = -dR - 1; x <= dR + 1; x++) { const d2 = x * x + y * y; if (d2 <= (dR + 1) * (dR + 1)) bg.set(dcx + x, top - 1 + y, d2 > dR * dR + dR * 0.6 ? ink : x < 0 ? hex('#c89868') : hex('#a07048')); }
      for (let y = top; y < path; y++) for (let x = kx; x < kx + kw; x++) {
        const row = y - top, off = (row >> 1) % 2 ? 3 : 0;
        bg.set(x, y, row % 2 === 0 && (x + off) % 6 === 0 ? stone2 : row === 0 ? hi : x > kx + kw - 3 ? stone2 : stone);
      }
      for (let x = kx - 1; x <= kx + kw; x++) { bg.set(x, top - 1, ink); if ((x - kx) % 3 === 0) { bg.set(x, top - 2, ink); bg.set(x, top - 3, ink); bg.set(x + 1, top - 3, ink); bg.set(x + 1, top - 2, hi); } }
      // köşe burçları (payandalar)
      for (const bx of [kx - 2, kx + kw - 4]) for (let y = top - 4; y < path; y++) for (let i = 0; i < 6; i++) bg.set(bx + i, y, i === 0 || i === 5 || y === top - 4 ? ink : i === 1 ? hi : i === 4 ? stone2 : stone);
      // taç kapı
      const gw = Math.round(14 * k) | 1, gx = G.gate - (gw >> 1), gt = top - Math.round(4 * k), aw = Math.round(7 * k) | 1, ah = Math.round(11 * k);
      for (let y = gt; y < path; y++) for (let x = gx; x < gx + gw; x++) {
        const border = x === gx + 1 || x === gx + gw - 2 || y === gt + 1;
        bg.set(x, y, x === gx || x === gx + gw - 1 || y === gt ? ink : border ? ((x + y) % 2 ? hex('#a06a40') : hex('#f0d4a4')) : hex('#e4c494'));
      }
      const acx = G.gate, ay1 = path, ay0 = path - ah;
      for (let y = ay0; y < ay1; y++) {
        const f = (y - ay0) / Math.max(1, ah * 0.4), half = y - ay0 < ah * 0.4 ? Math.round((aw >> 1) * Math.sin(Math.min(1, f) * Math.PI / 2)) : aw >> 1;
        for (let x = acx - half; x <= acx + half; x++) bg.set(x, y, hex('#3a2418'));
      }
      for (let x = acx - (aw >> 1) - 1; x <= acx + (aw >> 1) + 1; x++) if (x % 2 === 0) bg.set(x, ay0 - 2, hex('#a07848')); // mukarnas
      G.arch = { x0: acx - (aw >> 1), x1: acx + (aw >> 1), y0: ay0, y1: ay1 };
      G.torches = [[gx - 2, path - Math.round(9 * k)], [gx + gw + 1, path - Math.round(9 * k)]];
      for (const [x, y] of G.torches) { bg.set(x, y + 1, hex('#3a2a1a')); bg.set(x, y + 2, hex('#3a2a1a')); bg.set(x, y, hex('#5a3a1a')); }
      // vaha: gölet ve hurmalar
      if (G.oasis) {
        const ox = G.oasis, oy = path - 2, ow = Math.round(13 * k);
        for (let y = -2; y <= 1; y++) for (let x = -ow; x <= ow; x++) if ((x * x) / (ow * ow) + (y * y) / 5 <= 1) bg.set(ox + x, oy + y, y < 0 ? mix(ctx.sky[1], hex('#3a8aa0'), 0.5) : hex('#2a7088'));
        for (let x = -ow - 1; x <= ow + 1; x += 2) bg.set(ox + x, oy - 2, hex('#6a9a4a'));
        G.palms = [[ox - Math.round(ow * 0.7), oy - 2, 1], [ox + Math.round(ow * 0.5), oy - 2, -1]];
        if (W > 300) G.palms.push([ox - ow - 6, oy - 1, 1]);
      } else G.palms = [];
      bg.night = night;
    }

    function palms(T2, t) {
      const { k } = G;
      for (const [x0, y0, lean] of G.palms) {
        const h = Math.round(15 * k);
        let x = x0, tx = x0;
        for (let j = 0; j < h; j++) { x = x0 + Math.round(lean * Math.pow(j / h, 2) * 3); T2.set(x, y0 - j, j % 3 ? hex('#7a5430') : hex('#5a3a20')); T2.set(x + 1, y0 - j, hex('#5a3a20')); tx = x; }
        const ty = y0 - h, sw = Math.sin(t * 1.3 + x0) * 0.8;
        for (const [dx, len] of [[-1, 7], [1, 7], [-0.5, 5], [0.6, 5], [0, 3]]) {
          for (let i = 1; i <= len; i++) {
            const fx0 = Math.round(tx + dx * i + (dx === 0 ? 0 : sw * i * 0.15)), fy = Math.round(ty - (dx === 0 ? i : 1.5) + (i * i) / (len * 1.2));
            T2.set(fx0, fy, i % 2 ? hex('#3a7a3a') : hex('#5a9a4a'));
            if (i > 2) T2.set(fx0, fy + 1, hex('#2a5a2a'));
          }
        }
        T2.set(tx, ty + 1, hex('#8a4a2a')); T2.set(tx + 1, ty + 2, hex('#8a4a2a'));
      }
    }

    function draw(ctx) {
      const { now, frame } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); T = Layer(W, H); G = geo(); key = ''; cx0 = -G.n * 23 - 10; }
      const dark = darkOf(ctx.c), warm = warmOf(ctx.c), t = now / 1000;
      const kk = [W, H, Math.floor(ctx.c * 4), ctx.kind].join('|');
      if (kk !== key) { key = kk; build(ctx); grade(bg, dark * 0.9, warm * 1.2); }
      B.copy(bg);
      const { k, path, hz } = G;
      if (ctx.night) moon(B, Math.round(W * 0.72), Math.round(H * 0.16), Math.max(3, Math.round(4 * k)), ctx.moon, ctx.sky[0]);
      else if (ctx.kind === 'clear' || ctx.kind === 'part') sun(B, Math.round(W * (ctx.c < 12.5 ? 0.3 : 0.7)), Math.round(H * 0.15), Math.round(4 * k), hex('#fff4c8'), hex('#ffd98a'));
      // Çöl gecesi: yıldızlar iki kat, samanyolu şeridi.
      stars(B, 0, 0, W, hz, dark, now, 41);
      stars(B, 0, 0, W, hz, dark, now, 77);
      if (dark > 0.5) for (let x = 0; x < W; x++) { const y0 = Math.round(H * 0.05 + x * 0.12) % Math.max(1, hz); for (let j = -3; j <= 3; j++) { const y = y0 + j; if (y > 0 && y < hz && B.m[y * W + x] && hash(x * 13 + y * 7) < 0.25 * (1 - Math.abs(j) / 4)) B.sky(x, y, mix(B.get(x, y), hex('#d8d0ff'), (dark - 0.5) * 0.7)); } }
      clouds(B, 0, Math.round(H * 0.05), W, Math.round(H * 0.3), ctx, now, Math.max(3, Math.round(W / 60)), 61, 0.5);
      // Kapıdan sızan ışık (gece)
      if (dark > 0.3) { const a = G.arch; for (let y = a.y0; y < a.y1; y++) for (let x = a.x0; x <= a.x1; x++) if (B.get(x, y)[0] < 70) B.set(x, y, mix(hex('#3a2418'), hex('#ffb060'), 0.55 * dark * (0.85 + Math.sin(t * 5 + y) * 0.1))); }

      T.clear();
      palms(T, t);
      const camp = dark > 0.72;
      const n = G.n;
      if (camp) {
        // Konak: develer çökmüş, ateşin başında yolcu.
        for (let i = 0; i < Math.min(n, 3); i++) camel(T, G.camp + 14 + i * 22, path, RUGS[i % RUGS.length], 0, { rest: true });
        person(T, G.camp + 4, path, lead, 0, 1, { still: true });
      } else {
        const sp = (now < rushUntil ? 0.45 : 0.15);
        if (wait > now) { /* sahnenin dışında bekler */ } else {
          cx0 += sp;
          if (cx0 - n * 23 > W + 4) { wait = now + 15000 + r() * 20000; cx0 = -24; }
        }
        const step = Math.floor(cx0 / 2.2) & 1;
        // önde yolcu, arkasında ipli develer (soldan sağa)
        const lx = Math.round(cx0);
        person(T, lx, path, lead, Math.floor(cx0 / 1.6), 1);
        let prev = [lx + 1, path - 7];
        for (let i = 0; i < n; i++) {
          const x = lx - 22 - i * 23;
          camel(T, x, path, RUGS[i % RUGS.length], (step + i) & 1, { bell: Math.round(Math.sin(t * 6 + i)) > 0 ? 1 : 0, rider: i === 0 ? rider : null });
          const head = [x + 17, path - 15], sag = Math.round((prev[0] - head[0]) / 8);
          const mid = [(head[0] + prev[0]) >> 1, ((head[1] + prev[1]) >> 1) + sag];
          line(T, head[0], head[1] + 1, mid[0], mid[1], hex('#5a3a20')); line(T, mid[0], mid[1], prev[0], prev[1], hex('#5a3a20'));
          prev = [x + 1, path - 8];
        }
      }
      // Kapının yanında toprak küpler ve bir çuval.
      const catX = G.arch.x1 + 3;
      const jar = ['.kkk.', 'kKKKk', 'KKKkk', 'kKkkd', 'kkkdd', '.kdd.'], jp = pal({ k: '#b8643a', K: '#e09a5a', d: '#7a3e22' });
      spr(T, jar, catX, path - 6, jp); spr(T, jar.map((s) => s.slice(0, 4)), catX + 6, path - 6, jp);
      spr(T, ['.ss..', 'sSSs.', 'sSSss', 'ssss.'], catX + 3, path - 10 + 6, pal({ s: '#8a7a5a', S: '#b8a47a' }));
      T.over(B, dark * 0.75, warm);
      // meşaleler ve konak ateşi
      if (dark > 0.25) {
        G.torches.forEach(([x, y], i) => { if (!torchFx[i](B, x, y + 8, 1, 4, now)) { B.set(x, y - 1, hex('#ffb040')); B.set(x, y - 2, hex('#fff0a0')); } pointLight(B, x, y, 22, hex('#ff9a40'), 0.75 * dark, 0.9); });
        if (camp) {
          const fx0 = G.camp + 10;
          if (!fire(B, fx0, path + 1, 0.4 + dark * 0.6, 3, now)) for (let i = -1; i <= 1; i++) B.set(fx0 + i, path - 1 - ((frame + i) % 3), hex('#ffa030'));
          pointLight(B, fx0, path - 3, 34, hex('#ff9a40'), 0.9 * dark, 0.9);
        }
      }
      // savrulan kum
      if (frame % 2 === 0 && sand.length < W / 6) sand.push({ x: -2, y: hz + r() * (H - hz), v: 0.6 + r() * 0.8, life: 60 + r() * 80 });
      for (const s of sand) { s.x += s.v; s.y += Math.sin(t * 3 + s.x * 0.2) * 0.1; s.life--; B.blend(s.x, s.y, hex('#f8e0b0'), 0.35); }
      sand = sand.filter((s) => s.life > 0 && s.x < W + 2);
      if (now - ringAt < 900 && !camp && frame % 3 === 0) fx.push({ g: 'note', x: Math.round(cx0) - 6, y: path - 22, life: 18, c: hex('#ffe08a'), vx: 0.12 });
      ownPrecip(B, ctx, now);
      clock = ledClock(B, kit, W - 23, 2, now, now < dateUntil);
      fx = floaters(B, fx, kit, frame);
      return B;
    }
    function click(nx, ny, ctx) {
      if (inRect(clock, nx, ny)) { dateUntil = ctx.now + 4000; return; }
      ringAt = ctx.now;
      rushUntil = ctx.now + 4000;
      if (wait > ctx.now) wait = 0;
    }
    return { draw, click, title: 'Kervan yolu: tıkla, deve çanı · saate tıkla: tarih' };
  }

  PS.register('panorama', panorama);
  PS.register('kervan', kervan);

  // ════════════════════════════════════════════════════════════════════════════════════
  // GEZGİN: ara sıra kartın bir ucundan öbürüne yürür (kedi ya da deve çeken yolcu). Yolda bazen durup oturur.
  // Tıklanınca durur, kalp çıkarır. Yalnız zemini kartın dibinde olan sahnelerde çıkar.
  // ════════════════════════════════════════════════════════════════════════════════════
  const WALK_SCENES = new Set(['tren', 'kamp', 'teraryum', 'pazar', 'insa', 'balkon', 'bahce', 'dag', 'kutuphane', 'panorama', 'kervan']);
  const CAT_SCENES = new Set(['tren', 'kutuphane']);
  const CAT_WALK = [
    ['........k.k', '........kkk', 'k.......kek', '.kkkkkkkkk.', '..kkkkkkk..', '..k.k..k.k.'],
    ['........k.k', '........kkk', 'k.......kek', '.kkkkkkkkk.', '..kkkkkkk..', '...kk...kk.'],
  ];
  const CAT_REST = ['........k.k', '........kkk', '........kek', '...kkkkkkk.', 'kkkkkkkkkk.', '.kkkkkkkkk.'];
  const MINI_CAMEL = [
    ['..........h.', '.........hhh', '.........h..', '...pp...hh..', '..pppp..h...', '.bbbbbbbb...', 'tbbbbbbbb...', '..dddddd....', '..b.b..b.b..', '..k.k..k.k..'],
    ['..........h.', '.........hhh', '.........h..', '...pp...hh..', '..pppp..h...', '.bbbbbbbb...', 'tbbbbbbbb...', '..dddddd....', '...bb...bb..', '...kk...kk..'],
  ];
  function walker() {
    let st = null, nextAt = Date.now() + 8000, last = 0, fx = [], frame = 0;
    const r = rng(Date.now() & 0xffff);
    const NIGHT = hex('#1a2040');
    function spawn(W, now) {
      const dir = r() < 0.5 ? 1 : -1;
      st = { dir, x: dir > 0 ? -16 : W + 4, stopAt: r() < 0.4 ? 0.3 + r() * 0.4 : -1, stopUntil: 0 };
      void now;
    }
    function paint(B, rows, x, y, p, flip, dk) {
      const w = rows[0].length;
      rows.forEach((row, j) => [...row].forEach((ch, i) => {
        const c = p[ch];
        if (!c) return;
        B.set(x + (flip ? w - 1 - i : i), y + j, dk > 0 ? mix(c, NIGHT, dk) : c);
      }));
    }
    return {
      draw(B, o) {
        const { now, kind, scene, coat, c } = o;
        frame++;
        const dt = last ? Math.min(0.2, (now - last) / 1000) : 0;
        last = now;
        if (!kind || kind === 'yok' || !WALK_SCENES.has(scene) || (kind === 'kedi' && !CAT_SCENES.has(scene))) { st = null; fx = []; return; }
        const W = B.w, H = B.h;
        if (!st) { if (now >= nextAt) spawn(W, now); else return; }
        const sp = kind === 'kervan' ? 4 : 7;
        const goal = st.stopAt > 0 ? (st.dir > 0 ? W * st.stopAt : W * (1 - st.stopAt)) : null;
        if (now < st.stopUntil) { /* oturuyor */ } else {
          st.x += st.dir * sp * dt;
          if (goal != null && (st.dir > 0 ? st.x >= goal : st.x <= goal)) { st.stopUntil = now + 3500 + r() * 3000; st.stopAt = -1; }
        }
        const sitting = now < st.stopUntil;
        const dk = darkOf(c) * 0.55, flip = st.dir < 0, step = Math.floor(st.x / 2.5) & 1, x = Math.round(st.x);
        if (kind === 'kervan') {
          const pal0 = { h: hex('#c8945a'), b: hex('#c8945a'), d: hex('#a87444'), t: hex('#8a5a34'), p: hex('#b8402e'), k: hex('#4a3020') };
          const p = { skin: hex('#dca57c'), hair: hex('#2a1c14'), top: hex('#e8e0d0'), bot: hex('#5a4a3a'), hat: true, um: hex('#000000'), tall: 0, bag: null };
          const cx = st.dir > 0 ? x : x + 9, px = st.dir > 0 ? x + 14 : x - 4;
          paint(B, MINI_CAMEL[sitting ? 1 : step], cx, H - 10, pal0, flip, dk);
          const L = { set: (X, Y, col) => B.set(X, Y, dk > 0 ? mix(col, NIGHT, dk) : col) };
          person(L, px, H, p, sitting ? 0 : Math.floor(st.x / 1.6), st.dir, { still: sitting });
          line(B, st.dir > 0 ? cx + 10 : cx + 1, H - 9, st.dir > 0 ? px : px + 4, H - 6, mix(hex('#5a3a20'), NIGHT, dk));
          st.box = { x: Math.min(cx, px) - 1, y: H - 13, w: 20, h: 13 }; st.camel = true;
        } else {
          const cc = coat || { base: hex('#e0a050') };
          const p = { k: cc.base, e: hex('#2a2030') };
          paint(B, sitting ? CAT_REST : CAT_WALK[step], x, H - 6, p, flip, dk);
          if (cc.kind === 'stripe' && cc.alt) for (let i = 2; i < 9; i += 2) B.set(x + (flip ? 10 - i : i), H - 3, dk > 0 ? mix(cc.alt, NIGHT, dk) : cc.alt);
          st.box = { x: x - 1, y: H - 8, w: 13, h: 8 };
        }
        if (st.x < -24 || st.x > W + 24) { st = null; nextAt = now + 25000 + r() * 45000; }
        fx = floaters(B, fx, o.kit, frame);
      },
      click(nx, ny, now) {
        const b = st?.box;
        if (!b || nx < b.x || nx > b.x + b.w || ny < b.y || ny > b.y + b.h) return false;
        st.stopUntil = now + 3000;
        fx.push(st.camel ? { g: 'note', x: b.x + (b.w >> 1) - 2, y: b.y - 4, life: 20, c: hex('#ffe08a'), vx: 0.1 } : { g: 'heart', x: b.x + (b.w >> 1) - 2, y: b.y - 4, life: 24, c: HEART, vx: 0 });
        return true;
      },
      // Testler ve önizleme: hemen çıksın.
      now() { nextAt = 0; },
    };
  }
  PS.walker = walker;
  PS.walkScenes = WALK_SCENES;
})();
