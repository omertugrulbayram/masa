// Masa maskotu masaüstünde (3.80): kartların altında, sağda yaşar (Ayarlar → Kartlar → Maskot).
// Görseller ui/img/maskot (ChatGPT ile üretilen 14 poz, tools/maskot/hazirla.py hizalar). Duruma göre poz alır:
//   internet yok → üzgün · gol (seçili takım) ya da biten odak turu → sevinç · 00–07 → uyku · odak sürüyor → düşünür ·
//   takımının maçı canlı → top · müzik çalıyor → kulaklık · 3 gün içinde sınav/tarih → kitap · yoksa bekler (göz kırpar),
//   arada bir el sallar, başparmak kaldırır.
// Tıklayınca o anki duruma göre bir cümle söyler (balon), çift tıklayınca sevinir. Kartlar çekilince o da gizlenir.
// Eski API korunur (scene.js): sync(state), place(stack), reserve(u), rect(); ek olarak matches(list), goal().
(function () {
  const FILES = {
    idle: '01-idle', blink: '02-blink', wave: '03-wave', point: '04-point', think: '05-think', cheer: '06-cheer', thumbs: '07-thumbs',
    music: '08-music', football: '09-football', student: '10-student', sleep: '12-sleep', sad: '14-sad',
  };
  const imgs = {};
  let loaded = false;
  function load() {
    if (loaded) return;
    loaded = true;
    for (const [k, f] of Object.entries(FILES)) { const im = new Image(); im.src = `img/maskot/${f}.png`; imgs[k] = im; }
  }
  const ready = (im) => im && im.complete && im.naturalWidth > 0;

  const cv = document.createElement('canvas');
  cv.className = 'mascot';
  cv.hidden = true;
  cv.title = 'Tıkla, konuşsun';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');
  const bubble = document.createElement('div');
  bubble.className = 'mascot-say';
  bubble.hidden = true;
  bubble.setAttribute('role', 'status');
  document.body.appendChild(bubble);

  let on = false;
  let state = null;
  let matchList = [];
  let lastCount = null;
  let rect = null;
  let size = 0;
  let timer = null;
  let moment = null; // kısa poz: { pose, until, hop }
  let hopAt = -10;
  let blinkAt = 0;
  let nextIdle = performance.now() + 30000;
  let sayTimer = null;

  const tr = (t) => (state?.settings?.lang === 'en' ? window.MASA_EN?.translate(t) ?? t : t);
  const night = () => { const h = new Date().getHours(); return h < 7; };
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const examSoon = () => (state?.dates || []).find((d) => d.left >= 0 && d.left <= 3) || null;
  const liveMatch = () => (state?.settings?.matches === false ? null : matchList.find((m) => m.state === 'in' && (m.home.big || m.away.big)) || null);
  const playing = () => state?.settings?.music !== false && state?.media?.status === 'Playing';
  const focusing = () => !!(state?.focus?.running && state.focus.phase === 'work');
  const offline = () => !!(state?.net && state.net.online === false);

  // O anki kalıcı poz (kısa pozlar bunun üstüne gelir).
  function basePose() {
    if (offline()) return 'sad';
    if (night()) return 'sleep';
    if (focusing()) return 'think';
    if (liveMatch()) return 'football';
    if (playing()) return 'music';
    if (examSoon()) return 'student';
    return 'idle';
  }

  function hop() { hopAt = performance.now() / 1000; }
  function flash(pose, ms = 2600, jump = true) {
    moment = { pose, until: performance.now() + ms };
    if (jump) hop();
    kick();
  }

  // Konuşma balonu: maskotun solunda, birkaç saniye.
  function say(text) {
    bubble.textContent = tr(text);
    bubble.hidden = false;
    bubble.classList.remove('pop');
    void bubble.offsetWidth;
    bubble.classList.add('pop');
    placeBubble();
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => { bubble.hidden = true; }, 5200);
  }
  function placeBubble() {
    if (bubble.hidden || !rect) return;
    const r = cv.getBoundingClientRect();
    bubble.style.right = `${Math.max(8, innerWidth - r.left - r.width * 0.12)}px`;
    bubble.style.bottom = `${Math.max(8, innerHeight - r.top - r.height * 0.55)}px`;
  }

  const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
  function line() {
    if (offline()) return 'İnternet gitti… Gelince haber veririm.';
    if (night()) return pickOne(['Zzz… Geç oldu, sen de uyusana.', 'Beni uyandırdın! Yarın görüşürüz, iyi geceler.']);
    if (focusing()) return 'Odaktasın, sessiz duruyorum. Hadi bitir şu turu!';
    const m = liveMatch();
    if (m) { const t = m.home.big ? m.home : m.away; return `Hadi ${t.name}! ${m.home.score ?? 0}-${m.away.score ?? 0}`; }
    if (playing() && state.media.title) return `Bu şarkı güzelmiş: ${state.media.title}`;
    const ex = examSoon();
    if (ex) return ex.left === 0 ? `Bugün ${ex.title}! Başarılar, yaparsın.` : `${ex.title} için ${ex.left} gün kaldı. Hadi biraz çalışalım!`;
    const h = new Date().getHours();
    const greet = h < 12 ? 'Günaydın!' : h < 18 ? 'Kolay gelsin!' : 'İyi akşamlar!';
    const w = state?.weather?.temp;
    return pickOne([greet, 'Selam! Bir şey lazım olursa Ctrl+Alt+M.', typeof w === 'number' ? `Dışarısı ${Math.round(w)}°.` : greet, 'Masan çok güzel görünüyor bugün.']);
  }

  cv.addEventListener('click', () => {
    if (!on) return;
    say(line());
    flash(night() ? 'wave' : basePose() === 'idle' ? 'wave' : basePose(), 2400);
  });
  cv.addEventListener('dblclick', () => { if (on) flash('cheer', 2200); });

  // Çizim: ayaklar zeminde, nefes, zıplama, uykuda "z"ler, müzikte ritimle sallanma.
  function draw() {
    const now = performance.now(), t = now / 1000;
    if (moment && now > moment.until) moment = null;
    let pose = moment?.pose || basePose();
    if (pose === 'idle' && now > nextIdle && !calm()) {
      nextIdle = now + 40000 + Math.random() * 50000;
      flash(pickOne(['wave', 'thumbs', 'point']), 2200, false);
      pose = moment.pose;
    }
    if (pose === 'idle' && t - blinkAt > 3 + Math.random() * 3) blinkAt = t;
    const dpr = devicePixelRatio || 1, W = Math.round(size * dpr);
    if (cv.width !== W) { cv.width = W; cv.height = W; }
    g.clearRect(0, 0, W, W);
    let img = imgs[pose];
    if (pose === 'idle' && t - blinkAt < 0.14) img = imgs.blink;
    if (!ready(img)) img = imgs.idle;
    if (!ready(img)) return;
    const still = calm();
    const ht = t - hopAt;
    const jump = !still && ht < 0.5 ? -Math.sin((ht / 0.5) * Math.PI) * W * 0.12 : 0;
    const beat = pose === 'music' && !still ? Math.abs(Math.sin(t * 4.2)) * W * 0.025 : 0;
    const bob = still || pose === 'sleep' ? Math.sin(t * 1.2) * W * 0.004 : Math.sin(t * 2.1) * W * 0.008;
    const squash = !still && ht >= 0.5 && ht < 0.7 ? Math.sin(((ht - 0.5) / 0.2) * Math.PI) * 0.07 : 0;
    const D = W * 0.96;
    // Gölge.
    g.fillStyle = `rgba(0,0,0,${0.22 + (jump ? 0.06 * jump / (W * 0.12) : 0)})`;
    g.beginPath();
    g.ellipse(W / 2, W * 0.955, W * 0.24 * (1 + jump / (W * 0.4)), W * 0.035, 0, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.translate(W / 2, W * 0.97 + jump - beat + bob);
    g.scale(1 + squash, 1 - squash);
    if (!still) g.rotate(pose === 'music' ? Math.sin(t * 2.1) * 0.05 : Math.sin(t * 1.3) * 0.02);
    g.drawImage(img, -D / 2, -D * 0.985, D, D);
    g.restore();
    if (pose === 'sleep') {
      g.fillStyle = '#dfe4ff';
      g.textAlign = 'center';
      for (const k of [0, 0.5]) {
        const p = ((t * 0.35) + k) % 1;
        g.globalAlpha = Math.sin(p * Math.PI) * 0.9;
        g.font = `600 ${Math.round(W * (0.09 + p * 0.05))}px Outfit, sans-serif`;
        g.fillText('z', W * (0.72 + p * 0.12), W * (0.3 - p * 0.22));
      }
      g.globalAlpha = 1;
    }
  }

  function loop() {
    timer = null;
    if (!on || cv.hidden || document.hidden) return;
    draw();
    const slow = state?.lite || calm() || basePose() === 'sleep';
    timer = setTimeout(loop, slow ? 120 : 42);
  }
  function kick() { if (!timer && on && !cv.hidden) loop(); }
  document.addEventListener('visibilitychange', kick);

  // Durum geldikçe: açık mı, odak turu bitti mi.
  function sync(s) {
    state = s;
    const want = (s?.settings?.mascot ?? 'masa') !== 'yok';
    if (want !== on) {
      on = want;
      if (on) { load(); flash('wave', 2200); } else { bubble.hidden = true; }
    }
    const count = s?.focusTotal?.count;
    if (typeof count === 'number') {
      if (lastCount != null && count > lastCount && on) { flash('cheer', 3000); say('Bir tur daha bitti, harikasın!'); }
      lastCount = count;
    }
    kick();
  }
  function matches(list) { matchList = Array.isArray(list) ? list : []; }
  function goal() { if (on) { flash('cheer', 4000); say('GOOOL! 🎉'); } }

  // Kartlar yerleşirken maskota ayrılan yükseklik (u: kartların yazı birimi, px).
  const sizeOf = (u) => Math.round(u * 7.2);
  const reserve = (u) => (on && !document.body.classList.contains('editing') ? sizeOf(u) + 4 : 0);

  // Kartların altına yerleşir: en alttaki kartın altında, sağ kenara yakın. Yer yoksa ya da kapalıysa gizlenir.
  function place(stack) {
    const cards = stack ? [...stack.children].filter((c) => c.classList.contains('glass') && !c.hidden && c.offsetHeight > 0) : [];
    let show = on && cards.length > 0;
    if (show) {
      const sr = stack.getBoundingClientRect();
      const bottom = Math.max(...cards.map((c) => c.getBoundingClientRect().bottom));
      const u = parseFloat(getComputedStyle(stack).fontSize) || 14;
      size = sizeOf(u);
      const left = Math.round(sr.right - size - u * 0.6);
      const top = Math.round(bottom + 2);
      if (top + size > innerHeight - 4) show = false;
      else {
        cv.style.width = cv.style.height = `${size}px`;
        cv.style.left = `${left}px`;
        cv.style.top = `${top}px`;
        rect = { left: left + size * 0.15, top: top + size * 0.1, right: left + size * 0.88, bottom: top + size * 0.98 };
      }
    }
    if (!show) { rect = null; bubble.hidden = true; }
    if (cv.hidden === show) { cv.hidden = !show; if (show) kick(); }
    placeBubble();
    return rect;
  }

  window.Mascot = { sync, place, reserve, rect: () => rect, matches, goal };
})();
