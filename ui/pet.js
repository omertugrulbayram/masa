// Odak arkadaşı sayfası: kucağında küçük bir ejderha tutan çocuk, ekranın üst kenarında (sekme satırının üstünde)
// bir uçtan öbürüne dolaşır. Dururken imlece döner; ejderha kanat çırpar, arada burnundan küçük bir ateş puflar,
// imleç yaklaşınca kalp çıkarır. Duraklatılınca ya da 2 dk fare oynamazsa çocuk oturup uyur; molada ejderha çocuğun
// etrafında uçar; süre dolunca çocuk zıplar, "!" der. Geliş ve gidiş: ejderha çocuğu taşıyarak yukarıdan iner / çıkar.
// Odak sürerken Masa açılmak istenirse (pet:nudge) çocuk başını iki yana sallar, ejderha duman çıkarır.
// 12 kare/sn; tuvale piksel piksel çizilir, tam sayı ölçekle büyütülür.
(() => {
  const canvas = document.getElementById('pet');
  const native = document.createElement('canvas');
  const PAL = {
    o: '#1b1724', h: '#6b3f24', H: '#9a6238', s: '#f6c9a4', m: '#f3a0a0', e: '#1b1724',
    b: '#3b82f6', B: '#2a5fc0', t: '#facc15', p: '#2f3550', w: '#ffffff',
    g: '#34d399', G: '#0f9f6e', v: '#c084fc', V: '#9d5cf0', k: '#1b1724', y: '#fde68a',
  };
  const HALO = 'rgba(255,255,255,.32)';
  const FIRE = ['#fff3b0', '#ffb02e', '#ff6b2c'];
  const SMOKE = 'rgba(156,163,175,.85)';
  const HEART = '#ff7a9a', Z = '#9aa0c8', BANG = '#ffd166', LINE = 'rgba(27,23,36,.7)';

  // Çocuk (yandan, sağa bakar; sola bakarken bütün çizim aynalanır).
  const KID_TOP = [
    '...ooooo....',
    '..ohhhhhoo..',
    '.ohhHHhhhho.',
    '.ohhhhhhhhho',
    '.ohhhhssssso',
    '.ohhhsssseso',
    '.ohhssssmsso',
    '..ohsssssso.',
    '...oossssoo.',
    '..obbbbbbo..',
    '.obbtbbbbbo.',
    '.obbbbbbbbo.',
    '.obbbbbbbbo.',
    '..oBBBBBBo..',
  ];
  const LEGS = {
    stand: ['..oppppppo..', '..oppooppo..', '..oppooppo..', '.owwwoowwwo.', '.oooooooooo.'],
    a: ['..oppppppo..', '.oppo..oppo.', 'oppo....oppo', 'owwo....owwo', 'oooo....oooo'],
    b: ['..oppppppo..', '...oppppo...', '...oppppo...', '..owwwwwwo..', '..oooooooo..'],
    sit: ['..opppppppoo', '..oppppppwwo', '..oooooooooo'],
    dangle: ['..oppppppo..', '..opo..opo..', '..opo..opo..', '..owo..owo..', '..ooo..ooo..'],
  };
  const SLEEP_ROW = { 5: '.ohhhssssoso' }; // uyurken göz kapalı
  // Bebek ejderha (sağa bakar): boynuzlu baş, göz, burun, arkada mor kanat, kıvrık kuyruk, sarı göbek.
  // Kanat yukarıda / aşağıda iki kare; uyurken kanat kapalı, göz kapalı.
  const DRAGON_BODY = ['oo.ogggyygoo..', 'ogoggyyyygo...', '.oogyyyyggo...', '...oggoggo....', '...oo..oo.....'];
  const DRAGON = {
    up: [
      '..oo.....o.o..',
      '.ovvo...ogogo.',
      '.ovVvo.oggggo.',
      'ovVvvoogggkgo.',
      'ovvvvogggggggo',
      '.oovogggggGgo.',
      ...DRAGON_BODY,
    ],
    down: [
      '.........o.o..',
      '........ogogo.',
      '..ooo..oggggo.',
      'ovvvvoogggkgo.',
      'oVvvvogggggggo',
      '.oooogggggGgo.',
      ...DRAGON_BODY,
    ],
    sleep: [
      '..............',
      '.........o.o..',
      '........ogogo.',
      '..ooo..oggggo.',
      'ovvvvoogggogo.',
      'oVvvvogggggggo',
      'oo.ogggyyGgoo.',
      'ogoggyyyygo...',
      '.oogyyyyggo...',
      '...oggoggo....',
      '...oo..oo.....',
    ],
  };
  const mirror = (rows) => rows.map((r) => [...r].reverse().join(''));
  const GLYPH = {
    heart: ['hh.hh', 'hhhhh', '.hhh.', '..h..'],
    z: ['zzz', '..z', '.z.', 'zzz'],
    bang: ['b', 'b', 'b', '.', 'b'],
  };
  const SPRITE_W = 21;

  let W = 0, H = 0, S = 2, PX = 1.6;
  function resize() {
    const dpr = devicePixelRatio || 1;
    S = Math.max(2, Math.round(1.6 * dpr));
    PX = S / dpr;
    W = Math.floor(innerWidth / PX);
    H = Math.floor(innerHeight / PX);
    native.width = W; native.height = H;
    canvas.width = W * S; canvas.height = H * S;
    canvas.style.width = `${W * PX}px`; canvas.style.height = `${H * PX}px`;
  }
  resize();
  addEventListener('resize', resize);
  const ground = () => Math.round(40 / PX); // ayakların hizası: üstten ~40 px

  let state = null;
  let cursor = { x: -9999, y: -9999 }, movedAt = Date.now();
  let mode = 'flyIn', facing = -1, tick = 0, until = 0;
  let x = Math.round(W * (0.62 + Math.random() * 0.25)), target = x, lift = 40; // lift: yerden yükseklik (uçarken)
  let fireAt = Date.now() + 4000, fireUntil = 0, heartAt = 0, zAt = 0, hopUntil = 0, doneSince = 0, shakeUntil = 0;
  let leaving = false;
  const parts = [];
  const rand = (a, b) => a + Math.random() * (b - a);

  function mood() {
    const f = state?.focus;
    if (!f || f.phase === 'idle') return 'work';
    if (f.phase === 'done') return 'done';
    if (f.phase === 'break') return 'break';
    return f.running ? 'work' : 'paused';
  }
  const center = () => ({ x: (x + SPRITE_W / 2) * PX, y: (ground() - 10 - lift) * PX });
  const near = () => { const c = center(); return Math.hypot(cursor.x - c.x, cursor.y - c.y) < 48; };
  const faceCursor = () => { const c = center(); if (Math.abs(cursor.x - c.x) > 12) facing = cursor.x > c.x ? 1 : -1; };

  function think(now) {
    if (leaving) { mode = 'flyOut'; return; }
    if (mode === 'flyIn' || mode === 'flyOut') return;
    const m = mood();
    const sleepy = m === 'paused' || now - movedAt > 120000;
    if (sleepy) { mode = 'sleep'; return; }
    if (mode === 'sleep') { mode = 'idle'; until = now + 2000; hopUntil = now + 500; return; }
    if (m === 'break') { mode = 'play'; return; }
    if (mode === 'play') { mode = 'idle'; until = now + 2000; }
    if (m === 'done') {
      if (!doneSince) { doneSince = now; hopUntil = now + 2400; }
      mode = 'idle';
      return;
    }
    doneSince = 0;
    if (near()) { mode = 'idle'; return; }
    if (now < until || mode === 'walk') return;
    if (Math.random() < 0.55) {
      mode = 'walk';
      target = Math.round(Math.max(8, Math.min(W - SPRITE_W - 8, x + rand(-1, 1) * W * 0.35)));
      facing = target > x ? 1 : -1;
    } else { mode = 'idle'; until = now + rand(3000, 8000); }
  }

  function step(now) {
    if (mode === 'flyIn') {
      lift = Math.max(0, lift - 0.9);
      if (lift === 0) { mode = 'idle'; until = now + rand(2500, 5000); }
    } else if (mode === 'flyOut') {
      lift += 1.6;
    } else if (mode === 'walk') {
      x += facing * 0.6;
      if ((facing > 0 && x >= target) || (facing < 0 && x <= target)) { x = target; mode = 'idle'; until = now + rand(3000, 8000); }
    }
    if (now < shakeUntil) facing = Math.floor(now / 150) % 2 ? 1 : -1; // başını iki yana sallar
    else if (mode === 'idle' || mode === 'sleep') faceCursor();
    // Ejderha arada burnundan küçük bir ateş puflar.
    if ((mode === 'idle' || mode === 'walk') && now > fireAt) { fireUntil = now + 600; fireAt = now + rand(6000, 13000); }
  }

  // ── çizim ──
  const g = native.getContext('2d');
  // Karakter haritasını yerel koordinatlarla hücre kümesine ekler: "x,y" → renk.
  function stamp(map, rows, ox, oy) {
    rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') map.set(`${ox + i},${oy + j}`, PAL[ch]); }));
  }
  // Hücreleri çizer; dışında yarı saydam açık çerçeve (koyu zeminde de görünsün).
  function paint(cells) {
    g.fillStyle = HALO;
    for (const k of cells.keys()) {
      const [cx, cy] = k.split(',').map(Number);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!cells.has(`${cx + dx},${cy + dy}`)) g.fillRect(cx + dx, cy + dy, 1, 1);
    }
    for (const [k, c] of cells) { const [cx, cy] = k.split(',').map(Number); g.fillStyle = c; g.fillRect(cx, cy, 1, 1); }
  }
  function glyph(rows, ox, oy, c, outline = true) {
    const on = [];
    rows.forEach((row, j) => [...row].forEach((v, i) => { if (v !== '.') on.push([ox + i, oy + j]); }));
    const has = new Set(on.map(([a, b]) => `${a},${b}`));
    if (outline) {
      g.fillStyle = LINE;
      for (const [a, b] of on) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!has.has(`${a + dx},${b + dy}`)) g.fillRect(a + dx, b + dy, 1, 1);
    }
    g.fillStyle = c;
    for (const [a, b] of on) g.fillRect(a, b, 1, 1);
  }

  function draw(now) {
    g.clearRect(0, 0, W, H);
    const gx = Math.round(x);
    const flap = Math.floor(tick / 2) % 2 ? 'up' : 'down';
    const hop = now < hopUntil && Math.floor(now / 170) % 2 ? 2 : 0;
    const asleep = mode === 'sleep';
    const flying = mode === 'flyIn' || mode === 'flyOut';
    const legs = asleep ? LEGS.sit : flying ? LEGS.dangle : mode === 'walk' ? (Math.floor(tick / 3) % 2 ? LEGS.a : LEGS.b) : LEGS.stand;
    const top = ground() - (KID_TOP.length + legs.length) + 1 - Math.round(lift) - hop;

    // Önce yerel (sağa bakan) çizim, sonra yöne göre aynalanıp yerine konur.
    const local = new Map();
    stamp(local, [...KID_TOP.map((row, j) => (asleep && SLEEP_ROW[j]) || row), ...legs], 0, top);
    let snoutL = null;
    if (flying) {
      // Ejderha çocuğun üstünde kanat çırpar, çocuğu taşır; çocuğun elleri yukarıda.
      stamp(local, DRAGON[flap], 0, top - 11);
      local.set(`4,${top - 1}`, PAL.s); local.set(`7,${top - 1}`, PAL.s);
      snoutL = { x: 14, y: top - 7 };
    } else if (mode === 'play') {
      // Molada ejderha çocuğun etrafında daire çizer.
      const t = now / 700;
      const dx = Math.round(Math.cos(t) * 15) + 3, dy = Math.round(Math.sin(t * 2) * 2) - 1;
      const right = Math.sin(t) < 0;
      stamp(local, right ? DRAGON[flap] : mirror(DRAGON[flap]), dx, top + dy);
      snoutL = { x: right ? dx + 14 : dx - 1, y: top + dy + 4 };
    } else {
      // Kucakta: ejderha göğüs hizasında, çocuğun önünde; eller altından tutar.
      stamp(local, asleep ? DRAGON.sleep : DRAGON[mode === 'walk' || now % 1400 >= 700 ? 'down' : 'up'], 7, top + 7);
      for (const [hx, hy] of [[9, 14], [10, 15], [13, 16], [14, 16]]) local.set(`${hx},${top + hy}`, PAL.s);
      snoutL = { x: 21, y: top + 11 };
    }
    const flip = facing < 0;
    const sx = (cx) => gx + (flip ? SPRITE_W - 1 - cx : cx);
    const cells = new Map();
    for (const [k, c] of local) { const [cx, cy] = k.split(',').map(Number); cells.set(`${sx(cx)},${cy}`, c); }
    if (!flying) { g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(gx + 3, ground() + 1, 15, 1); }
    paint(cells);
    const head = { x: sx(6), y: top - 5 };
    const snout = { x: sx(snoutL.x), y: snoutL.y };
    const dir = flip ? -1 : 1;

    // Ateş puflaması; başını sallarken duman.
    if (now < fireUntil && !asleep) {
      const n = 1 + Math.floor(((600 - (fireUntil - now)) / 600) * 4);
      for (let i = 0; i < n; i++) { g.fillStyle = FIRE[Math.min(2, i)]; g.fillRect(snout.x + dir * i, snout.y + (i % 2), 1, 1); }
    }
    if (now < shakeUntil && tick % 4 === 0) parts.push({ g: 'puff', x: snout.x + dir, y: snout.y - 1, vx: dir * 0.08, vy: -0.12, life: 14, c: SMOKE });
    if (asleep && now > zAt) { zAt = now + 1700; parts.push({ g: 'z', x: head.x + dir * 4, y: top + 2, vx: dir * 0.05, vy: -0.1, life: 22, c: Z }); }
    if (near() && !asleep && now > heartAt) { heartAt = now + 650; parts.push({ g: 'heart', x: snout.x + rand(-3, 1), y: snout.y - 4, vx: rand(-0.05, 0.05), vy: -0.14, life: 18, c: HEART }); }
    if (mood() === 'done' && !asleep && !flying) glyph(GLYPH.bang, head.x + dir * 8, Math.max(1, top), BANG);
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i];
      q.x += q.vx; q.y += q.vy; q.life--;
      if (q.life <= 0 || q.y < -6) { parts.splice(i, 1); continue; }
      if (q.g === 'puff') { g.fillStyle = q.c; g.fillRect(Math.round(q.x), Math.round(q.y), 2, 2); } else glyph(GLYPH[q.g], Math.round(q.x), Math.round(q.y), q.c, q.g !== 'z');
    }

    const out = canvas.getContext('2d');
    out.imageSmoothingEnabled = false;
    out.clearRect(0, 0, canvas.width, canvas.height);
    out.drawImage(native, 0, 0, W * S, H * S);
    document.body.classList.toggle('near', near() && !flying);
  }

  setInterval(() => {
    const now = Date.now();
    tick++;
    think(now);
    step(now);
    draw(now);
  }, 83);

  window.masa.onState((s) => { state = s; });
  window.masa.onPetCursor((p) => {
    if (Math.abs(p.x - cursor.x) + Math.abs(p.y - cursor.y) > 2) movedAt = Date.now();
    cursor = p;
  });
  window.masa.onPetOut(() => { leaving = true; mode = 'flyOut'; });
  window.masa.onPetIn(() => { leaving = false; if (mode === 'flyOut') mode = 'flyIn'; });
  window.masa.onPetNudge(() => { shakeUntil = Date.now() + 1300; if (mode === 'sleep') mode = 'idle'; });
})();
