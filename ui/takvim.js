// Pixel takvim (3.86): pixel kartın üstüne açılan, sahnelerle aynı iri pikselde çizilmiş aylık duvar takvimi.
// Her günde hicri tarih, kandiller (altın nokta), bayramlar (yeşil), Ramazan (mor), sünnet oruç günleri (turkuaz rakam).
// Güne tıklayınca sağda o günün bilgisi; oklar / tekerlek / ←→ ay değiştirir, Esc ya da X kapatır.
// Açılış: pixel karttaki takvim düğmesi, odadaki/sahnedeki takvim yaprağı ya da Dini günler kartındaki "Takvim".
// Veri ui/dini.js'ten (window.Dini). Zemin, çizgiler, işaretler iri pikselde; yazılar (3.86.1) pixel yazı değil,
// kartların yazı tipiyle tuvale keskin çizilir (Ömer: pixel yazı kötü duruyor).
(() => {
  const D = window.Dini, PS = window.PixelScenes?.lib, KIT = window.PixelRoom?.kit;
  if (!D || !PS || !KIT) return;
  const { hex, mix } = PS;
  const en = () => window.MasaLang?.get?.() === 'en';
  const L = (tr, e) => (en() ? e : tr);

  const C = {
    paper: hex('#efe8d8'), paperLo: hex('#ddd2bb'), edge: hex('#c9bfa9'), ink: hex('#2a2331'), dim: hex('#8a8396'),
    head: hex('#c0504d'), headLo: hex('#9c3c3a'), headInk: hex('#fbf3e4'),
    gold: hex('#d9962b'), goldInk: hex('#9a5c12'), teal: hex('#2f8f8a'), green: hex('#cfe6c4'), greenInk: hex('#3f7a37'),
    ram: hex('#e2d6f0'), ramInk: hex('#6b4b9a'), red: hex('#b8403c'), hover: hex('#e3d8c0'),
  };
  const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const WDAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const WDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const HEAD = [['P', 'M'], ['S', 'T'], ['Ç', 'W'], ['P', 'T'], ['C', 'F'], ['C', 'S'], ['P', 'S']];
  const EV_EN = {
    ucaylar: 'Three holy months begin', regaib: 'Night of Raghaib', mirac: 'Night of Miraj', berat: 'Night of Barat', ramazan: 'Ramadan begins',
    kadir: 'Night of Power', rarefe: 'Eve of Eid al-Fitr', rbayram: 'Eid al-Fitr', karefe: 'Day of Arafah', kbayram: 'Eid al-Adha',
    hicri: 'Islamic New Year', asure: 'Day of Ashura', mevlid: 'Mawlid',
  };
  const FAST_EN = { bayram: 'Eid, no fasting', ramazan: 'Ramadan fast', arefe: 'Arafah fast', asure: 'Ashura fast', biyz: 'White days fast', sevval: 'Shawwal fast', zilhicce: 'First days of Dhul Hijjah', haftalik: 'Mon/Thu fast', kandil: 'Holy night fast' };
  const evName = (e) => (en() ? `${EV_EN[e.id] || e.name}${e.day ? ` day ${e.day}` : ''}` : e.name);
  const clean = (s) => String(s).replace(/\s+/g, ' ').trim();

  let host = null, cv = null, g = null, buf = null, ops = [];
  let S = 2, W = 0, H = 0;
  let open = false, view = null, sel = null, hover = null, zones = [], born = 0, anim = 0, idle = null;
  const keyOf = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const todayKey = () => D.keyOf(new Date());

  function Buf(w, h) {
    const d = new Uint8ClampedArray(w * h * 4);
    const B = { w, h, d };
    B.set = (x, y, c) => {
      x = Math.floor(x); y = Math.floor(y);
      if (x < 0 || y < 0 || x >= w || y >= h || !c) return;
      const i = (y * w + x) * 4;
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    };
    B.rect = (x, y, rw, rh, c) => { for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) B.set(x + i, y + j, c); };
    return B;
  }

  // Yazı: boy tampon pikseli cinsinden büyük harf yüksekliği; tuvale kartların yazı tipiyle çizilir (paint).
  const FAMILY = () => getComputedStyle(document.body).fontFamily || 'sans-serif';
  const fontOf = (size, bold) => `${bold ? 600 : 500} ${Math.round(size * S * 1.42)}px ${FAMILY()}`;
  function textW(s, size = 4.4, bold = false) {
    g.font = fontOf(size, bold);
    return g.measureText(clean(s)).width / S;
  }
  // (B, KIT) eski imzayla uyum için; x, y sol üst köşe. Bitiş x'ini döndürür.
  function text(B, KIT0, s, x, y, c, size = 4.4, bold = false) {
    ops.push({ s: clean(s), x, y: y + size, c, size, bold });
    return x + textW(s, size, bold);
  }

  // Satırlara böl (genişliğe göre, sözcük sözcük).
  function wrap(s, w, size = 4.4, bold = false) {
    const out = [];
    let line = '';
    for (const word of clean(s).split(' ')) {
      const t = line ? `${line} ${word}` : word;
      if (textW(t, size, bold) <= w || !line) line = t;
      else { out.push(line); line = word; }
    }
    if (line) out.push(line);
    return out;
  }

  function measure() {
    const r = host.getBoundingClientRect();
    const dpr = devicePixelRatio || 1;
    const em = parseFloat(getComputedStyle(host).fontSize) || 16;
    S = Math.max(2, Math.round((Math.min(r.height, em * 13) * dpr) / 60));
    const cw = Math.round(r.width * dpr), ch = Math.round(r.height * dpr);
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    W = Math.ceil(cw / S); H = Math.ceil(ch / S);
  }

  function arrow(B, x, y, dir, c) {
    for (let j = 0; j < 5; j++) {
      const n = 3 - Math.abs(j - 2);
      for (let i = 0; i < n; i++) B.set(dir < 0 ? x + 2 - i : x + i, y + j, c);
    }
  }

  function draw() {
    if (!open) return;
    measure();
    const B = (buf = Buf(W, H));
    zones = [];
    ops = [];
    const zone = (x, y, w, h, fn, id) => zones.push({ x, y, w, h, fn, id });
    B.rect(0, 0, W, H, C.paper);
    for (let x = 0; x < W; x++) B.set(x, H - 1, C.edge);

    // Başlık: ‹ Ay Yıl ›  …  hicri ay(lar)  X
    const [vy, vm] = view;
    const hb = 9;
    B.rect(0, 0, W, hb, C.head);
    for (let x = 0; x < W; x++) B.set(x, hb, C.headLo);
    for (const rx of [Math.round(W * 0.3), Math.round(W * 0.7)]) { B.set(rx, 0, C.ink); B.set(rx, 1, C.ink); }
    const hv = (id) => (hover === id ? C.paper : mix(C.headInk, C.head, 0.15));
    const title = clean(`${(en() ? MONTHS_EN : MONTHS)[vm]} ${vy}`);
    const canPrev = keyOf(vy, vm, 1) > D.FIRST, canNext = keyOf(vm === 11 ? vy + 1 : vy, (vm + 1) % 12, 1) < D.LAST;
    let x = 3;
    if (canPrev) { arrow(B, x, 2, -1, hv('prev')); zone(x - 2, 0, 7, hb, () => step(-1), 'prev'); }
    x += 6;
    text(B, KIT, title, x, 1.6, C.headInk, 5.4, true);
    x += textW(title, 5.4, true) + 3;
    if (canNext) { arrow(B, x, 2, 1, hv('next')); zone(x - 2, 0, 7, hb, () => step(1), 'next'); }
    const xEnd = x + 6;
    // Kapat (X)
    const cx = W - 7;
    for (let i = 0; i < 5; i++) { B.set(cx + i, 2 + i, hv('close')); B.set(cx + 4 - i, 2 + i, hv('close')); }
    zone(cx - 2, 0, 9, hb, close, 'close');
    // Hicri ay(lar): ayın ilk ve son gününün hicri ayı.
    const last = new Date(vy, vm + 1, 0).getDate();
    const h1 = D.hijri(keyOf(vy, vm, 1)), h2 = D.hijri(keyOf(vy, vm, last));
    const hs = [h1, h2].filter(Boolean);
    if (hs.length) {
      const a = hs[0], b = hs[hs.length - 1];
      const full = a.m === b.m ? `${a.name} ${a.y}` : a.y === b.y ? `${a.name} - ${b.name} ${b.y}` : `${a.name} ${a.y} - ${b.name} ${b.y}`;
      const mid = D.hijri(keyOf(vy, vm, 15));
      for (const t of [full, mid ? `${mid.name} ${mid.y}` : '']) {
        const tw = textW(t, 4.4);
        if (t && cx - 4 - tw >= xEnd) { text(B, KIT, t, cx - 4 - tw, 2.3, mix(C.headInk, C.head, 0.25), 4.4); break; }
      }
    }

    // Takvim ızgarası (pazartesi başlar).
    const gx = 2, gy = hb + 2, cw = 10;
    const first = (new Date(vy, vm, 1).getDay() + 6) % 7;
    const rows = Math.ceil((first + last) / 7);
    HEAD.forEach(([tr, e], i) => { const t = en() ? e : tr; text(B, KIT, t, gx + i * cw + (cw - 1 - textW(t, 3.6, true)) / 2, gy + 0.6, i >= 5 ? C.red : C.dim, 3.6, true); });
    const top = gy + 7;
    const ch = Math.max(6, Math.min(9, Math.floor((H - top - 1) / rows)));
    const today = todayKey();
    for (let d = 1; d <= last; d++) {
      const k = keyOf(vy, vm, d);
      const i = first + d - 1, col = i % 7, row = Math.floor(i / 7);
      const x0 = gx + col * cw, y0 = top + row * ch;
      const info = D.day(k);
      const isSel = k === sel, bay = info.events.some((e) => e.kind === 'bayram'), ram = info.hijri?.m === 9;
      let bg = bay ? C.green : ram ? C.ram : null;
      if (hover === k && !isSel) bg = bg ? mix(bg, C.ink, 0.08) : C.hover;
      if (isSel) bg = C.ink;
      if (bg) B.rect(x0, y0, cw - 1, ch - 1, bg);
      if (k === today && !isSel) {
        for (let q = 0; q < cw - 1; q++) { B.set(x0 + q, y0, C.head); B.set(x0 + q, y0 + ch - 2, C.head); }
        for (let q = 0; q < ch - 1; q++) { B.set(x0, y0 + q, C.head); B.set(x0 + cw - 2, y0 + q, C.head); }
      }
      const n = String(d);
      const sun = (info.fast?.kind === 'sunnet' || info.fast?.kind === 'nafile') && info.fast.id !== 'haftalik';
      const ink = isSel ? C.paper : bay ? C.greenInk : sun ? C.teal : col >= 5 ? C.red : C.ink;
      const fs = Math.min(4.8, ch - 2.2);
      text(B, KIT, n, x0 + (cw - 1 - textW(n, fs, true)) / 2, y0 + (ch - 1 - fs) / 2, ink, fs, true);
      // İşaretler: kandil (altın, sağ üst), önemli gün (kırmızı, sağ üst); sünnet oruç günlerinin rakamı turkuaz.
      const kan = info.events.some((e) => e.kind === 'kandil'), gun = info.events.some((e) => e.kind === 'gun' || e.kind === 'arefe');
      if (kan || gun) { const c = kan ? C.gold : C.red; B.set(x0 + cw - 3, y0, c); B.set(x0 + cw - 2, y0, c); B.set(x0 + cw - 2, y0 + 1, c); }
      zone(x0, y0, cw - 1, ch - 1, () => { sel = k; draw(); }, k);
    }

    // Sağda seçili günün bilgisi.
    const px = gx + 7 * cw + 3, pw = W - px - 3;
    if (pw >= 36) {
      for (let y = hb + 2; y < H - 2; y++) B.set(px - 2, y, C.edge);
      panel(B, px, hb + 2, pw, H - hb - 4);
    }
    paint();
  }

  function panel(B, x, y, w, h) {
    const k = sel || todayKey();
    const info = D.day(k);
    const [yy, mm, dd] = k.split('-').map(Number);
    const wd = new Date(yy, mm - 1, dd).getDay();
    const lines = [];
    const add = (s, c, bold = false) => { for (const l of wrap(s, w, 4.4, bold)) lines.push([l, c, bold]); };
    add(`${dd} ${(en() ? MONTHS_EN : MONTHS)[mm - 1]} ${(en() ? WDAYS_EN : WDAYS)[wd]}`, C.ink, true);
    if (info.hijri) add(`${info.hijri.d} ${info.hijri.name} ${info.hijri.y}`, C.teal);
    const isToday = k === todayKey();
    for (const e of info.events) add(e.kind === 'kandil' && isToday ? `${L('Bu gece', 'Tonight')} ${evName(e)}` : evName(e), e.kind === 'kandil' ? C.goldInk : e.kind === 'bayram' ? C.greenInk : C.red);
    if (info.night && !info.events.some((e) => e.kind === 'kandil')) add(`${L('Akşam', 'Evening')}: ${en() ? (info.night === 'Bayram gecesi' ? 'Eid night' : 'First tarawih') : info.night}`, C.goldInk);
    if (info.fast) {
      const f = info.fast;
      const name = en() ? FAST_EN[f.id] || f.name : f.name;
      const tag = f.kind === 'farz' ? L('farz', 'obligatory') : f.kind === 'sunnet' ? L('sünnet', 'sunnah') : f.kind === 'nafile' ? L('nafile', 'voluntary') : '';
      add(f.kind === 'haram' ? name : `${L('Oruç', 'Fast')}: ${name}${tag ? ` - ${tag}` : ''}`, f.kind === 'haram' ? C.red : f.kind === 'farz' ? C.ramInk : C.teal);
    }
    if (!en() && info.month && !info.events.length) add(info.month, C.dim);
    const max = Math.floor((h - 7) / 7);
    lines.slice(0, Math.max(1, max)).forEach(([l, c, bold], i) => text(B, KIT, l, x, y + 0.6 + i * 7, c, 4.4, bold));
    // Alt satır: başka aydaysan "Bugün", değilsen işaretlerin anlamı.
    const by = y + h - 5;
    const [vy, vm] = view;
    const t = new Date();
    if (vy !== t.getFullYear() || vm !== t.getMonth() || (sel && sel !== todayKey())) {
      const s = L('Bugüne dön', 'Today'), tw = textW(s, 4, true);
      text(B, KIT, s, x, by, hover === 'today' ? C.head : C.dim, 4, true);
      zones.push({ x: x - 1, y: by - 1, w: tw + 2, h: 7, fn: () => { const n = new Date(); view = [n.getFullYear(), n.getMonth()]; sel = null; draw(); }, id: 'today' });
    } else if (lines.length < max) {
      let lx = x;
      for (const [c, s] of [[C.gold, L('Kandil', 'Holy night')], [C.teal, L('Oruç', 'Fast')], [C.green, L('Bayram', 'Eid')]]) {
        B.rect(lx, by + 1, 3, 3, c);
        lx = text(B, KIT, s, lx + 5, by, C.dim) + 3;
        if (lx > x + w) break;
      }
    }
  }

  // Açılış: kâğıt yukarıdan aşağı iner (hareket azaltmada yok).
  function paint() {
    const img = new ImageData(buf.d, W, H);
    const tmp = paint.cv || (paint.cv = document.createElement('canvas'));
    tmp.width = W; tmp.height = H;
    tmp.getContext('2d').putImageData(img, 0, 0);
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, cv.width, cv.height);
    const t = Math.min(1, (performance.now() - born) / 220);
    const k = 1 - (1 - t) ** 3;
    const rows = Math.max(1, Math.round(H * k));
    g.drawImage(tmp, 0, 0, W, rows, 0, 0, W * S, rows * S);
    // Yazılar tam çözünürlükte, kâğıdın indiği yere kadar.
    g.save();
    g.beginPath(); g.rect(0, 0, W * S, rows * S); g.clip();
    g.textBaseline = 'alphabetic';
    for (const o of ops) {
      g.font = fontOf(o.size, o.bold);
      g.fillStyle = `rgb(${o.c[0]},${o.c[1]},${o.c[2]})`;
      g.fillText(o.s, Math.round(o.x * S), Math.round(o.y * S));
    }
    g.restore();
    if (t < 1) { cancelAnimationFrame(anim); anim = requestAnimationFrame(paint); }
  }

  function step(n) {
    let [y, m] = view;
    m += n;
    if (m < 0) { m = 11; y--; }
    if (m > 11) { m = 0; y++; }
    if (keyOf(y, m, new Date(y, m + 1, 0).getDate()) < D.FIRST || keyOf(y, m, 1) >= D.LAST) return;
    view = [y, m];
    draw();
  }

  const at = (ev) => {
    const r = cv.getBoundingClientRect();
    const dpr = devicePixelRatio || 1;
    const x = Math.floor(((ev.clientX - r.left) * dpr) / S), y = Math.floor(((ev.clientY - r.top) * dpr) / S);
    return zones.find((z) => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h) || null;
  };
  function touch() {
    clearTimeout(idle);
    idle = setTimeout(close, 120000); // 2 dk dokunulmazsa sahne geri gelir
  }

  function build() {
    cv = document.createElement('canvas');
    cv.className = 'pix-cal';
    cv.setAttribute('role', 'dialog');
    cv.setAttribute('aria-label', L('Dini günler takvimi', 'Islamic calendar'));
    cv.tabIndex = -1;
    g = cv.getContext('2d');
    cv.addEventListener('click', (ev) => { touch(); const z = at(ev); if (z) z.fn(); });
    cv.addEventListener('mousemove', (ev) => {
      const z = at(ev);
      const id = z ? z.id : null;
      cv.style.cursor = z ? 'pointer' : 'default';
      if (id !== hover) { hover = id; draw(); }
    });
    cv.addEventListener('mouseleave', () => { if (hover) { hover = null; draw(); } });
    cv.addEventListener('wheel', (ev) => { ev.preventDefault(); touch(); step(ev.deltaY > 0 ? 1 : -1); }, { passive: false });
    document.addEventListener('keydown', (ev) => {
      if (!open) return;
      if (ev.key === 'Escape') { ev.stopPropagation(); close(); } else if (ev.key === 'ArrowLeft') step(-1);
      else if (ev.key === 'ArrowRight') step(1);
    }, true);
    new ResizeObserver(() => { if (open) draw(); }).observe(host);
  }

  function show(at0) {
    host = host || document.getElementById('pix');
    if (!host || host.hidden) return false;
    if (!cv) build();
    if (open) { close(); return true; }
    const n = new Date();
    view = [n.getFullYear(), n.getMonth()];
    sel = at0 || null;
    if (sel) { const [y, m] = sel.split('-').map(Number); view = [y, m - 1]; }
    open = true;
    hover = null;
    born = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : performance.now();
    host.append(cv);
    host.classList.add('cal-open');
    draw();
    touch();
    cv.focus({ preventScroll: true });
    return true;
  }
  function close() {
    if (!open) return;
    open = false;
    clearTimeout(idle);
    cancelAnimationFrame(anim);
    cv.remove();
    host.classList.remove('cal-open');
  }

  window.PixelCal = { open: show, close, isOpen: () => open, redraw: () => open && draw() };
})();
