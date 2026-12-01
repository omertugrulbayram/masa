// Gizle düğmesinin tarzları (kartlar sayfası + ayarlar ortak): ad, açıklama, düğme simgesi (SVG içi) ve kartlar
// gizliyken masaüstünde kalan, tıklayınca kartları geri getiren 11×11 pixel işaret (kareler + renkler + sıra).
// Animasyonların kendisi scene.js'te (HOLE_FX).
(() => {
  const STYLES = [
    ['karadelik', 'Kara delik', 'Kartlar sarmalla kara deliğe çekilir, geriye bir yıldız kalır'],
    ['toz', 'Toz', 'Kartlar pixel toza dönüşüp rüzgârla dağılır, dönünce tozdan kurulur'],
    ['deste', 'İskambil', 'Kartlar desteye toplanır, tıklayınca ters dönerek dağıtılır'],
    ['tv', 'Eski televizyon', 'Kartlar kapanan tüplü ekran gibi çizgiye, sonra noktaya iner'],
    ['kopuk', 'Köpük', 'Kartlar baloncuk olup yukarı süzülür, dönüşte yerinde patlar'],
    ['domino', 'Domino', 'Kartlar sırayla devrilir, dönüşte tek tek dikilir'],
  ];
  const TITLES = {
    karadelik: 'Masaüstünü kara deliğe al',
    toz: 'Kartları toza çevir',
    deste: 'Kartları desteye topla',
    tv: 'Kartları televizyon gibi kapat',
    kopuk: 'Kartları köpüğe çevir',
    domino: 'Kartları domino gibi devir',
  };
  const ICONS = {
    karadelik: '<circle class="fill" cx="12" cy="12" r="3.2"/><path d="M12 5.6a6.4 6.4 0 0 1 6.4 6.4M12 18.4A6.4 6.4 0 0 1 5.6 12M18.6 6.2a9 9 0 0 1 1.9 7.6M5.4 17.8a9 9 0 0 1-1.9-7.6"/>',
    toz: '<rect class="fill" x="4" y="10" width="4.4" height="4.4"/><rect class="fill" x="10.6" y="7" width="3.2" height="3.2"/><rect class="fill" x="11" y="14" width="2.8" height="2.8"/><rect class="fill" x="16" y="10.4" width="2.2" height="2.2"/><rect class="fill" x="19" y="15" width="1.6" height="1.6"/><rect class="fill" x="17.4" y="5.6" width="1.6" height="1.6"/>',
    deste: '<rect x="9" y="3.5" width="10" height="13.5" rx="2"/><rect x="5" y="7" width="10" height="13.5" rx="2"/><path d="M10 11.6l-1.6 1.8 1.6 1.8 1.6-1.8z"/>',
    tv: '<rect x="3.5" y="7.5" width="17" height="12" rx="2.5"/><path d="M8.5 3.5l3.5 4 3.5-4"/><path d="M8 13.5h8"/>',
    kopuk: '<circle cx="10" cy="13.5" r="6"/><circle cx="18.2" cy="6.2" r="2.6"/><path d="M7.4 11.6a3.2 3.2 0 0 1 2.4-2"/>',
    domino: '<rect x="3.5" y="6" width="6.5" height="13" rx="1.4"/><rect x="13" y="6" width="6.5" height="13" rx="1.4" transform="rotate(20 16.25 19)"/><circle class="fill" cx="6.75" cy="9.4" r="1"/><circle class="fill" cx="6.75" cy="15.6" r="1"/>',
  };
  const up = (rows) => [...rows.slice(1), '...........'];
  const BUBBLE = ['...........', '...cccc....', '..c....c...', '.c.WW...c..', '.c.W....c..', '.c......c..', '.c......c..', '..c....c...', '...cccc..b.', '........b.b', '.........b.'];
  const DOMINO = ['...ddddd...', '...dWWWd...', '...dkWkd...', '...dWWWd...', '...dkWkd...', '...ddddd...', '...dWWWd...', '...dWkWd...', '...dWWWd...', '...dWWWd...', '...ddddd...'];
  const DECK = ['...lllllll.', '...ldddddl.', '.WWWWWWWdl.', '.WwwrwwWdl.', '.WwrrrwWdl.', '.WrrrrrWdl.', '.WwrrrwWdl.', '.WwwrwwWdl.', '.WwwwwwWll.', '.WwwwwwW...', '.WWWWWWW...'];
  const TV = ['...........', '...a...a...', '....a.a....', '.bbbbbbbbb.', '.bsssssbkb.', '.bssWssbbb.', '.bsssssbkb.', '.bsssssbbb.', '.bbbbbbbbb.', '..b.....b..', '...........'];
  const TOKENS = {
    karadelik: {
      pal: { o: '#ff9a3a', y: '#ffd27a', W: '#fffaf0', w: '#fff1d6', d: '#8a7ac8' },
      frames: [
        ['.....o.....', '.....y.....', '.....y.....', '....yWy....', '...yWWWy...', 'oyyWWWWWyyo', '...yWWWy...', '....yWy....', '.....y.....', '.....y.....', '.....o.....'],
        ['...........', '.....o.....', '.....y.....', '....yWy....', '...ywWwy...', '.oyWWWWWyo.', '...ywWwy...', '....yWy....', '.....y.....', '.....o.....', '...........'],
        ['...........', '...........', '.....o.....', '.....y.....', '....yWy....', '..oyWWWyo..', '....yWy....', '.....y.....', '.....o.....', '...........', '...........'],
        ['...........', '..d.....d..', '.....o.....', '.....y.....', '....yWy....', '..oyWWWyo..', '....yWy....', '.....y.....', '.....o.....', '..d.....d..', '...........'],
      ],
      seq: [0, 0, 0, 1, 2, 3, 2, 1],
    },
    toz: {
      pal: { a: '#ffffff', W: '#fffaf0', d: '#c8b8ff', b: '#9ab0ff', c: '#e9e4ff' },
      frames: [
        ['...........', '.....b.....', '..a.....a..', '....dad....', '.b.daWad...', '...aWWWa.c.', '....daWd...', '..c..d...b.', '.......a...', '...b.......', '...........'],
        ['...........', '........b..', '.a.........', '....dad..a.', '...daWad...', '.c.aWWWa...', '...daWad.b.', '....dad....', '.b.....c...', '.....a.....', '...........'],
      ],
      seq: [0, 0, 1, 1],
    },
    deste: {
      pal: { W: '#fffaf0', w: '#f1ecff', r: '#e8603a', o: '#ff9a3a', l: '#c8b8ff', d: '#8a7ac8' },
      frames: [DECK, DECK.map((r) => r.replace(/r/g, 'o'))],
      seq: [0, 0, 0, 1],
    },
    tv: {
      pal: { a: '#c8b8ff', b: '#8a7ac8', s: '#1a1630', k: '#ffd27a', W: '#fffaf0' },
      frames: [TV, TV.map((r) => r.replace('W', 's'))],
      seq: [0, 0, 0, 1, 0, 1],
    },
    kopuk: {
      pal: { c: '#9ab0ff', W: '#ffffff', b: '#c8b8ff' },
      frames: [BUBBLE, up(BUBBLE)],
      seq: [0, 0, 1, 1],
    },
    domino: {
      pal: { d: '#8a7ac8', W: '#fffaf0', k: '#1a1630' },
      frames: [DOMINO, DOMINO.map((r, i) => (i < 3 ? `.${r.slice(0, 10)}` : r))],
      seq: [0, 0, 0, 1],
    },
  };
  const ids = STYLES.map(([id]) => id);
  const pick = (id) => (ids.includes(id) ? id : 'karadelik');
  // İşareti 11×11 tuvale çizer (kare sırası `n`).
  function paint(g, id, n) {
    const t = TOKENS[pick(id)], f = t.frames[t.seq[n % t.seq.length]];
    g.clearRect(0, 0, 11, 11);
    f.forEach((row, y) => [...row].forEach((ch, x) => { if (t.pal[ch]) { g.fillStyle = t.pal[ch]; g.fillRect(x, y, 1, 1); } }));
  }
  window.MasaHoles = { STYLES, TITLES, ICONS, TOKENS, pick, paint };
})();
