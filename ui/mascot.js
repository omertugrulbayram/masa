// Masa maskotu masaüstünde (3.80, 3.85 genişledi): kartların altında, sağda yaşar (Ayarlar → Kartlar → Maskot).
// Görseller ui/img/maskot (14 poz, tools/maskot/hazirla.py hizalar). Duruma göre poz alır:
//   internet yok → üzgün · gol (seçili takım) ya da biten odak turu → sevinç · 00–07 → uyku · odak sürüyor → düşünür ·
//   takımının maçı canlı → top · müzik çalıyor → kulaklık · 3 gün içinde sınav/tarih → kitap · yoksa bekler (göz kırpar),
//   arada bir el sallar, başparmak kaldırır.
// 3.85:
//   • Kendiliğinden haber verir (ayar mascotTalk): cuma (öğleden 45 dk önce), namaz vakti yaklaşınca/girince, 10 dk
//     içinde ders, bir saat içinde yağmur, sabah özeti, bugün/yarın sınav, akşam bitmemiş işler. Her biri günde bir kez
//     (localStorage), en az 3 dk arayla (vakitler hariç); odakta, gece ve kartlar çekilmişken susar. Balonda düğme
//     varsa ilgili ayar sayfası açılır.
//   • Canlı: pozlar yumuşak geçer, üstüne gelince el sallar ve imlece doğru eğilir, bir karta tıklayınca o yöne bakar.
//   • Sürüklenir: bırakılan yer settings.mascotPos'a (pencereye göre oran) yazılır; Ayarlar → Maskotun yeri → Yerine koy.
//   • Tıklayınca o an işe yarar bir cümle söyler (soru kutusu 3.85.1'de kaldırıldı).
// API (scene.js): sync(state), place(stack), reserve(u), rect(), rects(), matches(list), namaz(d), goal(), attach({ publish }).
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
  cv.title = 'Tıkla, konuşsun · sürükle, taşı';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  // Balon: yazı + (varsa) düğme.
  const bubble = document.createElement('div');
  bubble.className = 'mascot-say';
  bubble.hidden = true;
  bubble.setAttribute('role', 'status');
  const btext = document.createElement('p');
  const bact = document.createElement('button');
  bact.type = 'button';
  bact.className = 'ms-act';
  bact.hidden = true;
  bubble.append(btext, bact);
  document.body.appendChild(bubble);

  let on = false;
  let state = null;
  let nmz = null;
  let matchList = [];
  let lastCount = null;
  let rect = null;
  let size = 0;
  let timer = null;
  let moment = null; // kısa poz: { pose, until }
  let hopAt = -10;
  let blinkAt = 0;
  let nextIdle = performance.now() + 30000;
  let sayTimer = null;
  let publish = () => {};
  let action = null; // balondaki düğmenin gideceği ayar sayfası
  // Canlılık: imlece/tıklanan karta eğilme, poz geçişi.
  let lean = 0, leanTo = 0, glanceUntil = 0, hovering = false, lastHoverWave = 0;
  let shownImg = null, prevImg = null, fadeAt = 0;
  // Sürükleme.
  let drag = null; // { sx, sy, ox, oy, moved, left, top }

  const en = () => state?.settings?.lang === 'en';
  const L = (tr, enText) => (en() ? enText : tr);
  const night = () => { const h = new Date().getHours(); return h < 7; };
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const examSoon = () => (state?.dates || []).find((d) => d.left >= 0 && d.left <= 3) || null;
  const liveMatch = () => (state?.settings?.matches === false ? null : matchList.find((m) => m.state === 'in' && (m.home.big || m.away.big)) || null);
  const playing = () => state?.settings?.music !== false && state?.media?.status === 'Playing';
  const focusing = () => !!(state?.focus?.running && state.focus.phase === 'work');
  const offline = () => !!(state?.net && state.net.online === false);
  const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
  const pad = (n) => String(n).padStart(2, '0');
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const nowMins = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const hm = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
  const leftText = (mins) => {
    const h = Math.floor(mins / 60), m = mins % 60;
    return en() ? `${h ? `${h} h ` : ''}${m || !h ? `${m} min` : ''}`.trim() : `${h ? `${h} sa ` : ''}${m || !h ? `${m} dk` : ''}`.trim();
  };

  // ── Namaz vakitleri (scene.js onNamaz → namaz()) ──
  const VAKIT = [['imsak', 'İmsak', 'Fajr'], ['gunes', 'Güneş', 'Sunrise'], ['ogle', 'Öğle', 'Dhuhr'], ['ikindi', 'İkindi', 'Asr'], ['aksam', 'Akşam', 'Maghrib'], ['yatsi', 'Yatsı', 'Isha']];
  const vName = (v) => (en() ? v[2] : v[1]);
  const nmzOn = () => !!nmz && !(state?.settings?.hidden || []).includes('namaz');
  const nmzToday = () => (nmzOn() ? (nmz.date === dayKey() ? nmz.today : nmz.tomorrow) : null);
  // Sıradaki namaz vakti (güneş hariç): { v, time, left, tomorrow }.
  function nextVakit() {
    const t = nmzToday();
    if (!t) return null;
    const now = nowMins();
    for (const v of VAKIT) if (v[0] !== 'gunes' && t[v[0]] && hm(t[v[0]]) > now) return { v, time: t[v[0]], left: hm(t[v[0]]) - now };
    const tm = nmz.date === dayKey() ? nmz.tomorrow : null;
    return tm ? { v: VAKIT[0], time: tm.imsak, left: 24 * 60 - now + hm(tm.imsak), tomorrow: true } : null;
  }
  const isFriday = () => new Date().getDay() === 5;

  // ── Ders ──
  function classSoon(max) {
    const c = state?.classes?.next;
    if (!c || !c.start) return null;
    const left = hm(c.start) - nowMins();
    return left > 0 && left <= max ? { c, left } : null;
  }
  const className = (c) => c.short || c.name;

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

  // ── Balon ──
  function show(text, { ms = 5200, act = null } = {}) {
    btext.textContent = text;
    action = act;
    bact.hidden = !act;
    if (act) bact.textContent = act.label;
    bubble.hidden = false;
    bubble.classList.remove('pop');
    void bubble.offsetWidth;
    bubble.classList.add('pop');
    placeBubble();
    clearTimeout(sayTimer);
    if (ms) sayTimer = setTimeout(hideBubble, ms);
    publish();
  }
  function hideBubble() {
    clearTimeout(sayTimer);
    if (bubble.hidden) return;
    bubble.hidden = true;
    action = null;
    publish();
  }
  const say = (text) => show(text);
  function placeBubble() {
    if (bubble.hidden || !rect) return;
    const r = cv.getBoundingClientRect();
    const roomLeft = r.left;
    // Solda yer yoksa (maskot sol kenara taşınmış) balon sağında durur.
    if (roomLeft < bubble.offsetWidth + 12) {
      bubble.style.right = 'auto';
      bubble.style.left = `${Math.min(innerWidth - bubble.offsetWidth - 8, r.right - r.width * 0.12)}px`;
      bubble.classList.add('right');
    } else {
      bubble.style.left = 'auto';
      bubble.style.right = `${Math.max(8, innerWidth - r.left - r.width * 0.12)}px`;
      bubble.classList.remove('right');
    }
    const bottom = innerHeight - r.top - r.height * 0.55;
    bubble.style.bottom = `${Math.min(innerHeight - bubble.offsetHeight - 8, Math.max(8, bottom))}px`;
  }
  bact.addEventListener('click', () => { if (action?.go) window.masa.goSettings?.(action.go); hideBubble(); });
  bubble.addEventListener('pointerenter', () => clearTimeout(sayTimer));
  bubble.addEventListener('pointerleave', () => { sayTimer = setTimeout(hideBubble, 2500); });

  // ── Tıklayınca söylenen: o an en işe yarar şey ──
  function line() {
    if (offline()) return L('İnternet gitti… Gelince haber veririm.', "The internet is down… I'll tell you when it's back.");
    if (night()) return pickOne([L('Zzz… Geç oldu, sen de uyusana.', "Zzz… It's late, you should sleep too."), L('Beni uyandırdın! Yarın görüşürüz, iyi geceler.', 'You woke me up! See you tomorrow, good night.')]);
    if (focusing()) return L('Odaktasın, sessiz duruyorum. Hadi bitir şu turu!', "You're focusing, I'll stay quiet. Finish that round!");
    const m = liveMatch();
    if (m) { const t = m.home.big ? m.home : m.away; return L(`Hadi ${t.name}! ${m.home.score ?? 0}-${m.away.score ?? 0}`, `Come on ${t.name}! ${m.home.score ?? 0}-${m.away.score ?? 0}`); }
    const cs = classSoon(30);
    if (cs) return L(`${cs.left} dk sonra ${className(cs.c)}${cs.c.room ? ` · ${cs.c.room}` : ''}.`, `${className(cs.c)} in ${cs.left} min${cs.c.room ? ` · ${cs.c.room}` : ''}.`);
    const nv = nextVakit();
    if (nv && nv.left <= 60) return L(`${vName(nv.v)} vaktine ${leftText(nv.left)} kaldı (${nv.time}).`, `${vName(nv.v)} in ${leftText(nv.left)} (${nv.time}).`);
    const ex = examSoon();
    if (ex) return ex.left === 0 ? L(`Bugün ${ex.title}! Başarılar, yaparsın.`, `${ex.title} is today! Good luck, you've got this.`) : L(`${ex.title} için ${ex.left} gün kaldı. Hadi biraz çalışalım!`, `${ex.left} days until ${ex.title}. Let's study a bit!`);
    if (playing() && state.media.title) return L(`Bu şarkı güzelmiş: ${state.media.title}`, `Nice song: ${state.media.title}`);
    const h = new Date().getHours();
    const greet = h < 12 ? L('Günaydın!', 'Good morning!') : h < 18 ? L('Kolay gelsin!', 'Hope work goes well!') : L('İyi akşamlar!', 'Good evening!');
    const w = state?.weather?.temp;
    return typeof w === 'number' ? `${greet} ${L(`Dışarısı ${Math.round(w)}°.`, `It's ${Math.round(w)}° outside.`)}` : greet;
  }

  // ── Kendiliğinden haber ──
  const SEEN_KEY = 'masa.maskot.gordu';
  let seen = {};
  try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') || {}; } catch { seen = {}; }
  function mark(key) {
    const today = dayKey();
    for (const k of Object.keys(seen)) if (seen[k] !== today) delete seen[k];
    seen[key] = today;
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch { /* depolama kapalı */ }
  }
  const was = (key) => seen[key] === dayKey();
  let lastNotice = -Infinity;
  // Sıradaki haber: { key, text, pose, act?, urgent? } ya da null.
  function pickNotice() {
    const today = dayKey();
    const now = nowMins();
    const h = new Date().getHours();
    const t = nmzToday();
    if (t) {
      if (isFriday() && t.ogle) {
        const left = hm(t.ogle) - now;
        if (left > 0 && left <= 45 && !was(`cuma:${today}`)) return { key: `cuma:${today}`, text: L(`Hayırlı cumalar! Öğle ${t.ogle}, ${leftText(left)} kaldı.`, `Blessed Friday! Dhuhr at ${t.ogle}, ${leftText(left)} left.`), pose: 'wave', urgent: true };
      }
      for (const v of VAKIT) {
        if (v[0] === 'gunes' || !t[v[0]]) continue;
        const d = now - hm(t[v[0]]);
        const key = `vakit:${today}:${v[0]}`;
        if (d >= 0 && d <= 3 && !was(key)) return { key, text: L(`${vName(v)} vakti girdi (${t[v[0]]}).`, `It's ${vName(v)} time (${t[v[0]]}).`), pose: 'point', urgent: true };
      }
      const nv = nextVakit();
      if (nv && !nv.tomorrow && nv.left <= 15) {
        const key = `yakin:${today}:${nv.v[0]}`;
        if (!was(key)) return { key, text: L(`${vName(nv.v)} vaktine ${leftText(nv.left)} kaldı (${nv.time}).`, `${vName(nv.v)} in ${leftText(nv.left)} (${nv.time}).`), pose: 'point', urgent: true };
      }
    }
    const cs = classSoon(10);
    if (cs) {
      const key = `ders:${today}:${cs.c.start}`;
      if (!was(key)) return { key, text: L(`${cs.left} dk sonra ${className(cs.c)}${cs.c.room ? ` · ${cs.c.room}` : ''}. Hazırlan!`, `${className(cs.c)} in ${cs.left} min${cs.c.room ? ` · ${cs.c.room}` : ''}. Get ready!`), pose: 'student', urgent: true };
    }
    const r = state?.rain;
    if (r && !r.now && !r.tomorrow && r.mins <= 60 && r.t) {
      const key = `yagmur:${r.t}`;
      if (!was(key)) return { key, text: L(`${r.at} civarı ${r.kind === 'kar' ? 'kar' : 'yağmur'} başlıyor, ${r.kind === 'kar' ? 'sıkı giyin' : 'şemsiyeni al'}!`, `${r.kind === 'kar' ? 'Snow' : 'Rain'} starts around ${r.at}, ${r.kind === 'kar' ? 'dress warm' : 'take an umbrella'}!`), pose: 'point' };
    }
    if (h >= 7 && h < 12 && !was(`sabah:${today}`)) {
      const parts = [];
      const w = state?.weather;
      if (w && typeof w.temp === 'number') parts.push(L(`hava ${Math.round(w.temp)}°${r && !r.tomorrow ? `, ${r.now ? 'yağışlı' : `${r.at} yağış`}` : ''}`, `${Math.round(w.temp)}°${r && !r.tomorrow ? `, ${r.now ? 'wet' : `rain at ${r.at}`}` : ''}`));
      const first = (state?.classes?.today || []).find((c) => hm(c.start) > now);
      if (first) parts.push(L(`ilk ders ${first.start} ${className(first)}`, `first class ${first.start} ${className(first)}`));
      const ex = (state?.dates || []).find((d) => d.left === 0 || d.left === 1);
      if (ex) parts.push(ex.left === 0 ? L(`bugün ${ex.title}`, `${ex.title} today`) : L(`yarın ${ex.title}`, `${ex.title} tomorrow`));
      if (isFriday() && t?.ogle) parts.push(L(`cuma, öğle ${t.ogle}`, `Friday, dhuhr ${t.ogle}`));
      if (parts.length) return { key: `sabah:${today}`, text: `${L('Günaydın!', 'Good morning!')} ${parts.join(' · ')}.`, pose: 'wave' };
    }
    if (h >= 9) {
      const ex = (state?.dates || []).find((d) => d.left === 0 || d.left === 1);
      if (ex && !was(`tarih:${today}:${ex.title}`)) {
        return { key: `tarih:${today}:${ex.title}`, text: ex.left === 0 ? L(`Bugün ${ex.title}! Başarılar, yaparsın.`, `${ex.title} is today! Good luck.`) : L(`Yarın ${ex.title}. Hazır mısın?`, `${ex.title} is tomorrow. Ready?`), pose: 'student', act: { label: L('Tarihler', 'Dates'), go: 'dates' } };
      }
    }
    if (h >= 19 && h < 24) {
      const open = (state?.todos || []).filter((x) => !x.done);
      if (open.length && !was(`isler:${today}`)) return { key: `isler:${today}`, text: L(`Bugün bitmemiş ${open.length} iş var: ${open[0].text}${open.length > 1 ? '…' : '.'}`, `${open.length} unfinished today: ${open[0].text}${open.length > 1 ? '…' : '.'}`), pose: 'point', act: { label: L('Yapılacaklar', 'To-do'), go: 'todos#todoText' } };
    }
    return null;
  }
  function checkNotices() {
    if (!on || cv.hidden || document.hidden || drag || state?.settings?.mascotTalk === false) return;
    if (focusing() || night() || offline() || document.body.classList.contains('away') || document.body.classList.contains('editing')) return;
    const n = pickNotice();
    if (!n) return;
    const now = performance.now();
    if (now - lastNotice < (n.urgent ? 30000 : 180000)) return;
    lastNotice = now;
    mark(n.key);
    show(n.text, { ms: 14000, act: n.act || null });
    flash(n.pose || 'wave', 3200);
  }
  setInterval(checkNotices, 20000);

  // ── Fare: tıkla konuş, sürükle taşı, üstüne gelince tepki ──
  cv.addEventListener('pointerdown', (e) => {
    if (!on || e.button !== 0) return;
    const r = cv.getBoundingClientRect();
    drag = { sx: e.clientX, sy: e.clientY, ox: e.clientX - r.left, oy: e.clientY - r.top, moved: false, left: r.left, top: r.top };
    cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', (e) => {
    if (drag) {
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return;
      if (!drag.moved) { drag.moved = true; hideBubble(); cv.classList.add('dragging'); publish(); }
      drag.left = Math.min(innerWidth - size, Math.max(0, e.clientX - drag.ox));
      drag.top = Math.min(innerHeight - size, Math.max(0, e.clientY - drag.oy));
      cv.style.left = `${drag.left}px`;
      cv.style.top = `${drag.top}px`;
      leanTo = Math.max(-1, Math.min(1, (e.movementX || 0) / 8)) * 0.18;
      kick();
      return;
    }
    const r = cv.getBoundingClientRect();
    leanTo = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width / 2))) * 0.08;
  });
  cv.addEventListener('pointerup', (e) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    try { cv.releasePointerCapture(e.pointerId); } catch { /* bırakılmış */ }
    cv.classList.remove('dragging');
    if (d.moved) {
      leanTo = 0;
      const pos = { x: d.left / innerWidth, y: d.top / innerHeight };
      if (state?.settings) state.settings.mascotPos = pos; // ayar geri gelene kadar yerinde kalsın
      window.masa.setSetting?.('mascotPos', pos);
      flash('cheer', 1200);
      publish();
      return;
    }
    // Tıklama: o an işe yarar bir cümle (açık balona tıklamak kapatır).
    if (!bubble.hidden) { hideBubble(); return; }
    show(line(), { ms: 7000 });
    flash(night() ? 'wave' : basePose() === 'idle' ? 'wave' : basePose(), 2000);
  });
  cv.addEventListener('pointercancel', () => { drag = null; cv.classList.remove('dragging'); publish(); });
  cv.addEventListener('dblclick', () => { if (on) flash('cheer', 2200); });
  cv.addEventListener('pointerenter', () => {
    hovering = true;
    const now = performance.now();
    if (on && !drag && !moment && basePose() === 'idle' && now - lastHoverWave > 6000) { lastHoverWave = now; flash('wave', 1300); }
    kick();
  });
  cv.addEventListener('pointerleave', () => { hovering = false; if (!drag) leanTo = 0; });
  // Bir karta tıklanınca maskot o yöne bakar (eğilir).
  document.addEventListener('pointerdown', (e) => {
    if (!on || cv.hidden || e.target === cv || bubble.contains(e.target) || !e.target.closest?.('.glass')) return;
    const r = cv.getBoundingClientRect();
    leanTo = e.clientX < r.left + r.width / 2 ? -0.1 : 0.1;
    glanceUntil = performance.now() + 1200;
    kick();
  }, true);

  // ── Çizim: ayaklar zeminde, nefes, zıplama, uykuda "z"ler, müzikte ritim, poz geçişi, eğilme ──
  function draw() {
    const now = performance.now(), t = now / 1000;
    if (moment && now > moment.until) moment = null;
    if (!hovering && !drag && glanceUntil && now > glanceUntil) { glanceUntil = 0; leanTo = 0; }
    let pose = moment?.pose || basePose();
    if (pose === 'idle' && now > nextIdle && !calm()) {
      nextIdle = now + 40000 + Math.random() * 50000;
      flash(pickOne(['wave', 'thumbs', 'point']), 2200, false);
      pose = moment.pose;
    }
    if (pose === 'idle' && t - blinkAt > 3 + Math.random() * 3) blinkAt = t;
    const dpr = devicePixelRatio || 1, W = Math.round(size * dpr);
    if (!W) return;
    if (cv.width !== W) { cv.width = W; cv.height = W; }
    g.clearRect(0, 0, W, W);
    let img = imgs[pose];
    const blinking = pose === 'idle' && t - blinkAt < 0.14;
    if (blinking) img = imgs.blink;
    if (!ready(img)) img = imgs.idle;
    if (!ready(img)) return;
    const still = calm();
    // Poz değişince eski poz 0,22 sn'de söner (göz kırpma anında).
    if (img !== shownImg) {
      const blinkSwap = (img === imgs.blink && shownImg === imgs.idle) || (img === imgs.idle && shownImg === imgs.blink);
      prevImg = blinkSwap || still || !shownImg ? null : shownImg;
      fadeAt = now;
      shownImg = img;
    }
    const fade = prevImg ? Math.min(1, (now - fadeAt) / 220) : 1;
    if (fade >= 1) prevImg = null;
    lean += (leanTo - lean) * (still ? 1 : 0.18);
    const ht = t - hopAt;
    const jump = !still && ht < 0.5 ? -Math.sin((ht / 0.5) * Math.PI) * W * 0.12 : 0;
    const beat = pose === 'music' && !still ? Math.abs(Math.sin(t * 4.2)) * W * 0.025 : 0;
    const bob = still || pose === 'sleep' ? Math.sin(t * 1.2) * W * 0.004 : Math.sin(t * 2.1) * W * 0.008;
    const squash = !still && ht >= 0.5 && ht < 0.7 ? Math.sin(((ht - 0.5) / 0.2) * Math.PI) * 0.07 : 0;
    const lift = drag?.moved ? -W * 0.05 : 0;
    const D = W * 0.96;
    // Gölge.
    g.fillStyle = `rgba(0,0,0,${(drag?.moved ? 0.12 : 0.22) + (jump ? 0.06 * jump / (W * 0.12) : 0)})`;
    g.beginPath();
    g.ellipse(W / 2, W * 0.955, W * 0.24 * (1 + (jump + lift) / (W * 0.4)), W * 0.035, 0, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.translate(W / 2 + lean * W * 0.12, W * 0.97 + jump + lift - beat + bob);
    g.scale(1 + squash, 1 - squash);
    if (!still) g.rotate((pose === 'music' ? Math.sin(t * 2.1) * 0.05 : Math.sin(t * 1.3) * 0.02) + lean);
    if (prevImg) { g.globalAlpha = 1 - fade; g.drawImage(prevImg, -D / 2, -D * 0.985, D, D); g.globalAlpha = fade; }
    g.drawImage(img, -D / 2, -D * 0.985, D, D);
    g.globalAlpha = 1;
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
    const busy = drag || hovering || prevImg || Math.abs(lean - leanTo) > 0.002;
    const slow = !busy && (state?.lite || calm() || basePose() === 'sleep');
    timer = setTimeout(loop, slow ? 120 : busy ? 30 : 42);
  }
  function kick() { if (!timer && on && !cv.hidden) loop(); }
  document.addEventListener('visibilitychange', kick);

  // Durum geldikçe: açık mı, odak turu bitti mi.
  function sync(s) {
    state = s;
    const want = (s?.settings?.mascot ?? 'masa') !== 'yok';
    if (want !== on) {
      on = want;
      if (on) { load(); flash('wave', 2200); } else { hideBubble(); }
    }
    const count = s?.focusTotal?.count;
    if (typeof count === 'number') {
      if (lastCount != null && count > lastCount && on) { flash('cheer', 3000); say(L('Bir tur daha bitti, harikasın!', 'Another round done, you rock!')); }
      lastCount = count;
    }
    kick();
  }
  function matches(list) { matchList = Array.isArray(list) ? list : []; }
  function namaz(d) { nmz = d || null; }
  function goal() { if (on) { flash('cheer', 4000); say(L('GOOOL! 🎉', 'GOAL! 🎉')); } }
  function attach(o) { if (typeof o?.publish === 'function') publish = o.publish; }

  // Kartlar yerleşirken maskota ayrılan yükseklik (u: kartların yazı birimi, px). Sürüklenip başka yere konmuşsa yer
  // ayrılmaz.
  const sizeOf = (u) => Math.round(u * 7.2);
  const custom = () => { const p = state?.settings?.mascotPos; return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : null; };
  const reserve = (u) => (on && !custom() && !document.body.classList.contains('editing') ? sizeOf(u) + 4 : 0);

  // Kartların altına (ya da sürüklendiği yere) yerleşir. Yer yoksa ya da kapalıysa gizlenir.
  function place(stack) {
    const cards = stack ? [...stack.children].filter((c) => c.classList.contains('glass') && !c.hidden && c.offsetHeight > 0) : [];
    let show = on && cards.length > 0;
    if (show) {
      const u = parseFloat(getComputedStyle(stack).fontSize) || 14;
      size = sizeOf(u);
      let left, top;
      const p = custom();
      if (drag?.moved) { left = drag.left; top = drag.top; } else if (p) {
        left = Math.round(Math.min(innerWidth - size, Math.max(0, p.x * innerWidth)));
        top = Math.round(Math.min(innerHeight - size, Math.max(0, p.y * innerHeight)));
      } else {
        const sr = stack.getBoundingClientRect();
        const bottom = Math.max(...cards.map((c) => c.getBoundingClientRect().bottom));
        left = Math.round(sr.right - size - u * 0.6);
        top = Math.round(bottom + 2);
        if (top + size > innerHeight - 4) show = false;
      }
      if (show) {
        cv.style.width = cv.style.height = `${size}px`;
        cv.style.left = `${left}px`;
        cv.style.top = `${top}px`;
        rect = { left: left + size * 0.15, top: top + size * 0.1, right: left + size * 0.88, bottom: top + size * 0.98 };
      }
    }
    if (!show) { rect = null; hideBubble(); }
    if (cv.hidden === show) { cv.hidden = !show; if (show) kick(); }
    placeBubble();
    return rect;
  }
  // Tıklama alanları: maskot + açıksa balon. Sürüklerken bütün pencere (imleç maskottan kaçsa da bırakma gelsin).
  function rects() {
    if (!rect) return [];
    if (drag?.moved) return [{ left: 0, top: 0, right: innerWidth, bottom: innerHeight }];
    const out = [rect];
    if (!bubble.hidden) { const b = bubble.getBoundingClientRect(); if (b.width) out.push({ left: b.left - 4, top: b.top - 4, right: b.right + 4, bottom: b.bottom + 4 }); }
    return out;
  }

  window.Mascot = { sync, place, reserve, rect: () => rect, rects, matches, namaz, goal, attach };
})();
