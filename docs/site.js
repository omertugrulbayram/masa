// Tanıtım sitesi: Masa'nın kendi çizim kodu (app/, npm run site ile ui/'dan kopyalanır) burada canlı çalışır.
// Duvar kağıdı window.Flow.render, pixel oda ve sahneler window.PixelRoom.start. Uygulamanın pencerelere gönderdiği
// durum nesnesinin küçük bir taklidi (state) yeterli.
(function () {
  const $ = (id) => document.getElementById(id);
  const C = window.MASA_COUNTS || {};
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pad = (n) => String(n).padStart(2, '0');
  const hm = (min) => `${pad(Math.floor(min / 60) % 24)}:${pad(Math.floor(min % 60))}`;
  const heroState = {
    settings: { pixelScene: 'oda', roomView: 'sehir', roomColor: 'mor', catCoat: 'kara', pixelFrame: 'yok', pixelWalker: 'kedi' },
    weather: { code: 0, isDay: true, temp: 12 }, dates: [{ title: 'Vize haftası', left: 12 }], focus: {}, cat: { fedAt: Date.now() }, classes: {},
    media: { status: 'Playing', title: 'Gece Yarısı Treni', artist: 'Kuzey Işıkları' }, cc: [],
  };

  // ── Paylaşılan görünüm bağlantısı (#g=MASA-…)
  {
    const m = location.hash.match(/^#g=(MASA[-0-9A-Za-z]{4,40})$/i);
    if (m) {
      const code = m[1].toUpperCase();
      $('sharedCode').textContent = code;
      $('sharedOpen').href = `masa://gorunum/${code}`;
      $('shared').hidden = false;
    }
  }

  // ── Üst çubuk kayınca camlaşır
  const top = $('top');
  const onScroll = () => top.classList.toggle('solid', scrollY > 30);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // ── Kaydırınca belirme: aynı kaptaki öğeler sırayla gelir
  const seen = new IntersectionObserver((list) => {
    for (const e of list) if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); }
  }, { rootMargin: '0px 0px -8% 0px' });
  const groups = new Map();
  for (const el of document.querySelectorAll('.rv')) {
    const k = el.parentElement;
    const i = groups.get(k) || 0;
    groups.set(k, i + 1);
    el.style.setProperty('--d', `${Math.min(i, 8) * 0.07}s`);
    seen.observe(el);
  }

  // Görünürlük: canlı çizimler yalnız ekrandayken çalışır.
  const vis = new Map();
  // Ekrana girince onShow çağrılır: PixelRoom uykudayken (sleeping) döngüsünü durdurur, wake() ile sürer.
  const shows = new Map();
  const visObs = new IntersectionObserver((list) => {
    for (const e of list) { vis.set(e.target, e.isIntersecting); if (e.isIntersecting) shows.get(e.target)?.(); }
  }, { rootMargin: '120px' });
  const watch = (el, onShow) => { vis.set(el, false); if (onShow) shows.set(el, onShow); visObs.observe(el); return () => vis.get(el) && !document.hidden; };
  let heroRoom = null, playRoom = null;
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { heroRoom?.wake?.(); playRoom?.wake?.(); } });

  // ── Kahraman: gün boyu akan duvar kağıdı
  const WX = [[6, 'clear', 'Açık', 0], [10.5, 'part', 'Parçalı bulutlu', 2], [14, 'rain', 'Yağmurlu', 61], [17, 'cloud', 'Bulutlu', 3], [19.5, 'clear', 'Açık', 0], [23.5, 'snow', 'Karlı', 71]];
  const wxAt = (h) => { const x = ((h % 24) + 24) % 24; let r = WX[WX.length - 1]; for (const w of WX) if (x >= w[0]) r = w; if (x < 6) r = WX[WX.length - 1]; return r; };
  const partOf = (h) => (h < 5 ? 'gece' : h < 11 ? 'sabah' : h < 15 ? 'öğle' : h < 19 ? 'akşamüstü' : h < 22 ? 'akşam' : 'gece');
  const HERO_STYLES = ['ipek', 'dalga', 'yildiz', 'bogaz', 'tepe', 'retro'];
  const HERO_THEMES = ['dusk', 'aurora', 'ocean', 'rose', 'lavender', 'ember'];
  const heroOn = watch($('hero'), () => heroRoom?.wake?.());
  const wallA = $('wallA'), wallB = $('wallB');
  let front = wallA, hour = 7.5, dayNo = 0, paused = false;
  function sizeWall(c) {
    const s = Math.min(1, 1100 / innerWidth);
    const w = Math.round(innerWidth * s), h = Math.round(Math.max(innerHeight, 640) * s);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  }
  function drawWall(c, h) {
    sizeWall(c);
    const x = ((h % 24) + 24) % 24;
    const wx = wxAt(x);
    window.Flow.render(c.getContext('2d'), c.width, c.height, { hour: x, near: 0.2, heat: 0, theme: HERO_THEMES[dayNo % HERO_THEMES.length], style: HERO_STYLES[dayNo % HERO_STYLES.length], wx: wx[1], night: x < 6.5 || x >= 19, photo: null });
  }
  function heroTick() {
    const x = ((hour % 24) + 24) % 24;
    const wx = wxAt(x);
    $('dayText').textContent = `${hm(x * 60)} · ${partOf(x)} · ${wx[2]}`;
    $('dayChip').style.setProperty('--d', `${(x / 24) * 360}deg`);
    $('hWx').textContent = wx[2];
    $('hTemp').textContent = `${Math.round(9 + 7 * Math.sin(((x - 9) / 24) * Math.PI * 2))}°`;
    heroState.weather = { code: wx[3], isDay: x >= 6.5 && x < 19, temp: 12 };
  }
  if (window.Flow) {
    drawWall(front, hour);
    heroTick();
    if (!REDUCED) {
      setInterval(() => {
        if (paused || !heroOn()) return;
        const prev = Math.floor(hour / 24);
        hour += 0.5;
        if (Math.floor(hour / 24) !== prev) dayNo++;
        const back = front === wallA ? wallB : wallA;
        drawWall(back, hour);
        back.style.opacity = '1';
        front.style.opacity = '0';
        front = back;
        heroTick();
      }, 1700);
    }
    addEventListener('resize', () => drawWall(front, hour));
  }
  $('dayChip').addEventListener('click', () => { paused = !paused; $('dayChip').classList.toggle('paused', paused); });

  // ── Kahraman kartları: canlı oda, saat, sözler, Claude Code
  const beat = () => { const t = performance.now() / 500; return 0.35 + 0.5 * Math.max(0, Math.sin(t * Math.PI)) ** 6; };
  if (window.PixelRoom) heroRoom = window.PixelRoom.start($('heroRoom'), () => ({ state: heroState, level: beat() }), {}, { sleeping: () => !heroOn(), motion: () => 'canli' });
  const DAYS = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
  const clockTick = () => { const d = window.MasaClock ? window.MasaClock.real() : new Date(); $('hClock').textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}`; $('hDate').textContent = DAYS.format(d); };
  clockTick();
  setInterval(clockTick, 5000);
  const LYRICS = ['Şehir uyurken yollara düştük', 'Camlarda yağmur, aklımda sen', 'Bir bilet aldım yarına doğru', 'Işıklar kayar pencereden', 'Gece yarısı treni geçer'];
  let li = 0;
  if (!REDUCED) setInterval(() => {
    const el = $('hLyric');
    el.classList.add('out');
    setTimeout(() => { li = (li + 1) % LYRICS.length; el.textContent = LYRICS[li]; el.classList.remove('out'); }, 400);
  }, 3400);
  // Claude Code: çalışıyor → soru → bitti döngüsü (odadaki dizüstü de değişir).
  const CC = [['calisiyor', 'Çalışıyor · masa', 'Testleri çalıştırıyor'], ['calisiyor', 'Çalışıyor · masa', 'site.css düzenleniyor'], ['soru', 'Cevabını bekliyor', 'Hangi sahneyi koyalım?'], ['bitti', 'Bitti · masa', '4 dk sürdü · 23 araç']];
  let ci = 0;
  const ccTick = () => {
    const [st, title, text] = CC[ci];
    heroState.cc = [{ state: st, since: Date.now(), project: 'masa' }];
    document.querySelector('.c-cc b').textContent = title;
    $('hCc').textContent = text;
    ci = (ci + 1) % CC.length;
  };
  ccTick();
  setInterval(ccTick, 4200);

  // Derinlik: kartlar fareyle farklı hızda kayar; her kartın üstünde imleci izleyen ışık.
  const desk = $('desk');
  const cards = [...desk.querySelectorAll('.card')];
  if (!REDUCED) {
    $('hero').addEventListener('pointermove', (e) => {
      const r = desk.getBoundingClientRect();
      const nx = (e.clientX - (r.left + r.width / 2)) / innerWidth, ny = (e.clientY - (r.top + r.height / 2)) / innerHeight;
      for (const c of cards) {
        const d = Number(c.dataset.depth) || 1;
        c.style.setProperty('--px', `${(-nx * 26 * d).toFixed(1)}px`);
        c.style.setProperty('--py', `${(-ny * 20 * d).toFixed(1)}px`);
        const cr = c.getBoundingClientRect();
        c.style.setProperty('--mx', `${e.clientX - cr.left}px`);
        c.style.setProperty('--my', `${e.clientY - cr.top}px`);
      }
    });
  }

  // ── Kayan şerit
  {
    const words = ['Canlı duvar kağıdı', 'Kedili pixel oda', 'Senkron şarkı sözleri', 'Maç skorları', 'Sınav geri sayımı', 'Odak sayacı', 'Claude Code kartı', 'Ses mikseri', 'Abonelikler', 'Pencere yerleştirici', 'Klasör aç', 'Kilit saati', 'Masa özeti', 'Yılın pikselleri', `${C.scenes || 23} sahne`, `${C.games || 9} oyun`];
    const html = words.map((w) => `<span>${w}</span>`).join('');
    $('marquee').innerHTML = html + html;
  }

  // ── Canlı oda
  const SCENES = ['oda', 'kamp', 'akvaryum', 'tren', 'koi', 'uzay', 'pazar', 'balkon', 'kutuphane', 'denizalti', 'panorama', 'kervan', 'bahce', 'iskele', 'teraryum', 'karinca'];
  const GAMES = ['kosu', 'yilan', 'tugla', 'ucan', 'sayi', 'dovus', 'boss'];
  const VIEWS = { sehir: 'Şehir', deniz: 'Deniz feneri', dag: 'Karlı dağlar', orman: 'Çam ormanı', istanbul: 'İstanbul', kir: 'Kır', col: 'Çöl' };
  const WEATHERS = [['Açık', 0], ['Parçalı', 2], ['Bulutlu', 3], ['Yağmur', 61], ['Kar', 71], ['Fırtına', 95], ['Sis', 45]];
  const CATS = { kara: 'Kara', sarman: 'Sarman', tekir: 'Tekir', duman: 'Duman', beyaz: 'Beyaz', siyam: 'Siyam', alaca: 'Alaca' };
  const CCS = [['', 'Kapalı'], ['calisiyor', 'Çalışıyor'], ['soru', 'Soru soruyor'], ['bitti', 'Bitti']];
  const play = {
    settings: { pixelScene: 'oda', roomView: 'sehir', roomColor: 'mor', catCoat: 'kara', pixelFrame: 'yok', pixelWalker: 'kedi', arenaFighter: 'alp', arenaStage: 'sira' },
    weather: { code: 0, isDay: true, temp: 14, sunrise: null, sunset: null }, dates: [{ title: 'Vize', left: 12 }], focus: { week: 6 }, cat: { fedAt: Date.now() - 3 * 3600000 },
    classes: {}, media: { status: 'Playing', title: 'Gece Yarısı Treni', artist: 'Kuzey Işıkları' }, cc: [{ state: 'calisiyor', since: Date.now() }],
    focusTotal: { count: 40 }, rewards: null,
  };
  const names = C.scene || {};
  function chips(box, items, cur, onPick, cls = () => '') {
    box.replaceChildren(...items.map(([v, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `chip ${cls(v)}`.trim();
      b.textContent = label;
      b.classList.toggle('on', v === cur());
      b.setAttribute('aria-pressed', String(v === cur()));
      b.addEventListener('click', () => { onPick(v); for (const x of box.children) { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); } });
      return b;
    }));
  }
  const playOn = watch($('screen'), () => playRoom?.wake?.());
  const canvas = $('playRoom');
  if (window.PixelRoom) {
    playRoom = window.PixelRoom.start(canvas, () => ({ state: play, level: play.media ? beat() : 0 }), { feed: () => { play.cat.fedAt = Date.now(); }, party: () => {} }, { sleeping: () => !playOn(), motion: () => 'canli' });
  }
  chips($('cScene'), [...SCENES, ...GAMES].map((k) => [k, (names[k] || k).replace(/^Oyun: /, '')]), () => play.settings.pixelScene, (v) => {
    play.settings.pixelScene = v;
    $('gView').style.display = v === 'oda' ? '' : 'none';
    if (GAMES.includes(v)) canvas.focus({ preventScroll: true });
  }, (v) => (GAMES.includes(v) ? 'game' : ''));
  chips($('cView'), Object.entries(VIEWS), () => play.settings.roomView, (v) => { play.settings.roomView = v; });
  chips($('cWx'), WEATHERS.map(([l, c]) => [c, l]), () => play.weather.code, (v) => { play.weather.code = v; tint(); });
  chips($('cCat'), Object.entries(CATS), () => play.settings.catCoat, (v) => { play.settings.catCoat = v; });
  chips($('cCc'), CCS, () => play.cc[0]?.state || '', (v) => { play.cc = v ? [{ state: v, since: Date.now() }] : []; });
  const tIn = $('tIn');
  const nowMin = () => { const d = window.MasaClock ? window.MasaClock.real() : new Date(); return d.getHours() * 60 + d.getMinutes(); };
  tIn.value = String(nowMin() - (nowMin() % 5));
  const setTime = () => {
    const m = Number(tIn.value);
    window.MasaClock?.set(m);
    const h = m / 60;
    play.weather.isDay = h >= 6.5 && h < 19;
    $('tOut').textContent = hm(m);
    tint();
  };
  tIn.addEventListener('input', setTime);
  // Ekranın arkasındaki ışık saate ve havaya göre renk alır.
  function tint() {
    const h = Number(tIn.value) / 60, c = play.weather.code;
    const col = c >= 61 && c < 70 ? '120,170,255' : c >= 71 && c < 90 ? '220,230,255' : h < 6 || h >= 20 ? '120,110,255' : h < 9 ? '255,180,140' : h >= 17 ? '255,140,120' : '170,200,255';
    $('screen').style.setProperty('--tint', `rgba(${col},.22)`);
  }
  setTime();
  // Sahnenin kendi ipucu (sahneler canvas.title'a yazar).
  setInterval(() => { const t = canvas.title || ''; if ($('playHint').textContent !== t) $('playHint').textContent = t; }, 500);
  // Oyun tuşları sayfayı kaydırmasın.
  canvas.addEventListener('keydown', (e) => { if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault(); });

  // ── Sayaçlar
  const counter = new IntersectionObserver((list) => {
    for (const e of list) {
      if (!e.isIntersecting) continue;
      counter.unobserve(e.target);
      const end = Number(C[e.target.dataset.count]) || 0;
      if (REDUCED) { e.target.textContent = String(end); continue; }
      const t0 = performance.now();
      const step = (t) => { const k = Math.min(1, (t - t0) / 1400); e.target.textContent = String(Math.round(end * (1 - (1 - k) ** 3))); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    }
  }, { threshold: 0.6 });
  document.querySelectorAll('[data-count]').forEach((el) => counter.observe(el));

  // ── Duvar kağıdı galerisi
  const WALLS = ['ipek', 'dalga', 'tepe', 'kumul', 'topo', 'halka', 'isik', 'yildiz', 'pixel', 'sehir', 'retro', 'bogaz'].filter((k) => !window.Flow || window.Flow.styles.includes(k));
  const wnames = C.wall || {};
  let theme = 'karisik'; // her kutu başka bir renk temasında
  const wHour = $('wHour');
  const MIX = ['dusk', 'ocean', 'aurora', 'rose', 'ember', 'lavender', 'forest', 'flow', 'mint', 'sand', 'mono', 'dark'];
  wHour.value = '18';
  const tiles = WALLS.map((style) => {
    const t = document.createElement('div');
    t.className = 'wtile rv in';
    t.innerHTML = `<canvas></canvas><b>${wnames[style] || style}</b><small></small>`;
    $('wallGrid').append(t);
    return { el: t, style, c: t.querySelector('canvas'), h: null, timer: 0 };
  });
  const galleryOn = watch($('wallGrid'));
  const queue = [];
  function drawTile(tile, h) {
    const c = tile.c;
    const w = Math.round(Math.min(560, c.clientWidth * Math.min(devicePixelRatio || 1, 1.5))) || 480;
    const ht = Math.round(w * 9 / 16);
    if (c.width !== w) { c.width = w; c.height = ht; }
    const x = ((h % 24) + 24) % 24;
    const th = theme === 'karisik' ? MIX[tiles.indexOf(tile) % MIX.length] : theme;
    window.Flow.render(c.getContext('2d'), c.width, c.height, { hour: x, near: 0.2, heat: 0, theme: th, style: tile.style, wx: 'none', night: x < 6.5 || x >= 19, photo: null });
    tile.el.querySelector('small').textContent = hm(x * 60);
  }
  function drainQueue() {
    const t0 = performance.now();
    while (queue.length && performance.now() - t0 < 30) { const tile = queue.shift(); drawTile(tile, Number(wHour.value)); }
    if (queue.length) requestAnimationFrame(drainQueue);
  }
  function redrawAll() {
    if (!window.Flow) return;
    queue.length = 0;
    queue.push(...tiles);
    requestAnimationFrame(drainQueue);
    $('wOut').textContent = hm(Number(wHour.value) * 60);
  }
  let galleryDrawn = false;
  setInterval(() => { if (!galleryDrawn && galleryOn()) { galleryDrawn = true; redrawAll(); } }, 300);
  wHour.addEventListener('input', redrawAll);
  $('wOut').textContent = hm(18 * 60);
  chips($('cTheme'), [['karisik', 'Karışık'], ...Object.entries(C.theme || { dark: 'Koyu' })], () => theme, (v) => { theme = v; redrawAll(); });
  for (const tile of tiles) {
    tile.el.addEventListener('pointerenter', () => {
      if (REDUCED || !window.Flow) return;
      let h = Number(wHour.value);
      clearInterval(tile.timer);
      tile.timer = setInterval(() => { h += 0.5; drawTile(tile, h); }, 110);
    });
    tile.el.addEventListener('pointerleave', () => { clearInterval(tile.timer); drawTile(tile, Number(wHour.value)); });
  }

  // ── Hikâye: ortadaki adım görseli seçer
  const shots = [...$('shots').children], dots = [...$('dots').children], steps = [...document.querySelectorAll('.step')];
  const stepObs = new IntersectionObserver((list) => {
    for (const e of list) {
      if (!e.isIntersecting) continue;
      const i = Number(e.target.dataset.i);
      steps.forEach((s, k) => s.classList.toggle('on', k === i));
      shots.forEach((s, k) => s.classList.toggle('on', k === i));
      dots.forEach((s, k) => s.classList.toggle('on', k === i));
    }
  }, { rootMargin: '-45% 0px -45% 0px' });
  steps.forEach((s) => stepObs.observe(s));

  // ── İmleci izleyen ışık (kutular)
  document.addEventListener('pointermove', (e) => {
    const g = e.target.closest?.('.glow');
    if (!g) return;
    const r = g.getBoundingClientRect();
    g.style.setProperty('--mx', `${e.clientX - r.left}px`);
    g.style.setProperty('--my', `${e.clientY - r.top}px`);
  }, { passive: true });

  // ── Son bölüm: gece, yıldızlı gök
  const endC = $('endWall');
  const endOn = watch(endC);
  let endDrawn = false;
  setInterval(() => {
    if (endDrawn || !endOn() || !window.Flow) return;
    endDrawn = true;
    endC.width = Math.min(1400, innerWidth);
    endC.height = Math.round(endC.width * 0.42);
    window.Flow.render(endC.getContext('2d'), endC.width, endC.height, { hour: 22.5, near: 0.3, heat: 0, theme: 'dark', style: 'yildiz', wx: 'clear', night: true, photo: null });
  }, 400);
})();
