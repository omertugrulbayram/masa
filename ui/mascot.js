// Canavar: kartların altında yaşayan pixel arkadaş (Ayarlar → Kartlar → Canavar).
// Kareler PixelLab ile üretildi (ui/mascot-data.js, 64x64, her animasyon 9 kare: 0 = duruş, 1..8 hareket).
// Davranış: bekler (nefes + göz kırpma), açılışta ve tıklayınca el sallar, odak turu bitince zıplar,
// gece 00:00–07:00 arası uyur (tıklayınca uyanıp el sallar). Kartlar çekilince o da gizlenir (scene.css).
(function () {
  const FRAMES = window.MASCOT_FRAMES || {};
  const cv = document.createElement('canvas');
  cv.className = 'mascot';
  cv.width = 64; cv.height = 64;
  cv.hidden = true;
  cv.title = 'Tıkla, el sallasın';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  const cache = {}; // ad → animasyon → Image[]
  function imgs(name) {
    if (cache[name]) return cache[name];
    const src = FRAMES[name];
    if (!src) return null;
    const out = {};
    for (const a of Object.keys(src)) out[a] = src[a].map((u) => { const im = new Image(); im.src = u; return im; });
    cache[name] = out;
    return out;
  }

  let name = null; // seçili canavar (null: kapalı)
  let lite = false;
  let lastCount = null; // bütün zamanların odak turu: artınca sevinç
  let queue = []; // sıradaki kareler: { a: animasyon, f: kare, ms: süre }
  let mode = 'idle'; // idle | sleep
  let timer = null;
  let rect = null;
  let zt = 0; // uyku "z"lerinin evresi

  const night = () => { const h = new Date().getHours(); return h < 7; };
  const fps = () => (lite ? 5 : 8);
  const range = (a, b) => { const r = []; for (let i = a; a <= b ? i <= b : i >= b; i += a <= b ? 1 : -1) r.push(i); return r; };
  const push = (a, frames, ms) => { for (const f of frames) queue.push({ a, f, ms: ms || 1000 / fps() }); };

  // Kuyruk boşalınca: uyanıkken nefes döngüsü + rastgele bekleme, uykudayken son karelerde yavaş nefes.
  function refill() {
    if (mode === 'sleep') { push('sleep', [8, 7, 6, 7], 420); return; }
    push('idle', [...range(1, 8), ...range(7, 1)]);
    queue.push({ a: 'idle', f: 0, ms: 1200 + Math.random() * 2600 });
  }

  function play(kind) {
    queue = [];
    if (kind === 'wave') push('wave', range(0, 8));
    else if (kind === 'jump') { push('jump', range(0, 8)); push('jump', range(1, 8)); }
    else if (kind === 'sleep') push('sleep', range(0, 8), 260);
    else if (kind === 'wake') push('sleep', range(8, 0), 90);
    queue.push({ a: 'idle', f: 0, ms: 500 });
    kick();
  }

  function draw(a, f) {
    const set = imgs(name);
    const im = set?.[a]?.[f] || set?.idle?.[0];
    g.clearRect(0, 0, 64, 64);
    if (im?.complete) g.drawImage(im, 0, 0);
    else if (im) im.onload = () => draw(a, f);
    if (mode === 'sleep' && a === 'sleep' && f >= 6) drawZ();
  }

  // Uyurken başın üstünden süzülen iki küçük "z" (2 px'lik bloklarla, canavarın piksel ölçeğinde).
  const Z = ['111', '001', '010', '100', '111'];
  function drawZ() {
    zt = (zt + 1) % 12;
    for (const k of [0, 6]) {
      const p = (zt + k) % 12;
      const x = 44 + Math.round(p / 3) * 2, y = 18 - p * 1.5;
      g.globalAlpha = p < 9 ? 0.95 : 0.4;
      g.fillStyle = '#dfe9ff';
      Z.forEach((row, j) => [...row].forEach((c, i) => { if (c === '1') g.fillRect(x + i * 2, Math.round(y) + j * 2, 2, 2); }));
    }
    g.globalAlpha = 1;
  }

  function tick() {
    timer = null;
    if (!name || cv.hidden) return;
    if (!queue.length) refill();
    const step = queue.shift();
    draw(step.a, step.f);
    timer = setTimeout(tick, step.ms);
  }
  function kick() { if (!timer) tick(); }

  function wantMode() {
    const m = night() ? 'sleep' : 'idle';
    if (m === mode) return;
    mode = m;
    play(m === 'sleep' ? 'sleep' : 'wake');
  }

  cv.addEventListener('click', () => {
    if (!name) return;
    if (mode === 'sleep') { queue = []; push('sleep', range(8, 0), 90); push('wave', range(0, 8)); queue.push({ a: 'idle', f: 0, ms: 2500 }); push('sleep', range(0, 8), 260); kick(); return; }
    // El sallarken yeniden tıklanırsa sevinir.
    play(queue.some((s) => s.a === 'wave') ? 'jump' : 'wave');
  });

  // Durum geldikçe: seçim, hafif mod, odak turu sayacı.
  function sync(state) {
    const want = state?.settings?.mascot ?? 'ejderha';
    lite = !!state?.lite;
    const next = want !== 'yok' && FRAMES[want] ? want : null;
    if (next !== name) {
      name = next;
      queue = [];
      mode = night() ? 'sleep' : 'idle';
      if (name) {
        imgs(name);
        if (mode === 'sleep') play('sleep');
        else { queue.push({ a: 'idle', f: 0, ms: 900 }); push('wave', range(0, 8)); }
        kick();
      }
    }
    const count = state?.focusTotal?.count;
    if (typeof count === 'number') {
      if (lastCount != null && count > lastCount && name) play('jump');
      lastCount = count;
    }
    if (name) wantMode();
  }
  setInterval(() => { if (name) wantMode(); }, 60000);

  // Kartlar yerleşirken canavara ayrılan yükseklik (u: kartların yazı birimi, px).
  const sizeOf = (u) => { const dpr = devicePixelRatio || 1; return (32 * Math.max(2, Math.round((u * 5 * dpr) / 32))) / dpr; };
  const reserve = (u) => (name && !document.body.classList.contains('editing') ? sizeOf(u) + 4 : 0);

  // Kartların altına yerleşir: sağ sütundaki en alttaki kartın altında, sağ kenara yakın.
  // Ekranda yer yoksa ya da kapalıysa gizlenir. Tıklama alanı (ekran pikselinde değil, sayfa pikselinde) döner.
  function place(stack) {
    const cards = stack ? [...stack.children].filter((c) => c.classList.contains('glass') && !c.hidden && c.offsetHeight > 0) : [];
    let show = !!name && cards.length > 0;
    if (show) {
      const sr = stack.getBoundingClientRect();
      const bottom = Math.max(...cards.map((c) => c.getBoundingClientRect().bottom));
      const u = parseFloat(getComputedStyle(stack).fontSize) || 14;
      const dpr = devicePixelRatio || 1;
      const size = sizeOf(u); // cihaz pikselinde 32'nin katı: 2 px'lik bloklar eşit kalır
      const left = Math.round((sr.right - size - u * 0.8) * dpr) / dpr;
      const top = Math.round((bottom + 2) * dpr) / dpr;
      if (top + size > innerHeight - 4) show = false;
      else {
        cv.style.width = cv.style.height = `${size}px`;
        cv.style.left = `${left}px`;
        cv.style.top = `${top}px`;
        // Tıklama alanı canavarın gövdesi kadar (karenin alt %80'i, yanlardan biraz içeride).
        rect = { left: left + size * 0.12, top: top + size * 0.22, right: left + size * 0.9, bottom: top + size * 0.96 };
      }
    }
    if (!show) rect = null;
    if (cv.hidden === show) { cv.hidden = !show; if (show) kick(); }
    return rect;
  }

  window.Mascot = { sync, place, reserve, rect: () => rect };
})();
