// Saat yüzleri: kilit saati (saat:dakika) ve tam ekran odak sayacı (dakika:saniye) aynı yüzü kullanır.
// settings.clockStyle: ince (eskisi), kalın, klasik (serif), flip (çevrilen kartlar), analog (kadran), pixel (LED nokta).
// Faces.render(el, style, v): v = { a: '12', b: '45', text?, frac?, h?, m?, s? }
//   a/b iki basamaklı iki grup; text verilirse düz yazı (ör. "Süre doldu"); analog saat h/m/s, sayaç frac (0..1) kullanır.
// Yüz yalnız değişen kısmını yeniler; flip kartı rakam değişince bir kez döner (sürekli animasyon yok).
(() => {
  const SVG = 'http://www.w3.org/2000/svg';
  const STYLES = ['ince', 'kalin', 'klasik', 'flip', 'analog', 'pixel'];
  const node = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const svg = (tag, attrs) => {
    const n = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };

  // 5x7 nokta yazı (pixel LED).
  const DOTS = {
    0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
    1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
    2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
    3: ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
    4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
    5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
    6: ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
    7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
    8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
    9: ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
    ':': ['.', '.', '#', '.', '#', '.', '.'],
  };

  function build(el, style) {
    el.replaceChildren();
    el.dataset.face = style;
    const parts = {};
    if (style === 'analog') {
      const s = svg('svg', { viewBox: '0 0 200 200', class: 'fc-dial' });
      s.append(svg('circle', { cx: 100, cy: 100, r: 96, class: 'fc-rim' }));
      for (let i = 0; i < 60; i++) {
        const big = i % 5 === 0;
        const a = (i / 60) * Math.PI * 2;
        const r0 = big ? 80 : 86;
        s.append(svg('line', { x1: 100 + Math.sin(a) * r0, y1: 100 - Math.cos(a) * r0, x2: 100 + Math.sin(a) * 91, y2: 100 - Math.cos(a) * 91, class: big ? 'fc-tick big' : 'fc-tick' }));
      }
      // Sayaçta kalan süre halkası (saat modunda boş).
      parts.ring = svg('circle', { cx: 100, cy: 100, r: 70, class: 'fc-ring', pathLength: 100, transform: 'rotate(-90 100 100)' });
      parts.hh = svg('line', { x1: 100, y1: 108, x2: 100, y2: 52, class: 'fc-hand h' });
      parts.mh = svg('line', { x1: 100, y1: 112, x2: 100, y2: 26, class: 'fc-hand m' });
      parts.sh = svg('line', { x1: 100, y1: 118, x2: 100, y2: 22, class: 'fc-hand s' });
      parts.mid = svg('text', { x: 100, y: 112, class: 'fc-mid', 'text-anchor': 'middle' }); // sayaçta ortadaki süre
      s.append(parts.ring, parts.hh, parts.mh, parts.sh, parts.mid, svg('circle', { cx: 100, cy: 100, r: 3.2, class: 'fc-pin' }));
      el.append(s);
    } else if (style === 'pixel') {
      parts.canvas = node('canvas', 'fc-led');
      el.append(parts.canvas);
    } else if (style === 'flip') {
      parts.cards = [];
      for (let i = 0; i < 4; i++) {
        if (i === 2) el.append(node('span', 'fc-sep', ':'));
        const c = node('span', 'fc-card');
        c.append(node('b', '', '0'));
        parts.cards.push(c);
        el.append(c);
      }
    } else {
      parts.a = node('span', 'fc-a');
      parts.b = node('span', 'fc-b');
      el.append(parts.a, node('span', 'colon', ':'), parts.b);
    }
    parts.text = node('span', 'fc-text');
    el.append(parts.text);
    el.faceParts = parts;
    return parts;
  }

  function led(canvas, text) {
    const h = canvas.clientHeight || 100;
    const dpr = devicePixelRatio || 1;
    const cols = [...text].reduce((n, ch) => n + (ch === ':' ? 1 : 5) + 1, -1);
    const dot = (h * dpr) / 7;
    canvas.width = Math.round(cols * dot);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${canvas.width / dpr}px`;
    const g = canvas.getContext('2d');
    const ink = getComputedStyle(canvas).color || '#fff';
    let x = 0;
    for (const ch of text) {
      const rows = DOTS[ch] || DOTS[0];
      rows.forEach((row, j) => [...row].forEach((v, i) => {
        g.globalAlpha = v === '#' ? 1 : 0.07;
        g.fillStyle = ink;
        g.beginPath();
        g.arc((x + i + 0.5) * dot, (j + 0.5) * dot, dot * 0.38, 0, Math.PI * 2);
        g.fill();
      }));
      x += (ch === ':' ? 1 : 5) + 1;
    }
    g.globalAlpha = 1;
  }

  function render(el, style, v) {
    style = STYLES.includes(style) ? style : 'ince';
    const parts = el.dataset.face === style && el.faceParts ? el.faceParts : build(el, style);
    el.classList.toggle('fc-is-text', v.text != null);
    parts.text.textContent = v.text ?? '';
    if (v.text != null) return;
    const digits = `${v.a}${v.b}`;
    if (style === 'analog') {
      const rot = (n, deg) => n.setAttribute('transform', `rotate(${deg} 100 100)`);
      const timer = v.frac != null;
      el.classList.toggle('fc-timer', timer);
      if (timer) {
        // Sayaç: halka kalan süreyi gösterir, ortada dakika:saniye.
        parts.ring.style.strokeDasharray = `${((1 - v.frac) * 100).toFixed(2)} 100`;
        parts.mid.textContent = `${v.a}:${v.b}`;
      } else {
        const h = v.h ?? Number(v.a), m = v.m ?? Number(v.b), s = v.s ?? 0;
        rot(parts.hh, ((h % 12) + m / 60) * 30);
        rot(parts.mh, (m + s / 60) * 6);
        rot(parts.sh, s * 6);
        parts.mid.textContent = '';
      }
      return;
    }
    if (style === 'pixel') {
      const t = `${v.a}:${v.b}`;
      if (parts.canvas.dataset.t !== t || parts.canvas.dataset.h !== String(parts.canvas.clientHeight)) {
        parts.canvas.dataset.t = t;
        parts.canvas.dataset.h = String(parts.canvas.clientHeight);
        led(parts.canvas, t);
      }
      return;
    }
    if (style === 'flip') {
      [...digits].forEach((d, i) => {
        const c = parts.cards[i];
        const b = c.firstChild;
        if (b.textContent === d) return;
        b.textContent = d;
        c.classList.remove('turn');
        void c.offsetWidth; // animasyonu yeniden başlat
        c.classList.add('turn');
      });
      return;
    }
    if (parts.a.textContent !== v.a) parts.a.textContent = v.a;
    if (parts.b.textContent !== v.b) parts.b.textContent = v.b;
  }

  window.Faces = { render, styles: STYLES };
})();
