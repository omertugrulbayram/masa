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

  const BASE = {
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
    cal: hex('#efe8d8'), calHead: hex('#c0504d'), calGrey: hex('#7b7f95'), calRing: hex('#2a2331'), calDini: hex('#d9962b'), digit: hex('#2a2331'),
    tt: hex('#2b2630'), ttHi: hex('#4a4352'), rec: hex('#0e0d12'), recHi: hex('#4a4658'), arm: hex('#b9b2a6'),
    frame: hex('#2a2331'), bubble: hex('#f4f1ea'), fish: hex('#ff9f6a'), moonG: hex('#e0b84a'),
    cat: hex('#121018'), z: hex('#cfd3ea'), heart: hex('#ff7a9a'),
    clk: hex('#1b1820'), clkHi: hex('#3b3543'), clkLo: hex('#0e0c12'), led: hex('#ff8a5c'), ledDate: hex('#8fd3ff'),
    sun: hex('#fff4c8'), sunRing: hex('#ffd98a'), moon: hex('#f3efd6'), star: hex('#ffffff'), star2: hex('#c9d2ff'),
    lightOn: hex('#ffcf6e'), rain: hex('#dbe4ff'), snow: hex('#f4f6ff'),
  };

  // Kullanıcının seçtiği görünüm (settings.roomView / roomColor / catCoat). Kimlikler store.js ile aynı (test denetler).
  const VIEWS = ['sehir', 'deniz', 'dag', 'orman', 'istanbul', 'kir', 'col'];
  // Pixel sahne: oda ya da ui/scenes.js'teki sahnelerden biri (scenes.js bu dosyadan önce yüklenir).
  const SCENES = ['oda', ...(window.PixelScenes?.ids || [])];
  // Oda renkleri: duvar, perde, ahşap ve masa tonları; anahtarı olmayan renk BASE'ten gelir.
  const pal = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, hex(v)]));
  const ROOM_COLORS = {
    mor: {},
    gece: pal({ wallDay: '#2b3452', wallNight: '#161b2e', warm: '#3c3442', curt: '#c9a04a', curtHi: '#e0bb66', curtLo: '#9a7a34' }),
    nane: pal({ wallDay: '#2e4a43', wallNight: '#182925', warm: '#40382c', curt: '#d9876e', curtHi: '#eda48c', curtLo: '#a86450' }),
    seftali: pal({ wallDay: '#6a4a42', wallNight: '#33231f', warm: '#5a3a2e', curt: '#3e6e6a', curtHi: '#58908a', curtLo: '#2a4e4a' }),
    kulube: pal({
      wallDay: '#4a3826', wallNight: '#261c14', warm: '#583822', wood: '#3a2a1e', woodHi: '#5a4230', woodLo: '#24180f',
      curt: '#8a2e2a', curtHi: '#b0443c', curtLo: '#5e1e1c', desk: '#5a3a22', deskHi: '#7a5232', deskLo: '#3a2414',
    }),
    krem: pal({
      wallDay: '#7a6e5c', wallNight: '#35302a', warm: '#5a4a3a', curt: '#4a6a8a', curtHi: '#6a8aaa', curtLo: '#344c66',
      wood: '#8a6a4a', woodHi: '#aa8a64', woodLo: '#5e4630', desk: '#7a5a3e', deskHi: '#9a7856', deskLo: '#523c28',
    }),
    beton: pal({
      wallDay: '#45474e', wallNight: '#222328', warm: '#40383a', curt: '#2f2f36', curtHi: '#45454e', curtLo: '#1f1f24',
      wood: '#2a2a30', woodHi: '#4a4a52', woodLo: '#18181c', rod: '#16161a', desk: '#3a3a40', deskHi: '#55555c', deskLo: '#26262a',
    }),
    pembe: pal({ wallDay: '#5e3a50', wallNight: '#2e1c28', warm: '#4e3036', curt: '#e8a0b8', curtHi: '#f6c0d0', curtLo: '#b87890' }),
  };
  // Kedi tüyü: düz, sarman/tekir (çizgili), siyam (uçları koyu), alaca (üç renk lekeli). Açık renkli kedinin kenarı koyu çizilir.
  const CAT_COATS = {
    kara: { base: hex('#121018'), kind: 'solid' },
    sarman: { base: hex('#d98a3a'), alt: hex('#9a5420'), kind: 'stripe', light: true },
    tekir: { base: hex('#8a8a96'), alt: hex('#55555f'), kind: 'stripe', light: true },
    duman: { base: hex('#4f5a70'), kind: 'solid' },
    beyaz: { base: hex('#eee9e0'), kind: 'solid', light: true },
    siyam: { base: hex('#e6d6bc'), alt: hex('#5a4032'), kind: 'point', light: true },
    alaca: { base: hex('#f0ebe2'), alt: hex('#d9883a'), alt2: hex('#2a2228'), kind: 'patch', light: true },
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

  // Sahnelere giden ortak kedi ve sembol çizimleri.
  // Takvim yaprağının başlığı kandil, bayram, arefe ve önemli günlerde altın (Dini günler kartı açıkken).
  let diniOn = false;
  const diniMark = (d) => !!(diniOn && window.Dini?.day(d).events.length);
  const KIT = { CAT_SIT, CAT_SLEEP, TAILS, HEAD, GLYPH, DIGITS };

  function geo(W, H) {
    // Geniş kartta (ekranın yarısı / tam genişlik) pencere uzar; sağdaki eşya bölümü normal kartta olduğu kadar kalır.
    const wx0 = Math.round(Math.min(W * 0.1, H * 0.4)), wx1 = W - Math.round(Math.min(W * 0.4, H * 1.9));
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

  // ── Pixel çerçeveler (Kartlar → Pixel oda → Çerçeve). Kalınlık tampon pikseli; ışık sol üstten.
  const FRAME_PIX = { ahsap: 3, tas: 3, altin: 3 };
  const FRAME_EDGE = { ahsap: '#2a180c', tas: '#34343a', altin: '#4a300a' };
  const fhash = (n) => { let t = (n | 0) + 0x6d2b79f5; t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  function frameColor(style, t, p, side, corner, cx, cy) {
    const lit = side === 0 || side === 1 ? 0.13 : -0.14; // üst/sol aydınlık, alt/sağ gölgede
    const tone = (c) => (lit > 0 ? mix(c, [255, 255, 255], lit) : mix(c, [0, 0, 0], -lit));
    if (style === 'ahsap') {
      if (t === 0) return hex('#2a180c');
      if (t === 2) return hex('#3e2614');
      if (corner) return cx === 1 && cy === 1 ? hex('#d8c08a') : hex('#4a2e18'); // köşede pirinç çivi
      if (fhash(p * 13 + side * 7) < 0.05) return hex('#5a3a1c'); // budak
      const v = fhash(Math.floor(p / 4) * 7 + side * 101);
      return tone(v < 0.33 ? hex('#8a5a30') : v < 0.66 ? hex('#7c502a') : hex('#966438'));
    }
    if (style === 'tas') {
      if (t === 0) return hex('#34343a');
      if (corner) return tone(hex('#9a9aa2'));
      const q = p + (t % 2) * 2;
      if (q % 5 === 0) return hex('#4c4c54');
      const v = fhash(Math.floor(q / 5) * 7 + t * 13 + side * 31);
      const c = v < 0.3 ? hex('#8e8e96') : v < 0.6 ? hex('#9e9ea6') : v < 0.85 ? hex('#80808a') : hex('#a4a098');
      return tone(t === 2 ? mix(c, [0, 0, 0], 0.22) : c);
    }
    // altın: boncuk dizili yaldız, köşelerde yakut
    if (t === 0) return hex('#4a300a');
    if (t === 2) return hex('#7a5410');
    if (corner) return cx === 1 && cy === 1 ? hex('#e8303a') : hex('#ffe690');
    return tone(p % 3 === 0 ? hex('#ffe690') : p % 3 === 1 ? hex('#d8a830') : hex('#b88a20'));
  }
  function paintFrame(cv, fw, fh, style, F) {
    cv.width = fw; cv.height = fh;
    const g = cv.getContext('2d'), img = g.createImageData(fw, fh), d = img.data;
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
      const t = Math.min(x, y, fw - 1 - x, fh - 1 - y);
      if (t >= F) continue;
      const side = t === y ? 0 : t === x ? 1 : t === fw - 1 - x ? 2 : 3; // üst, sol, sağ, alt
      const corner = (x < F || x >= fw - F) && (y < F || y >= fh - F);
      const cx = x < F ? x : fw - 1 - x, cy = y < F ? y : fh - 1 - y;
      const c = frameColor(style, t, side === 0 || side === 3 ? x : y, side, corner, cx, cy), i = (y * fw + x) * 4;
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }

  // opt.once: tek kare çizen önizleme (ayar penceresindeki seçim kutucukları): döngü ve tıklama yok, küçük tuvalde ölçek 1 olabilir.
  // opt.look: ayarlardaki görünümün yerine bu görünüm ({view, color, cat} ya da onu döndüren fonksiyon).
  // Claude Code'un odadaki hâli: çalışıyor / soru (soru ya da onay bekliyor) / bitti (iş biteli 3 dk olmadıysa).
  const CC_DONE_SHOW_MS = 3 * 60000;
  function ccMode(list, now) {
    if (!Array.isArray(list) || !list.length) return '';
    if (list.some((s) => s.state === 'soru' || s.state === 'onay')) return 'soru';
    if (list.some((s) => s.state === 'calisiyor')) return 'calisiyor';
    if (list.some((s) => s.state === 'bitti' && now - s.since < CC_DONE_SHOW_MS)) return 'bitti';
    return '';
  }

  function start(canvas, read, actions = {}, opt = {}) {
    const C = { ...BASE };
    if (!opt.once && !canvas.dataset.title) canvas.dataset.title = canvas.title; // sahneler kendi ipucunu yazar, odaya dönünce geri gelir
    let look = { view: 'sehir', color: 'mor', cat: 'kara', scene: 'oda' };
    let coat = CAT_COATS.kara;
    function applyLook(l) {
      look = l;
      Object.assign(C, BASE, ROOM_COLORS[l.color] || {});
      coat = CAT_COATS[l.cat] || CAT_COATS.kara;
      C.cat = coat.base;
    }
    const native = document.createElement('canvas');
    native.getContext('2d', { willReadFrequently: true }); // döngü kaydı her kareyi okur (getImageData)
    const outside = document.createElement('canvas');
    const room = document.createElement('canvas');
    const poster = document.createElement('canvas');
    poster.width = poster.height = 9;
    poster.getContext('2d', { willReadFrequently: true }); // sahneler posterin pixellerini okur (getImageData)
    let posterSrc = null;
    let key = '';
    let G = null;
    let env = null;
    let S = 2;
    let F = 0, OX = 0, OY = 0, frameStyle = 'cam'; // çerçeve kalınlığı (tampon pikseli) ve tamponun tuvaldeki yeri
    let frame = 0;
    let lite = false; // hafif mod: döngü yarı hızda
    // Döngü modu: rec = kaydedilen kareler (sürerken), clip = oynatılan döngü, simNow = kayıtta ileri sarılan zaman.
    let rec = null, clip = null, simNow = 0;
    // Sahne saati: kayıt sahneyi birkaç saniye ileri sarar; canlıya geçince zaman geri gitmesin diye sahne saati
    // gerçek saatin o kadar önünden başlar ve %10 yavaş akarak farkı kapatır (göze görünmez; saat en çok birkaç sn önde).
    let offBase = 0, offAt = 0;
    const clockOff = () => Math.max(0, offBase - (Date.now() - offAt) * 0.1);
    const sceneClock = () => Date.now() + clockOff();
    // Döngü modunda sahneye dokunulunca (fare üstüne gelince, tıklayınca, oyun tuşu) bu ana kadar canlı ve oynanabilir.
    let interactUntil = 0;
    const INTERACT_MS = 20000;
    const WK = !opt.once && window.PixelScenes?.walker ? window.PixelScenes.walker() : null;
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
      e.bodyX = null;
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
        e.bodyX = cx; e.bodyC = sun;
        for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) {
          const d = Math.hypot(x, y);
          if (d <= 2.8) P(g, cx + x, cy + y, sun);
          else if (open && d <= 4.6 && th(cx + x, cy + y) < 0.45) P(g, cx + x, cy + y, mix(C.sunRing, bot, 0.3));
        }
      } else if ((e.c >= 18.4 || e.c <= 6.1) && (open || e.kind === 'fog')) {
        const f = e.c >= 18.4 ? (e.c - 18.4) / 11.7 : (e.c + 5.6) / 11.7;
        const cx = Math.round(wx0 + 4 + f * (iw - 8)), cy = Math.round(wy1 - 5 - Math.sin(Math.PI * clamp(f)) * ih * 0.6);
        const p = e.moon, r = 3.2;
        e.bodyX = cx; e.bodyC = C.moon;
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

      // Pencereden görünen manzara (settings.roomView). Hepsi pencerenin alt kısmına oturur; gece koyulaşır, siste soluklaşır.
      const VIEW = VIEW_DRAW[look.view] || VIEW_DRAW.sehir;
      VIEW({ g, e, wx0, wx1, wy0, wy1, iw, ih, top, bot, fogC, fogAt, dayness });
    }

    // Manzara çizimleri. v: {g, e, wx0, wx1, wy0, wy1, iw, ih, top, bot, fogC, fogAt, dayness}
    const NIGHT_INK = hex('#0c0c1c');
    const tri = (t) => 1 - Math.abs(2 * (t - Math.floor(t)) - 1);
    const lightsOn = (e) => e.night || e.c > 17.3;
    function tone(v, col, y, k = 1) {
      const dark = mix(col, NIGHT_INK, (v.e.night ? 0.6 : lightsOn(v.e) ? 0.3 : 0.08) * k);
      return mix(dark, v.fogC, v.fogAt(y) * 1.15);
    }
    function inWin(v, x, y) { return x >= v.wx0 && x < v.wx1 && y >= v.wy0 && y < v.wy1; }
    function put(v, x, y, c) { if (inWin(v, x, y)) P(v.g, x, y, c); }
    // Sırt çizgisinin altını doldurur: ridge(x) → üst y. Üst sıraya ayrı renk (ışık kenarı) verilebilir.
    function fillRidge(v, ridge, col, edge, k) {
      for (let x = v.wx0; x < v.wx1; x++) {
        const y0 = Math.round(ridge(x));
        for (let y = Math.max(v.wy0, y0); y < v.wy1; y++) put(v, x, y, tone(v, y === y0 && edge ? edge : col, y, k));
      }
    }
    function water(v, hy, base) {
      const seaTop = mix(v.bot, base, 0.55), seaBot = mix(seaTop, hex('#0a1430'), 0.55);
      for (let y = hy; y < v.wy1; y++) {
        const t = (y - hy) / Math.max(1, v.wy1 - hy);
        for (let x = v.wx0; x < v.wx1; x++) {
          let col = mix(seaTop, seaBot, t);
          if ((x * 3 + y * 7) % 11 === 0 && th(x, y) < 0.5) col = mix(col, v.bot, 0.5);
          if (v.e.bodyX != null && Math.abs(x - v.e.bodyX) <= 1 + t * 2 && (x + y) % 2 === 0) col = mix(col, v.e.bodyC, 0.45);
          put(v, x, y, tone(v, col, y, 0.7));
        }
      }
      for (let x = v.wx0; x < v.wx1; x++) put(v, x, hy, tone(v, mix(seaTop, v.bot, 0.5), hy, 0.7));
    }

    const VIEW_DRAW = {
      // Şehir: uzakta çatılar ve antenler, akşam ve gece pencereler yanar.
      sehir(v) {
        const { g, e, wx0, wx1, ih, iw, bot, fogC, fogAt } = v;
        const wy1 = v.wy1;
        const rnd = rng(9 + iw);
        const roof = mix(bot, NIGHT_INK, e.night ? 0.55 : 0.45);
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
          if (lightsOn(e)) {
            for (let j = 2; j < bh - 1; j += 2) for (let i = 1; i < bw - 1; i += 2) if (rnd() < 0.28 && x + i < wx1) P(g, x + i, wy1 - 1 - j, hz(C.lightOn, wy1 - 1 - j));
          } else for (let j = 0; j < 8; j++) rnd();
          x += bw + (rnd() < 0.3 ? 1 : 0);
        }
      },

      // Deniz: ufuk çizgisi, güneşin/ayın suda yansıması, kayalıkta deniz feneri, uzakta yelkenli.
      deniz(v) {
        const { e, wx0, wy1, ih, iw } = v;
        const hy = wy1 - Math.round(ih * 0.36);
        water(v, hy, hex('#1f4f86'));
        const rock = hex('#2a2630');
        const lx = wx0 + Math.round(iw * 0.6); // kedinin oturduğu sağ köşeden uzakta
        for (let i = -3; i <= 4; i++) for (let y = hy - 1 + Math.abs(i) / 2; y <= hy + 2; y++) put(v, lx + i, Math.round(y), tone(v, rock, y));
        const red = hex('#c24a4a'), white = hex('#e8e2d6');
        for (let j = 0; j < 9; j++) for (const i of [0, 1]) put(v, lx + i, hy - 2 - j, tone(v, Math.floor(j / 2) % 2 ? red : white, hy - 2 - j));
        const lamp = lightsOn(e) ? C.lightOn : hex('#8a8a96');
        put(v, lx, hy - 11, lamp); put(v, lx + 1, hy - 11, lamp);
        put(v, lx, hy - 12, tone(v, rock, hy - 12)); put(v, lx + 1, hy - 12, tone(v, rock, hy - 12));
        if (lightsOn(e)) for (let i = 2; i < 9; i++) if (i % 2) put(v, lx - i, hy - 11 + Math.floor(i / 4), mix(C.lightOn, v.bot, 0.3 + i * 0.07));
        // Yelkenli.
        const sx = wx0 + Math.round(iw * 0.28), sail = hex('#efe9dc');
        for (let i = -2; i <= 2; i++) put(v, sx + i, hy, tone(v, hex('#5a3a2a'), hy));
        for (let j = 1; j <= 4; j++) for (let i = 0; i < 5 - j; i++) put(v, sx - 1 + i, hy - j, tone(v, sail, hy - j));
      },

      // Dağlar: uzakta karlı zirveler, önde koyu sırtlar.
      dag(v) {
        const { e, wx0, wy1, ih, iw } = v;
        const far = mix(v.bot, hex('#5a6a8a'), 0.5), near = mix(v.bot, hex('#2a3a44'), 0.75);
        const snowy = e.kind === 'snow';
        const A = ih * 0.5, B = ih * 0.28;
        const farY = (x) => wy1 - ih * 0.2 - A * Math.max(tri((x - wx0) / (iw * 0.42) + 0.2), 0.7 * tri((x - wx0) / (iw * 0.23) + 0.55));
        const nearY = (x) => wy1 - ih * 0.04 - B * Math.max(tri((x - wx0) / (iw * 0.55) + 0.65), 0.6 * tri((x - wx0) / (iw * 0.3) + 0.1));
        for (let x = v.wx0; x < v.wx1; x++) {
          const y0 = Math.round(farY(x));
          for (let y = y0; y < wy1; y++) {
            const cap = y - y0 < (snowy ? 4 : 2) + (farY(x) < wy1 - ih * 0.55 ? 2 : 0) && farY(x) < wy1 - ih * (snowy ? 0.3 : 0.45);
            put(v, x, y, tone(v, cap ? hex('#eef2fa') : y === y0 ? mix(far, v.bot, 0.3) : far, y, 0.8));
          }
        }
        fillRidge(v, nearY, near, snowy ? hex('#e6ecf4') : mix(near, v.bot, 0.2));
      },

      // Orman: tepeye dizilmiş çamlar; uzaktakiler açık, öndekiler koyu.
      orman(v) {
        const { e, wx0, wx1, wy1, ih, iw } = v;
        const ground = mix(v.bot, hex('#24402e'), 0.75);
        const hill = (x) => wy1 - ih * 0.12 - ih * 0.06 * Math.sin((x - wx0) / iw * 3.2 + 0.7);
        fillRidge(v, hill, ground, e.kind === 'snow' ? hex('#e8eef4') : null);
        const pine = (x, base, h, col) => {
          for (let j = 0; j < h; j++) {
            const half = Math.floor(((j + 1) / h) * (h / 3.2)) - (j % 3 === 0 && j > 1 ? 1 : 0);
            for (let i = -half; i <= half; i++) {
              const snowTip = e.kind === 'snow' && (j % 3 === 0) && Math.abs(i) === half;
              put(v, x + i, base - h + j, tone(v, snowTip ? hex('#eef2f8') : col, base - h + j));
            }
          }
          put(v, x, base, tone(v, hex('#3a2a20'), base));
        };
        const rnd = rng(71 + iw);
        const farC = mix(v.bot, hex('#2f6248'), 0.6), nearC = mix(v.bot, hex('#173826'), 0.85);
        for (let x = wx0 - 2; x < wx1 + 2; x += 3 + Math.floor(rnd() * 3)) pine(x, Math.round(hill(x)) - 1, 6 + Math.floor(rnd() * 5), farC);
        for (let x = wx0; x < wx1 + 3; x += 6 + Math.floor(rnd() * 6)) pine(x, wy1, 10 + Math.floor(rnd() * 7), nearC);
      },

      // İstanbul: karşı kıyıda tepeler, kubbeli cami ve minareler, kule, önde Boğaz. Gece kandiller yanar.
      istanbul(v) {
        const { e, wx0, wx1, wy1, ih, iw } = v;
        const hy = wy1 - Math.max(4, Math.round(ih * 0.16));
        const shore = mix(v.bot, hex('#3a3a5a'), 0.45);
        fillRidge(v, (x) => hy - 3 - ih * 0.08 * (0.5 + 0.5 * Math.sin((x - wx0) / iw * 4.1)), shore, null, 0.8);
        const sil = mix(v.bot, NIGHT_INK, e.night ? 0.7 : 0.55);
        const lit = lightsOn(e);
        const sp = (x, y) => put(v, x, y, tone(v, sil, y, 0.5));
        const base = hy - 1;
        // Cami: gövde, ana kubbe, yan yarım kubbeler, dört minare.
        const mx = wx0 + Math.round(iw * 0.36);
        const R = Math.max(4, Math.round(ih * 0.17));
        for (let i = -R - 4; i <= R + 4; i++) for (let y = base - 3; y <= base; y++) sp(mx + i, y);
        const dome = (cx, cy, r) => { for (let y = -r; y <= 0; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) sp(cx + x, cy + y); };
        dome(mx, base - 4, R);
        dome(mx - R - 2, base - 3, Math.round(R * 0.55));
        dome(mx + R + 2, base - 3, Math.round(R * 0.55));
        sp(mx, base - 5 - R); sp(mx, base - 6 - R);
        const mh = R * 2 + 6;
        for (const off of [-R - 6, -R - 3, R + 3, R + 6]) {
          const h = Math.abs(off) > R + 4 ? mh - 2 : mh;
          for (let j = 0; j < h; j++) sp(mx + off, base - j);
          sp(mx + off, base - h); sp(mx + off, base - h - 1);
          const bal = base - Math.round(h * 0.7);
          sp(mx + off - 1, bal); sp(mx + off + 1, bal);
          if (lit) put(v, mx + off, bal - 1, C.lightOn);
        }
        // Kule: gövde, pencereli taç, konik külah.
        const tx = wx0 + Math.round(iw * 0.78), th2 = Math.round(ih * 0.42);
        for (let j = 0; j < th2; j++) for (let i = -1; i <= 1; i++) sp(tx + i, base - j);
        for (let i = -2; i <= 2; i++) sp(tx + i, base - th2);
        for (let j = 1; j <= 3; j++) for (let i = -2 + Math.ceil(j / 2); i <= 2 - Math.ceil(j / 2); i++) sp(tx + i, base - th2 - j);
        if (lit) { put(v, tx, base - th2 + 2, C.lightOn); put(v, tx - 1, base - th2 + 2, mix(C.lightOn, sil, 0.4)); }
        // Evler.
        const rnd = rng(13 + iw);
        for (let x = wx0; x < wx1; x += 3 + Math.floor(rnd() * 3)) {
          if (Math.abs(x - mx) < R + 8 || Math.abs(x - tx) < 3) continue;
          const h = 2 + Math.floor(rnd() * 4);
          for (let j = 0; j < h; j++) for (let i = 0; i < 3; i++) sp(x + i, base - j);
          if (lit && rnd() < 0.5) put(v, x + 1, base - 1, mix(C.lightOn, sil, 0.25));
        }
        water(v, hy, hex('#1c4a7a'));
      },

      // Kır: yuvarlak yeşil tepeler, tepede yalnız bir ağaç, önde çit.
      kir(v) {
        const { e, wx0, wx1, wy1, ih, iw } = v;
        const snowy = e.kind === 'snow';
        const day = (c) => mix(c, v.bot, 0.25);
        const back = snowy ? hex('#dfe6ee') : day(hex('#6a9a52')), front = snowy ? hex('#c8d2de') : day(hex('#4a7a3c'));
        const backY = (x) => wy1 - ih * 0.3 - ih * 0.12 * Math.sin((x - wx0) / iw * 2.6 + 0.4);
        const frontY = (x) => wy1 - ih * 0.12 - ih * 0.07 * Math.sin((x - wx0) / iw * 3.4 + 2.2);
        fillRidge(v, backY, back, mix(back, [255, 255, 255], 0.15), 0.8);
        // Ağaç.
        const tx = wx0 + Math.round(iw * 0.66), ty = Math.round(backY(tx));
        for (let j = 1; j <= 4; j++) put(v, tx, ty - j, tone(v, hex('#4a3226'), ty - j));
        const crown = snowy ? hex('#9aa8a0') : hex('#3c6a34');
        for (let y = -4; y <= 2; y++) for (let x = -4; x <= 4; x++) if (x * x + y * y * 1.4 <= 15) put(v, tx + x, ty - 7 + y, tone(v, (x + y) % 3 === 0 ? mix(crown, v.bot, 0.2) : crown, ty - 7 + y));
        fillRidge(v, frontY, front, null);
        // Çit.
        const wood = hex('#8a6a4a');
        for (let x = wx0 + 1; x < wx1; x++) {
          const y = Math.round(frontY(x));
          if ((x - wx0) % 4 === 1) for (let j = 1; j <= 3; j++) put(v, x, y - j, tone(v, wood, y - j));
          put(v, x, y - 2, tone(v, mix(wood, NIGHT_INK, 0.2), y - 2));
        }
      },

      // Çöl: kum tepeleri, uzakta piramit, önde dev kaktüs.
      col(v) {
        const { wx0, wy1, ih, iw } = v;
        const sand = mix(hex('#d9a05a'), v.bot, 0.2), sandLo = mix(hex('#b87a3a'), v.bot, 0.2);
        const px = wx0 + Math.round(iw * 0.3), ph = Math.round(ih * 0.3), pb = wy1 - Math.round(ih * 0.2);
        for (let j = 0; j < ph; j++) for (let i = -j; i <= j; i++) put(v, px + i, pb - ph + j, tone(v, i < 0 ? mix(sand, v.bot, 0.2) : sandLo, pb - ph + j));
        fillRidge(v, (x) => wy1 - ih * 0.22 - ih * 0.07 * tri((x - wx0) / (iw * 0.6) + 0.3), sand, mix(sand, hex('#fff0c8'), 0.3), 0.8);
        fillRidge(v, (x) => wy1 - ih * 0.08 - ih * 0.05 * tri((x - wx0) / (iw * 0.45) + 0.7), sandLo, null, 0.8);
        // Kaktüs.
        const cx = wx0 + Math.round(iw * 0.74), cb = wy1 - 2, ch = Math.round(ih * 0.42);
        const cac = hex('#3f7a46'), cacLo = hex('#2c5a34');
        for (let j = 0; j < ch; j++) { put(v, cx, cb - j, tone(v, cac, cb - j)); put(v, cx + 1, cb - j, tone(v, cacLo, cb - j)); }
        const arm = (dir, y0, h) => {
          for (let i = 1; i <= 3; i++) put(v, cx + (dir > 0 ? 1 + i : -i), y0, tone(v, cac, y0));
          for (let j = 0; j < h; j++) put(v, cx + (dir > 0 ? 4 : -3), y0 - j, tone(v, dir > 0 ? cacLo : cac, y0 - j));
        };
        arm(-1, cb - Math.round(ch * 0.45), Math.round(ch * 0.3));
        arm(1, cb - Math.round(ch * 0.6), Math.round(ch * 0.25));
      },
    };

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
      const digits = String(Math.min(999, Math.max(0, e.calNum)));
      const cp = digits.length > 2 ? 2 : 0, cw = 9 + cp * 2;
      for (let j = 0; j < 10; j++) for (let i = 0; i < cw; i++) P(g, cx - cp + i, cy + j, j < 2 ? (e.calExam ? C.calHead : e.calDini ? C.calDini : C.calGrey) : C.cal);
      for (const i of [2, 6]) P(g, cx + i, cy - 1, C.calRing);
      const dw = digits.length * 4 - 1;
      [...digits].forEach((dch, k) => sprite(g, DIGITS[dch], cx - cp + Math.floor((cw - dw) / 2) + k * 4, cy + 3, C.digit, 'x'));
      for (let i = 0; i < cw; i++) P(g, cx - cp + i, cy + 10, mix(C.cal, wall, 0.5));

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

    // Poster: kapak 9x9'a küçültülür; kapak yoksa küçük bir dağ manzarası. Ayarlarda "fotoğrafım poster olsun"
    // açıksa (ui/photo.js) kapak yerine kendi fotoğrafın.
    function updatePoster(cover, state) {
      const mine = window.MasaPhoto?.poster(state);
      const src = mine ? `foto:${window.MasaPhoto.id()}:${state.settings.photo.palette}:${state.settings.photo.colors}` : cover ? cover.src : '';
      if (src === posterSrc) return;
      posterSrc = src;
      const g = poster.getContext('2d');
      g.clearRect(0, 0, 9, 9);
      if (mine) { g.drawImage(mine, 0, 0); return; }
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

    // Claude Code dizüstüsü (kitapların yerinde): Claude çalışırken ekranda pixel kod akar, soru sorunca turuncu "?"
    // yanıp söner, iş bitince ekran yeşil yanar ve tik çıkar (store.ccView; kart kapalı olsa da).
    const CODE_COLS = ['#7dd3fc', '#c4b5fd', '#fca5a5', '#fde68a', '#86efac', '#e2e8f0'].map(hex);
    function drawLaptop(g, mode, now) {
      const x = G.bx, y = G.dy;
      const body = mix(C.tt, C.deskLo, 0.25), bodyHi = mix(C.ttHi, [255, 255, 255], 0.15);
      for (let i = -1; i < 9; i++) P(g, x + i, y - 1, i === -1 || i === 8 ? body : bodyHi); // klavye tabanı
      for (let j = 2; j <= 7; j++) for (let i = 0; i < 8; i++) {
        if (i === 0 || i === 7 || j === 2 || j === 7) P(g, x + i, y - j, body);
      }
      const ix = x + 1, iy = y - 6; // ekran içi 6x4
      const scr = mode === 'bitti' ? hex('#14532d') : mode === 'soru' ? hex('#3b2408') : hex('#0b1020');
      for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) P(g, ix + i, iy + j, scr);
      if (mode === 'calisiyor') {
        // Satırlar aşağıdan yukarı kayar: her satır girintili, rastgele uzunlukta renkli parçalar.
        const step = Math.floor(now / 260);
        for (let j = 0; j < 4; j++) {
          const n = step + j;
          const r = (n * 2654435761) >>> 0;
          const indent = r % 3, len = 2 + ((r >> 4) % (5 - indent));
          for (let i = 0; i < len && indent + i < 6; i++) P(g, ix + indent + i, iy + j, CODE_COLS[((r >> (8 + i * 3)) & 7) % CODE_COLS.length]);
        }
        if (Math.floor(now / 400) % 2) P(g, ix + 5, iy + 3, hex('#f8fafc')); // imleç
      } else if (mode === 'soru') {
        if (Math.floor(now / 500) % 2 === 0) for (const [i, j] of [[2, 0], [3, 0], [3, 1], [2, 2], [2, 3]]) P(g, ix + i, iy + j, hex('#fb923c'));
      } else {
        for (const [i, j] of [[1, 2], [2, 3], [3, 2], [4, 1], [5, 0]]) P(g, ix + i, iy + j, hex('#bbf7d0'));
      }
      // Ekranın masaya düşen ışığı.
      const glow = mode === 'bitti' ? hex('#4ade80') : mode === 'soru' ? hex('#fb923c') : hex('#7dd3fc');
      for (let i = 0; i < 8; i++) P(g, x + i, y, mix(C.deskHi, glow, 0.22));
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
    // Tüy deseni hücrenin kedi içindeki yerine göre: tekirde yatay çizgiler, siyamda kulak/kuyruk/pati koyu, alacada 3x3 lekeler.
    function paint(g, cells, e) {
      const pts = [...cells].map((k) => k.split(',').map(Number));
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const [x, y] of pts) { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); }
      const fur = (x, y) => {
        const dx = x - minX, dy = y - minY;
        if (coat.kind === 'stripe') return dy >= 2 && dy % 3 === 0 && (dx + dy) % 5 !== 0 ? coat.alt : coat.base;
        if (coat.kind === 'point') return dy <= 1 || y === maxY || x >= maxX - 1 ? coat.alt : coat.base;
        if (coat.kind === 'patch') {
          const h = (Math.floor(dx / 3) * 7 + Math.floor(dy / 3) * 13) % 5;
          return h === 1 ? coat.alt : h === 3 ? coat.alt2 : coat.base;
        }
        return coat.base;
      };
      for (const [x, y] of pts) {
        const edge = !cells.has(`${x},${y - 1}`) || !cells.has(`${x - 1},${y}`) || !cells.has(`${x + 1},${y}`);
        const c = fur(x, y);
        // Koyu kediyi pencere ışığı çizer; açık renkli kedi koyu duvarda zaten görünür, kenarı hafif gölgelenir.
        P(g, x, y, edge ? (coat.light ? mix(c, hex('#1a1420'), 0.28) : mix(c, e.bot, 0.35)) : c);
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

    // Müzik seviyesinden vuruş: kedinin başı iner, yana eğilir; kuyruk müzikte daha sık sallanır. Vuruş karesinde true.
    function rhythm(playing, level, now) {
      let beat = false;
      if (playing) {
        const lv = level || 0;
        avg = avg * 0.9 + lv * 0.1;
        beat = lv > 0.02 ? lv > avg * 1.18 && lv > 0.18 && now - lastBeat > 260 : now - lastBeat > 500;
        if (beat) {
          lastBeat = now;
          bob = 1;
          tilt = tilt === 1 ? -1 : tilt === -1 ? 0 : 1;
        } else if (now - lastBeat > 140) bob = 0;
      } else { bob = 0; tilt = 0; }
      if (now - tailAt > (playing ? 450 : 1400)) { tail ^= 1; tailAt = now; }
      return beat;
    }

    // Odadan başka bir sahne seçiliyse (ui/scenes.js) kare onun tamponundan gelir.
    let sc = null, posterKey = null, posterPix = null, atmoLast = 0;
    function sceneFrame(W, H, S, d, now, c, kind, read) {
      const { state, level, acc, cover } = read;
      if (!sc || sc.id !== look.scene) sc = window.PixelScenes.create(look.scene, KIT);
      if (!opt.once) { const t = sc.title || canvas.dataset.title || ''; if (canvas.title !== t) canvas.title = t; }
      // Sahnelerdeki takvim yaprağı ve poster odadakiyle aynı veriden: sıradaki tarihe kalan gün, çalan şarkının kapağı.
      updatePoster(cover, state);
      if (posterKey !== posterSrc) { posterKey = posterSrc; posterPix = poster.getContext('2d').getImageData(0, 0, 9, 9).data; }
      const next = (state.dates || []).find((x) => x.left >= 0);
      const hour = d.getHours() + d.getMinutes() / 60;
      const phase = state.focus?.phase || 'idle';
      const playing = state.media?.status === 'Playing' || state.media?.status === 'Changing';
      const beat = rhythm(playing, level, now);
      const fedAt = state.cat?.fedAt || 0;
      const AT = window.MasaAtmo, PSx = window.PixelScenes;
      if (PSx?.fx) PSx.fx.weather = !!AT?.handles(look.scene, kind);
      const B = sc.draw({
        W, H, now, frame, c, kind, sky: skyAt(c), night: c < 6.3 || c > 19, moon: moonPhase(d), hour, month: d.getMonth(),
        playing, beat, bob, tilt, tail, acc, phase, focusing: phase === 'work' && !!state.focus?.running,
        stage: plantStage(state.focus?.week ?? 0), fullness: clamp(1 - (now - fedAt) / FED_MS), coat,
        calNum: next ? next.left : d.getDate(), calExam: !!next, calDini: diniMark(d), poster: posterPix, state, matchDay: read.matchDay || null,
      });
      // pixelfx hava katmanı (yağmur, kar, kayan yıldız, ateş böceği, yaprak) ve oyunların/sahnelerin efektleri.
      if (AT) { AT.apply(B, { id: look.scene, kind, night: c < 6.3 || c > 19, month: d.getMonth(), dt: atmoLast ? (now - atmoLast) / 1000 : 0 }); atmoLast = now; }
      // Gezgin: kedi ya da deveyle yolcu kartın dibinden geçer (sahnedeki kediden farklı tüyde).
      if (WK) WK.draw(B, { now, kind: state.settings?.pixelWalker ?? 'kedi', scene: look.scene, coat: CAT_COATS[look.cat === 'sarman' ? 'kara' : 'sarman'], c, kit: KIT });
      // Özel gün süsü (ui/decor.js): üst kenardan sarkan şerit; sık ızgaralı sahnede iki kat iri.
      // Yalnız gök piksellerine çizilir: sahnenin saati, oyunların skoru/can barı örtülmez. Üst şeritte gök azsa
      // (iç mekân, oyunlar) süs çıkmaz.
      if (state.decor && window.MasaDecor && B.m) {
        const k = PSx?.hd?.has(look.scene) ? 2 : 1, band = Math.min(B.h, 9 * k);
        let sky = 0;
        for (let i = 0; i < band * B.w; i++) sky += B.m[i];
        if (sky > band * B.w * 0.5) {
          const m = B.m.slice();
          window.MasaDecor.draw((x, y, col) => { if (m[y * B.w + x]) B.set(x, y, col); }, B.w, B.h, state.decor, now, k);
        }
      }
      if (native.width !== W || native.height !== H) { native.width = W; native.height = H; }
      if (!B.img) B.img = new ImageData(B.d, B.w, B.h);
      native.getContext('2d').putImageData(B.img, 0, 0);
      present(W, H);
      key = ''; // odaya dönülünce yeniden kurulsun
    }

    // Tuvalin boyu ve yazı boyu her karede ölçülmez (yerleşim hesabı): yalnız boyut değişince (ResizeObserver).
    let box = null;
    if (!opt.once && window.ResizeObserver) new ResizeObserver(() => { box = null; }).observe(canvas);
    function measure() {
      if (box && !opt.once) return box;
      // Düzen boyu (transform'suz): getBoundingClientRect kartın scale animasyonunu da sayar (Gizle düğmesi kartları
      // .1'e küçültür); o sırada ölçülürse küçük boy saklanır, ResizeObserver de tetiklenmez → tuval iri bloklu kalır.
      const cs = getComputedStyle(canvas);
      // Gizli öğede computed değer "100%" gibi kalabilir: yalnız px kabul edilir.
      const px = (v, alt) => (/px$/.test(v) ? parseFloat(v) : alt);
      const width = px(cs.width, canvas.offsetWidth), height = px(cs.height, canvas.offsetHeight);
      box = { width, height, em: parseFloat(cs.fontSize) || 16 };
      return box;
    }
    function frameDraw() {
      const card = canvas.parentElement;
      if (card?.hidden) return;
      const rect = measure();
      if (!rect.width || !rect.height) return;
      const input = read();
      const { state, level, acc, cover, lyric = '', matchDay = null, cheer = null, focusScene = false, room: events = null } = input;
      if (!state) return;
      lite = !!state.lite;
      diniOn = !(state.settings?.hidden || []).includes('dini');
      frame++;
      const dpr = devicePixelRatio;
      // Yüksek çözünürlüklü sahneler (PixelScenes.hd) kartı iki kat sık ızgarayla doldurur.
      const hd = look.scene !== 'oda' && !!window.PixelScenes?.hd?.has(look.scene);
      // Piksel boyu: kart 13em'den uzunsa sabit kalır, sahne yukarı doğru büyür (Yükseklik ayarı).
      const em = rect.em;
      S = Math.max(opt.once ? 1 : 2, Math.round((Math.min(rect.height, em * 13) * dpr) / (hd ? 120 : 60)));
      const sty = state.settings?.pixelFrame;
      frameStyle = FRAME_PIX[sty] ? sty : 'cam';
      F = FRAME_PIX[frameStyle] || 0;
      // Çerçevede tampon tuvale tam oturur (kenar kesilmesin), artan birkaç piksel ortalanır.
      const cw = Math.round(rect.width * dpr), ch = Math.round(rect.height * dpr);
      const W = (F ? Math.floor(cw / S) : Math.ceil(cw / S)) - 2 * F, H = (F ? Math.floor(ch / S) : Math.ceil(ch / S)) - 2 * F;
      OX = F ? Math.floor((cw - (W + 2 * F) * S) / 2) : 0;
      OY = F ? Math.floor((ch - (H + 2 * F) * S) / 2) : 0;
      if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
      }
      // Döngü kaydında zaman ileri sarılır (simNow); canlıda gerçek zaman.
      const now = simNow || sceneClock();
      const d = new Date(now);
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
      const calDini = diniMark(d);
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

      const st = state.settings || {};
      const want = (typeof opt.look === 'function' ? opt.look() : opt.look) || { view: st.roomView, color: st.roomColor, cat: st.catCoat, scene: st.pixelScene };
      const lookKey = [want.view, want.color, want.cat].join('/');
      const wantScene = SCENES.includes(want.scene) ? want.scene : 'oda';
      if (lookKey !== [look.view, look.color, look.cat].join('/') || wantScene !== look.scene) applyLook({ view: VIEWS.includes(want.view) ? want.view : 'sehir', color: ROOM_COLORS[want.color] ? want.color : 'mor', cat: CAT_COATS[want.cat] ? want.cat : 'kara', scene: wantScene });
      if (look.scene !== 'oda') { sceneFrame(W, H, S, d, now, c, kind, input); return; }
      if (!opt.once && canvas.dataset.title && canvas.title !== canvas.dataset.title) canvas.title = canvas.dataset.title;
      const cc = opt.once ? '' : ccMode(state.cc, now);
      const nextKey = [W, H, Math.floor(c * 12), kind, lamp, stage, focusing, calNum, calExam, calDini, lookKey].join('|');
      if (nextKey !== key) {
        const sizeChanged = !G || G.W !== W || G.H !== H;
        const kindChanged = !env || env.kind !== kind || env.night !== night;
        G = geo(W, H);
        env = { c, kind, night, lamp, moon: moonPhase(d), stage, focusing, calNum, calExam, calDini };
        native.width = W; native.height = H;
        buildOutside(env);
        buildRoom(env);
        if (sizeChanged || kindChanged) particles(env);
        key = nextKey;
      }
      Object.assign(env, { playing, phase, hour });
      updatePoster(cover, state);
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
      const roomFx = window.MasaAtmo && iw > 4 && ih > 4;
      if (roomFx) {
        const img = g.getImageData(wx0, wy0, iw, ih);
        window.MasaAtmo.apply({ d: img.data, w: iw, h: ih }, { id: 'oda', kind, night, month: d.getMonth(), dt: atmoLast ? (now - atmoLast) / 1000 : 0 });
        atmoLast = now;
        g.putImageData(img, wx0, wy0);
      }
      const ownWx = !roomFx || !window.MasaAtmo.handles('oda', kind);
      if (ownWx) for (const r of rain) {
        r.y += r.sp; r.x += 0.3;
        if (r.y > wy1) { r.y = wy0 - 3; r.x = wx0 + Math.random() * iw; }
        if (r.x >= wx1) r.x -= iw;
        for (let j = 0; j < r.len; j++) P(g, Math.floor(r.x), Math.floor(r.y) + j, mix(C.rain, env.bot, j ? 0.62 : 0.45));
      }
      if (ownWx) for (const s of snow) {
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
      if (cc && !focusing && G.bx + 8 < W - 10) drawLaptop(g, cc, now); // kitap yığınını tamamen örter: oda yeniden kurulmaz
      if (matchDay) drawBunting(g, now, matchDay.colors ? matchDay.colors.map(hex) : FLAGS);
      else if (weekDone) drawBunting(g, now);
      if (matchDay?.flag || (events?.national && !matchDay)) drawFlag(g, now);
      if (events?.feast) drawLanterns(g, now);
      if (events?.exam && !focusing) drawExamBooks(g);
      if (events?.birthday) drawCake(g, now);
      if (state.decor && window.MasaDecor) window.MasaDecor.draw((x, y, col) => P(g, x, y, col), W, H, state.decor, now, 1);

      // Odakta ve gece geç saatte kupadan buhar tüter.
      if (focusing || hour >= 23 || hour < 4) {
        const mx = wx0 + 3;
        for (let k = 0; k < 3; k++) {
          const t = (frame * 0.35 + k * 3) % 8;
          P(g, mx + Math.round(Math.sin((frame + k * 6) / 4)), Math.round(wy1 - 4 - t), mix(C.steam, env.bot, t / 9));
        }
      }

      // Ritim: seviye yürüyen ortalamanın belirgin üstüne çıkınca baş aşağı iner; pikaptan nota çıkar.
      if (rhythm(playing, level, now) && Math.random() < 0.35) notes.push({ g: 'note', x: G.ttX + 3 + Math.round(Math.random() * 3), y: G.ttY - 6, life: 22, c: acc || C.heart, vx: Math.random() < 0.5 ? -0.12 : 0.08 });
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
      present(W, H);
    }

    // Tamponu tuvale büyüt; çerçeve seçiliyse sahnenin çevresine pixel çerçeve.
    const frameCv = document.createElement('canvas');
    let frameKey = '';
    function present(W, H) {
      // Döngü kaydının karesi (simNow: ileri sarılmış zaman) tuvale çizilmez, kayda girer; eski döngü bu sırada
      // oynamaya devam eder (ilk döngü hazır olana kadar ilk kare gösterilir).
      if (rec && simNow) {
        rec.frames.push(native.getContext('2d').getImageData(0, 0, W, H));
        if (clip || rec.frames.length > 1) return;
      }
      const out = canvas.getContext('2d');
      out.clearRect(0, 0, canvas.width, canvas.height);
      out.imageSmoothingEnabled = false;
      out.drawImage(native, OX + F * S, OY + F * S, W * S, H * S);
      const bgc = F ? FRAME_EDGE[frameStyle] : '';
      if (canvas.dataset.edge !== bgc) { canvas.dataset.edge = bgc; canvas.style.backgroundColor = bgc; }
      if (!F) return;
      const fw = W + 2 * F, fh = H + 2 * F, k = [fw, fh, frameStyle].join('|');
      if (k !== frameKey) { frameKey = k; paintFrame(frameCv, fw, fh, frameStyle, F); }
      out.drawImage(frameCv, OX, OY, fw * S, fh * S);
    }

    // Mama kabına tıklayınca kedi doyar; başka yere tıklayınca uyanıp kalp çıkarır.
    if (opt.once) { frameDraw(); return { redraw: () => { key = ''; frameDraw(); } }; }
    // Döngü modunda (Ayarlar → Kartlar → Pixel oda → Hareket) sahne tıklanmaz, fare ve tuşlar oyuna gitmez.
    const live = () => (opt.motion?.() || 'canli') === 'canli' || Date.now() < interactUntil;
    canvas.addEventListener('click', (ev) => {
      if (!live()) return;
      const dpr = devicePixelRatio;
      const nx = Math.floor((ev.offsetX * dpr - OX) / S) - F, ny = Math.floor((ev.offsetY * dpr - OY) / S) - F;
      if (look.scene !== 'oda') {
        if (WK && WK.click(nx, ny, sceneClock())) return;
        if (sc && sc.click(nx, ny, { now: sceneClock(), calendar: actions.calendar }) === 'feed') actions.feed?.();
        return;
      }
      if (!G) return;
      // Takvim yaprağı: dini günler takvimi (ui/takvim.js).
      if (actions.calendar && nx >= G.calX - 3 && nx <= G.calX + 11 && ny >= G.calY - 1 && ny <= G.calY + 10) { actions.calendar(); return; }
      if (nx >= G.clockX - 1 && nx <= G.clockX + 21 && ny >= G.clockY - 1 && ny <= G.clockY + 9) {
        dateUntil = sceneClock() + 4000;
        return;
      }
      const onBowl = nx >= G.bowlX - 2 && nx <= G.bowlX + 8 && ny >= G.wy1 - 8 && ny <= G.wy1 + 2;
      const onDeck = nx >= G.ttX - 1 && nx <= G.ttX + 12 && ny >= G.ttY - 4 && ny <= G.ttY + 3;
      wakeUntil = sceneClock() + (onBowl ? 5000 : 3500);
      const hx = env?.focusing ? G.deskCatX + 1 : G.wx1 - 13;
      const hy = env?.focusing ? G.dy - 10 : G.wy1 - 18;
      if (onDeck) {
        for (let i = 0; i < 3; i++) hearts.push({ g: 'note', x: G.ttX + 3 + i * 3, y: G.ttY - 6 - i * 2, life: 22 + i * 4, c: C.heart, vx: (i - 1) * 0.12 });
        return;
      }
      const onCat = nx >= hx - 7 && nx <= hx + 10 && ny >= hy - 3 && ny <= hy + 13;
      if (onCat || onBowl) hearts.push({ g: 'heart', x: hx, y: hy, life: 24, c: C.heart, vx: 0 });
      if (onBowl) {
        hearts.push({ g: 'heart', x: hx + 5, y: hy + 3, life: 20, c: C.heart, vx: 0.1 });
        actions.feed?.();
      }
    });

    // Oda ve sahneler saniyede 10, oyunlar 30 kare.
    // Kartlar görünmüyorsa (opt.sleeping: örtülü, kilitli, odakta çekilmiş) döngü durur, hiç kare çizilmez;
    // wake() kaldığı yerden sürdürür (sahneler kaçan kareleri hesaplamaz: zaman adımları sınırlı).
    // Hafif modda canlı sahne durgun kalır (saniyede bir kare: saat, gök); üstüne gelince, tıklayınca ya da tuşa
    // basınca birkaç saniye tam hızda canlanır.
    let timer = null, liveUntil = 0, ticks = 0;
    const CALM_MS = 1000, LIVE_MS = 6000;
    // Dokunuş: döngüden hemen canlıya geçer (hafif modun durgun sahnesi de canlanır).
    const poke = () => {
      const wasLive = live();
      interactUntil = Date.now() + INTERACT_MS;
      const calm = lite && Date.now() >= liveUntil;
      liveUntil = Date.now() + LIVE_MS;
      if ((calm || !wasLive) && timer) { clearTimeout(timer); timer = setTimeout(loop, 0); }
    };
    // Bir karedeki hata döngüyü durdurmasın. Günlüğe yığının ilk satırları gider: konsol satırı burayı gösterir,
    // asıl yer (hangi sahne, hangi satır) yığında.
    const safeDraw = () => {
      try { frameDraw(); return true; } catch (e) { console.error(`${look.scene}: ${String(e?.stack || e).split('\n').slice(0, 4).map((x) => x.trim()).join(' | ')}`); return false; }
    };

    // ── Döngü (GIF gibi): sahne arka planda ileri sarılarak LOOP_S + FADE_S saniye kaydedilir (her turda ~8 ms'lik
    // parçalar, sayfa takılmasın), sonra kayıt döner; son FADE_S saniye başa karışarak bağlanır (dikiş görünmez).
    // Sahnenin görünüşünü değiştiren bir şey olunca (dakika: saat, hava, odak, müzik, süs, boyut, ayar) yeniden
    // kaydedilir. Oynatırken sahne hiç hesaplanmaz: her kare yalnız hazır görüntünün tuvale büyütülmesi.
    const LOOP_S = 5, FADE_S = 1, PLAY_FPS = 12, BUDGET_MS = 8;
    function clipKey() {
      const r = read();
      const s = r.state;
      const b = measure();
      if (!s || !b.width || !b.height || canvas.parentElement?.hidden) return null;
      const st = s.settings || {};
      const d = new Date();
      const cover = r.cover ? `${r.cover.naturalWidth}x${r.cover.naturalHeight}:${r.cover.src.length}` : '';
      return JSON.stringify([b.width, b.height, devicePixelRatio, st.pixelScene, st.roomView, st.roomColor, st.catCoat, st.pixelFrame,
        st.pixelWalker, st.arenaFighter, st.arenaStage, d.getHours(), d.getMinutes(), kindOf(s.weather), s.weather?.sunrise,
        s.weather?.sunset, s.focus?.phase, !!s.focus?.running, s.focus?.week, s.media?.status === 'Playing', cover, r.acc, s.decor,
        (s.dates || []).find((x) => x.left >= 0)?.left, (s.settings?.hidden || []).includes('dini'), s.room, s.rewards, s.focusTotal?.count, s.cat?.fedAt, s.classes?.weekEnd?.key,
        r.matchDay, r.cheer?.key, r.focusScene, !!s.lite, opt.once ? '' : ccMode(s.cc, Date.now())]);
    }
    function startRec(k) {
      rec = { key: k, frames: [], t: Math.max(recEnd, sceneClock()), step: 0, total: 0, tries: 0 };
    }
    let playDue = 0; // döngünün bir sonraki karesinin zamanı (performance.now)
    let recEnd = 0; // kayıt zamanı geriye gitmesin (sahneler önceki kareden geçen süreye bakar)
    let recFailAt = 0;
    function recordSome() {
      const end = performance.now() + BUDGET_MS;
      while (rec && performance.now() < end) {
        simNow = rec.t;
        const ok = safeDraw();
        simNow = 0;
        if (!rec.step) {
          const fps = look.scene !== 'oda' && sc?.fps ? sc.fps : 10;
          rec.step = 1000 / Math.min(PLAY_FPS, fps);
          rec.total = Math.round(((LOOP_S + FADE_S) * 1000) / rec.step);
        }
        rec.t += rec.step;
        // Çizilemiyor (sahne hatası, kart gizli): kayıt bırakılır, 30 sn canlı çizilip sonra yeniden denenir.
        if (!ok || ++rec.tries > rec.total * 2) { rec = null; recFailAt = Date.now(); return; }
        if (rec.frames.length >= rec.total) finishRec();
      }
    }
    function finishRec() {
      const { frames, step, key: k } = rec;
      recEnd = rec.t;
      rec = null;
      offBase = Math.max(clockOff(), recEnd - Date.now());
      offAt = Date.now();
      const w = frames[0].width, h = frames[0].height;
      if (frames.some((f) => f.width !== w || f.height !== h)) return; // kayıt sırasında boyut değişti
      const X = Math.round((FADE_S * 1000) / step), L = frames.length - X;
      const out = frames.slice(0, L);
      for (let i = 0; i < X; i++) {
        const a = frames[L + i].data, b = frames[i].data, t = i / X;
        const m = new ImageData(w, h), o = m.data;
        for (let j = 0; j < o.length; j++) o[j] = a[j] + (b[j] - a[j]) * t;
        out[i] = m;
      }
      // Oynatma karışmamış ilk kareden başlar: canlıdan dönüşte sahne kaldığı yerden ~1 sn ileride sürer.
      clip = { key: k, frames: out, step, i: X % out.length, W: w, H: h };
      playDue = 0;
    }
    function playClip() {
      const f = clip.frames[clip.i];
      clip.i = (clip.i + (lite ? 2 : 1)) % clip.frames.length;
      if (native.width !== f.width || native.height !== f.height) { native.width = f.width; native.height = f.height; }
      native.getContext('2d').putImageData(f, 0, 0);
      present(f.width, f.height);
    }

    const loop = () => {
      timer = null;
      if (opt.sleeping?.()) return;
      ticks++;
      // Canlı: her kare hesaplanır, tıklanır. Eski döngü saklanır; dokunuş bitince değişen bir şey yoksa hemen o oynar.
      if (live() || Date.now() - recFailAt < 30000) {
        rec = null;
        safeDraw();
        const step = look.scene !== 'oda' && sc?.fps ? 1000 / sc.fps : 100;
        timer = setTimeout(loop, lite && Date.now() >= liveUntil ? Math.max(step, CALM_MS) : step);
        return;
      }
      const k = clipKey();
      if (k == null) { timer = setTimeout(loop, 500); return; }
      if (k !== clip?.key && k !== rec?.key) startRec(k);
      if (rec) recordSome();
      // Kayıt sürerken döngü 16 ms'de bir döner: eski döngü her turda değil, kendi kare hızında ilerler
      // (yoksa her yeniden kayıtta — dakika başı, hava, uyanış — yağmur/kar birkaç saniye 5 kat hızlanıyordu).
      if (clip) {
        const t = performance.now();
        if (t >= playDue - 4) { playClip(); playDue = t + clip.step * (lite ? 2 : 1); }
      }
      // Kayıt sürerken sık (parça parça), oynarken döngünün kare hızında (hafif modda yarısı, kare atlanır).
      timer = setTimeout(loop, rec ? 16 : clip ? clip.step * (lite ? 2 : 1) : 500);
    };
    const wake = () => { if (!timer) timer = setTimeout(loop, 0); };
    timer = setTimeout(loop, 100); // ilk kare de bir sonraki turda: çağıran sayfa start()'tan sonra hazırlığını bitirsin
    for (const ev of ['pointerenter', 'pointermove', 'pointerdown']) canvas.addEventListener(ev, poke, { passive: true });
    document.addEventListener('keydown', (ev) => { if (look.scene !== 'oda' && KEYMAP[ev.key] && !typing()) poke(); });
    // Oyunlar fareyi izleyebilir (tuğla kırmada raket).
    canvas.addEventListener('mousemove', (ev) => {
      if (!live() || look.scene === 'oda' || !sc?.move) return;
      const dpr = devicePixelRatio;
      sc.move(Math.floor((ev.offsetX * dpr - OX) / S) - F, Math.floor((ev.offsetY * dpr - OY) / S) - F, sceneClock());
    });
    canvas.addEventListener('mouseleave', () => { if (look.scene !== 'oda') { sc?.move?.(null, null, sceneClock()); sc?.press?.(false); } });
    // Klavye: oklar / WASD yön, Boşluk ve Enter eylem. Bir yazı kutusundayken (klasör ara, not) oyuna gitmez.
    const KEYMAP = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right', ' ': 'act', Enter: 'act' };
    const typing = () => { const el = document.activeElement; return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)); };
    for (const [type, down] of [['keydown', true], ['keyup', false]]) {
      document.addEventListener(type, (ev) => {
        const k = KEYMAP[ev.key];
        if (!k || !live() || look.scene === 'oda' || !sc?.key || typing() || ev.ctrlKey || ev.altKey || ev.metaKey) return;
        if (sc.key(k, down, sceneClock(), ev.repeat)) ev.preventDefault();
      });
    }
    // Basılı tutma (balık avında bölgeyi yükseltir).
    canvas.addEventListener('mousedown', () => { if (live() && look.scene !== 'oda') sc?.press?.(true); });
    canvas.addEventListener('mouseup', () => { if (live() && look.scene !== 'oda') sc?.press?.(false); });
    // frames: gösterilen kare sayısı (canlıda çizilen, döngüde oynatılan); recording: döngü kaydı sürüyor mu.
    return { redraw: () => { key = ''; clip = null; }, wake, poke, frames: () => ticks, recording: () => !!rec, live, loopKey: () => [clipKey(), clip?.key || null, clip?.frames.length || 0] };
  }

  window.PixelRoom = { start, kindOf, plantStage, views: VIEWS, colors: Object.keys(ROOM_COLORS), coats: Object.keys(CAT_COATS), scenes: SCENES, kit: KIT, coatOf: (id) => CAT_COATS[id] || CAT_COATS.kara, skyAt };
})();
