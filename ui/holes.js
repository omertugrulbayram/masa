// Gizle düğmesinin tarzları (kartlar sayfası + ayarlar ortak): ad, açıklama, düğme simgesi (SVG içi) ve ayarlardaki
// seçeneklerde oynayan 11×11 pixel önizleme (kareler + renkler + sıra). Her tarzda kartlar gizlenince sağ üstte Masa logosu
// kalır; animasyonlar ve logo scene.js'te (HOLE_FX, STAR).
(() => {
  const STYLES = [
    ['cekmece', 'Çekmece', 'Kartlar sağ üstteki logoya kayıp çekilir, dönüşte yaylanarak çıkar'],
    ['dither', 'Dither', 'Kartlar damalı pixel desenle olduğu yerde erir, dönüşte aynı desenle belirir'],
    ['ucak', 'Kâğıt uçak', 'Her kart katlanıp kâğıt uçak olur, sağ üstteki logoya süzülür; dönüşte inip açılır'],
  ];
  const TITLES = {
    cekmece: 'Kartları çekmeceye kaldır',
    dither: 'Kartları pixel pixel erit',
    ucak: 'Kartları kâğıt uçak yap',
  };
  const ICONS = {
    cekmece: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M4 12h16M10 8h4M10 16h4"/>',
    dither: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><rect class="fill" x="7" y="7" width="3" height="3"/><rect class="fill" x="14" y="7" width="3" height="3"/><rect class="fill" x="10.5" y="10.5" width="3" height="3"/><rect class="fill" x="7" y="14" width="3" height="3"/><rect class="fill" x="14" y="14" width="3" height="3"/>',
    ucak: '<path d="M3.5 11.5L20.5 4l-5 16-4.2-6.3z"/><path d="M11.3 13.7L20.5 4"/>',
  };
  const up = (rows) => [...rows.slice(1), '...........'];
  const DRAWER = ['...........', '.ddddddddd.', '.dwwwwwwwd.', '.dwwwkwwwd.', '.dwwwwwwwd.', '.ddddddddd.', '.dwwwwwwwd.', '.dwwwkwwwd.', '.dwwwwwwwd.', '.ddddddddd.', '..d.....d..'];
  const DRAWER_OPEN = ['...........', '.ddddddddd.', '.dwwwwwwwd.', '.dwwwkwwwd.', '.dwwwwwwwd.', '.ddddddddd.', 'dddddddddd.', 'dwwwwwwwwd.', 'dwwwwkwwwd.', 'dddddddddd.', '..d.....d..'];
  // Dither işareti: sol yarısı dolu kart, sağ yarısı damalı; kareler arasında dama kayar.
  const ditherCard = (shift) => [...Array(11)].map((_, y) => [...Array(11)].map((__, x) => {
    if (y < 1 || y > 9 || x < 1 || x > 9) return '.';
    if (y === 1 && x <= 4) return 'o';
    if (x <= 4) return 'W';
    if (x <= 6) return (x + y + shift) % 2 ? 'W' : 'w';
    return (x + y + shift) % 2 ? 'w' : '.';
  }).join(''));
  const PLANE = ['...........', '.........W.', '.......WWW.', '.....WWwW..', '...WWwwW...', '.WWwwwW....', '...ddwW....', '....dW.....', '....d......', '..l........', 'l..........'];
  const TOKENS = {
    cekmece: {
      pal: { d: '#8a7ac8', w: '#fffaf0', k: '#ff9a3a' },
      frames: [DRAWER, DRAWER_OPEN],
      seq: [0, 0, 0, 0, 1, 1],
    },
    dither: {
      pal: { W: '#fffaf0', w: '#c8b8ff', o: '#ff9a3a' },
      frames: [ditherCard(0), ditherCard(1)],
      seq: [0, 0, 1, 1],
    },
    ucak: {
      pal: { W: '#fffaf0', w: '#e9e4ff', d: '#8a7ac8', l: '#c8b8ff' },
      frames: [PLANE, up(PLANE)],
      seq: [0, 0, 1, 1],
    },
  };
  const ids = STYLES.map(([id]) => id);
  const pick = (id) => (ids.includes(id) ? id : 'cekmece');
  // İşareti 11×11 tuvale çizer (kare sırası `n`).
  function paint(g, id, n) {
    const t = TOKENS[pick(id)], f = t.frames[t.seq[n % t.seq.length]];
    g.clearRect(0, 0, 11, 11);
    f.forEach((row, y) => [...row].forEach((ch, x) => { if (t.pal[ch]) { g.fillStyle = t.pal[ch]; g.fillRect(x, y, 1, 1); } }));
  }
  window.MasaHoles = { STYLES, TITLES, ICONS, TOKENS, pick, paint };
})();
