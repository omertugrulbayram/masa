// Pixel art oda penceresi. Dışarısı gerçek saat (gün doğumu/batımına göre), hava ve ay evresi.
// Kedi: müzik çalarken pervazda ritimle başını sallar; odak turunda masaya geçip açık kitabın yanına kıvrılır;
// mola başlayınca gerinir; gece 01-05 arası esner; aç kalınca balık baloncuğu çıkar, mama kabına tıklayınca doyar.
// Saksıdaki bitki son 7 günün odak turlarıyla büyür. Duvarda çalan şarkının kapağı poster olur, rafta pikap döner,
// takvim yaprağı sıradaki vizeye kalan günü gösterir. Gece ya da odakta lamba yanar.
// Yaşayan oda: kar yağarken pencerenin dibinde kar birikir (yağış durunca erir), sınav haftasında masadaki kitap
// yığını büyür, tarihlerde bugün bir doğum günü varsa pervazda mumlu pasta, Ramazan/Kurban bayramında pencerede
// fenerler, milli bayramlarda bayrak çıkar; gece 23'ten sonra kupadan buhar tüter. Odak sahnesinde gök akşama döner.
// Her şey küçük bir tuvale piksel piksel çizilir, sonra tam sayı ölçekle büyütülür (keskin pikseller).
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

  // Gökyüzü anahtarları "kanonik" saatte: gün doğumu 6.75, gün batımı 17.75'e çekilir.
  const SKY = [
    [0, '#0a0f2c', '#1b2150'],
    [5.4, '#151638', '#3a2f63'],
    [6.4, '#3b3d7e', '#d98a86'],
    [7.3, '#5e86cf', '#f3c49a'],
    [9, '#4f8ad8', '#a8d4f2'],
    [15.5, '#4a86d6', '#a6d0ef'],
    [17.2, '#5470b8', '#f2b07e'],
    [18.1, '#40306f', '#ee7f62'],
    [19, '#1d1b4b', '#5b3a72'],
    [20.2, '#0c1134', '#22285b'],
    [24, '#0a0f2c', '#1b2150'],
  ].map(([h, a, b]) => ({ h, a: hex(a), b: hex(b) }));

  function canon(h, sr, ss) {
    if (h < sr) return (h / sr) * 6.75;
    if (h < ss) return 6.75 + ((h - sr) / (ss - sr)) * 11;
    return 17.75 + ((h - ss) / (24 - ss)) * 6.25;
  }

  function skyAt(c) {
    let i = 0;
    while (i < SKY.length - 2 && SKY[i + 1].h <= c) i++;
    const a = SKY[i], b = SKY[i + 1];
    const t = (c - a.h) / (b.h - a.h);
    return [mix(a.a, b.a, t), mix(a.b, b.b, t)];
  }

  function kindOf(w) {
    if (!w) return 'clear';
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

  const hourOf = (iso, fallback) => {
    const m = /T(\d\d):(\d\d)/.exec(iso || '');
    return m ? Number(m[1]) + Number(m[2]) / 60 : fallback;
  };

  // 0 yeni ay, 0.5 dolunay.
  const moonPhase = (now) => ((((now.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000) / 29.530588853) % 1 + 1) % 1;

  // Son 7 günün odak turu → bitkinin evresi (0 solgun filiz, 5 çiçekli).
  const plantStage = (n) => (n >= 15 ? 5 : n >= 10 ? 4 : n >= 6 ? 3 : n >= 3 ? 2 : n >= 1 ? 1 : 0);
  const FED_MS = 8 * 3600000;

  const C = {
    wallDay: hex('#3a3146'), wallNight: hex('#211a2a'), warm: hex('#4a3330'),
    wood: hex('#5b3d33'), woodHi: hex('#80594a'), woodLo: hex('#3b2822'),
    curt: hex('#6b3d5a'), curtHi: hex('#8a5276'), curtLo: hex('#4e2c45'),
    rod: hex('#2a2331'), desk: hex('#4a3229'), deskHi: hex('#6e4b3b'), deskLo: hex('#33221c'),
    pot: hex('#b45f3e'), potLo: hex('#8a442d'), leaf: hex('#4f8a4e'), leafHi: hex('#76b465'), leafLo: hex('#33603a'),
    dry: hex('#9a8a4a'), dryLo: hex('#6f6334'), flower: hex('#ff8fb1'), flower2: hex('#ffd36e'), spark: hex('#fff6c0'),
    lamp: hex('#c8c0b4'), lampLo: hex('#8b8379'), shade: hex('#e6d5ae'), shadeLo: hex('#b9a67f'), lit: hex('#fff1c4'), glow: hex('#ffbe5c'),
    books: [hex('#9e4a4a'), hex('#4a6e9e'), hex('#c99f55')], page: hex('#efe6d2'), ink: hex('#a39b8c'), fold: hex('#c9bfa9'),
    mug: hex('#ddd6c8'), mugLo: hex('#aaa293'), steam: hex('#e9e6f0'),
    bowl: hex('#e0675f'), bowlHi: hex('#f59a8a'), bowlLo: hex('#9c3f3d'), kib: hex('#a8703f'), kibHi: hex('#d29a5e'),
    cal: hex('#efe8d8'), calHead: hex('#c0504d'), calGrey: hex('#7b7f95'), calRing: hex('#2a2331'), digit: hex('#2a2331'),
    tt: hex('#2b2630'), ttHi: hex('#4a4352'), rec: hex('#0e0d12'), recHi: hex('#4a4658'), arm: hex('#b9b2a6'),
    frame: hex('#2a2331'), bubble: hex('#f4f1ea'), fish: hex('#ff9f6a'), moonG: hex('#e0b84a'),
    cat: hex('#121018'), z: hex('#cfd3ea'), heart: hex('#ff7a9a'),
    clk: hex('#1b1820'), clkHi: hex('#3b3543'), clkLo: hex('#0e0c12'), led: hex('#ff8a5c'), ledDate: hex('#8fd3ff'),
    sun: hex('#fff4c8'), sunRing: hex('#ffd98a'), moon: hex('#f3efd6'), star: hex('#ffffff'), star2: hex('#c9d2ff'),
    lightOn: hex('#ffcf6e'), rain: hex('#dbe4ff'), snow: hex('#f4f6ff'),
  };

  const CAT_SIT = [
    '..k.....k..',
    '..kk...kk..',
    '..kkkkkkk..',
    '..kkkkkkk..',
    '..kkkkkkk..',
    '...kkkkk...',
    '..kkkkkkk..',
    '.kkkkkkkkk.',
    '.kkkkkkkkk.',
    'kkkkkkkkkkk',
    'kkkkkkkkkkk',
    '.kkkkkkkkk.',
  ];
  const HEAD = 6;
  const TAILS = [
    [[11, 11], [12, 11], [13, 10], [13, 9], [13, 8], [12, 7]],
    [[11, 11], [12, 11], [13, 10], [14, 9], [14, 8], [14, 7]],
  ];
  const CAT_SLEEP = [
    '.k.k.........',
    '.kkkk........',
    'kkkkkkkkkk...',
    'kkkkkkkkkkkk.',
    'kkkkkkkkkkkkk',
    '.kkkkkkkkkkkk',
  ];
  const CAT_DESK = [
    '.k.k......',
    '.kkkk.....',
    'kkkkkkkkk.',
    'kkkkkkkkkk',
    '.kkkkkkkkk',
  ];
  // Gerinme: kuyruk ve kalça yukarıda, ön patiler ileride.
  const CAT_STRETCH = [
    '...........k.',
    'k.k.......kk.',
    'kkk......kkkk',
    'kkkk..kkkkkkk',
    '.kkkkkkkkkkk.',
    'kk.......k.k.',
  ];
  const GLYPH = {
    z: ['zzzz', '...z', '..z.', '.z..', 'zzzz'],
    note: ['..nn', '..n.', '..n.', 'nnn.', 'nn..'],
    heart: ['.h.h.', 'hhhhh', '.hhh.', '..h..'],
  };
  const DIGITS = {
    0: ['xxx', 'x.x', 'x.x', 'x.x', 'xxx'], 1: ['.x.', 'xx.', '.x.', '.x.', 'xxx'], 2: ['xxx', '..x', 'xxx', 'x..', 'xxx'],
    3: ['xxx', '..x', 'xxx', '..x', 'xxx'], 4: ['x.x', 'x.x', 'xxx', '..x', '..x'], 5: ['xxx', 'x..', 'xxx', '..x', 'xxx'],
    6: ['xxx', 'x..', 'xxx', 'x.x', 'xxx'], 7: ['xxx', '..x', '..x', '..x', '..x'], 8: ['xxx', 'x.x', 'xxx', 'x.x', 'xxx'],
    9: ['xxx', 'x.x', 'xxx', '..x', 'xxx'],
  };
  // Bitki evreleri: alt satır saksının hemen üstüne oturur. g yaprak, G açık yaprak, y/Y kuru, p/o çiçek.
  const PLANTS = [
    ['.......', '..y....', '...y...', '...Y...'],
    ['.......', '..g.g..', '...g...', '...g...'],
    ['..g.g..', '.gGgGg.', '...g...', '...g...'],
    ['..g.g..', '.GgGgG.', 'gGg.gGg', '.g.G.g.', '...g...'],
    ['...g...', '.gGgGg.', 'gGgGgGg', 'GgGg.gG', '.gGgGg.', '..g.g..', '...g...'],
    ['..pgo..', '.gGpGg.', 'gGgGgGo', 'GpGg.gG', '.gGgGp.', '..g.g..', '...g...'],
  ];
  const OPEN_BOOK = ['.pp..pp.', 'pipfpipp', 'ppifppip', 'cccccccc'];

  function geo(W, H) {
    const wx0 = Math.round(W * 0.1), wx1 = Math.round(W * 0.6);
    const wy0 = Math.round(H * 0.15), wy1 = Math.round(H * 0.7);
    const dy = Math.round(H * 0.8);
    const dx0 = wx1 + 3, px = dx0 + 3, bx = px + 8;
    const shelfY = Math.min(wy0 + 18, dy - 13);
    return {
      W, H, wx0, wx1, wy0, wy1, iw: wx1 - wx0, ih: wy1 - wy0, dy, dx0, px, bx, L: W - 6,
      midX: Math.round((wx0 + wx1) / 2), midY: Math.round(wy0 + (wy1 - wy0) * 0.42),
      posterX: wx1 + 9, posterY: wy0 + 2, calX: wx1 + 23, calY: wy0 + 3,
      shelfY, ttX: W - 17, ttY: shelfY - 3, bowlX: wx1 - 25, deskCatX: Math.min(bx + 9, W - 19),
      clockX: wx0 + 7, clockY: wy1 - 9,
    };
  }

  function start(canvas, read, actions = {}) {
    const native = document.createElement('canvas');
    const outside = document.createElement('canvas');
    const room = document.createElement('canvas');
    const poster = document.createElement('canvas');
    poster.width = poster.height = 9;
    let posterSrc = null;
    let key = '';
    let G = null;
    let env = null;
    let S = 2;
    let frame = 0;
    let rain = [], snow = [], clouds = [], stars = [], glass = [];
    let notes = [], hearts = [], sparks = [];
    let avg = 0, lastBeat = 0, bob = 0, tilt = 0, tailAt = 0, tail = 0, nextFlash = 0, flash = 0, bolt = null;
    let wakeUntil = 0, stretchUntil = 0, lastPhase = '', lastWeek = null;
    let dateUntil = 0, lastLyric = '';
    let snowAcc = 0; // pencerenin dibindeki kar: 0 yok, 1 en kalın
    // Hafta bitti: pencerede flamalar; haftada bir kez konfeti + kedi zıplar.
    let partyUntil = 0, partyKey = '', confetti = [];
    // Gol: aynı parti, atan takımın renkleriyle ve daha kısa.
    let cheerKey = '', partyColors = null;
    const FLAGS = ['#ffc48c', '#8cc3ff', '#a0e1aa', '#ffa5c3', '#fae178'].map(hex);
    const CHEER_MS = 9000;
    const CHEER_FRESH_MS = 30000;
    const TR_FLAG = ['rrrrrrrrrrrrr', 'rrrwwwrrrrrrr', 'rrwwrrrrwrrrr', 'rrwwrrrwwwrrr', 'rrwwrrrrwrrrr', 'rrrwwwrrrrrrr', 'rrrrrrrrrrrrr'];
    const FLAG_RED = hex('#e30a17'), FLAG_WHITE = hex('#fbf7ef'), FLAG_POLE = hex('#a7abc0');

    const P = (g, x, y, c) => { g.fillStyle = css(c); g.fillRect(x, y, 1, 1); };
    const sprite = (g, rows, x, y, c, ch) => rows.forEach((row, j) => [...row].forEach((v, i) => { if (v === ch) P(g, x + i, y + j, c); }));

    function buildOutside(e) {
      const { wx0, wx1, wy0, wy1, iw, ih } = G;
      outside.width = G.W; outside.height = G.H;
      const g = outside.getContext('2d');
      g.clearRect(0, 0, G.W, G.H);
      let [top, bot] = skyAt(e.c);
      const dayness = clamp((e.c - 6.2) / 1.4) * clamp((19 - e.c) / 1.4);
      const dim = { clear: 0, part: 0.12, cloud: 0.55, fog: 0.62, rain: 0.6, snow: 0.45, storm: 0.78 }[e.kind];
      const grey = mix(hex('#262938'), e.kind === 'snow' ? hex('#b9c1cf') : hex('#8a90a0'), dayness);
      top = mix(top, grey, dim * 0.9);
      bot = mix(bot, mix(grey, [255, 255, 255], 0.1), dim);
      const steps = 6;
      const fogC = mix(bot, [255, 255, 255], 0.3);
      const fogAt = (y) => (e.kind === 'fog' ? 0.25 + 0.5 * ((y - wy0) / ih) : 0);
      for (let y = wy0; y < wy1; y++) {
        const v = ((y - wy0) / Math.max(1, ih - 1)) * (steps - 1);
        const lo = Math.floor(v), f = v - lo;
        for (let x = wx0; x < wx1; x++) {
          const idx = f > th(x, y) ? lo + 1 : lo;
          P(g, x, y, mix(mix(top, bot, idx / (steps - 1)), fogC, fogAt(y)));
        }
      }
      e.top = top; e.bot = bot;

      const open = e.kind === 'clear' || e.kind === 'part';
      if (e.c > 6.6 && e.c < 17.9 && (open || e.kind === 'fog')) {
        const f = (e.c - 6.75) / 11;
        const cx = Math.round(wx0 + 4 + f * (iw - 8)), cy = Math.round(wy1 - 4 - Math.sin(Math.PI * clamp(f)) * ih * 0.68);
        const sun = e.kind === 'fog' ? mix(C.sun, bot, 0.5) : C.sun;
        for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) {
          const d = Math.hypot(x, y);
          if (d <= 2.8) P(g, cx + x, cy + y, sun);
          else if (open && d <= 4.6 && th(cx + x, cy + y) < 0.45) P(g, cx + x, cy + y, mix(C.sunRing, bot, 0.3));
        }
      } else if ((e.c >= 18.4 || e.c <= 6.1) && (open || e.kind === 'fog')) {
        const f = e.c >= 18.4 ? (e.c - 18.4) / 11.7 : (e.c + 5.6) / 11.7;
        const cx = Math.round(wx0 + 4 + f * (iw - 8)), cy = Math.round(wy1 - 5 - Math.sin(Math.PI * clamp(f)) * ih * 0.6);
        const p = e.moon, r = 3.2;
        for (let y = -3; y <= 3; y++) {
          const w = Math.sqrt(Math.max(0, r * r - y * y));
          for (let x = -3; x <= 3; x++) {
            if (x * x + y * y > r * r) continue;
            const term = w * Math.cos(2 * Math.PI * p);
            const lit = p < 0.5 ? x > term - 0.01 : x < -term + 0.01;
            P(g, cx + x, cy + y, lit ? (e.kind === 'fog' ? mix(C.moon, bot, 0.5) : C.moon) : mix(top, [255, 255, 255], 0.1));
          }
        }
      }

      // Uzaktaki çatılar: siluet, akşam ve gece bazı pencereler yanar; siste soluklaşır.
      const rnd = rng(9 + iw);
      const roof = mix(bot, hex('#0c0c1c'), e.night ? 0.55 : 0.45);
      const roofHi = mix(roof, bot, 0.25);
      const hz = (col, y) => mix(col, fogC, fogAt(y) * 1.15);
      for (let x = wx0; x < wx1;) {
        const bw = 4 + Math.floor(rnd() * 6), bh = 3 + Math.floor(rnd() * Math.max(3, ih * 0.3));
        const peak = rnd() < 0.35, ant = rnd() < 0.25;
        for (let i = 0; i < bw && x + i < wx1; i++) {
          for (let j = 0; j < bh; j++) P(g, x + i, wy1 - 1 - j, hz(j === bh - 1 ? roofHi : roof, wy1 - 1 - j));
          if (peak) { const ph = Math.min(i, bw - 1 - i); for (let j = 0; j < Math.min(ph, 2); j++) P(g, x + i, wy1 - bh - 1 - j, hz(roof, wy1 - bh - 1 - j)); }
        }
        if (ant) for (let j = 0; j < 3; j++) P(g, x + 1, wy1 - bh - 1 - j, hz(roof, wy1 - bh - 1 - j));
        if (e.night || e.c > 17.3) {
          for (let j = 2; j < bh - 1; j += 2) for (let i = 1; i < bw - 1; i += 2) if (rnd() < 0.28 && x + i < wx1) P(g, x + i, wy1 - 1 - j, hz(C.lightOn, wy1 - 1 - j));
        } else for (let j = 0; j < 8; j++) rnd();
        x += bw + (rnd() < 0.3 ? 1 : 0);
      }
    }

    function buildRoom(e) {
      const { W, H, wx0, wx1, wy0, wy1, midX, midY, dy, dx0, px, bx, L } = G;
      room.width = W; room.height = H;
      const g = room.getContext('2d');
      const wall = e.night ? (e.lamp ? mix(C.wallNight, C.warm, 0.3) : C.wallNight) : C.wallDay;
      e.wall = wall;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const shade = y > H * 0.86 && th(x, y) < (y - H * 0.86) / (H * 0.14) * 0.6;
        P(g, x, y, shade ? mix(wall, [0, 0, 0], 0.25) : wall);
      }
      g.clearRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
      // Çerçeve, kayıtlar, pervaz.
      for (let x = wx0 - 2; x < wx1 + 2; x++) for (const y of [wy0 - 2, wy0 - 1]) P(g, x, y, y === wy0 - 2 ? C.woodLo : C.wood);
      for (let y = wy0 - 2; y < wy1; y++) {
        P(g, wx0 - 2, y, C.woodLo); P(g, wx0 - 1, y, C.wood);
        P(g, wx1, y, C.wood); P(g, wx1 + 1, y, C.woodLo);
      }
      for (let y = wy0; y < wy1; y++) P(g, midX, y, C.wood);
      for (let x = wx0; x < wx1; x++) P(g, x, midY, C.wood);
      for (let x = wx0 - 4; x < wx1 + 4; x++) {
        P(g, x, wy1, C.woodHi); P(g, x, wy1 + 1, C.wood); P(g, x, wy1 + 2, C.woodLo);
      }
      // Perdeler ve korniş.
      const curtain = (x0, x1) => {
        for (let x = x0; x < x1; x++) for (let y = wy0 - 4; y < wy1 - 1; y++) {
          const k = (x - x0) % 3;
          const tie = y === wy0 + Math.round((wy1 - wy0) * 0.55);
          P(g, x, y, tie ? C.curtLo : k === 0 ? C.curtHi : k === 1 ? C.curt : C.curtLo);
        }
      };
      curtain(wx0 - 7, wx0 + 1);
      curtain(wx1 - 1, wx1 + 6);
      for (let x = wx0 - 9; x < wx1 + 8; x++) P(g, x, wy0 - 5, C.rod);
      for (const x of [wx0 - 10, wx1 + 8]) { P(g, x, wy0 - 5, C.rod); P(g, x, wy0 - 6, C.rod); }

      // Raf ve pikap gövdesi (plak ve kol her karede çizilir).
      for (let x = wx1 + 8; x < W - 1; x++) { P(g, x, G.shelfY, C.woodHi); P(g, x, G.shelfY + 1, C.wood); }
      for (const x of [wx1 + 9, W - 3]) P(g, x, G.shelfY + 2, C.woodLo);
      for (let i = 0; i < 11; i++) { P(g, G.ttX + i, G.ttY + 1, C.ttHi); P(g, G.ttX + i, G.ttY + 2, C.tt); }
      P(g, G.ttX + 10, G.ttY, C.ttHi);

      // Takvim yaprağı: sıradaki vizeye kalan gün (yoksa ayın günü, gri başlık).
      const cx = G.calX, cy = G.calY;
      for (let j = 0; j < 10; j++) for (let i = 0; i < 9; i++) P(g, cx + i, cy + j, j < 2 ? (e.calExam ? C.calHead : C.calGrey) : C.cal);
      for (const i of [2, 6]) P(g, cx + i, cy - 1, C.calRing);
      const digits = String(Math.min(99, Math.max(0, e.calNum)));
      const dw = digits.length * 4 - 1;
      [...digits].forEach((dch, k) => sprite(g, DIGITS[dch], cx + Math.floor((9 - dw) / 2) + k * 4, cy + 3, C.digit, 'x'));
      for (let i = 0; i < 9; i++) P(g, cx + i, cy + 10, mix(C.cal, wall, 0.5));

      // Masa.
      for (let x = dx0; x < W; x++) {
        P(g, x, dy, C.deskHi); P(g, x, dy + 1, C.desk);
        for (let y = dy + 2; y < H; y++) P(g, x, y, C.deskLo);
      }
      for (let x = dx0 + 3; x < W - 3; x++) P(g, x, dy + 5, C.desk);
      P(g, Math.round((dx0 + W) / 2), dy + 7, C.deskHi);

      // Saksı ve odakla büyüyen bitki.
      [[0, 5, 0, C.potLo], [1, 5, 0, C.pot], [2, 3, 1, C.pot], [3, 3, 1, C.potLo]].forEach(([j, w, o, c]) => {
        for (let i = 0; i < w; i++) P(g, px + o + i, dy - 4 + j, c);
      });
      const rows = PLANTS[e.stage];
      const top = dy - 5 - rows.length + 1;
      rows.forEach((row, j) => [...row].forEach((v, i) => {
        const col = { g: C.leaf, G: C.leafHi, y: C.dry, Y: C.dryLo, p: C.flower, o: C.flower2 }[v];
        if (col) P(g, px - 1 + i, top + j, col);
      }));

      // Kitaplar: odak turunda açık kitap, yoksa üst üste üç kitap.
      if (e.focusing) {
        OPEN_BOOK.forEach((row, j) => [...row].forEach((v, i) => {
          const col = { p: C.page, i: C.ink, f: C.fold, c: C.books[1] }[v];
          if (col) P(g, bx + i, dy - 4 + j, col);
        }));
      } else if (bx + 8 < W - 10) {
        for (let i = 0; i < 8; i++) { P(g, bx + i, dy - 1, C.books[0]); P(g, bx + i, dy - 2, i === 7 ? C.page : C.books[0]); }
        for (let i = 1; i < 7; i++) P(g, bx + i, dy - 3, i === 6 ? C.page : C.books[1]);
        for (let i = 0; i < 7; i++) { P(g, bx + i, dy - 4, C.books[2]); P(g, bx + i, dy - 5, i === 0 ? C.page : C.books[2]); }
      }

      // Lamba: önce yumuşak ışık konisi, sonra gövde.
      if (e.lamp) {
        for (let y = dy - 8; y < dy; y++) {
          const k = (y - (dy - 8)) / 8;
          const a = L - 8 - Math.round(k * 2), b = L - 3 + Math.round(k * 1);
          for (let x = a; x <= b; x++) {
            if (x < dx0 || x >= W || (x <= bx + 7 && y >= dy - 5)) continue;
            P(g, x, y, mix(wall, C.glow, (x === a || x === b ? 0.16 : 0.3) * (1 - k * 0.45)));
          }
        }
        for (let x = L - 11; x <= L + 1; x++) if (x < W && x >= dx0) P(g, x, dy, mix(C.deskHi, C.glow, 0.45));
      }
      for (let i = -2; i <= 2; i++) P(g, L + i, dy - 1, C.lampLo);
      for (let i = -1; i <= 1; i++) P(g, L + i, dy - 2, C.lamp);
      [[0, 3], [-1, 4], [-1, 5], [-2, 6], [-2, 7], [-3, 8]].forEach(([i, j]) => P(g, L + i, dy - j, C.lamp));
      for (let i = -6; i <= -3; i++) P(g, L + i, dy - 11, C.shade);
      for (let i = -7; i <= -2; i++) P(g, L + i, dy - 10, C.shade);
      for (let i = -8; i <= -2; i++) P(g, L + i, dy - 9, e.lamp ? C.lit : C.shadeLo);

      // Pervazdaki kupa.
      const mx = wx0 + 2;
      for (let j = 1; j <= 3; j++) for (let i = 0; i < 3; i++) P(g, mx + i, wy1 - j, i === 2 ? C.mugLo : C.mug);
      P(g, mx + 3, wy1 - 2, C.mugLo);
    }

    // Poster: kapak 9x9'a küçültülür; kapak yoksa küçük bir dağ manzarası.
    function updatePoster(cover) {
      const src = cover ? cover.src : '';
      if (src === posterSrc) return;
      posterSrc = src;
      const g = poster.getContext('2d');
      g.clearRect(0, 0, 9, 9);
      if (cover) {
        g.imageSmoothingEnabled = true;
        g.imageSmoothingQuality = 'high';
        try { g.drawImage(cover, 0, 0, 9, 9); return; } catch {}
      }
      for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) P(g, x, y, y < 5 ? mix(hex('#f2a07b'), hex('#6c5bb0'), y / 5) : hex('#3b3361'));
      for (const [x, y] of [[6, 1], [7, 1], [6, 2], [7, 2]]) P(g, x, y, hex('#ffe3a1'));
      for (let x = 0; x < 9; x++) {
        const hgt = Math.max(2, 5 - Math.abs(3 - x));
        for (let y = 9 - hgt; y < 9; y++) P(g, x, y, y === 9 - hgt ? hex('#5a4a8a') : hex('#2f2850'));
      }
    }

    function drawWallArt(g, e, playing, acc) {
      const { posterX: x, posterY: y, ttX, ttY } = G;
      for (let j = -1; j <= 9; j++) for (let i = -1; i <= 9; i++) if (i < 0 || j < 0 || i > 8 || j > 8) P(g, x + i, y + j, C.frame);
      g.drawImage(poster, x, y);
      if (e.night && !e.lamp) { g.fillStyle = 'rgba(10,8,20,.3)'; g.fillRect(x, y, 9, 9); }
      for (let i = -1; i <= 9; i++) P(g, x + i, y + 10, mix(C.frame, e.wall, 0.5));
      // Plak: çalarken parlama noktası döner, kol plağın üstüne iner.
      for (let i = 1; i <= 8; i++) P(g, ttX + i, ttY, C.rec);
      P(g, ttX + 4, ttY, acc || C.flower);
      if (playing) P(g, ttX + 1 + ((frame >> 1) % 8), ttY, C.recHi);
      if (playing) { P(g, ttX + 9, ttY - 1, C.arm); P(g, ttX + 8, ttY - 1, C.arm); P(g, ttX + 7, ttY, C.arm); }
      else { P(g, ttX + 10, ttY - 1, C.arm); P(g, ttX + 10, ttY - 2, C.arm); P(g, ttX + 9, ttY - 3, C.arm); }
    }

    function lights(g, e) {
      const { W, wx1, wy0 } = G;
      const x0 = wx1 + 8, x1 = W - 2, y0 = wy0 - 5;
      const cols = [hex('#ffcf6e'), hex('#ff9fb8'), hex('#9fd8ff'), hex('#c8f0a0')];
      const wire = mix(C.rod, e.bot, 0.15);
      for (let x = x0; x <= x1; x++) P(g, x, Math.round(y0 + Math.sin(Math.PI * ((x - x0) / (x1 - x0))) * 5), wire);
      let i = 0;
      for (let x = x0 + 2; x < x1 - 1; x += 3, i++) {
        const y = Math.round(y0 + Math.sin(Math.PI * ((x - x0) / (x1 - x0))) * 5) + 1;
        const on = e.night || e.lamp;
        const twinkle = on && (Math.floor(frame / 6) + i * 3) % 11 === 0;
        P(g, x, y, on ? (twinkle ? mix(cols[i % 4], C.cat, 0.5) : cols[i % 4]) : mix(cols[i % 4], e.wall, 0.6));
      }
    }

    // Mama kabı: arkadaki gökyüzüyle karışmasın diye sıcak renkli; mama azaldıkça taneler eksilir.
    function drawBowl(g, fullness) {
      const x = G.bowlX, y = G.wy1;
      for (let i = 1; i < 6; i++) P(g, x + i, y - 1, C.bowlLo);
      for (let i = 0; i < 7; i++) P(g, x + i, y - 2, i === 0 || i === 6 ? C.bowlLo : C.bowl);
      for (let i = 0; i < 7; i++) P(g, x + i, y - 3, i === 0 || i === 6 ? C.bowlHi : C.bowl);
      const kib = Math.ceil(fullness * 5);
      for (let i = 0; i < kib; i++) P(g, x + 1 + i, y - 4, i % 2 ? C.kibHi : C.kib);
      if (fullness > 0.6) for (const i of [2, 4]) P(g, x + i, y - 5, C.kib);
    }

    // Pervazdaki LED saat (21x9): yanmayan bölümler "88:88" olarak çok soluk görünür, iki nokta saniyede bir yanıp söner.
    // Tıklayınca 4 sn tarihi (gün.ay) mavi gösterir. Gece ışığı pervaza düşer.
    function drawClock(g, e, d, now) {
      const x = G.clockX, y = G.clockY;
      for (let j = 0; j < 9; j++) for (let i = 0; i < 21; i++) {
        const edge = i === 0 || i === 20 || j === 0 || j === 8;
        P(g, x + i, y + j, edge ? (j === 8 ? C.clkLo : C.clkHi) : C.clk);
      }
      for (const i of [0, 20]) { P(g, x + i, y, mix(C.clkHi, e.wall, 0.5)); P(g, x + i, y + 8, mix(C.clkLo, e.wall, 0.5)); }
      const showDate = now < dateUntil;
      const led = showDate ? C.ledDate : C.led;
      const dim = e.night && !e.lamp ? 1 : 0.82;
      const on = mix(C.clk, led, dim);
      const ghost = mix(C.clk, led, 0.13);
      const pad = (n) => String(n).padStart(2, '0');
      const text = showDate ? pad(d.getDate()) + pad(d.getMonth() + 1) : pad(d.getHours()) + pad(d.getMinutes());
      const xs = x + 2, ys = y + 2;
      [0, 4, 10, 14].forEach((ox, k) => {
        sprite(g, DIGITS[8], xs + ox, ys, ghost, 'x');
        sprite(g, DIGITS[text[k]], xs + ox, ys, on, 'x');
      });
      if (showDate) P(g, xs + 8, ys + 4, on);
      else {
        const blink = now % 1000 < 520;
        for (const j of [1, 3]) P(g, xs + 8, ys + j, blink ? on : ghost);
      }
      if (e.night) for (let i = 2; i < 19; i++) P(g, x + i, G.wy1, mix(C.woodHi, led, i % 3 ? 0.22 : 0.14));
    }

    function particles(e) {
      const { wx0, wy0, iw, ih } = G;
      const r = rng(31 + iw * 7);
      const n = (d) => Math.round((iw * ih) / d);
      rain = e.kind === 'rain' || e.kind === 'storm'
        ? Array.from({ length: n(e.kind === 'storm' ? 22 : 40) }, () => ({ x: wx0 + r() * iw, y: wy0 + r() * ih, sp: 1.4 + r() * 0.8, len: 2 }))
        : [];
      snow = e.kind === 'snow' ? Array.from({ length: n(36) }, () => ({ x: wx0 + r() * iw, y: wy0 + r() * ih, sp: 0.2 + r() * 0.3, ph: r() * 6.28 })) : [];
      stars = Array.from({ length: Math.round(iw * ih / 55) }, () => ({ x: Math.floor(wx0 + r() * iw), y: Math.floor(wy0 + r() * ih * 0.55), k: Math.floor(r() * 40), c: r() < 0.3 ? C.star2 : C.star }));
      glass = Array.from({ length: Math.round(iw / 14) }, () => ({ x: Math.floor(wx0 + r() * iw), y: Math.floor(wy0 + ih * 0.3 + r() * ih * 0.7) }));
      const count = { clear: e.night ? 0 : 1, part: 2, cloud: 4, fog: 1, rain: 4, snow: 3, storm: 5 }[e.kind];
      const day = !e.night;
      const heavy = e.kind !== 'clear' && e.kind !== 'part';
      const light = day ? (heavy ? hex('#a3abbd') : hex('#f4f6fb')) : (heavy ? hex('#343850') : hex('#3c4262'));
      const shade = mix(light, hex(day ? '#6e7690' : '#1e2136'), 0.45);
      clouds = Array.from({ length: count }, (_, i) => {
        const w = 12 + Math.floor(r() * 12), h = 5 + Math.floor(r() * 3);
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const g = c.getContext('2d');
        const puffs = Array.from({ length: 4 }, () => ({ x: 2 + r() * (w - 4), y: h * 0.55 + r() * 1.5, r: 2 + r() * 2.8 }));
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          if (puffs.some((p) => Math.hypot(x - p.x, (y - p.y) * 1.3) < p.r) || (y >= h - 2 && x > 1 && x < w - 2)) P(g, x, y, y >= h - 2 ? shade : light);
        }
        return { c, w, y: Math.floor(wy0 + 1 + r() * ih * 0.35), x0: r() * (iw + w), sp: (0.35 + r() * 0.5) * (i % 2 ? 1 : 0.8) };
      });
    }

    // Kedi siluettir; pencereden gelen ışık kenarlarına ince bir ışık çizgisi verir.
    function paint(g, cells, e) {
      const rim = mix(C.cat, e.bot, 0.35);
      for (const k of cells) {
        const [x, y] = k.split(',').map(Number);
        const edge = !cells.has(`${x},${y - 1}`) || !cells.has(`${x - 1},${y}`) || !cells.has(`${x + 1},${y}`);
        P(g, x, y, edge ? rim : C.cat);
      }
    }
    const cellsOf = (rows, x, y) => {
      const cells = new Set();
      rows.forEach((row, j) => [...row].forEach((v, i) => { if (v === 'k') cells.add(`${x + i},${y + j}`); }));
      return cells;
    };

    function bubble(g, x, y, what) {
      for (let j = 0; j < 5; j++) for (let i = 0; i < 8; i++) if (!((i === 0 || i === 7) && (j === 0 || j === 4))) P(g, x + i, y + j, C.bubble);
      P(g, x + 6, y + 5, C.bubble);
      if (what === 'fish') sprite(g, ['.fff.f', 'ffffff', '.fff.f'], x + 1, y + 1, C.fish, 'f');
      else sprite(g, ['.mm', 'm..', 'm..', '.mm'], x + 3, y, C.moonG, 'm');
    }

    // Kedinin nerede, ne hâlde olduğu; baloncuğun nereye çıkacağını döndürür.
    function drawCat(g, e, now) {
      const { wx1, wy1, dy } = G;
      if (e.focusing) {
        const x = G.deskCatX, y = dy - CAT_DESK.length;
        const cells = cellsOf(CAT_DESK, x, y);
        if (Math.floor(now / 1600) % 2) for (let i = 3; i < 7; i++) cells.add(`${x + i},${y + 1}`);
        paint(g, cells, e);
        if (frame % 16 === 0) notes.push({ g: 'z', x: x + 2, y: y - 3, life: 22, c: C.z, vx: -0.06 });
        return { x: x + 1, y: y - 7 };
      }
      if (now < stretchUntil) {
        const x = wx1 - 16, y = wy1 - CAT_STRETCH.length;
        paint(g, cellsOf(CAT_STRETCH, x, y), e);
        return { x: x + 1, y: y - 7 };
      }
      const late = e.hour >= 1 && e.hour < 5;
      const party = now < partyUntil;
      const awake = e.playing || now < wakeUntil || e.phase === 'break' || late || party;
      if (!awake) {
        const x = wx1 - 17, y = wy1 - CAT_SLEEP.length;
        const cells = cellsOf(CAT_SLEEP, x, y);
        if (Math.floor(now / 1600) % 2) for (let i = 4; i < 9; i++) cells.add(`${x + i},${y + 1}`);
        paint(g, cells, e);
        if (frame % 14 === 0) notes.push({ g: 'z', x: x + 3, y: y - 3, life: 26, c: C.z, vx: 0.08 });
        return { x: x + 1, y: y - 8 };
      }
      const jump = party && Math.floor(now / 300) % 2 ? 2 : 0;
      const x = wx1 - 15, y = wy1 - CAT_SIT.length - jump;
      // Gece geç saat: her 8 sn'de bir başını kaldırıp esner, ay baloncuğu çıkar.
      const yawn = late && !e.playing && now % 8000 < 1600;
      const hy = yawn ? -1 : bob;
      const cells = new Set();
      CAT_SIT.forEach((row, j) => [...row].forEach((v, i) => {
        if (v !== 'k') return;
        if (j < HEAD) cells.add(`${x + i + (yawn ? 0 : tilt)},${y + j + hy}`);
        else cells.add(`${x + i},${y + j}`);
      }));
      for (const [i, j] of TAILS[tail]) cells.add(`${x + i},${y + j}`);
      paint(g, cells, e);
      if (yawn) bubble(g, x - 6, y - 6, 'moon');
      return { x: x - 6, y: y - 6 };
    }

    // Pencerenin üst kenarından sarkan ip ve üçgen flamalar (hafif salınır).
    function drawBunting(g, now, palette = FLAGS) {
      const { wx0, iw, wy0 } = G;
      const rope = hex('#7a7f99');
      const sway = Math.round(Math.sin(now / 900));
      const ropeY = (x) => wy0 + 1 + Math.round(Math.sin(((x - wx0) / iw) * Math.PI) * 3);
      for (let x = wx0 + 1; x < wx0 + iw; x++) P(g, x, ropeY(x), rope);
      for (let k = 0, x = wx0 + 3; x < wx0 + iw - 3; k++, x += 5) {
        const y = ropeY(x + 1) + 1, c = palette[k % palette.length], dx = k % 2 ? sway : 0;
        for (let i = 0; i < 3; i++) P(g, x + i + dx, y, c);
        P(g, x + 1 + dx, y + 1, c);
        P(g, x + 1 + dx, y + 2, mix(c, env.bot, 0.3));
      }
    }

    // Milli maç günü: pervazda, saatin yanında dalgalanan küçük bayrak.
    function drawFlag(g, now) {
      const x0 = G.clockX + 26, top = G.wy1 - 19;
      for (let y = top; y < G.wy1; y++) P(g, x0, y, FLAG_POLE);
      for (let x = x0 - 1; x <= x0 + 1; x++) P(g, x, G.wy1 - 1, FLAG_POLE);
      TR_FLAG.forEach((row, j) => [...row].forEach((v, i) => {
        // Yalnız uç kısım dalgalanır; hilal ve yıldız bozulmasın.
        const wave = i < 10 ? 0 : Math.round(Math.sin(now / 350 - i * 0.8));
        P(g, x0 + 1 + i, top + j + wave, v === 'r' ? FLAG_RED : FLAG_WHITE);
      }));
    }

    // Sınav haftası: masadaki üç kitabın üstüne dört kitap daha, biraz yamuk.
    function drawExamBooks(g) {
      const { bx, dy, W } = G;
      if (bx + 8 >= W - 10) return;
      const cols = [C.books[1], C.books[0], C.books[2], C.books[1]];
      cols.forEach((col, k) => {
        const y = dy - 6 - k * 2, off = [1, 0, 2, 1][k], len = [6, 7, 5, 6][k];
        for (let i = 0; i < len; i++) { P(g, bx + off + i, y, col); P(g, bx + off + i, y - 1, i === (k % 2 ? 0 : len - 1) ? C.page : mix(col, [255, 255, 255], 0.12)); }
      });
    }

    // Doğum günü: pervazda saatin sağında mumlu pasta, alev titrer.
    function drawCake(g, now) {
      const x0 = G.clockX + 24, y0 = G.wy1 - 5;
      if (x0 + 8 >= G.bowlX - 1) return;
      const cream = hex('#fbe9e1'), cake = hex('#e98aa2'), cakeLo = hex('#c26a82'), wick = hex('#f6f0e6');
      for (let i = 0; i < 8; i++) { P(g, x0 + i, y0 + 1, cream); P(g, x0 + i, y0 + 2, cake); P(g, x0 + i, y0 + 3, cakeLo); P(g, x0 + i, y0 + 4, cake); }
      for (let i = 0; i < 8; i += 2) P(g, x0 + i, y0 + 2, cream);
      P(g, x0 + 4, y0, wick); P(g, x0 + 4, y0 - 1, wick);
      const f = Math.floor(now / 180) % 3;
      P(g, x0 + 4 + (f === 2 ? 1 : 0), y0 - 2, C.glow);
      if (f !== 1) P(g, x0 + 4, y0 - 3, C.lit);
    }

    // Bayram: pencerenin üstünden sarkan üç fener, içleri hafifçe titreşir.
    function drawLanterns(g, now) {
      const { wx0, iw, wy0 } = G;
      const red = hex('#c8463d'), gold = hex('#e8b04a');
      [0.22, 0.5, 0.78].forEach((t, k) => {
        const x = Math.round(wx0 + iw * t), drop = 3 + (k % 2) * 2;
        for (let y = wy0; y < wy0 + drop; y++) P(g, x, y, C.rod);
        const y0 = wy0 + drop;
        P(g, x, y0, gold);
        for (let j = 1; j <= 4; j++) for (let i = -1; i <= 1; i++) P(g, x + i, y0 + j, i === 0 ? mix(C.lightOn, C.lit, (Math.sin(now / 300 + k * 2) + 1) / 2) : red);
        P(g, x, y0 + 5, gold);
      });
    }

    function frameDraw() {
      const card = canvas.parentElement;
      if (card.hidden) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const { state, level, acc, cover, lyric = '', matchDay = null, cheer = null, focusScene = false, room: events = null } = read();
      if (!state) return;
      frame++;
      const dpr = devicePixelRatio;
      S = Math.max(2, Math.round((rect.height * dpr) / 60));
      const W = Math.ceil((rect.width * dpr) / S), H = Math.ceil((rect.height * dpr) / S);
      if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
      }
      const now = Date.now();
      const d = new Date();
      const hour = d.getHours() + d.getMinutes() / 60;
      const sr = hourOf(state.weather?.sunrise, 6.75), ss = hourOf(state.weather?.sunset, 17.75);
      // Odak sahnesinde gündüz akşama döner (gece zaten gece).
      const c = focusScene ? Math.max(canon(hour, sr, ss), 19.4) : canon(hour, sr, ss);
      const kind = kindOf(state.weather);
      const night = c < 6.3 || c > 19;
      const phase = state.focus?.phase || 'idle';
      const focusing = phase === 'work' && !!state.focus?.running;
      const playing = state.media?.status === 'Playing' || state.media?.status === 'Changing';
      const lamp = focusing || night;
      const week = state.focus?.week ?? 0;
      const stage = plantStage(week);
      const next = (state.dates || []).find((x) => x.left >= 0);
      const calNum = next ? next.left : d.getDate();
      const calExam = !!next;
      if (lastWeek != null && week > lastWeek) for (let i = 0; i < 10; i++) sparks.push({ a: Math.random() * 6.28, r: 2 + Math.random() * 4, life: 18 + Math.floor(Math.random() * 10) });
      lastWeek = week;
      if (phase === 'break' && lastPhase === 'work') stretchUntil = now + 4000;
      lastPhase = phase;
      const cls = state.classes || {};
      const weekDone = !!cls.weekEnd && !cls.current && !cls.next;
      if (cls.weekEnd?.party && partyKey !== cls.weekEnd.key) {
        partyKey = cls.weekEnd.key;
        partyUntil = now + 12000;
        partyColors = null;
        actions.party?.();
      }
      if (cheer && cheer.key !== cheerKey) {
        cheerKey = cheer.key;
        if (now - cheer.at < CHEER_FRESH_MS) {
          partyUntil = Math.max(partyUntil, now + CHEER_MS);
          partyColors = cheer.colors ? cheer.colors.map(hex) : null;
        }
      }

      const nextKey = [W, H, Math.floor(c * 12), kind, lamp, stage, focusing, calNum, calExam].join('|');
      if (nextKey !== key) {
        const sizeChanged = !G || G.W !== W || G.H !== H;
        const kindChanged = !env || env.kind !== kind || env.night !== night;
        G = geo(W, H);
        env = { c, kind, night, lamp, moon: moonPhase(d), stage, focusing, calNum, calExam };
        native.width = W; native.height = H;
        buildOutside(env);
        buildRoom(env);
        if (sizeChanged || kindChanged) particles(env);
        key = nextKey;
      }
      Object.assign(env, { playing, phase, hour });
      updatePoster(cover);
      const { wx0, wx1, wy0, wy1, iw, ih } = G;
      const g = native.getContext('2d');
      g.clearRect(0, 0, W, H);
      g.drawImage(outside, 0, 0);

      g.save();
      g.beginPath();
      g.rect(wx0, wy0, iw, ih);
      g.clip();
      if (night && (kind === 'clear' || kind === 'part')) for (const s of stars) if ((frame + s.k) % 40 > 2) P(g, s.x, s.y, s.c);
      for (const cl of clouds) {
        const x = wx0 + ((cl.x0 + (now / 1000) * cl.sp) % (iw + cl.w)) - cl.w;
        g.drawImage(cl.c, Math.round(x), cl.y);
      }
      for (const r of rain) {
        r.y += r.sp; r.x += 0.3;
        if (r.y > wy1) { r.y = wy0 - 3; r.x = wx0 + Math.random() * iw; }
        if (r.x >= wx1) r.x -= iw;
        for (let j = 0; j < r.len; j++) P(g, Math.floor(r.x), Math.floor(r.y) + j, mix(C.rain, env.bot, j ? 0.62 : 0.45));
      }
      for (const s of snow) {
        s.y += s.sp;
        if (s.y > wy1) { s.y = wy0 - 1; s.x = wx0 + Math.random() * iw; }
        P(g, Math.floor(s.x + Math.sin(now / 700 + s.ph) * 1.2), Math.floor(s.y), C.snow);
      }
      if (kind === 'rain' || kind === 'storm') for (const p of glass) P(g, p.x, p.y, mix(C.rain, env.bot, 0.72));
      // Kar yağarken pencerenin dibinde kar birikir (~5 dk'da en kalın), yağış durunca ~15 dk'da erir.
      snowAcc = clamp(snowAcc + (kind === 'snow' ? 1 / 3000 : -1 / 9000));
      if (snowAcc > 0.02) {
        for (let x = wx0; x < wx1; x++) {
          const bump = ((x * 7) % 5) / 4 + Math.sin(x * 0.7) * 0.5;
          const h = Math.round(snowAcc * (2.2 + bump));
          for (let k = 0; k < h; k++) P(g, x, wy1 - 1 - k, k === h - 1 ? mix(C.snow, env.bot, 0.18) : C.snow);
        }
      }
      if (kind === 'storm') {
        if (!nextFlash) nextFlash = now + 4000 + Math.random() * 6000;
        if (now > nextFlash) {
          flash = 3;
          nextFlash = now + 5000 + Math.random() * 7000;
          bolt = [];
          let bx = wx0 + 4 + Math.random() * (iw - 8);
          for (let y = wy0; y < wy0 + ih * 0.6; y++) { bx += Math.round(Math.random() * 2 - 1); bolt.push([Math.round(bx), y]); }
        }
        if (flash > 0) {
          g.fillStyle = `rgba(230,235,255,${0.18 * flash})`;
          g.fillRect(wx0, wy0, iw, ih);
          if (flash > 1) for (const [x, y] of bolt) P(g, x, y, hex('#fff6c0'));
          flash--;
        }
      }
      g.restore();

      g.drawImage(room, 0, 0);
      lights(g, env);
      drawWallArt(g, env, playing, acc);
      const fedAt = state.cat?.fedAt || 0;
      const fullness = clamp(1 - (now - fedAt) / FED_MS);
      drawBowl(g, fullness);
      drawClock(g, env, d, now);
      if (matchDay) drawBunting(g, now, matchDay.colors ? matchDay.colors.map(hex) : FLAGS);
      else if (weekDone) drawBunting(g, now);
      if (matchDay?.flag || (events?.national && !matchDay)) drawFlag(g, now);
      if (events?.feast) drawLanterns(g, now);
      if (events?.exam && !focusing) drawExamBooks(g);
      if (events?.birthday) drawCake(g, now);

      // Odakta ve gece geç saatte kupadan buhar tüter.
      if (focusing || hour >= 23 || hour < 4) {
        const mx = wx0 + 3;
        for (let k = 0; k < 3; k++) {
          const t = (frame * 0.35 + k * 3) % 8;
          P(g, mx + Math.round(Math.sin((frame + k * 6) / 4)), Math.round(wy1 - 4 - t), mix(C.steam, env.bot, t / 9));
        }
      }

      // Ritim: seviye yürüyen ortalamanın belirgin üstüne çıkınca baş aşağı iner; pikaptan nota çıkar.
      if (playing) {
        const lv = level || 0;
        avg = avg * 0.9 + lv * 0.1;
        const beat = lv > 0.02 ? lv > avg * 1.18 && lv > 0.18 && now - lastBeat > 260 : now - lastBeat > 500;
        if (beat) {
          lastBeat = now;
          bob = 1;
          tilt = tilt === 1 ? -1 : tilt === -1 ? 0 : 1;
          if (Math.random() < 0.35) notes.push({ g: 'note', x: G.ttX + 3 + Math.round(Math.random() * 3), y: G.ttY - 6, life: 22, c: acc || C.heart, vx: Math.random() < 0.5 ? -0.12 : 0.08 });
        } else if (now - lastBeat > 140) bob = 0;
      } else { bob = 0; tilt = 0; }
      if (now - tailAt > (playing ? 450 : 1400)) { tail ^= 1; tailAt = now; }
      const head = drawCat(g, env, now);
      // Şarkı sözünde yeni satır başlayınca pervazdaki kedi de "söyler": başından bir nota çıkar.
      if (lyric !== lastLyric) {
        const sitting = playing && !focusing && now >= stretchUntil;
        if (lyric && lastLyric && sitting) notes.push({ g: 'note', x: G.wx1 - 11, y: G.wy1 - 17, life: 20, c: acc || C.heart, vx: -0.1 });
        lastLyric = lyric;
      }
      if (fullness <= 0.25 && now % 3000 < 2400) bubble(g, head.x, head.y, 'fish');

      for (const n of [...notes, ...hearts]) {
        n.life--;
        n.y -= n.g === 'heart' ? 0.35 : 0.3;
        n.x += n.vx || 0;
        if (n.life < 6 && frame % 2) continue;
        const ch = n.g === 'z' ? 'z' : n.g === 'note' ? 'n' : 'h';
        sprite(g, GLYPH[n.g], Math.round(n.x), Math.round(n.y), n.c, ch);
      }
      notes = notes.filter((n) => n.life > 0 && n.y > 0);
      hearts = hearts.filter((n) => n.life > 0 && n.y > 0);
      // Bitki büyüyünce etrafında kısa bir parıltı.
      const pcx = G.px + 2, pcy = G.dy - 8;
      for (const s of sparks) {
        s.life--; s.r += 0.25;
        if (s.life % 3) P(g, Math.round(pcx + Math.cos(s.a) * s.r), Math.round(pcy + Math.sin(s.a) * s.r * 0.8), C.spark);
      }
      sparks = sparks.filter((s) => s.life > 0);
      // Konfeti: partinin ilk 6 saniyesi boyunca yukarıdan yağar, sallanarak düşer.
      if (now < partyUntil - 6000 || (now < partyUntil && frame % 3 === 0)) {
        for (let i = 0; i < (now < partyUntil - 6000 ? 4 : 1); i++) {
          const pal = partyColors || FLAGS;
          confetti.push({ x: Math.random() * W, y: -1 - Math.random() * 4, vy: 0.35 + Math.random() * 0.45, ph: Math.random() * 6.28, c: pal[Math.floor(Math.random() * pal.length)] });
        }
        if (frame % 6 === 0) hearts.push({ g: 'heart', x: G.wx1 - 13, y: G.wy1 - 20, life: 18, c: C.heart, vx: Math.random() < 0.5 ? -0.15 : 0.15 });
      }
      for (const p of confetti) {
        p.y += p.vy;
        p.x += Math.sin(now / 260 + p.ph) * 0.25;
        P(g, Math.round(p.x), Math.round(p.y), p.c);
        if (frame % 2) P(g, Math.round(p.x) + 1, Math.round(p.y), mix(p.c, env.bot, 0.35));
      }
      confetti = confetti.filter((p) => p.y < H);

      const out = canvas.getContext('2d');
      out.imageSmoothingEnabled = false;
      out.clearRect(0, 0, canvas.width, canvas.height);
      out.drawImage(native, 0, 0, W * S, H * S);
    }

    // Mama kabına tıklayınca kedi doyar; başka yere tıklayınca uyanıp kalp çıkarır.
    canvas.addEventListener('click', (ev) => {
      if (!G) return;
      const dpr = devicePixelRatio;
      const nx = Math.floor((ev.offsetX * dpr) / S), ny = Math.floor((ev.offsetY * dpr) / S);
      if (nx >= G.clockX - 1 && nx <= G.clockX + 21 && ny >= G.clockY - 1 && ny <= G.clockY + 9) {
        dateUntil = Date.now() + 4000;
        return;
      }
      const onBowl = nx >= G.bowlX - 2 && nx <= G.bowlX + 8 && ny >= G.wy1 - 8 && ny <= G.wy1 + 2;
      wakeUntil = Date.now() + (onBowl ? 5000 : 3500);
      const hx = env?.focusing ? G.deskCatX + 1 : G.wx1 - 13;
      const hy = env?.focusing ? G.dy - 10 : G.wy1 - 18;
      hearts.push({ g: 'heart', x: hx, y: hy, life: 24, c: C.heart, vx: 0 });
      if (onBowl) {
        hearts.push({ g: 'heart', x: hx + 5, y: hy + 3, life: 20, c: C.heart, vx: 0.1 });
        actions.feed?.();
      }
    });

    setInterval(frameDraw, 100);
    return { redraw: () => { key = ''; } };
  }

  window.PixelRoom = { start, kindOf, plantStage };
})();
