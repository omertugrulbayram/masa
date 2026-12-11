const $ = (id) => document.getElementById(id);
// Flow.render her çizimde tuvali okur (getImageData): önizleme tuvalleri okumaya uygun açılır (Chrome uyarısı).
const READ = { willReadFrequently: true };

const dateFmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
const headFmt = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });
let state = null;
let period = 'today';

function duration(secs) {
  const m = Math.floor(secs / 60);
  if (m < 1) return secs > 0 ? '1 dk altı' : '0 dk';
  const h = Math.floor(m / 60);
  return h ? `${h} sa ${m % 60} dk` : `${m} dk`;
}

function renderApps() {
  const rows = state[period === 'today' ? 'today' : 'week'];
  const total = rows.reduce((s, r) => s + r.secs, 0);
  $('total').textContent = duration(total);
  const top = rows[0]?.secs || 1;
  const items = rows.slice(0, 6).map((r) => {
    const li = document.createElement('li');
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = r.name;
    const tm = document.createElement('span'); tm.className = 'tm'; tm.textContent = duration(r.secs);
    const track = document.createElement('div'); track.className = 'track';
    const fill = document.createElement('i'); fill.style.width = `${Math.max(3, (r.secs / top) * 100)}%`;
    track.append(fill);
    li.append(nm, tm, track);
    return li;
  });
  if (!items.length) {
    const li = document.createElement('li');
    li.className = 'none';
    li.textContent = 'Kullandıkça uygulamalar burada listelenir.';
    items.push(li);
  }
  $('apps').replaceChildren(...items);
}

function renderNow() {
  const { live, settings } = state;
  if (live.status === 'failed') {
    $('topName').textContent = 'Ölçüm başlamadı';
    $('topCpu').textContent = 'Uygulamayı yeniden aç';
  } else if (live.top[0]) {
    $('topName').textContent = live.top[0].name;
    $('topCpu').textContent = `%${live.top[0].cpu.toFixed(0).replace('.', ',')} işlemci · toplam %${live.cpuTotal.toFixed(0)}`;
  }
  const value = live.temp?.value ?? live.gpuTemp;
  const box = $('tempBox');
  box.className = '';
  if (value == null) {
    $('temp').textContent = '--';
    $('tempNote').textContent = live.tempStuck ? 'Windows sabit, yanlış bir değer veriyor' : 'Sensör okunamadı';
    return;
  }
  const hottest = Math.max(live.temp?.value ?? -1, live.gpuTemp ?? -1);
  $('temp').textContent = `${Math.round(hottest)}°C`;
  if (hottest >= settings.tempLimit) box.className = 'hot';
  else if (hottest >= settings.tempLimit - 10) box.className = 'warn';
  const parts = [];
  if (live.temp) parts.push(live.temp.source === 'sensor' ? `İşlemci ${Math.round(live.temp.value)}°` : `İşlemci ≈${Math.round(live.temp.value)}°`);
  if (live.gpuTemp != null) parts.push(`Ekran kartı ${Math.round(live.gpuTemp)}°`);
  $('tempNote').textContent = parts.join(' · ');
}

function renderDates() {
  const items = state.dates.map((d) => {
    const li = document.createElement('li');
    if (d.left < 0) li.className = 'past';
    else if (d.left <= 7) li.className = 'soon';
    const days = document.createElement('div'); days.className = 'days';
    const unit = document.createElement('small');
    if (d.left === 0) { days.textContent = 'Bugün'; days.style.fontSize = '17px'; }
    else {
      days.textContent = Math.abs(d.left);
      unit.textContent = d.left > 0 ? 'gün kaldı' : 'gün geçti';
      days.append(unit);
    }
    const info = document.createElement('div'); info.className = 'info';
    const title = document.createElement('b'); title.textContent = d.title;
    const when = document.createElement('small');
    const [y, m, day] = d.date.split('-').map(Number);
    when.textContent = dateFmt.format(new Date(y, m - 1, day)) + (d.hours ? ` · ${d.hours}` : '');
    info.append(title, when);
    const del = document.createElement('button');
    del.className = 'del'; del.type = 'button'; del.textContent = '×';
    del.setAttribute('aria-label', `${d.title} tarihini sil`);
    del.addEventListener('click', () => window.masa.removeDate(d.id));
    li.append(days, info, del);
    return li;
  });
  $('dates').replaceChildren(...items);
  $('dates').hidden = !items.length;
  $('datesEmpty').hidden = !!items.length;
}

function render() {
  if (!state) return;
  $('today').textContent = headFmt.format(new Date());
  renderApps();
  renderNow();
  renderDates();
  renderSubsPane();
  renderTodos();
  renderWeekClasses();
  renderGrades();
  renderCalendar();
  if (document.activeElement !== $('city')) $('city').value = state.settings.city.name;
  if (document.activeElement !== $('limit')) $('limit').value = state.settings.tempLimit;
  $('scene').checked = state.settings.mode === 'scene';
  $('startup').checked = state.settings.startup;
  $('music').checked = state.settings.music !== false;
  $('pixel').checked = state.settings.pixel !== false;
  $('lyrics').checked = state.settings.lyrics !== false;
  $('matchesOn').checked = state.settings.matches !== false;
  $('dealsOn').checked = state.settings.deals !== false;
  $('lockClock').checked = state.settings.lockClock !== false;
  $('focusView').value = state.settings.focusView || 'ask';
  $('lite').value = state.settings.lite || 'auto';
  if (state.hw) {
    const mode = state.settings.lite || 'auto';
    const now = state.lite ? 'şu an açık' : 'şu an kapalı';
    $('liteNote').textContent = mode === 'auto'
      ? `Zayıf bilgisayarda ve pildeyken kendiliğinden açılır. Bu bilgisayar: ${state.hw.gb} GB bellek, ${state.hw.cpus} çekirdek (${now}). Açıkken pixel sahne sen dokunana kadar durgun kalır, şarkı sözleri daha seyrek çizilir.`
      : 'Açıkken pixel sahne sen dokunana kadar durgun kalır, şarkı sözleri daha seyrek çizilir, gizli pencereler çabuk kapanır.';
  }
  $('notify').checked = state.settings.notify !== false;
  $('iconGuard').checked = state.settings.iconGuard !== false;
  $('introAnim').checked = state.settings.intro !== false;
  $('poemTheme').value = state.settings.poemTheme || 'parsomen';
  $('kykCity').value = state.settings.kyk || '';
  $('postcards').checked = state.settings.postcards !== false;
  renderDesk();
  $('pcNote').textContent = state.postcard?.last ? `Son: ${new Date(`${state.postcard.last}T12:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}` : 'Henüz yok';
  $('lockImage').checked = state.settings.lockImage !== false;
  if (document.activeElement !== $('lockClockMin')) $('lockClockMin').value = state.settings.lockClockMin || 10;
  const off = new Set(state.settings.hidden || []);
  document.querySelectorAll('input[data-card]').forEach((box) => { box.checked = !off.has(box.dataset.card); });
  $('pixelWidth').value = state.settings.pixelWidth || 'yan';
  if (document.activeElement !== $('pixelH')) $('pixelH').value = state.settings.pixelH || 13;
  $('pixelHOut').textContent = pixelHText($('pixelH').value);
  $('pixelFrame').value = state.settings.pixelFrame || 'cam';
  $('pixelWalker').value = state.settings.pixelWalker || 'kedi';
  $('pixelMotion').value = state.settings.pixelMotion || 'dongu';
  $('screen2').value = state.settings.screen2 || 'yok';
  $('lang').value = state.settings.lang || 'tr';
  $('sLang').value = state.settings.lang || 'tr';
  $('screen2Note').textContent = state.displays > 1 ? 'Öbür ekranın sağ altında pixel sahnen ve büyük bir saat' : 'Şu an tek ekran takılı. İkinci ekranı takınca öbür ekranın sağ altında pixel sahnen ve büyük bir saat';
  $('mascot').value = state.settings.mascot === 'yok' ? 'yok' : 'masa';
  $('mascotTalk').checked = state.settings.mascotTalk !== false;
  $('decor').checked = state.settings.decor !== false;
  $('decorNote').textContent = `Yılbaşı, Ramazan, kandiller, bayramlar, doğum günü ve 14 Şubat'ta sahnenin göğünden şerit sarkar${state.decor ? ` · bugün: ${state.decorName || state.decor}` : ''}`;
  $('arenaFighter').value = state.settings.arenaFighter || 'alp';
  $('arenaStage').value = state.settings.arenaStage || 'sira';
  $('wxWall').checked = state.settings.wxWall !== false;
  $('claudeLink').checked = state.claudeLinked;
  $('ccNotify').checked = state.settings.ccNotify !== false;
  $('namazNotify').checked = state.settings.namazNotify !== false;
  $('cumaNotify').checked = state.settings.cumaNotify !== false;
  $('diniNotify').checked = state.settings.diniNotify !== false;
  $('ccHook').checked = !!state.ccHook?.on;
  // Claude: bağlanırken düşülen not (özel durum çubuğu vb.) ve limit alınamıyorsa sebebi + ne yapılacağı.
  const cNote = state.claudeLinked ? state.settings.claudeNote || '' : '';
  $('claudeNote').hidden = !cNote;
  $('claudeNote').textContent = cNote;
  const prob = state.claudeLinked ? state.claudeProblem : null;
  $('claudeProb').hidden = !prob;
  if (prob) { $('claudeProbText').textContent = prob.text; $('claudeProbFix').textContent = prob.fix; }
  renderFinderRoots(state.settings.finderRoots || []);
  syncTeams();
  renderBadges();
  drawSideBg();
  document.documentElement.dataset.theme = state.settings.theme === 'flow' ? 'flow' : 'dark';
  renderLooks();
  for (const k of ['focusMin', 'breakMin', 'breakEvery']) if (document.activeElement !== $(k)) $(k).value = state.settings[k];
  if (document.activeElement !== $('note')) $('note').value = state.note || '';
  renderFocus();
  renderStreak();
}

// ── Odak serisi: son 14 gün pixel zincir (altın halka = tur bitirilen gün), sonda seri büyüdükçe büyüyen alev.
let streakKey = '';
function renderStreak() {
  const sk = state.streak, rw = state.rewards;
  if (!sk) return;
  const key = JSON.stringify([sk, rw]);
  if (key === streakKey) return;
  streakKey = key;
  const cv = $('chainCv'), g = cv.getContext('2d');
  g.clearRect(0, 0, cv.width, cv.height);
  const px = (x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };
  const LINK = ['.####.', '#....#', '#....#', '.####.'];
  sk.days.forEach((d, i) => {
    const x0 = 2 + i * 8, y0 = 6, today = i === sk.days.length - 1;
    const on = d.n > 0;
    const c = on ? (d.n >= 4 ? '#ffd877' : '#e8b04a') : today ? '#6d7591' : '#343a52';
    LINK.forEach((row, j) => [...row].forEach((v, k) => {
      if (v !== '#') return;
      if (!on && !today && k === 0 && j === 2) return; // kopuk halka
      if (today && !on && (k + j) % 2) return; // bugün: kesik çizgi, gün bitmedi
      px(x0 + k, y0 + j, c);
    }));
    if (on) px(x0 + 1, y0 + 1, '#fff3c4');
    if (i > 0 && on && sk.days[i - 1].n > 0) { px(x0 - 2, y0 + 1, c); px(x0 - 1, y0 + 2, c); } // halkalar birbirine geçer
  });
  // Alev: seri uzadıkça büyür (en çok 7 piksel).
  const fx = 2 + sk.days.length * 8 + 2, h = Math.min(7, 2 + Math.floor(sk.current / 2));
  if (sk.current > 0) for (let j = 0; j < h; j++) {
    const w = Math.max(1, Math.round((h - j) / 2.2));
    for (let k = -w + 1; k < w; k++) px(fx + 2 + k, 13 - j, j < h / 3 ? '#ff7a3a' : j < h * 0.7 ? '#ffb44a' : '#ffe08a');
  }
  $('streakNow').textContent = sk.current;
  $('streakText').textContent = sk.current
    ? `günlük seri${sk.todayDone ? '' : ' · bugün bir tur bitirirsen uzar'} · en uzun ${sk.best} gün`
    : sk.best ? `Seri yok; en uzunu ${sk.best} gündü. Bugün bir tur bitir, zincir yeniden başlasın.` : 'Bir odak turu bitir, zincir başlasın.';
  if (rw) {
    const got = [rw.fish && `akvaryumda ${rw.fish} yeni balık`, rw.plants && `teraryumda ${rw.plants} bitki`, rw.koi && `havuzda ${rw.koi} koi`].filter(Boolean);
    $('rewardText').textContent = `Odak ödülleri (${rw.count} tur): ${got.length ? got.join(', ') : 'henüz yok'}.${rw.next ? ` Sıradaki ödüle ${rw.next} tur.` : ' Hepsi toplandı.'} Pixel kartta Akvaryum, Teraryum ya da Koi bahçesini seç, görürsün.`;
  }
}

// ── Yılın pikselleri: hafta sütunları (Pzt üstte), her gün 5 px kare. Ruh hâli seçilen gün onun renginde.
const MOOD_COLORS = { 1: '#5b6ee1', 2: '#8f86c4', 3: '#a9b0c4', 4: '#6fcf97', 5: '#f2c14e' };
let yearData = null, yearSel = null, yearCells = [];
async function loadYear() {
  yearData = await window.masa.yearGet?.();
  if (!yearData) return;
  if (!yearSel) yearSel = yearData.today;
  drawYear();
}
function drawYear() {
  const Y = yearData;
  if (!Y) return;
  const cv = $('yearCv'), g = cv.getContext('2d');
  g.clearRect(0, 0, cv.width, cv.height);
  const first = new Date(`${Y.days[0].day}T12:00:00`);
  const off = (first.getDay() + 6) % 7; // pazartesi = 0
  yearCells = [];
  Y.days.forEach((d, i) => {
    const n = i + off, col = Math.floor(n / 7), row = n % 7, x = col * 6, y = row * 6;
    let c;
    if (d.future) c = '#1b1e2c';
    else if (d.mood) c = MOOD_COLORS[d.mood];
    else {
      // Ruh hâli yoksa: odak turu ve ekran süresinden koyu-açık turkuaz.
      const k = Math.min(1, d.focus / 4 * 0.6 + d.secs / (8 * 3600) * 0.4);
      c = d.focus || d.secs > 600 ? `rgb(${Math.round(40 + 40 * k)},${Math.round(70 + 110 * k)},${Math.round(90 + 90 * k)})` : '#2a2f45';
    }
    g.fillStyle = c;
    g.fillRect(x, y, 5, 5);
    if (d.day === yearSel || d.day === Y.today) { g.fillStyle = d.day === yearSel ? '#ffffff' : 'rgba(255,255,255,.5)'; g.fillRect(x, y, 5, 1); g.fillRect(x, y + 4, 5, 1); g.fillRect(x, y, 1, 5); g.fillRect(x + 4, y, 1, 5); }
    yearCells.push({ x, y, d });
  });
  $('yearTitle').textContent = String(Y.year);
  const sel = Y.days.find((d) => d.day === yearSel);
  const label = yearSel === Y.today ? 'Bugün nasıldı?' : `${new Date(`${yearSel}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' })} nasıldı?`;
  $('moodDay').textContent = label;
  $('moods').replaceChildren(...[1, 2, 3, 4, 5].map((m) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = sel?.mood === m ? 'on' : '';
    const i = document.createElement('i');
    i.style.background = MOOD_COLORS[m];
    b.append(i, Y.names[m]);
    b.addEventListener('click', async () => {
      const res = await window.masa.moodSet(yearSel, sel?.mood === m ? 0 : m); // aynısına tekrar basınca silinir
      if (res?.ok) loadYear();
    });
    return b;
  }));
}
$('yearCv').addEventListener('click', (e) => {
  const cv = e.currentTarget, r = cv.getBoundingClientRect();
  const x = ((e.clientX - r.left) / r.width) * cv.width, y = ((e.clientY - r.top) / r.height) * cv.height;
  const hit = yearCells.find((c) => x >= c.x && x < c.x + 6 && y >= c.y && y < c.y + 6);
  if (!hit || hit.d.future) return;
  yearSel = hit.d.day;
  drawYear();
});
$('yearCv').addEventListener('mousemove', (e) => {
  const cv = e.currentTarget, r = cv.getBoundingClientRect();
  const x = ((e.clientX - r.left) / r.width) * cv.width, y = ((e.clientY - r.top) / r.height) * cv.height;
  const hit = yearCells.find((c) => x >= c.x && x < c.x + 6 && y >= c.y && y < c.y + 6);
  if (!hit) { cv.title = ''; return; }
  const d = hit.d, date = new Date(`${d.day}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
  cv.title = d.future ? date : `${date}${d.mood ? ` · ${yearData.names[d.mood]}` : ''} · ${d.focus} odak turu · ekranda ${duration(d.secs)}`;
});

const clock = (secs) => `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;

function renderFocus() {
  const f = state.focus;
  const idle = f.phase === 'idle';
  const done = f.phase === 'done';
  const left = idle ? state.settings.focusMin * 60 : done ? 0 : f.running ? Math.max(0, Math.ceil((f.endsAt - Date.now()) / 1000)) : f.left;
  $('phase').textContent = idle ? 'Hazır' : done ? 'Süre doldu' : f.phase === 'work' ? (f.running ? 'Odaklan' : 'Duraklatıldı') : 'Mola';
  $('timeLeft').textContent = clock(left);
  $('fbar').style.width = idle ? '0%' : `${(1 - left / (f.total || 1)) * 100}%`;
  $('timer').classList.toggle('rest', f.phase === 'break');
  $('focusGo').textContent = f.running ? 'Duraklat' : idle ? 'Başlat' : done ? 'Yeni tur' : 'Devam';
  $('focusStop').disabled = idle;
  const t = f.today;
  $('focusToday').textContent = t.count ? `Bugün ${t.count} odak turu · ${duration(t.mins * 60)}` : 'Bir tur bitince süre burada birikir.';
}
setInterval(() => { if (state && state.focus.phase !== 'idle') renderFocus(); }, 1000);
$('focusGo').addEventListener('click', () => window.masa.focus('toggle'));
$('focusStop').addEventListener('click', () => window.masa.focus('stop'));

for (const k of ['focusMin', 'breakMin', 'breakEvery']) {
  $(k).addEventListener('change', async (e) => {
    const res = await window.masa.setSetting(k, e.target.value);
    $('numErr').hidden = res.ok;
    $('numErr').textContent = res.error || '';
  });
}

let noteTimer = 0;
$('note').addEventListener('input', () => {
  clearTimeout(noteTimer);
  $('noteSaved').textContent = '';
  noteTimer = setTimeout(async () => {
    const res = await window.masa.setNote($('note').value);
    $('noteSaved').textContent = res.ok ? 'Kaydedildi' : '';
  }, 400);
});

function setPeriod(p) {
  period = p;
  $('tabToday').classList.toggle('on', p === 'today');
  $('tabWeek').classList.toggle('on', p === 'week');
  render();
}

$('tabToday').addEventListener('click', () => setPeriod('today'));
$('tabWeek').addEventListener('click', () => setPeriod('week'));

// ── Bölümler: soldaki menü. Her bölüm tek seviye; son açılan bölüm hatırlanır (pencere kapanıp açılınca da).
const CATS = {
  dates: ['Tarihler', 'Kaç gün kaldığı masaüstünde görünür.'],
  classes: ['Ders', 'Haftalık program, not hesabı ve okul takvimi.'],
  todos: ['İşler', 'Bugün bitirmek istediklerin. İlk üçü masaüstünde.'],
  subs: ['Abonelikler', 'Ne zaman yenileniyor, ayda kaça geliyor. Yenilenmeden bir gün önce bildirim gelir.'],
  focus: ['Odak', 'Sayaç ve odak ayarları.'],
  note: ['Not', 'Masaüstündeki not kartında da görünür.'],
  usage: ['Ekran süresi', 'Hangi uygulamada ne kadar kaldın, bilgisayar şu an ne yapıyor.'],
  recap: ['Özet', 'Haftan, ayın, yılın: ekran süresi, odak ve en çok dinlediğin şarkılar. Paylaşmak için resim olarak al.'],
  looks: ['Görünüm', 'Seçtiğin anda masaüstüne uygulanır; kartların sağda, değişikliği hemen görürsün.'],
  logo: ['Logo', "Masa'nın simgesi. Altı renkten ya da 52 özel tasarımdan birini seç."],
  cards: ['Kartlar', 'Hangi kartlar masaüstünde olsun, her kartın kendi ayarı yanında.'],
  lock: ['Kilit ekranı', 'Dokunmayınca açılan sade saat ve Win+L ekranı.'],
  general: ['Genel', 'Bildirimler, başlangıç, kartpostal, sürüm ve yardım.'],
};
let cat = '';
function setCat(name) {
  if (!CATS[name]) name = 'dates';
  const changed = name !== cat;
  cat = name;
  try { localStorage.setItem('masa.cat', name); } catch { /* depolama kapalı */ }
  document.querySelectorAll('.nav').forEach((b) => {
    const on = b.dataset.cat === name;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  document.querySelectorAll('.cat').forEach((s) => { s.hidden = s.dataset.cat !== name; });
  $('catTitle').textContent = CATS[name][0];
  $('catNote').textContent = CATS[name][1];
  if (changed) $('scroll').scrollTop = 0;
  // Görünüm bölümü: kutucuklar ilk açılışta kurulur, önizleme yanına gelir.
  if (name === 'looks') {
    buildLooks($('looksBody'));
    drawLooks($('looksBody'), true);
  }
  if ($('setup').hidden) previewOn(name === 'looks', $('lpSlotLooks'));
  if (name === 'cards') openTeams();
  if (name === 'recap') { loadRecap(); loadYear(); }
  moveInd();
}
document.querySelectorAll('.nav').forEach((b) => b.addEventListener('click', () => setCat(b.dataset.cat)));

// ── Menü süsleri: seçili öğeye kayan gösterge, açılışta sırayla süzülme, büyük saat, rozetler, duvar kağıdı zemini.
const side = document.querySelector('.side');
[...side.querySelectorAll('.brand, .nav-h, .nav')].forEach((el, i) => el.style.setProperty('--i', String(i)));
function moveInd() {
  const nav = side.querySelector('.nav.on');
  const ind = $('navInd');
  if (!nav) return ind.classList.remove('on');
  ind.style.setProperty('--c', getComputedStyle(nav).getPropertyValue('--c'));
  ind.style.transform = `translateY(${nav.offsetTop}px)`;
  ind.style.height = `${nav.offsetHeight}px`;
  // Yatay konum da düğmeden: dar pencerede menü yalnız simge olunca vurgu sola kayıyordu.
  ind.style.left = `${nav.offsetLeft}px`;
  ind.style.width = `${nav.offsetWidth}px`;
  ind.classList.add('on');
}
new ResizeObserver(moveInd).observe(side);
// Pencere her açılışta menü öğeleri yeniden sırayla gelir.
function playSide() {
  side.classList.remove('play');
  void side.offsetWidth; // animasyonu baştan başlat
  side.classList.add('play');
}
playSide();
window.masa.onControlIn?.(playSide);

// Büyük saat: dakika değişince yenilenir; iki nokta yarı saydam.
let clockText = '';
function tickSideClock() {
  const d = new Date();
  const t = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (t === clockText) return;
  clockText = t;
  const [h, m] = t.split(':');
  $('sideClock').replaceChildren(h, Object.assign(document.createElement('i'), { textContent: ':' }), m);
  $('today').textContent = headFmt.format(d);
}
tickSideClock();
setInterval(tickSideClock, 1000);

// Rozetler: en yakın tarih (gün), şu anki/sıradaki ders, açık iş sayısı, çalışan odak süresi.
// short: dar pencerede (menü yalnız simge) rozetin köşede gösterilen kısa hâli ("11 gün" → "11").
function badge(name, text, hot = false, short = text) {
  const b = $(`bdg-${name}`);
  if (!b) return;
  b.hidden = !text;
  if (b.textContent !== text) b.textContent = text || '';
  b.dataset.short = short || '';
  b.classList.toggle('hot', !!text && hot);
}
function renderBadges() {
  const next = state.dates.filter((d) => d.left >= 0).sort((a, b) => a.left - b.left)[0];
  badge('dates', next ? (next.left === 0 ? 'bugün' : `${next.left} gün`) : '', !!next && next.left <= 7, next ? String(next.left) : '');
  const cur = state.classes?.current;
  badge('classes', cur ? 'şimdi' : '', !!cur, '•');
  const open = state.todos.filter((t) => !t.done).length;
  badge('todos', open ? String(open) : '');
  const f = state.focus;
  const running = f.phase === 'work' || f.phase === 'break';
  const left = f.running ? Math.max(0, Math.ceil((f.endsAt - Date.now()) / 1000)) : f.left;
  badge('focus', running ? clock(left || 0) : '', running && f.running, '•');
}
setInterval(() => { if (state && state.focus.running) renderBadges(); }, 1000);

// Menünün zemini: seçili duvar kağıdı küçük çizilir, CSS bulanıklaştırır. Tarz, renk ya da saatin çeyreği değişince.
let sideBgKey = '';
function drawSideBg() {
  if (!window.Flow) return;
  const view = window.Flow.viewFrom(state);
  const key = [view.style, view.theme, Math.floor(view.hour * 4), view.night].join('|');
  if (key === sideBgKey) return;
  sideBgKey = key;
  const c = $('sideBg');
  c.width = 150; c.height = 420;
  try {
    window.Flow.render(c.getContext('2d', READ), c.width, c.height, { ...view, wx: 'none' });
    c.classList.add('on');
  } catch { c.classList.remove('on'); }
}
// Dar pencerede menüde yalnız simgeler görünür: üstüne gelince bölümün adı ipucu olarak çıkar.
document.querySelectorAll('.nav').forEach((b) => { if (!b.title) b.title = b.querySelector('span')?.textContent || ''; });
// Klavye: menüde yukarı/aşağı ok bir sonraki bölüme geçer.
document.querySelector('.side').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const list = [...document.querySelectorAll('.nav')];
  const i = list.indexOf(document.activeElement);
  if (i < 0) return;
  e.preventDefault();
  const next = list[(i + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length];
  next.focus();
  setCat(next.dataset.cat);
});
window.masa.onControlCat?.((name) => { if ($('setup').hidden) goTarget(name); });
// Görünüm bağlantısı (masa://gorunum/…, main/settings.js offerLook): kod kutuya yazılır, önizlemede denenir;
// masaüstüne ancak "Uygula"ya basınca geçer.
window.masa.onLookIncoming?.((x) => {
  if (!x?.code || !$('setup').hidden) return;
  setCat('looks');
  // rAF arka plandaki/örtülü pencerede çalışmayabiliyor (GitHub'ın makinesinde kod kutuya yazılmıyordu): zamanlayıcı.
  setTimeout(() => {
    const input = $('lookCodeIn');
    if (!input) return;
    input.value = x.code;
    const note = $('lookIncoming');
    note.hidden = false;
    note.textContent = 'Paylaşılan bir görünüm açıldı. Önizlemede görüyorsun; masaüstüne geçirmek için Uygula.';
    if (x.look) previewWith(x.look);
    goTo('looks', input.closest('form'), input.form?.querySelector('button[type=submit]'));
    setTimeout(() => input.form?.querySelector('button[type=submit]')?.focus({ preventScroll: true }), 300);
  }, 30);
});
// ── Ayarlarda ara: bütün bölümlerdeki ayar satırları (başlık + açıklama) ve menü bölümleri. Türkçe harfler
// sadeleştirilerek eşleşir ("sicaklik" → Sıcaklık). Sonuca tıklayınca (ya da Enter) bölüm açılır, ayar vurgulanır.
// Kartlardaki "buradan ekle" bağlantıları da aynı yolu kullanır: control:cat "bölüm#öğe".
const fold = (t) => String(t || '').toLocaleLowerCase('tr-TR').replace(/[çğıöşüâîû]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' })[c]).replace(/\s+/g, ' ').trim();
// Arayanın kullanabileceği başka kelimeler (ayar metninde geçmeyen).
const SEARCH_EXTRA = {
  claudeLink: 'claude limit kullanim code token', iconGuard: 'geri donusum cop kutusu simge alt', city: 'hava sehir konum',
  deskGather: 'klasor topla masaustu', notify: 'bildirim sessiz', startup: 'acilis baslangic windows', lockClock: 'ekran koruyucu', introAnim: 'logo baslangic acilis animasyonu splash',
  todoText: 'yapilacaklar is gorev todo', dateTitle: 'sinav vize geri sayim dogum gunu', limit: 'sicaklik isi cpu', fdAdd: 'arama dosya bul',
};
let searchIndex = null;
function textOf(node) {
  if (!node) return '';
  const c = node.cloneNode(true);
  c.querySelectorAll('small, select, option, input, button').forEach((x) => x.remove());
  return c.textContent.replace(/\s+/g, ' ').trim();
}
function buildSearch() {
  if (searchIndex) return searchIndex;
  if ($('looksBody') && !$('looksBody').childElementCount) buildLooks($('looksBody'));
  const list = [];
  document.querySelectorAll('.nav').forEach((b) => list.push({ title: textOf(b), where: 'Bölüm', cat: b.dataset.cat, el: null }));
  document.querySelectorAll('.shell .cat').forEach((sec) => {
    const cat = sec.dataset.cat;
    sec.querySelectorAll('.set, .set-col, h3').forEach((row) => {
      const head = row.matches('h3') ? row : row.querySelector(':scope > span, :scope > label') || row;
      const title = textOf(head);
      if (!title) return;
      const small = row.querySelector('small')?.textContent || '';
      const ctl = row.querySelector('input, select, button') || row;
      const box = row.closest('.box');
      const group = box?.querySelector('h3, .set.head > span');
      const where = [CATS[cat]?.[0], group && group !== head ? textOf(group) : ''].filter(Boolean).join(' › ');
      list.push({ title, small, where, cat, el: row, ctl, key: fold(`${title} ${small} ${where} ${SEARCH_EXTRA[ctl.id] || ''}`) });
    });
  });
  for (const x of list) x.key ||= fold(`${x.title} ${SEARCH_EXTRA[x.cat] || ''}`);
  searchIndex = list;
  return list;
}

// Bölümü aç, alt sekmeyi seç, satırı görünür yap ve kısa bir vurguyla göster; yazı kutusuysa imleci içine koy.
function goTo(cat, row, ctl) {
  setCat(cat);
  if (!row) return;
  const pane = row.closest('.sub-pane');
  if (pane) document.querySelector(`.seg.sub button[data-sub="${pane.id.replace(/^sub/, '')}"]`)?.click();
  const mark = row.matches('input, select, textarea, button') ? row.closest('.set, .set-col, form, .box') || row : row;
  requestAnimationFrame(() => {
    // Yalnız içerik alanı kayar (scrollIntoView gövdeyi de kaydırıp başlığı pencerenin dışına itiyordu).
    const sc = $('scroll');
    const r = mark.getBoundingClientRect(), b = sc.getBoundingClientRect();
    sc.scrollTo({ top: Math.max(0, sc.scrollTop + r.top - b.top - (sc.clientHeight - r.height) / 2), behavior: 'smooth' });
    mark.classList.remove('hit');
    void mark.offsetWidth;
    mark.classList.add('hit');
    setTimeout(() => mark.classList.remove('hit'), 1900);
    const input = ctl && ctl.matches('input[type=text], input[type=date], input[type=number], textarea') ? ctl : null;
    if (input) setTimeout(() => input.focus({ preventScroll: true }), 250);
  });
}
function goTarget(spec) {
  const [cat, id] = String(spec).split('#');
  const el = id ? document.getElementById(id) : null;
  if (!el) return setCat(cat);
  goTo(el.closest('.cat')?.dataset.cat || cat, el, el);
  if (el.closest('.rcp-seg')) el.click(); // bildirimden: o dönemin özeti açılır
}

{
  const input = $('setSearch');
  const listEl = $('searchList');
  let hits = [], sel = 0;
  const close = () => { listEl.hidden = true; hits = []; };
  const pick = (h) => {
    if (!h) return;
    close();
    input.value = '';
    input.blur();
    goTo(h.cat, h.el, h.ctl);
  };
  const show = () => {
    const q = fold(input.value);
    if (!q) return close();
    const words = q.split(' ');
    hits = buildSearch()
      .map((x) => ({ x, score: words.every((w) => x.key.includes(w)) ? (fold(x.title).startsWith(q) ? 0 : fold(x.title).includes(q) ? 1 : 2) + (x.el ? 0 : 0.5) : -1 }))
      .filter((h) => h.score >= 0).sort((a, b) => a.score - b.score).slice(0, 12).map((h) => h.x);
    sel = 0;
    listEl.replaceChildren(...(hits.length ? hits.map((h, i) => {
      const li = tag('li', i === sel ? 'on' : '');
      li.setAttribute('role', 'option');
      li.append(tag('b', '', h.title), tag('small', '', [h.where, h.small].filter(Boolean).join(' · ')));
      li.addEventListener('mousedown', (e) => { e.preventDefault(); pick(h); });
      return li;
    }) : [tag('li', 'none', 'Bulunamadı. Başka bir kelime dene.')]));
    listEl.hidden = false;
  };
  input.addEventListener('input', show);
  input.addEventListener('focus', show);
  input.addEventListener('blur', () => setTimeout(close, 120));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); if (input.value) { input.value = ''; close(); } else input.blur(); return; }
    if (!hits.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      sel = (sel + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length;
      [...listEl.children].forEach((li, i) => li.classList.toggle('on', i === sel));
      const li = listEl.children[sel];
      if (li) {
        if (li.offsetTop < listEl.scrollTop) listEl.scrollTop = li.offsetTop;
        else if (li.offsetTop + li.offsetHeight > listEl.scrollTop + listEl.clientHeight) listEl.scrollTop = li.offsetTop + li.offsetHeight - listEl.clientHeight;
      }
    } else if (e.key === 'Enter') { e.preventDefault(); pick(hits[sel]); }
  });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && $('setup').hidden) { e.preventDefault(); input.focus(); input.select(); }
    // Ctrl+1…9: menüdeki bölümler sırayla (klavyeyle hızlı geçiş).
    if ((e.ctrlKey || e.metaKey) && !e.altKey && /^[1-9]$/.test(e.key) && $('setup').hidden && $('news').hidden) {
      const nav = [...document.querySelectorAll('.nav')].filter((b) => !b.hidden)[Number(e.key) - 1];
      if (nav) { e.preventDefault(); setCat(nav.dataset.cat); nav.focus(); }
    }
  });
}

// Genel bölümündeki uygulama düğmeleri (yardım, güncelleme, çıkış, duvar kağıdını yenile).
document.querySelectorAll('[data-app]').forEach((b) => b.addEventListener('click', () => window.masa.appDo(b.dataset.app)));

$('limit').addEventListener('change', async (e) => {
  const res = await window.masa.setSetting('tempLimit', e.target.value);
  $('limitErr').hidden = res.ok;
  $('limitErr').textContent = res.error || '';
});
$('scene').addEventListener('change', (e) => window.masa.setSetting('scene', e.target.checked));
$('claudeRetry').addEventListener('click', () => window.masa.refreshClaude());
$('claudeLink').addEventListener('change', async (e) => {
  const res = await window.masa.linkClaude(e.target.checked);
  $('claudeErr').hidden = res.ok;
  $('claudeErr').textContent = res.error || '';
  if (!res.ok) e.target.checked = !e.target.checked;
});
$('ccNotify').addEventListener('change', (e) => window.masa.setSetting('ccNotify', e.target.checked));
$('namazNotify').addEventListener('change', (e) => window.masa.setSetting('namazNotify', e.target.checked));
$('cumaNotify').addEventListener('change', (e) => window.masa.setSetting('cumaNotify', e.target.checked));
$('diniNotify').addEventListener('change', (e) => window.masa.setSetting('diniNotify', e.target.checked));
$('ccHook').addEventListener('change', async (e) => {
  const res = await window.masa.claudeHook(e.target.checked);
  $('ccErr').hidden = res.ok;
  $('ccErr').textContent = res.error || '';
  if (!res.ok) e.target.checked = !e.target.checked;
});
$('startup').addEventListener('change', (e) => window.masa.setSetting('startup', e.target.checked));
$('music').addEventListener('change', (e) => window.masa.setSetting('music', e.target.checked));
$('pixel').addEventListener('change', (e) => window.masa.setSetting('pixel', e.target.checked));
$('lyrics').addEventListener('change', (e) => window.masa.setSetting('lyrics', e.target.checked));
$('matchesOn').addEventListener('change', (e) => window.masa.setSetting('matches', e.target.checked));
$('dealsOn').addEventListener('change', (e) => window.masa.setSetting('deals', e.target.checked));
$('lockClock').addEventListener('change', (e) => window.masa.setSetting('lockClock', e.target.checked));
$('focusView').addEventListener('change', (e) => window.masa.setSetting('focusView', e.target.value));
$('lite').addEventListener('change', (e) => window.masa.setSetting('lite', e.target.value));
$('notify').addEventListener('change', (e) => window.masa.setSetting('notify', e.target.checked));
$('iconGuard').addEventListener('change', (e) => window.masa.setSetting('iconGuard', e.target.checked));
$('introAnim').addEventListener('change', (e) => window.masa.setSetting('intro', e.target.checked));
$('poemTheme').addEventListener('change', (e) => window.masa.setSetting('poemTheme', e.target.value));
$('kykCity').addEventListener('change', (e) => window.masa.setSetting('kyk', e.target.value));
$('postcards').addEventListener('change', (e) => window.masa.setSetting('postcards', e.target.checked));

// ── Masaüstü: tek klasöre topla, geri al, klasör ve Geri Dönüşüm Kutusu simgesi.
// Taşıma ve geri alma iki tıkla (ilk tıklama "emin misin" sorar, 5 sn içinde ikincisi uygular).
function iconTiles(box, current, onPick) {
  if (!box.childElementCount) {
    for (const [id, name] of state.deskIcons || []) {
      const b = Object.assign(tag('button', 'desk-icon'), { type: 'button', title: name });
      b.dataset.id = id;
      if (id === 'windows') b.append(tag('span', 'win', 'Windows'));
      else b.append(Object.assign(document.createElement('img'), { src: `img/simge/${id}.png`, alt: '' }));
      b.append(tag('span', '', name));
      b.addEventListener('click', () => onPick(id));
      box.append(b);
    }
  }
  box.querySelectorAll('.desk-icon').forEach((b) => { b.classList.toggle('on', b.dataset.id === current); b.setAttribute('aria-pressed', String(b.dataset.id === current)); });
}
let deskMsg = '';
function renderDesk() {
  const d = state.desk || {};
  if (document.activeElement !== $('deskName')) $('deskName').value = state.settings.deskFolder || 'masaüstü';
  const off = !d.allowed;
  for (const id of ['deskGather', 'deskUndo', 'deskName']) $(id).disabled = off;
  $('deskUndoRow').hidden = !d.undo;
  $('deskUndoNote').textContent = d.undo ? `Taşınan ${d.undo} öğe masaüstüne geri döner` : '';
  let text;
  if (off) text = 'Geliştirme kopyası gerçek masaüstüne dokunmaz.';
  else if (d.exists) text = `Masaüstün "${d.folder}" klasöründe toplu: içinde ${d.inside} öğe${d.loose ? `; masaüstünde ${d.loose} öğe daha var, Topla onları da taşır` : ''}.`;
  else text = `Masaüstünde ${d.loose || 0} öğe var.`;
  $('deskStatus').textContent = deskMsg || text;
  iconTiles($('deskIcons'), state.settings.deskIcons || null, async (id) => {
    if (off) return;
    const res = await window.masa.deskIcons(id, $('deskName').value);
    deskShow(res, res.ok ? (res.folder ? `"${res.name}" klasörü ve Geri Dönüşüm Kutusu simgesi değişti.`
      : `Geri Dönüşüm Kutusu simgesi değişti. Masaüstünde "${res.name}" adında klasör yok: klasörünün adını yukarıya yaz, simgeyi yeniden seç.`) : '');
  });
  $('deskIcons').querySelectorAll('button').forEach((b) => { b.disabled = off; });
}
function deskShow(res, okText) {
  $('deskErr').hidden = res.ok;
  $('deskErr').textContent = res.error || '';
  deskMsg = res.ok ? okText : '';
  clearTimeout(deskShow.t);
  deskShow.t = setTimeout(() => { deskMsg = ''; if (state) renderDesk(); }, 8000);
  if (state) renderDesk();
}
function twoStep(btn, ask, run) {
  btn.addEventListener('click', async () => {
    if (!btn.dataset.armed) {
      btn.dataset.armed = btn.textContent;
      btn.textContent = ask;
      btn.classList.add('go');
      btn.t = setTimeout(() => { btn.textContent = btn.dataset.armed; delete btn.dataset.armed; btn.classList.remove('go'); }, 5000);
      return;
    }
    clearTimeout(btn.t);
    btn.textContent = btn.dataset.armed; delete btn.dataset.armed; btn.classList.remove('go');
    btn.disabled = true;
    try { await run(); } finally { btn.disabled = false; }
  });
}
twoStep($('deskGather'), 'Emin misin? Taşı', async () => {
  const res = await window.masa.deskGather($('deskName').value, state.settings.deskIcons || 'cam');
  deskShow(res, res.ok ? `${res.moved} öğe "${res.folder}" klasörüne taşındı${res.failed?.length ? `; ${res.failed.length} öğe açık olduğu için taşınamadı (${res.failed.slice(0, 3).join(', ')})` : ''}.` : '');
});
twoStep($('deskUndo'), 'Emin misin? Geri koy', async () => {
  const res = await window.masa.deskUndo();
  deskShow(res, res.ok ? `${res.restored} öğe masaüstüne geri kondu${res.failed?.length ? `; ${res.failed.length} öğe konamadı` : ''}.` : '');
});
$('pcNow').addEventListener('click', async () => {
  const res = await window.masa.postcardNow();
  $('pcNote').textContent = res?.ok ? 'Hazırlanıyor…' : res?.error || 'Yapılamadı';
});
$('pcOpen').addEventListener('click', () => window.masa.postcardOpen());
$('lockImage').addEventListener('change', (e) => window.masa.setSetting('lockImage', e.target.checked));
$('lockClockMin').addEventListener('change', async (e) => {
  const res = await window.masa.setSetting('lockClockMin', e.target.value);
  if (!res.ok) e.target.value = state.settings.lockClockMin || 10;
});
$('clockTry').addEventListener('click', () => window.masa.clockPreview());
document.querySelectorAll('input[data-card]').forEach((box) => box.addEventListener('change', () => window.masa.setSetting('card', { id: box.dataset.card, on: box.checked })));
$('pixelWidth').addEventListener('change', (e) => window.masa.setSetting('pixelWidth', e.target.value));
$('mascot').addEventListener('change', (e) => window.masa.setSetting('mascot', e.target.value));
$('mascotTalk').addEventListener('change', (e) => window.masa.setSetting('mascotTalk', e.target.checked));
$('pixelFrame').addEventListener('change', (e) => window.masa.setSetting('pixelFrame', e.target.value));
$('pixelWalker').addEventListener('change', (e) => window.masa.setSetting('pixelWalker', e.target.value));
$('pixelMotion').addEventListener('change', (e) => window.masa.setSetting('pixelMotion', e.target.value));
$('screen2').addEventListener('change', (e) => window.masa.setSetting('screen2', e.target.value));
for (const id of ['lang', 'sLang']) $(id).addEventListener('change', (e) => window.masa.setSetting('lang', e.target.value));
$('decor').addEventListener('change', (e) => window.masa.setSetting('decor', e.target.checked));
// Yükseklik kaydırıcısı: sürüklerken masaüstündeki kart da canlı uzar (kısa aralıklarla gönderilir).
function pixelHText(v) { v = Number(v); return v <= 11 ? 'Alçak' : v <= 14 ? 'Orta' : v <= 19 ? 'Yüksek' : 'Çok yüksek'; }
let pixelHTimer = null;
$('pixelH').addEventListener('input', (e) => {
  $('pixelHOut').textContent = pixelHText(e.target.value);
  clearTimeout(pixelHTimer);
  pixelHTimer = setTimeout(() => window.masa.setSetting('pixelH', Number(e.target.value)), 120);
});
$('arenaFighter').addEventListener('change', (e) => window.masa.setSetting('arenaFighter', e.target.value));
$('arenaStage').addEventListener('change', (e) => window.masa.setSetting('arenaStage', e.target.value));
$('wxWall').addEventListener('change', (e) => window.masa.setSetting('wxWall', e.target.checked));

$('dateForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await window.masa.addDate($('dateTitle').value, $('dateValue').value, $('dateTime').value, $('dateTime').value ? $('dateEnd').value : '');
  $('dateErr').hidden = res.ok;
  $('dateErr').textContent = res.error || '';
  if (res.ok) { e.target.reset(); $('dateEnd').disabled = true; }
});
$('dateTime').addEventListener('input', (e) => { $('dateEnd').disabled = !e.target.value; if (!e.target.value) $('dateEnd').value = ''; });

// Abonelikler: liste (sıradaki ödemeye göre), aylık/yıllık toplam; sağda hazır seçimlerle ekleme formu.
const SUB_SYM = { TRY: '₺', USD: '$', EUR: '€' };
const subMoney = (v, cur = 'TRY') => `${Number(v).toLocaleString('tr-TR', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })} ${SUB_SYM[cur] || ''}`;
let subColor = '';
function renderSubsPane() {
  const v = state.subs || { list: [] };
  const items = v.list.map((x) => {
    const li = document.createElement('li');
    if (x.days <= 2) li.className = 'soon';
    const dot = document.createElement('i'); dot.style.background = x.color;
    const info = document.createElement('div'); info.className = 'info';
    const title = document.createElement('b'); title.textContent = x.name;
    const when = document.createElement('small');
    const next = x.days === 0 ? 'bugün' : x.days === 1 ? 'yarın' : `${x.days} gün sonra`;
    when.textContent = `${x.cycle === 'yil' ? 'Yıllık' : `Her ay, ayın ${x.day}. günü`} · sıradaki ${next}`;
    info.append(title, when);
    const price = document.createElement('b'); price.className = 'price';
    price.textContent = subMoney(x.price, x.cur);
    if (x.cur !== 'TRY' && x.tl != null) price.title = `≈ ${subMoney(Math.round(x.tl))}`;
    const del = document.createElement('button');
    del.className = 'del'; del.type = 'button'; del.textContent = '×';
    del.setAttribute('aria-label', `${x.name} aboneliğini sil`);
    del.addEventListener('click', () => window.masa.removeSub(x.id));
    li.append(dot, info, price, del);
    return li;
  });
  $('subs').replaceChildren(...items);
  $('subs').hidden = !items.length;
  $('subsEmpty').hidden = !!items.length;
  $('subsSum').hidden = !items.length;
  $('subsSum').textContent = items.length ? `Ayda ${v.missing ? 'en az ' : '≈ '}${subMoney(v.month)} · yılda ${subMoney(v.year)}${v.missing ? ' (kur alınamadı, dövizli olanlar sayılmadı)' : ''}` : '';
  if (!$('subPresets').childElementCount && state.subPresets) {
    $('subPresets').replaceChildren(...state.subPresets.map(([name, color, cur]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'sub-chip'; b.textContent = name;
      b.style.setProperty('--c', color);
      b.addEventListener('click', () => {
        $('subName').value = name; $('subCur').value = cur; subColor = color;
        $('subPresets').querySelectorAll('.sub-chip').forEach((c) => c.classList.toggle('on', c === b));
        $('subPrice').focus();
      });
      return b;
    }));
  }
}
$('subName').addEventListener('input', () => { subColor = ''; $('subPresets').querySelectorAll('.sub-chip.on').forEach((c) => c.classList.remove('on')); });
$('subForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await window.masa.addSub({ name: $('subName').value, price: $('subPrice').value, cur: $('subCur').value, cycle: $('subCycle').value, start: $('subDate').value, color: subColor });
  $('subErr').hidden = res.ok;
  $('subErr').textContent = res.error || '';
  if (res.ok) { e.target.reset(); subColor = ''; $('subPresets').querySelectorAll('.sub-chip.on').forEach((c) => c.classList.remove('on')); }
});

$('closeControl').addEventListener('click', () => window.masa.closeControl());
// Geçiş: pencere gösterilince sayfa içeri süzülür, kapanırken dışarı (main/windows.js toggleControl/hideControl).
// Önizleme sayfalarında (sahte window.masa) bu olaylar yok, sayfa düz görünür.
if (window.masa.onControlIn) {
  const body = document.body;
  const enter = () => requestAnimationFrame(() => requestAnimationFrame(() => body.classList.remove('out')));
  body.classList.add('out');
  window.masa.onControlIn(enter);
  window.masa.onControlOut(() => body.classList.add('out'));
  // Olay kaçarsa sayfa görünmez kalmasın.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(enter, 120); });
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.masa.closeControl(); });

// Haftalık ders programı: günlere göre bloklar; bugün ve şu anki ders vurgulu. Renkler masaüstü kartıyla aynı.
const CLASS_COLORS = ['255, 196, 140', '140, 195, 255', '160, 225, 170', '255, 165, 195', '190, 170, 255', '250, 225, 120', '255, 140, 120'];
const DAY_NAMES = ['', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
function renderWeekClasses() {
  const schedule = state.schedule || [];
  $('clsEmpty').hidden = !!schedule.length;
  const names = [...new Set(schedule.map((c) => c.short || c.name))].sort((a, b) => a.localeCompare(b, 'tr'));
  const color = (c) => CLASS_COLORS[Math.max(0, names.indexOf(c.short || c.name)) % CLASS_COLORS.length];
  const todayNo = ((new Date().getDay() + 6) % 7) + 1;
  const cur = state.classes?.current;
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const days = [];
  for (let day = 1; day <= 7; day++) {
    const list = schedule.filter((c) => c.day === day).sort((a, b) => a.start.localeCompare(b.start));
    if (!list.length) continue;
    const sec = mk('section', day === todayNo ? 'cday today' : 'cday');
    sec.append(mk('h4', '', day === todayNo ? `${DAY_NAMES[day]} · bugün` : DAY_NAMES[day]));
    const ul = mk('ul');
    for (const c of list) {
      const li = mk('li', day === todayNo && cur && cur.start === c.start ? 'cur' : '');
      li.style.setProperty('--c', color(c));
      li.append(mk('i'), mk('span', 't', `${c.start}–${c.end}`), mk('span', 'n', c.short || c.name), mk('small', '', c.online ? 'Online' : c.room || ''));
      li.title = c.name;
      if (c.id) {
        const del = mk('button', 'del', '×');
        del.type = 'button';
        del.setAttribute('aria-label', `${c.short || c.name} (${DAY_NAMES[day]} ${c.start}) dersini sil`);
        del.addEventListener('click', () => window.masa.removeClass(c.id));
        li.append(del);
      }
      ul.append(li);
    }
    sec.append(ul);
    days.push(sec);
  }
  const key = JSON.stringify([schedule.map((c) => c.id + c.start), todayNo, cur?.start]);
  if (key === weekKey) return;
  weekKey = key;
  $('clsWeek').replaceChildren(...days);
  $('clsClear').hidden = !schedule.length;
}
let weekKey = null;

// Ders ekleme: gün listesi bir kez kurulur; eklenince form temizlenir ama gün ve saatler kalır (sıradaki ders için).
for (let d = 1; d <= 7; d++) $('clsDay').append(new Option(DAY_NAMES[d], String(d)));
$('clsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await window.masa.addClass({
    day: Number($('clsDay').value), start: $('clsStart').value, end: $('clsEnd').value,
    name: $('clsName').value, short: $('clsShort').value, room: $('clsRoom').value, online: $('clsOnline').checked,
  });
  $('clsErr').hidden = res.ok;
  $('clsErr').textContent = res.error || '';
  if (res.ok) { for (const id of ['clsName', 'clsShort', 'clsRoom']) $(id).value = ''; $('clsOnline').checked = false; $('clsName').focus(); }
});
// Programı temizleme iki tık ister.
let clearArmed = 0;
$('clsClear').addEventListener('click', async () => {
  if (Date.now() - clearArmed > 4000) {
    clearArmed = Date.now();
    $('clsClear').textContent = 'Emin misin? Tüm dersler silinir, tekrar bas';
    $('clsClear').classList.add('sure');
    setTimeout(() => { if (Date.now() - clearArmed >= 4000) { $('clsClear').textContent = 'Yeni dönem: programı temizle'; $('clsClear').classList.remove('sure'); } }, 4100);
    return;
  }
  clearArmed = 0;
  $('clsClear').textContent = 'Yeni dönem: programı temizle';
  $('clsClear').classList.remove('sure');
  await window.masa.clearClasses();
});

// Ders sekmesinin alt görünümleri.
const SUBS = ['Prog', 'Grades', 'Cal'];
document.querySelectorAll('.seg.sub button').forEach((b) => b.addEventListener('click', () => {
  for (const s of SUBS) $(`sub${s}`).hidden = s !== b.dataset.sub;
  document.querySelectorAll('.seg.sub button').forEach((x) => x.classList.toggle('on', x === b));
}));

// Notlar: satırlar ders listesi değişince bir kez kurulur; sonra yalnız hesap metinleri ve odakta olmayan kutular güncellenir.
let gradesKey = null;
const gradeRows = new Map();
function gradeField(name, field, label, kind) {
  const wrap = document.createElement('label');
  wrap.append(label);
  let input;
  if (kind === 'w') {
    input = document.createElement('select');
    for (const w of [30, 40, 50, 60, 70]) input.append(new Option(`%${w}`, String(w)));
  } else {
    input = document.createElement('input');
    input.type = 'number'; input.inputMode = 'decimal';
    input.min = field === 'ects' ? '1' : '0'; input.max = field === 'ects' ? '30' : '100'; input.step = field === 'ects' ? '1' : '0.5';
  }
  input.dataset.field = field;
  input.addEventListener('change', async () => {
    const res = await window.masa.setGrade(name, field, input.value);
    $('gErr').hidden = res.ok;
    if (!res.ok) $('gErr').textContent = res.error;
  });
  wrap.append(input);
  return wrap;
}
function renderGrades() {
  const g = state.grades || { courses: [], average: null };
  const key = g.courses.map((c) => c.name).join('|');
  if (key !== gradesKey) {
    gradesKey = key;
    gradeRows.clear();
    $('grades').replaceChildren(...g.courses.map((c) => {
      const row = document.createElement('div');
      row.className = 'g-row';
      const top = document.createElement('div');
      top.className = 'g-top';
      const name = document.createElement('b');
      name.textContent = c.name;
      const res = document.createElement('span');
      top.append(name, res);
      const ins = document.createElement('div');
      ins.className = 'g-in';
      ins.append(gradeField(c.name, 'mid', 'Vize', 'n'), gradeField(c.name, 'fin', 'Final', 'n'), gradeField(c.name, 'w', 'Vize ağırlığı', 'w'), gradeField(c.name, 'ects', 'AKTS', 'n'));
      const need = document.createElement('p');
      need.className = 'g-need';
      row.append(top, ins, need);
      gradeRows.set(c.name, { res, need, ins });
      return row;
    }));
  }
  for (const c of g.courses) {
    const r = gradeRows.get(c.name);
    if (!r) continue;
    for (const input of r.ins.querySelectorAll('[data-field]')) {
      if (document.activeElement === input) continue;
      const f = input.dataset.field;
      input.value = f === 'w' ? String(c.view.w) : c[f] ?? '';
    }
    const v = c.view;
    r.res.className = v.state === 'done' ? (v.pass ? 'pass' : 'fail') : '';
    r.res.textContent = v.state === 'done' ? `${String(v.raw).replace('.', ',')} · ${v.letter} (tahmini)` : v.state === 'need' ? 'final bekleniyor' : 'vize bekleniyor';
    r.need.hidden = v.state !== 'need';
    if (v.state === 'need') {
      r.need.replaceChildren('Finalden en az: ');
      v.needs.forEach(([letter, n], i) => {
        if (i) r.need.append(' · ');
        const b = document.createElement('b');
        b.textContent = letter;
        r.need.append(b, ' ');
        const sp = document.createElement('span');
        sp.className = n == null ? 'no' : '';
        sp.textContent = n == null ? 'yetişmez' : String(n);
        r.need.append(sp);
      });
    }
  }
  $('gEmpty').hidden = !!g.courses.length;
  const avg = g.average;
  const anyDone = g.courses.some((c) => c.view.state === 'done');
  $('gAvg').textContent = avg ? `Dönem ortalaması (tahmini): ${avg.avg.toFixed(2).replace('.', ',')} · ${avg.count}/${avg.total} ders`
    : anyDone ? 'Dönem ortalaması için final girilen derslerin AKTS\'sini de yaz.' : '';
}

// Takvim: seçili okul takvimi + resmi tatiller; geçenler soluk, sürenler çerçeveli. Okul olayları silinebilir
// (hazır takvimde silmek/eklemek onu "kendi takvimim"e çevirir).
let calKey = null;
let presetKey = null;
function renderCalendarHead() {
  const c = state.calendar;
  if (!c) return;
  const key = JSON.stringify([c.preset, c.presets.map((p) => p.id)]);
  if (key !== presetKey) {
    presetKey = key;
    $('calPreset').replaceChildren(new Option('Okul takvimi yok (yalnız resmi tatiller)', 'none'),
      ...c.presets.map((p) => new Option(p.name, p.id)), new Option('Kendi takvimim', 'custom'));
    if (!$('evKind').options.length) for (const [k, v] of Object.entries(c.kinds)) $('evKind').append(new Option(v, k));
    $('evKind').value = 'midterm';
  }
  if (document.activeElement !== $('calPreset')) $('calPreset').value = c.preset;
  const src = c.presets.find((p) => p.id === c.preset)?.source;
  $('calSrc').textContent = c.preset === 'custom' ? 'Kendi takvimin ve resmi tatiller. Okulunun akademik takviminden ekle.'
    : src ? `Kaynak: ${src} ve resmi tatiller. Değiştirirsen kendi takvimine dönüşür.` : 'Okulunun takvimini seçersen ya da kendin eklersen sınav haftaları ve dönem tarihleri burada görünür.';
}
$('calPreset').addEventListener('change', (e) => window.masa.setCalendar(e.target.value));
$('evForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await window.masa.addEvent({ name: $('evName').value, kind: $('evKind').value, from: $('evFrom').value, to: $('evTo').value || $('evFrom').value });
  $('evErr').hidden = res.ok;
  $('evErr').textContent = res.error || '';
  if (res.ok) { $('evName').value = ''; $('evTo').value = ''; }
});

function renderCalendar() {
  renderCalendarHead();
  const a = state.academic;
  if (!a) return;
  const key = JSON.stringify([a.today, a.events.map((e) => e.key)]);
  if (key === calKey) return;
  calKey = key;
  const short = (k) => new Date(`${k}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
  const range = (e) => (e.from === e.to ? short(e.from) : e.from.slice(0, 7) === e.to.slice(0, 7) ? `${short(e.from).split(' ')[0]}–${short(e.to)}` : `${short(e.from)}–${short(e.to)}`);
  $('cal').replaceChildren(...a.events.map((e) => {
    const li = document.createElement('li');
    li.className = `${e.kind}${e.past ? ' past' : ''}${e.now ? ' now' : ''}`;
    const dot = document.createElement('i');
    const d = document.createElement('span'); d.className = 'd'; d.textContent = range(e);
    const n = document.createElement('span'); n.className = 'n'; n.textContent = e.name;
    const s = document.createElement('small');
    s.textContent = e.now ? (e.kind === 'term' ? `${a.term?.week || ''}. hafta` : 'şimdi') : e.past ? 'geçti' : e.inDays === 1 ? 'yarın' : `${e.inDays} gün`;
    li.append(dot, d, n, s);
    if (e.kind !== 'holiday') {
      const del = document.createElement('button');
      del.className = 'del'; del.type = 'button'; del.textContent = '×';
      del.setAttribute('aria-label', `${e.name} (${range(e)}) olayını sil`);
      del.addEventListener('click', () => window.masa.removeEvent(e.key));
      li.append(del);
    }
    return li;
  }));
  const now = $('cal').querySelector('li.now:not(.term)') || $('cal').querySelector('li:not(.past)');
  if (now) now.scrollIntoView({ block: 'nearest' });
}

function renderTodos() {
  const items = state.todos.map((t) => {
    const li = document.createElement('li');
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = t.done;
    box.addEventListener('change', () => window.masa.toggleTodo(t.id));
    const text = document.createElement('span');
    text.textContent = t.text;
    if (t.done) text.className = 'done';
    label.append(box, text);
    const del = document.createElement('button');
    del.className = 'del'; del.type = 'button'; del.textContent = '×';
    del.setAttribute('aria-label', `${t.text} işini sil`);
    del.addEventListener('click', () => window.masa.removeTodo(t.id));
    li.append(label, del);
    return li;
  });
  $('todos').replaceChildren(...items);
  $('todos').hidden = !items.length;
  $('todosEmpty').hidden = !!items.length;
}

$('todoForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await window.masa.addTodo($('todoText').value);
  if (res.ok) e.target.reset();
});

// Şehir seçici (3.79, kurulum ve Ayarlar): 81 il (ui/iller.js), yazdıkça süzülür, baştan eşleşenler önce
// ("sa" → Sakarya, Samsun). Ok tuşları + Enter ya da tıklama ile seçilir. Listede olmayan yer yazılırsa (yurt dışı)
// ana süreç internetten arar.
const ILLER = window.MASA_ILLER || [];
const foldTR = (t) => String(t).trim().toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i');
function cityMatches(q) {
  const f = foldTR(q);
  if (!f) return ILLER.slice().sort((a, b) => a.localeCompare(b, 'tr'));
  const starts = ILLER.filter((n) => foldTR(n).startsWith(f)).sort((a, b) => a.localeCompare(b, 'tr'));
  return [...starts, ...ILLER.filter((n) => !starts.includes(n) && foldTR(n).includes(f))];
}
function cityPicker(input, list, onPick) {
  let items = [], at = -1;
  // Adımlar kayarak gelirken (transform) sabit konum bozulmasın: liste gövdeye taşınır.
  document.body.append(list);
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); at = -1; };
  const mark = () => {
    [...list.children].forEach((li, i) => { li.classList.toggle('on', i === at); li.setAttribute('aria-selected', String(i === at)); });
    const li = list.children[at];
    if (li) { li.scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', li.id); }
  };
  const pick = (n) => { input.value = n; close(); onPick?.(n); };
  const place = () => {
    const r = input.getBoundingClientRect(), below = innerHeight - r.bottom - 12, above = r.top - 12;
    const up = below < 180 && above > below;
    list.style.left = `${r.left}px`;
    list.style.width = `${r.width}px`;
    list.style.maxHeight = `${Math.max(120, Math.min(260, up ? above - 6 : below - 6))}px`;
    list.style.top = up ? 'auto' : `${r.bottom + 6}px`;
    list.style.bottom = up ? `${innerHeight - r.top + 6}px` : 'auto';
  };
  // all: kutuya tıklanınca, yazılı ad tam bir ilse bütün liste açılır, o il işaretli gelir.
  const open = (all) => {
    const cur = all === true ? ILLER.find((n) => foldTR(n) === foldTR(input.value)) : null;
    items = cityMatches(cur ? '' : input.value);
    list.hidden = false;
    place();
    input.setAttribute('aria-expanded', 'true');
    if (!items.length) {
      at = -1;
      list.replaceChildren(Object.assign(document.createElement('li'), { className: 'none', textContent: 'Bu adla il yok' }));
      return;
    }
    list.replaceChildren(...items.map((n, i) => {
      const li = document.createElement('li');
      li.id = `${list.id}-${i}`;
      li.setAttribute('role', 'option');
      li.textContent = n;
      li.addEventListener('pointerdown', (e) => { e.preventDefault(); pick(n); });
      return li;
    }));
    at = cur ? items.indexOf(cur) : input.value.trim() ? 0 : -1;
    mark();
  };
  input.addEventListener('input', () => open());
  input.addEventListener('click', () => { if (list.hidden) open(true); });
  input.addEventListener('blur', () => setTimeout(close, 120));
  addEventListener('resize', () => { if (!list.hidden) place(); });
  input.closest('.step, .cat')?.addEventListener('scroll', () => { if (!list.hidden) place(); }, { passive: true });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.hidden) return open(true);
      if (!items.length) return;
      at = (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      mark();
    } else if (e.key === 'Enter' && !list.hidden && at >= 0 && items[at]) {
      e.preventDefault(); e.stopImmediatePropagation();
      pick(items[at]);
    } else if (e.key === 'Escape' && !list.hidden) { e.preventDefault(); e.stopPropagation(); close(); }
  });
  // Yazılan: tam il adı ya da tek eşleşme → o il; değilse yazıldığı gibi.
  return {
    value() {
      const v = input.value.trim();
      const exact = ILLER.find((n) => foldTR(n) === foldTR(v));
      if (exact) return exact;
      const m = v ? cityMatches(v) : [];
      return m.length === 1 ? m[0] : v;
    },
  };
}
const cityBox = cityPicker($('city'), $('cityList'), () => $('cityForm').requestSubmit());
const sCityBox = cityPicker($('sCity'), $('sCityList'), (n) => { say(`${n}, harika seçim! Havayı oradan getiririm.`); guideMoment((g) => g.hop(), 600); });

$('cityForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('city').value = cityBox.value();
  const res = await window.masa.setCity($('city').value);
  $('cityErr').hidden = res.ok;
  $('cityErr').textContent = res.error || '';
});

// Takım seçimi (Ayarlar ve ilk açılış): milli takım + Süper Lig takımları ana süreçten gelir, internet yoksa milli takım + 4 büyükler.
const BASE_TEAMS = [{ id: '465', name: 'Türkiye' }, { id: '432', name: 'Galatasaray' }, { id: '436', name: 'Fenerbahçe' }, { id: '1895', name: 'Beşiktaş' }, { id: '997', name: 'Trabzonspor' }];
const teamNames = new Map(BASE_TEAMS.map((t) => [t.id, t.name]));
let teamMax = 8;
async function fillTeams(box, selected, onChange) {
  box.replaceChildren(Object.assign(document.createElement('p'), { className: 'wait', textContent: 'Takımlar yükleniyor…' }));
  const res = await window.masa.teamList();
  const list = res.ok ? res.list : BASE_TEAMS;
  if (res.ok) teamMax = res.max;
  for (const t of list) teamNames.set(t.id, t.name);
  const sel = new Set(selected);
  box.replaceChildren(...list.map((t) => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = t.id;
    input.checked = sel.has(t.id);
    input.addEventListener('change', () => onChange([...box.querySelectorAll('input:checked')].map((x) => x.value), input));
    const name = document.createElement('span');
    name.textContent = t.name;
    label.append(input, name);
    return label;
  }));
  if (!res.ok) box.append(Object.assign(document.createElement('p'), { className: 'wait', textContent: res.error }));
  return res.ok;
}
const teamsText = (ids) => (ids.length ? ids.map((id) => teamNames.get(id) || id).join(', ') : 'Takım seçilmedi');

// Kartlar bölümünde takım listesi maç kartının hemen altında açık durur; liste bölüm ilk açılınca bir kez yüklenir
// (internet yoksa ya da yükleme başarısızsa bölüm bir daha açılınca yeniden denenir).
let teamsLoaded = false;
function openTeams() {
  if (teamsLoaded || !state) return;
  teamsLoaded = true;
  fillTeams($('teams'), state.settings.teams || [], async (ids, input) => {
    if (ids.length > teamMax) { input.checked = false; $('teamsErr').hidden = false; $('teamsErr').textContent = `En fazla ${teamMax} takım seçebilirsin.`; return; }
    const res = await window.masa.setSetting('teams', ids);
    $('teamsErr').hidden = res.ok;
    $('teamsErr').textContent = res.error || '';
  }).then((ok) => { if (!ok) teamsLoaded = false; });
}
// Seçim başka yerden değiştiyse (kurulum sihirbazı) kutular kayıtlı seçime uysun.
function syncTeams() {
  const sel = new Set(state.settings.teams || []);
  $('teams').querySelectorAll('input').forEach((x) => { if (document.activeElement !== x) x.checked = sel.has(x.value); });
}

// ── Görünüm seçimi: her seçenek kendi önizlemesiyle bir kutucuk. Duvar kağıdı kutucukları flow.js, oda kutucukları
// pixel.js (tek kare), saat kutucukları faces.js ile çizilir; kart, yazı ve müzik kutucukları küçük HTML örnekleridir.
// Seçenekler ve adlar ana süreçten state.looks ile gelir. Seçim hemen uygulanır. En üstte görünüm kodu (paylaş / yapıştır).
// [anahtar, başlık, varsayılan, tür, ilk kurulumda da sorulsun mu]
const LOOK_GROUPS = [
  ['wallStyle', 'Arka plan tarzı', 'ipek', 'wall', true],
  ['theme', 'Renk', 'dark', 'wall', true],
  ['pixelScene', 'Pixel sahne', 'oda', 'room', true],
  ['roomView', 'Pencereden manzara', 'sehir', 'room', true],
  ['roomColor', 'Oda renkleri', 'mor', 'room', true],
  ['catCoat', 'Kedi', 'kara', 'room', true],
  ['cardStyle', 'Kart tarzı', 'cam', 'card', true],
  ['cardRadius', 'Köşeler', 'orta', 'seg', false],
  ['font', 'Yazı tipi', 'outfit', 'font', true],
  ['textStyle', 'Yazı efekti', 'sade', 'text', false],
  ['clockStyle', 'Kilit saati ve odak sayacı', 'ince', 'clock', false],
  ['musicStyle', 'Müzik kartı', 'plak', 'music', false],
];
const lookOf = (key) => state?.settings[key] || LOOK_GROUPS.find((g) => g[0] === key)[2];
const roomLook = (over = {}) => ({ view: lookOf('roomView'), color: lookOf('roomColor'), cat: lookOf('catCoat'), scene: lookOf('pixelScene'), ...over });
// Sahneye göre anlamı olmayan gruplar gizlenir: manzara ve oda rengi yalnız odada, kedi kedili sahnelerde.
const CATLESS = ['akvaryum', 'teraryum', 'tugla', 'yilan', 'karinca', 'gokta', 'sayi', 'dovus', 'boss'];
const lookGroupOn = (key, scene) => (key === 'roomView' || key === 'roomColor' ? scene === 'oda' : key === 'catCoat' ? !CATLESS.includes(scene) : true);
const tag = (name, cls, text) => Object.assign(document.createElement(name), cls ? { className: cls } : {}, text != null ? { textContent: text } : {});

// Kart kutucuğu: duvar kağıdının üstünde iki küçük kart (gerçek tarz ve köşeyle).
function miniDesk(id) {
  const desk = tag('span', `desk-mini card-${id}`);
  desk.append(tag('canvas', 'mini-bg'));
  const a = tag('span', 'mc');
  a.append(tag('b', '', '14:25'), tag('i'));
  const b = tag('span', 'mc');
  b.append(tag('i'), tag('i', 'short'));
  desk.append(a, b);
  return desk;
}
// Müzik kartı kutucuğu: kapak / plak / kaset / sade çizgileri.
function miniMusic(id) {
  const m = tag('span', `mm mm-${id}`);
  m.append(tag('i', 'mm-disc'), tag('i', 'mm-cover'), tag('i', 'mm-tape'), tag('span', 'mm-lines'));
  m.querySelector('.mm-lines').append(tag('i'), tag('i', 'short'), tag('i', 'bar'));
  return m;
}

function buildLooks(root, setup) {
  if (root.childElementCount || !state?.looks) return;
  if (!setup) root.append(buildCodeBox());
  for (const [key, title, , kind, inSetup] of LOOK_GROUPS) {
    if (setup && !inSetup) continue;
    const sec = tag('section', 'look-sec');
    sec.dataset.key = key;
    const grid = tag('div', kind === 'seg' ? 'look-seg' : 'look-grid');
    // Pixel sahnede önce sahneler, sonra oyunlar (adı "Oyun:" ile başlar).
    const opts = key === 'pixelScene' ? [...(state.looks[key] || [])].sort((a, b) => a[1].startsWith('Oyun') - b[1].startsWith('Oyun')) : state.looks[key] || [];
    for (const [id, name] of opts) {
      const tile = Object.assign(tag('button', kind === 'seg' ? 'look-pill' : 'look'), { type: 'button', title: name });
      tile.dataset.key = key;
      tile.dataset.id = id;
      if (kind === 'seg') tile.textContent = name;
      else {
        const pic = tag('span', key === 'catCoat' ? 'pic crop' : 'pic');
        if (kind === 'wall' || kind === 'room') pic.append(tag('canvas'));
        else if (kind === 'card') pic.append(miniDesk(id));
        else if (kind === 'font') { pic.classList.add('font-pic', `ff-${id}`); pic.append(tag('b', '', 'Aa'), tag('span', '', 'Pazartesi 14:25')); }
        else if (kind === 'text') { pic.classList.add('font-pic', `tx-${id}`); pic.append(tag('b', '', '14:25'), tag('span', '', 'Pazartesi')); }
        else if (kind === 'clock') { pic.classList.add('clock-pic'); pic.append(tag('span', 'face')); }
        else if (kind === 'music') pic.append(miniMusic(id));
        tile.append(pic, tag('span', 'name', name));
      }
      // Fotoğraf tarzı fotoğraf seçilmeden uygulanmaz: önce fotoğraf seçme penceresi.
      tile.addEventListener('click', () => (key === 'wallStyle' && id === 'foto' && !state?.settings.photo?.id ? pickPhoto() : window.masa.setSetting(key, id)));
      for (const ev of ['mouseenter', 'focus']) tile.addEventListener(ev, () => previewWith({ [key]: id }));
      for (const ev of ['mouseleave', 'blur']) tile.addEventListener(ev, () => previewWith({}));
      grid.append(tile);
    }
    sec.append(tag('h3', '', title), grid);
    if (key === 'cardRadius' && !setup) sec.append(buildAlpha());
    if (key === 'pixelScene' && !setup) sec.append(Object.assign(tag('div', 'game-recs'), { id: 'gameRecs' }));
    root.append(sec);
  }
}

// Saydamlık kaydırıcısı (20–100). Bırakınca kaydedilir; sürüklerken masaüstü canlı güncellenir.
function buildAlpha() {
  const row = tag('label', 'look-alpha');
  const input = Object.assign(tag('input'), { type: 'range', min: '20', max: '100', step: '5', id: 'cardAlpha' });
  const out = tag('b', '', '');
  input.addEventListener('input', () => { out.textContent = `%${input.value}`; previewWith({ cardAlpha: Number(input.value) }); window.masa.setSetting('cardAlpha', Number(input.value)); });
  row.append(tag('span', '', 'Saydamlık'), input, out);
  return row;
}

// Görünüm kodu: kendi kodunu kopyala, başkasının kodunu yapıştırıp uygula.
function buildCodeBox() {
  const box = tag('section', 'look-code');
  const mine = tag('div', 'lc-mine');
  const code = Object.assign(tag('code'), { id: 'lookCode' });
  const copy = Object.assign(tag('button', 'try', 'Kopyala'), { type: 'button', id: 'lookCopy' });
  copy.addEventListener('click', async () => {
    const text = state?.lookCode || '';
    try { await navigator.clipboard.writeText(text); } catch {
      const t = Object.assign(tag('textarea'), { value: text });
      document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
    }
    copy.textContent = 'Kopyalandı';
    setTimeout(() => { copy.textContent = 'Kopyala'; }, 1600);
  });
  const link = Object.assign(tag('button', 'try', 'Bağlantı'), { type: 'button', id: 'lookLinkCopy', title: 'Paylaşma bağlantısını kopyala: arkadaşın tıklayınca Masa bu görünümle açılır' });
  link.addEventListener('click', async () => {
    const text = state?.lookLink || '';
    try { await navigator.clipboard.writeText(text); } catch {
      const t = Object.assign(tag('textarea'), { value: text });
      document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
    }
    link.textContent = 'Kopyalandı';
    setTimeout(() => { link.textContent = 'Bağlantı'; }, 1600);
  });
  mine.append(tag('span', 'lc-label', 'Görünüm kodun'), code, copy, link);
  const form = Object.assign(tag('form', 'lc-row'), { id: 'lookCodeForm' });
  const input = Object.assign(tag('input'), { id: 'lookCodeIn', type: 'text', maxLength: 120, placeholder: 'Bir kod ya da bağlantı yapıştır: MASA-…', spellcheck: false });
  const apply = Object.assign(tag('button', 'try', 'Uygula'), { type: 'submit' });
  const err = Object.assign(tag('p', 'err'), { id: 'lookCodeErr', hidden: true, role: 'alert' });
  form.append(input, apply);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await window.masa.setSetting('lookCode', input.value);
    err.hidden = res.ok;
    err.textContent = res.error || '';
    if (res.ok) input.value = '';
  });
  const incoming = Object.assign(tag('p', 'lc-in'), { id: 'lookIncoming', hidden: true });
  incoming.setAttribute('role', 'status');
  box.append(mine, incoming, form, err, tag('small', 'empty', 'Kod ya da bağlantı duvar kağıdını, pixel sahneyi, kartları, yazıyı ve saatleri taşır; kişisel bilgi içermez.'));
  return box;
}

// Oyun rekorları: her oyunun rekoru ve bu haftanın en iyisi (oyunlar masaüstü kartında oynanır, aynı depolama).
function renderRecords(root) {
  const box = root.querySelector('#gameRecs');
  if (!box || !window.MasaGames) return;
  const names = Object.fromEntries(state.looks.pixelScene || []);
  const recs = window.MasaGames.records().filter((x) => x.best || x.week);
  const k = JSON.stringify(recs);
  if (box.dataset.k === k) return;
  box.dataset.k = k;
  box.replaceChildren();
  if (!recs.length) { box.append(tag('small', 'empty', 'Oyun rekorların burada görünür: bir oyun seç, karta tıkla, oyna.')); return; }
  box.append(tag('b', '', 'Rekorların'));
  for (const x of recs) {
    const row = tag('span', 'gr-row');
    row.append(tag('i', '', (names[x.id] || x.id).replace(/^Oyun: /, '')), tag('em', '', `bu hafta ${x.week}`), tag('strong', '', String(x.best)));
    box.append(row);
  }
}

// Önizlemeler yalnız görünürken ve ilgili seçim, saat ya da hava değişince yeniden çizilir.
const lookDrawn = new WeakMap();
function drawLooks(root, force) {
  if (!state || root.closest('[hidden]')) return;
  const view = window.Flow.viewFrom(state);
  const sky = [Math.floor(view.hour * 4), state.weather?.code ?? '', state.weather?.isDay ?? ''].join('|');
  const dpr = devicePixelRatio || 1;
  const code = root.querySelector('#lookCode');
  if (code) code.textContent = state.lookCode || '';
  const alpha = root.querySelector('#cardAlpha');
  if (alpha && document.activeElement !== alpha) {
    alpha.value = String(state.settings.cardAlpha ?? 100);
    alpha.nextElementSibling.textContent = `%${alpha.value}`;
  }
  const scene = lookOf('pixelScene');
  renderRecords(root);
  root.querySelectorAll('.look-sec[data-key]').forEach((sec) => { sec.hidden = !lookGroupOn(sec.dataset.key, scene); });
  root.querySelectorAll('.look, .look-pill').forEach((tile) => {
    const { key, id } = tile.dataset;
    const kind = LOOK_GROUPS.find((g) => g[0] === key)[3];
    const on = lookOf(key) === id;
    tile.classList.toggle('on', on);
    tile.setAttribute('aria-pressed', String(on));
    if (kind === 'seg' || kind === 'font') return;
    if (kind === 'text') { tile.querySelector('.pic').style.fontFamily = LP_FONT[lookOf('font')] || LP_FONT.outfit; return; }
    const pic = tile.querySelector('.pic');
    const w = pic.clientWidth, h = pic.clientHeight;
    if (!w || !h) return;
    const dep = {
      wall: [lookOf('wallStyle'), lookOf('theme'), photoKey()], room: [lookOf('roomView'), lookOf('roomColor'), lookOf('catCoat'), lookOf('pixelScene')],
      card: [lookOf('wallStyle'), lookOf('theme'), lookOf('cardRadius'), state.settings.cardAlpha], clock: [], music: [],
    }[kind];
    const k = [sky, ...dep].join('|');
    if (!force && lookDrawn.get(tile) === k) return;
    lookDrawn.set(tile, k);
    if (kind === 'clock') {
      const d = new Date();
      const p2 = (n) => String(n).padStart(2, '0');
      window.Faces.render(pic.querySelector('.face'), id, { a: p2(d.getHours()), b: p2(d.getMinutes()), h: d.getHours(), m: d.getMinutes(), s: 0 });
      return;
    }
    if (kind === 'card') {
      // Seçili köşe ve saydamlık kart kutucuklarında da görünsün.
      const mini = pic.querySelector('.desk-mini');
      mini.style.setProperty('--mr', { keskin: '1px', az: '3px', orta: '6px', cok: '9px' }[lookOf('cardRadius')] || '6px');
      mini.style.setProperty('--ga', String((state.settings.cardAlpha ?? 100) / 100));
      const c = mini.querySelector('canvas');
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      window.Flow.render(c.getContext('2d', READ), c.width, c.height, { ...view, wx: 'none' });
      return;
    }
    if (kind === 'music') return;
    const canvas = tile.querySelector('canvas');
    if (kind === 'wall') {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      window.Flow.render(canvas.getContext('2d', READ), canvas.width, canvas.height, { ...view, wx: 'none', [key === 'theme' ? 'theme' : 'style']: id });
      return;
    }
    // Sahne kutucukları kendi sahnesini gösterir; manzara, renk ve kedi kutucukları odayı (kedi pervazda).
    const over = { pixelScene: { scene: id }, roomView: { view: id, scene: 'oda' }, roomColor: { color: id, scene: 'oda' }, catCoat: { cat: id, scene: 'oda' } }[key];
    if (key === 'catCoat') {
      // Oda 3 kat büyük çizilir, kutucukta kedinin oturduğu pervaz görünür.
      canvas.style.width = `${w * 3}px`;
      canvas.style.height = `${h * 3}px`;
      canvas.style.left = `${-(w * 3 * 0.5 - w / 2)}px`;
      canvas.style.top = `${-(h * 3 * 0.6 - h / 2)}px`;
    }
    if (!tile.room) tile.room = window.PixelRoom.start(canvas, () => ({ state: { ...state, focus: {}, media: null } }), {}, { once: true, look: () => roomLook(over) });
    else tile.room.redraw();
  });
}

// ── Görünüm önizlemesi (solda): duvar kağıdı, pixel oda, kartlar, müzik kartı, kilit saati. Üzerine gelinen seçenek
// (lpOver) kayıtlı ayarın yerine denenir. Her parça yalnız kendi seçimleri değişince yeniden çizilir.
const LP_FONT = {
  outfit: 'Outfit, sans-serif', lora: 'Lora, Georgia, serif', caveat: 'Caveat, cursive',
  pixelify: '"Pixelify Sans", sans-serif', segoe: '"Segoe UI", system-ui, sans-serif', mono: '"Cascadia Mono", Consolas, monospace',
  bahnschrift: 'Bahnschrift, "Segoe UI", sans-serif',
  georgia: 'Georgia, "Times New Roman", serif',
  inkfree: '"Ink Free", "Segoe Print", cursive',
  segoeprint: '"Segoe Print", "Ink Free", cursive',
  candara: 'Candara, "Segoe UI", sans-serif',
  trebuchet: '"Trebuchet MS", "Segoe UI", sans-serif',
  comic: '"Comic Sans MS", "Segoe Print", cursive',
  sitka: '"Sitka Text", Georgia, serif',
};
const LP_RADIUS = { keskin: '3px', az: '6px', orta: '11px', cok: '16px' };
let lpOver = {};
let lpWallKey = '', lpRoomKey = '', lpRoom = null, lpRaf = 0;
const lpLook = (key) => lpOver[key] ?? (key === 'cardAlpha' ? state.settings.cardAlpha ?? 100 : lookOf(key));

// Önizleme tek bir öğe: Görünüm bölümünde ya da kurulumun görünüm adımında o yerin yanına (slot) taşınır.
// İç ölçüleri 624 px için çizili; dar yerde bütünüyle küçültülür (zoom).
const LP_W = 624, LP_H = 552; // önizlemenin çizildiği doğal boyut
function fitPreview() {
  const lp = $('lookPreview');
  const slot = lp.parentElement;
  if (lp.hidden || !slot?.classList.contains('lp-slot')) return;
  // Dar pencerede önizleme seçeneklerin üstünde yapışık durur: boyu da sınırlanır, seçenekler görünür kalsın.
  const narrow = getComputedStyle(slot).position === 'sticky' && slot.parentElement.classList.contains('look-split') && innerWidth <= 1100;
  const z = Math.min(1, Math.max(0.35, slot.clientWidth / LP_W), narrow ? 300 / LP_H : 1);
  if (Math.abs((Number(lp.style.zoom) || 1) - z) > 0.005) { lp.style.zoom = String(z); lpWallKey = ''; previewWith(lpOver); }
}
new ResizeObserver(fitPreview).observe(document.body);
function previewOn(on, slot) {
  const lp = $('lookPreview');
  if (on && slot && lp.parentElement !== slot) slot.append(lp);
  if (lp.hidden === !on) { if (on) fitPreview(); return; }
  lp.hidden = !on;
  lpOver = {};
  if (on) { lpWallKey = lpRoomKey = ''; fitPreview(); requestAnimationFrame(drawPreview); }
}
function previewWith(over) {
  lpOver = over;
  cancelAnimationFrame(lpRaf);
  lpRaf = requestAnimationFrame(drawPreview);
}
function drawPreview() {
  if (!state || $('lookPreview').hidden) return;
  const dpr = devicePixelRatio || 1;
  const view = window.Flow.viewFrom(state);
  // Duvar kağıdı (ve kilit saatinin bulanık zemini).
  const style = lpLook('wallStyle'), theme = lpLook('theme');
  const wallKey = [style, theme, Math.floor(view.hour * 4), view.wx, view.night, photoKey()].join('|');
  if (wallKey !== lpWallKey) {
    lpWallKey = wallKey;
    const c = $('lpWall');
    c.width = Math.round(c.clientWidth * dpr);
    c.height = Math.round(c.clientHeight * dpr);
    window.Flow.render(c.getContext('2d', READ), c.width, c.height, { ...view, style, theme });
    const lb = $('lpLockBg');
    lb.width = Math.round(lb.clientWidth / 2);
    lb.height = Math.round(lb.clientHeight / 2);
    lb.getContext('2d').drawImage(c, 0, 0, lb.width, lb.height);
  }
  // Kartlar: tarz, köşe, saydamlık, yazı tipi; müzik kartı görünümü.
  const cards = $('lpCards');
  const ga = Math.min(100, Math.max(20, Number(lpLook('cardAlpha')) || 100)) / 100;
  cards.className = `lp-cards card-${lpLook('cardStyle')} txt-${lpLook('textStyle')}${ga < 0.7 ? ' ga-low' : ''}`;
  cards.style.setProperty('--ga', String(ga));
  cards.style.setProperty('--pr', LP_RADIUS[lpLook('cardRadius')] || LP_RADIUS.orta);
  const font = lpLook('font');
  cards.style.fontFamily = LP_FONT[font] || LP_FONT.outfit;
  cards.style.fontSizeAdjust = font === 'outfit' ? 'none' : font === 'caveat' ? '.56' : '.5';
  cards.querySelector('.pv-music').dataset.look = lpLook('musicStyle');
  // Pixel oda.
  const roomKey = [lpLook('roomView'), lpLook('roomColor'), lpLook('catCoat'), lpLook('pixelScene'), Math.floor(view.hour * 12), state.weather?.code].join('|');
  if (roomKey !== lpRoomKey) {
    lpRoomKey = roomKey;
    const look = () => ({ view: lpLook('roomView'), color: lpLook('roomColor'), cat: lpLook('catCoat'), scene: lpLook('pixelScene') });
    if (!lpRoom) lpRoom = window.PixelRoom.start($('lpRoom'), () => ({ state: { ...state, focus: {}, media: null } }), {}, { once: true, look });
    else lpRoom.redraw();
  }
  // Kilit saati.
  const d = new Date();
  const p2 = (n) => String(n).padStart(2, '0');
  window.Faces.render($('lpClock'), lpLook('clockStyle'), { a: p2(d.getHours()), b: p2(d.getMinutes()), h: d.getHours(), m: d.getMinutes(), s: d.getSeconds() });
  $('lpDate').textContent = d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
}
setInterval(() => { if (!$('lookPreview').hidden && lpLook('clockStyle') === 'analog') drawPreview(); }, 1000);

function renderLooks() {
  if ($('looksBody').childElementCount) drawLooks($('looksBody'));
  if (!$('setup').hidden && setup.step === 4) drawPresets();
  drawPreview();
}

// İlk açılış: 3 kısa adım + "hazır" ekranı. Şehir ilk adımda doğrulanır; görünüm seçilince hemen uygulanır;
// geri kalan seçimler sonda birlikte. Yeni kullanıcı sade başlar (store DEFAULTS.hidden: az kart); diğer kartlar
// Düzen modundaki raftan ya da Ayarlar → Kartlar'dan eklenir.
const setup = { step: 1, school: 'none', student: false, football: false, music: true, teams: BASE_TEAMS.map((t) => t.id), started: false, preset: '', cards: new Set() };
const STEPS = 5;
// Hazır görünümler: duvar kağıdı + pixel sahne birlikte. Seçilen her anahtar ayarlara yazılır.
const PRESETS = [
  { id: 'oda', name: 'Şehir odası', note: 'Pencerede şehir, masada kedi', set: { wallStyle: 'ipek', theme: 'dark', pixelScene: 'oda', roomView: 'sehir', roomColor: 'mor', pixel: true } },
  { id: 'kamp', name: 'Kamp gecesi', note: 'Ateş, çadır, yıldızlar', set: { wallStyle: 'yildiz', theme: 'dark', pixelScene: 'kamp', pixel: true } },
  { id: 'akvaryum', name: 'Akvaryum', note: 'Balıklar, kabarcıklar, yosun', set: { wallStyle: 'dalga', theme: 'dark', pixelScene: 'akvaryum', pixel: true } },
  { id: 'sade', name: 'Sade', note: 'Yalnız kartlar, yumuşak renkler', set: { wallStyle: 'sade', theme: 'dark', pixel: false } },
];
let sceneRoom = null;
// Maskot (ui/guide.js) her adımda konuşma balonuyla ne yapılacağını söyler; seçeneklerin üzerine gelince anlatır.
let guide = null, sayTimer = null, poseTimer = null;
const SAY = {
  1: 'Selam, ben Masa! Masaüstünü birlikte canlandıracağız. Önce şunu söyle: hangi şehirdesin? Havayı oradan getiririm.',
  2: 'Seni biraz tanıyayım. Neleri seversin? Seçtiklerin masaüstüne kart olarak gelir.',
  3: 'Masanda hangi kartlar olsun? İstediklerine tıkla, istemediklerini boş bırak. Üzerine gelince ne işe yaradığını anlatırım.',
  4: 'En eğlenceli kısım! Birine tıkla, masaüstün hemen değişsin.',
  5: 'İşte bu kadar, masan hazır! Beni ne zaman istersen Ctrl+Alt+M ile çağırabilirsin.',
  student: 'Ders programını ve sınav günlerini ben hatırlarım. Okulunu seçmen yeter.',
  football: 'Takımının maç günü saati gösteririm, gol olunca haber veririm.',
  music: 'Çalan şarkıyı, kapağını, hatta sözlerini gösteririm.',
  cityErr: 'Hmm, o şehri bulamadım. Bir daha yazar mısın?',
  preset: 'Çok yakıştı! İstersen diğerlerini de dene.',
};
const STEP_POSE = { 1: 'wave', 2: 'think', 3: 'point', 4: 'paint', 5: 'cheer' };
const calmUI = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function say(key) {
  let text = SAY[key] || key;
  if (state?.settings?.lang === 'en') text = window.MASA_EN?.translate(text) ?? text;
  const p = $('sSay'), b = $('sBubble');
  if (p.dataset.full === text) return;
  p.dataset.full = text;
  $('sSayLive').textContent = text;
  clearInterval(sayTimer);
  b.classList.remove('pop');
  void b.offsetWidth;
  b.classList.add('pop');
  if (calmUI()) { p.textContent = text; b.classList.remove('typing'); return; }
  let i = 0;
  p.textContent = '';
  b.classList.add('typing');
  sayTimer = setInterval(() => {
    i = Math.min(text.length, i + 2);
    p.textContent = text.slice(0, i);
    if (i >= text.length) { clearInterval(sayTimer); b.classList.remove('typing'); }
  }, 24);
}
// Kısa bir poz (sevinç vb.), sonra adımın pozuna döner.
function guideMoment(fn, ms = 1400) {
  if (!guide) return;
  clearTimeout(poseTimer);
  fn(guide);
  poseTimer = setTimeout(() => guide?.pose(STEP_POSE[setup.step]), ms);
}
function showStep(n) {
  const prev = setup.step, back = n < prev, moving = prev !== n && !$('setup').hidden;
  setup.step = n;
  document.querySelectorAll('#setup .step').forEach((s) => {
    const on = Number(s.dataset.step) === n;
    s.classList.remove('enter', 'leave', 'back');
    if (on) {
      s.hidden = false;
      [...s.children].forEach((c, i) => c.style.setProperty('--i', String(i)));
      void s.offsetWidth;
      s.classList.add('enter');
      if (back) s.classList.add('back');
    } else if (moving && !s.hidden && Number(s.dataset.step) === prev && !calmUI()) {
      // Eski adım kayarak çıkar, sonra gizlenir.
      s.classList.add('leave');
      if (back) s.classList.add('back');
      setTimeout(() => { if (setup.step !== Number(s.dataset.step)) { s.hidden = true; s.classList.remove('leave', 'back'); } }, 230);
    } else s.hidden = true;
  });
  $('sBack').style.visibility = n === 1 || n === STEPS ? 'hidden' : 'visible';
  $('sNext').textContent = n === 1 ? 'Başlayalım' : n === STEPS ? 'Masaüstüne git' : n === STEPS - 1 ? 'Bitir' : 'İleri';
  $('sDots').replaceChildren(...Array.from({ length: STEPS }, (_, i) => Object.assign(document.createElement('i'), { className: i < n ? 'on' : '' })));
  if (n === 1 && !sceneRoom) {
    // Karşılama: kamp ateşi sahnesi canlı (kurulum kapanınca durur).
    sceneRoom = window.PixelRoom.start($('sScene'), () => ({ state: state && { ...state, focus: {}, media: null } }), {}, { look: () => ({ scene: 'kamp', view: 'sehir', color: 'mor', cat: 'kara' }), sleeping: () => $('setup').hidden || setup.step !== 1 });
  }
  if (n === 1) sceneRoom?.wake?.();
  if (n === 3) drawCards();
  if (n === 4) drawPresets();
  if (!guide && window.MasaGuide) guide = window.MasaGuide.create($('sGuide'));
  guide?.start();
  clearTimeout(poseTimer);
  if (n === STEPS) guide?.cheer();
  else { guide?.pose(STEP_POSE[n]); if (moving) guide?.hop(); }
  say(n);
}
function pressed(btn, on) { btn.setAttribute('aria-pressed', String(on)); btn.classList.toggle('on', on); }
function openSetup() {
  setup.started = true;
  const c = state.calendar;
  const opts = [...c.presets.map((p) => [p.id, p.name]), ['custom', 'Başka okul (takvimi kendim gireceğim)']];
  $('sSchool').replaceChildren(...opts.map(([v, text]) => Object.assign(document.createElement('option'), { value: v, textContent: text })));
  pressed($('sStudent'), setup.student);
  pressed($('sFootball'), setup.football);
  pressed($('sMusicPick'), setup.music);
  const off = new Set(state.settings.hidden || []);
  setup.cards = new Set(CARD_PICKS.map((c) => c.id).filter((id) => (!off.has(id) && (id !== 'deals' || state.settings.deals !== false))));
  $('sCards').replaceChildren();
  $('sCity').value = state.settings.city?.name || '';
  $('setup').hidden = false;
  showStep(1);
  $('sCity').focus();
}
$('sStudent').addEventListener('click', () => {
  setup.student = !setup.student;
  pressed($('sStudent'), setup.student);
  $('sStudentMore').hidden = !setup.student;
});
$('sFootball').addEventListener('click', () => {
  setup.football = !setup.football;
  pressed($('sFootball'), setup.football);
  $('sTeams').hidden = !setup.football;
  if (setup.football && !$('sTeams').childElementCount) {
    fillTeams($('sTeams'), setup.teams, (ids, input) => {
      if (ids.length > teamMax) { input.checked = false; return; }
      setup.teams = ids;
    });
  }
});
$('sMusicPick').addEventListener('click', () => { setup.music = !setup.music; pressed($('sMusicPick'), setup.music); });
for (const b of document.querySelectorAll('#setup .pick')) {
  const tell = () => { say(b.dataset.say); guide?.pose(b.dataset.say); };
  b.addEventListener('pointerenter', tell);
  b.addEventListener('focus', tell);
  b.addEventListener('click', () => { if (b.getAttribute('aria-pressed') === 'true') guideMoment((g) => g.hop(), 500); });
}

// Kart seçimi (3.79): her kartın küçük bir örneği; seçilenler masaüstüne gelir, seçilmeyenler gizlenir.
// Örnekteki sayılar örnektir (gerçek veri kurulumdan sonra gelir).
const CARD_PICKS = [
  { id: 'weather', name: 'Hava', note: 'Şehrinin havası, saat saat ve önümüzdeki günler', pv: '<b class="cp-big">18°</b><span>Parçalı bulutlu</span><span class="cp-dim">Yarın 21° · Cmt 16°</span>' },
  { id: 'dates', name: 'Tarihler', note: 'Vize, sınav, doğum günü: kaç gün kaldığını sayar', pv: '<span class="cp-dim">Final haftası</span><b class="cp-big">12 gün</b>' },
  { id: 'tasks', name: 'Yapılacaklar', note: 'Kısa yapılacaklar listesi, tikleyip geçersin', pv: '<span>☐ Ödevi teslim et</span><span class="cp-done">☑ Kitabı iade et</span><span>☐ Annemi ara</span>' },
  { id: 'pano', name: 'Pano', note: 'Link, yazı ya da resim kopyala, Ctrl+Alt+V ile masaüstüne iğnele; bir haftada solup kalkar', pv: '<span class="cp-pins"><i class="l">youtube.com</i><i>Ödev: 4. bölüm</i><i class="m"></i></span>' },
  { id: 'note', name: 'Not', note: 'Masaüstünde duran bir not kâğıdı', pv: '<span class="cp-note">Cuma 14.00 hocayla görüşme, slaytları getir</span>' },
  { id: 'fx', name: 'Piyasa', note: 'Dolar, euro ve gram altın, gün içinde güncellenir', pv: '<span class="cp-row"><i>Dolar</i><b>34,12</b><em class="up">▲</em></span><span class="cp-row"><i>Euro</i><b>37,05</b><em class="dn">▼</em></span><span class="cp-row"><i>Altın</i><b>2.950</b><em class="up">▲</em></span>' },
  { id: 'usage', name: 'Ekran süresi', note: 'Bugün bilgisayarda ne kadar, hangi uygulamada', pv: '<span class="cp-ring"></span><b>3 sa 12 dk</b>' },
  { id: 'sys', name: 'Sistem', note: 'İşlemci, bellek, pil ve internet', pv: '<span class="cp-bar"><i data-v=".42"></i></span><span class="cp-bar"><i data-v=".68"></i></span><span class="cp-dim">İşlemci %42 · Bellek %68</span>' },
  { id: 'poem', name: 'Günün şiiri', note: 'Her gün dört dizelik bir şiir', pv: '<span class="cp-poem">Ne içindeyim zamanın,<br>Ne büsbütün dışında</span>' },
  { id: 'links', name: 'Kısayollar', note: 'Sık açtığın uygulama, oyun ve klasörler tek tıkta', pv: '<span class="cp-icons"><i></i><i></i><i></i><i></i></span>' },
  { id: 'finder', name: 'Klasör aç', note: '"vize pdf" yaz, dosyayı bulup açar', pv: '<span class="cp-search">vize pdf</span><span class="cp-dim">Veri Yapıları Vize.pdf</span>' },
  { id: 'etkinlik', name: 'Etkinlikler', note: 'Şehrindeki konser, tiyatro, festival', pv: '<span class="cp-dim">Cumartesi · 20.30</span><b>Açık hava konseri</b>' },
  { id: 'deals', name: 'Oyun fırsatları', note: "Epic'te bedava, Steam'de indirimdeki oyunlar", pv: '<span class="cp-row"><i>Epic</i><b>Bedava</b></span><span class="cp-row"><i>Steam</i><b>%75</b></span>' },
  { id: 'abone', name: 'Abonelikler', note: 'Spotify, Netflix…: ne zaman ödeme var, ayda ne tutuyor', pv: '<span class="cp-row"><i>Spotify</i><b>3 gün</b></span><span class="cp-dim">Ayda toplam 420 TL</span>' },
  { id: 'ses', name: 'Ses', note: 'Uygulamaların sesini ayrı ayrı aç kıs', pv: '<span class="cp-bar"><i data-v=".8"></i></span><span class="cp-bar"><i data-v=".35"></i></span><span class="cp-dim">Tarayıcı · Oyun</span>' },
];
function drawCards() {
  const box = $('sCards');
  if (!box.childElementCount) {
    box.replaceChildren(...CARD_PICKS.map((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cpick';
      b.dataset.id = c.id;
      b.innerHTML = `<span class="cp-pv" aria-hidden="true">${c.pv}</span><span class="cp-name"><b></b><i class="cp-check" aria-hidden="true"></i></span>`;
      b.querySelector('.cp-name b').textContent = c.name;
      b.querySelectorAll('[data-v]').forEach((i) => i.style.setProperty('--v', i.dataset.v)); // CSP: satır içi stil yok
      b.title = c.note;
      b.addEventListener('click', () => {
        if (setup.cards.has(c.id)) setup.cards.delete(c.id); else { setup.cards.add(c.id); guideMoment((g) => g.hop(), 500); }
        pressed(b, setup.cards.has(c.id));
      });
      const tell = () => { say(c.note); guide?.pose('point'); };
      b.addEventListener('pointerenter', tell);
      b.addEventListener('focus', tell);
      return b;
    }));
  }
  box.querySelectorAll('.cpick').forEach((b) => pressed(b, setup.cards.has(b.dataset.id)));
}

// Hazır görünüm kartları: duvar kağıdı ve sahnesi küçük çizilir; tıklayınca masaüstüne uygulanır.
function drawPresets() {
  const box = $('sPresets');
  if (!box.childElementCount) {
    box.replaceChildren(...PRESETS.map((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'preset';
      b.dataset.id = p.id;
      b.innerHTML = '<span class="pv"><canvas class="pv-wall"></canvas><canvas class="pv-room"></canvas></span><b></b><small></small>';
      b.querySelector('b').textContent = p.name;
      b.querySelector('small').textContent = p.note;
      if (!p.set.pixel) { b.querySelector('.pv-room').hidden = true; b.querySelector('.pv').insertAdjacentHTML('beforeend', '<span class="pv-cards"><i></i><i></i><i></i><i></i><i></i></span>'); }
      b.addEventListener('click', () => applyPreset(p));
      return b;
    }));
  }
  if (!setup.preset) setup.preset = PRESETS.find((p) => p.set.pixelScene === state.settings.pixelScene && p.set.wallStyle === state.settings.wallStyle)?.id || '';
  const dpr = devicePixelRatio || 1;
  const view = window.Flow.viewFrom(state);
  box.querySelectorAll('.preset').forEach((b) => {
    const p = PRESETS.find((x) => x.id === b.dataset.id);
    b.classList.toggle('on', setup.preset === p.id);
    b.setAttribute('aria-pressed', String(setup.preset === p.id));
    const wall = b.querySelector('.pv-wall');
    const w = wall.clientWidth, h = wall.clientHeight;
    if (!w || !h || b.dataset.drawn) return;
    b.dataset.drawn = '1';
    wall.width = Math.round(w * dpr); wall.height = Math.round(h * dpr);
    window.Flow.render(wall.getContext('2d', READ), wall.width, wall.height, { ...view, wx: 'none', style: p.set.wallStyle, theme: p.set.theme });
    if (p.set.pixel) window.PixelRoom.start(b.querySelector('.pv-room'), () => ({ state: { ...state, focus: {}, media: null } }), {}, { once: true, look: { scene: p.set.pixelScene, view: p.set.roomView || 'sehir', color: p.set.roomColor || 'mor', cat: 'kara' } });
  });
}
async function applyPreset(p) {
  setup.preset = p.id;
  drawPresets();
  say('preset');
  guideMoment((g) => g.cheer());
  for (const [k, v] of Object.entries(p.set)) await window.masa.setSetting(k, v);
}

$('sBack').addEventListener('click', () => showStep(Math.max(1, setup.step - 1)));
$('sCity').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('sNext').click(); });
$('sNext').addEventListener('click', async () => {
  if (setup.step === 1) {
    const city = sCityBox.value();
    $('sCity').value = city;
    if (city && city !== state.settings.city?.name) {
      $('sNext').disabled = true;
      const res = await window.masa.setCity(city);
      $('sNext').disabled = false;
      $('sCityErr').hidden = res.ok;
      $('sCityErr').textContent = res.error || '';
      if (!res.ok) { say('cityErr'); guideMoment((g) => g.pose('sad'), 2600); return; }
    }
  }
  if (setup.step === STEPS - 1) {
    // Bitir: seçimler uygulanır, "hazır" ekranı gösterilir. Masaya sorulmadan dokunan şeyler (kilit ekranı resmi,
    // masaüstünü toplama, kilit saati) kapalı başlar; Ayarlar'dan açılır.
    $('sNext').disabled = true;
    const football = setup.football && setup.teams.length > 0;
    await window.masa.setCalendar(setup.student ? $('sSchool').value : 'none');
    await window.masa.setSetting('card', { id: 'classes', on: setup.student });
    if (football) await window.masa.setSetting('teams', setup.teams);
    await window.masa.setSetting('matches', football);
    await window.masa.setSetting('music', setup.music);
    await window.masa.setSetting('lyrics', setup.music);
    for (const c of CARD_PICKS) {
      if (c.id === 'deals') await window.masa.setSetting('deals', setup.cards.has('deals'));
      await window.masa.setSetting('card', { id: c.id, on: setup.cards.has(c.id) });
    }
    await window.masa.setSetting('lockClock', false);
    await window.masa.setupDone();
    await window.masa.setSetting('lockImage', false);
    $('sNext').disabled = false;
    return showStep(STEPS);
  }
  if (setup.step < STEPS) return showStep(setup.step + 1);
  // Hazır ekranı: Windows ile başlama seçimi, sonra pencere kapanır (öğrenciye ders ekleme bölümü açık kalır).
  await window.masa.setSetting('startup', $('sStartup').checked);
  $('setup').hidden = true;
  guide?.stop();
  if (setup.student) { setCat('classes'); $('clsName')?.focus(); return; }
  setCat(cat);
  window.masa.toggleControl();
});
$('setupAgain').addEventListener('click', openSetup);

// Tam kaldırma (main/uninstall.js): ilk tık onay ister, 5 sn içinde ikinci tık kaldırır.
let unArm = 0, unTimer = 0;
$('uninstall').addEventListener('click', async () => {
  const b = $('uninstall'), note = $('uninstallNote');
  if (Date.now() > unArm) {
    unArm = Date.now() + 5000;
    b.textContent = 'Emin misin? Her şey silinir';
    b.classList.add('armed');
    clearTimeout(unTimer);
    unTimer = setTimeout(() => { b.textContent = 'Kaldır'; b.classList.remove('armed'); }, 5000);
    return;
  }
  clearTimeout(unTimer);
  b.disabled = true;
  b.textContent = 'Kaldırılıyor…';
  const res = await window.masa.uninstall();
  if (!res?.ok) {
    b.disabled = false; b.textContent = 'Kaldır'; b.classList.remove('armed'); unArm = 0;
    note.textContent = res?.error || 'Kaldırılamadı.';
  } else note.textContent = 'Masa kapanıyor ve kaldırılıyor. Görüşmek üzere!';
});
$('layoutEdit').addEventListener('click', () => window.masa.layoutEdit(true));

window.masa.onState((s) => {
  const first = !state;
  state = s;
  window.MasaPhoto.sync(s);
  render();
  renderPhoto();
  $('recaps').checked = s.settings.recaps !== false;
  $('version').textContent = s.update ? `${s.version} · ${s.update} indirildi, kurulmayı bekliyor` : s.version || '';
  $('sideVersion').textContent = s.version ? `Masa ${s.version}` : '';
  $('updateNow').hidden = !s.update;
  $('teamsNote').textContent = `${teamsText(s.settings.teams || [])} · solda`;
  if (first) {
    let saved = '';
    try { saved = localStorage.getItem('masa.cat') || ''; } catch { /* depolama kapalı */ }
    setCat(saved);
  }
  if (!s.onboarded && !setup.started) openSetup();
  renderNews();
  renderTour();
  $('autoUpdate').checked = state.settings.autoUpdate !== false;
  $('notch').checked = state.settings.notch === true;
  $('dock').checked = state.settings.dock !== false;
  $('notchMode').value = state.nectarModes?.notch || 'smart';
  $('dockMode').value = state.nectarModes?.dock || 'fixed';
  $('notchMode').disabled = !$('notch').checked;
  $('dockMode').disabled = !$('dock').checked;
  renderLogos();
  renderHoles();
});
window.masa.ready();

// ── Logo: altı renk; tıklayınca tepsi, görev çubuğu ve bildirim simgesi değişir (main/windows.js applyLogo).
let logoKey = '';
function renderLogos() {
  const cur = state.settings.logo || 'masa';
  $('brandLogo').src = `img/logo/${cur}.png`;
  const key = `${cur}|${JSON.stringify(state.logos)}`;
  if (key === logoKey) return;
  logoKey = key;
  $('logoGrid').replaceChildren(...(state.logos || []).map(([id, name]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `logo-opt${id === cur ? ' on' : ''}`;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(id === cur));
    const img = Object.assign(document.createElement('img'), { src: `img/logo/${id}.png`, alt: '', width: 96, height: 96 });
    b.append(img, tag('b', '', name), tag('small', '', id === 'masa' ? 'Asıl logo' : id === cur ? 'Seçili' : ''));
    b.addEventListener('click', () => window.masa.setSetting('logo', id));
    return b;
  }));
}

// ── Gizle düğmesi tarzı (ui/holes.js): her seçenekte o tarzın pixel önizlemesi oynar.
let holesKey = '', holesTimer = 0, holesTick = 0;
function renderHoles() {
  const H = window.MasaHoles, cur = H.pick(state.settings.holeStyle);
  if (cur === holesKey) return;
  holesKey = cur;
  $('holeGrid').replaceChildren(...H.STYLES.map(([id, name, desc]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `hole-opt${id === cur ? ' on' : ''}`;
    b.dataset.style = id;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(id === cur));
    const cv = Object.assign(document.createElement('canvas'), { width: 11, height: 11 });
    H.paint(cv.getContext('2d'), id, 0);
    b.append(cv, tag('b', '', name), tag('small', '', desc));
    b.addEventListener('click', () => window.masa.setSetting('holeStyle', id));
    return b;
  }));
  if (!holesTimer) {
    holesTimer = setInterval(() => {
      if (!$('holeGrid').offsetParent || document.hidden) return; // bölüm açık değilken çizilmez
      holesTick++;
      for (const cv of $('holeGrid').querySelectorAll('canvas')) H.paint(cv.getContext('2d'), cv.parentElement.dataset.style, holesTick);
    }, 170);
  }
}

// ── Yenilikler: güncellemeden sonra (state.news, main/news.js). "Harika" ya da Esc kapatır, bir daha gösterilmez.
let newsRoom = null, newsShown = '';
function renderNews() {
  const list = state?.news;
  const box = $('news');
  if (!list?.length || !$('setup').hidden) { if (!box.hidden && !list?.length) box.hidden = true; return; }
  const key = list.map((v) => v.version).join(',');
  if (newsShown === key) return;
  newsShown = key;
  const [first] = list;
  $('newsTitle').textContent = `Masa ${first.version.replace(/\.0$/, '')} ile gelenler`;
  $('newsTag').textContent = `${state.version}`;
  const items = list.flatMap((v) => v.items).slice(0, 12);
  $('newsList').replaceChildren(...items.map((it, i) => {
    const li = document.createElement('li');
    li.style.setProperty('--i', String(i));
    if (it.title) li.append(tag('b', '', it.title));
    li.append(tag('span', '', it.text));
    return li;
  }));
  const rest = list.flatMap((v) => v.items).length - items.length;
  $('newsMore').textContent = rest > 0 ? `ve ${rest} değişiklik daha` : list.length > 1 ? `${list.length} sürümün yenilikleri` : '';
  box.hidden = false;
  if (!newsRoom) newsRoom = window.PixelRoom.start($('newsScene'), () => ({ state: state && { ...state, media: null } }), {}, { sleeping: () => $('news').hidden });
  setTimeout(() => $('newsOk').focus(), 60);
}
function closeNews() {
  if ($('news').hidden) return;
  $('news').hidden = true;
  window.masa.newsSeen();
  renderTour();
}
$('newsOk').addEventListener('click', closeNews);

// ── Rehber (3.87): ilk kurulumdan sonra ve güncelleyen eski kullanıcılara bir kez (state.tour, main/news.js).
// Ayar penceresinin üstünde karartma + vurgulanan yer + maskotlu balon. Genel → Rehber'den yeniden başlar.
// Bitirince ya da geçince tour:done (bir daha kendiliğinden açılmaz). Masaüstündeki düğmeler bu pencerede
// görünmediği için ikinci adımda simgeleriyle anlatılır.
const ICON = {
  open: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  hole: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M4 12h16M10 8h4M10 16h4"/>',
  pix: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 15l5-4 4 3 3-2 6 4"/><circle cx="16" cy="9" r="1.5"/>',
  card: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 9h16M15 6.5l1.5 1 1.5-1"/>',
  tray: '<rect x="3" y="15" width="18" height="5" rx="1.5"/><circle cx="16" cy="17.5" r="1"/><circle cx="12.5" cy="17.5" r="1"/><path d="M12 4v7M9 8l3 3 3-3"/>',
};
const TOUR = [
  { pose: 'wave', title: "Masa'ya hoş geldin", text: "Masa masaüstüne kartlar koyar: saat, hava, tarihler, müzik, pixel sahne… Seçenek çok; bir dakikada nerede ne var göstereyim.", next: 'Başlayalım' },
  {
    pose: 'point', title: 'Masaüstündeki düğmeler', text: 'Kartların üstünde birkaç küçük düğme var:',
    extra: [
      ['open', 'Ayarlar', "Bu pencereyi açar. Kısayol: Ctrl+Alt+M. Esc ile kapanır, kartlar geri gelir."],
      ['hole', 'Gizle', "Kartları kaldırır, masaüstün boşalır. Sağ üstteki küçük Masa logosuna tıkla, geri gelirler."],
      ['card', 'Kart başlıkları', 'Etkinlikler, namaz vakitleri gibi kartların başlığına tıklayınca kart açılır ya da kapanır.'],
      ['pix', 'Pixel sahne', 'Fareyle üstüne gel, canlanır; tıklayınca tepki verir. Bazı sahneler oyun, klavyeyle oynanır.'],
      ['tray', 'Saatin yanındaki simge', 'Masa orada yaşar: sağ tıkla menü, güncelleme ve çıkış.'],
    ],
  },
  { cat: 'dates', target: () => groupRect('dates', 'recap'), pose: 'student', title: 'Masam: senin bilgilerin', text: 'Sınav ve doğum günü geri sayımları, ders programı, yapılacaklar, abonelikler, odak sayacı, not… Bir şey eklemek istediğinde buradan.' },
  { cat: 'looks', target: () => navRect('looks'), pose: 'paint', title: 'Görünüm', text: 'Duvar kağıdı, renkler, pixel sahne, kart tarzı, saat ve yazı tipi. Bir seçeneğin üstüne gelince önizlenir, tıklayınca masaüstüne uygulanır.' },
  { cat: 'cards', target: () => navRect('cards'), pose: 'point', title: 'Kartlar', text: 'Hangi kartlar görünsün? Hepsini buradan açıp kapatırsın: maçlar, namaz vakitleri, yemekhane, dini günler… Her kartın kendi ayarı hemen altında.' },
  { cat: 'cards', target: () => elRect('layoutEdit', 6), pose: 'think', title: 'Kartların yerini değiştir', text: '"Düzeni değiştir"e bas: kartları masaüstünde sürükleyip yerleştirirsin, boyutlarını seçersin ya da hazır düzenlerden birini denersin. Bitince "Bitti".' },
  { target: () => elRect('setSearch', 8), pose: 'think', title: 'Bulamadığını ara', text: 'Bir ayarın yerini bilmiyorsan buraya yaz: "hava", "duvar", "maç", "şehir"… Kısayol Ctrl+F.' },
  { cat: 'general', target: () => navRect('general'), pose: 'idle', title: 'Genel', text: 'Şehir, dil, Windows ile başlama, bildirimler ve güncellemeler. Bu rehberi de buradan yeniden açabilirsin.' },
  { pose: 'cheer', title: 'Hazırsın!', text: 'Ayarları Esc ile kapatınca kartlar masaüstüne döner. Güncellemeler kendiliğinden gelir; yeni bir şey eklenince burada anlatırım.', next: 'Bitir' },
];
let tourAt = -1, tourGuide = null, tourAsked = false;
const tourPad = (r, p) => r && { left: r.left - p, top: r.top - p, right: r.right + p, bottom: r.bottom + p };
function navRect(cat) { const b = document.querySelector(`.side .nav[data-cat="${cat}"]`); return b ? tourPad(b.getBoundingClientRect(), 4) : null; }
function groupRect(a, b) {
  const x = navRect(a), y = navRect(b);
  return x && y ? { left: Math.min(x.left, y.left), top: x.top, right: Math.max(x.right, y.right), bottom: y.bottom } : x;
}
function elRect(id, p) {
  const el = $(id);
  if (!el) return null;
  const host = el.closest('.set, .search') || el;
  host.scrollIntoView?.({ block: 'center' });
  return tourPad(host.getBoundingClientRect(), p);
}
function svgIcon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = ICON[name];
  return svg;
}
function startTour() {
  if (!$('setup').hidden) return;
  if (!$('news').hidden) return; // önce yenilikler
  tourAt = 0;
  $('tour').hidden = false;
  if (!tourGuide && window.MasaGuide) tourGuide = window.MasaGuide.create($('tourGuide'));
  showTourStep();
  setTimeout(() => $('tourNext').focus(), 60);
}
function showTourStep() {
  const st = TOUR[tourAt];
  if (!st) return endTour();
  if (st.cat) setCat(st.cat);
  $('tourStep').textContent = `${tourAt + 1} / ${TOUR.length}`;
  $('tourTitle').textContent = window.MasaLang?.t(st.title) ?? st.title;
  $('tourText').textContent = window.MasaLang?.t(st.text) ?? st.text;
  const ex = $('tourExtra');
  ex.hidden = !st.extra;
  ex.replaceChildren(...(st.extra || []).map(([ic, b, t]) => { const li = document.createElement('li'); li.append(svgIcon(ic), tag('b', '', b), tag('span', '', t)); return li; }));
  $('tourBack').hidden = tourAt === 0;
  $('tourNext').textContent = st.next || 'İleri';
  tourGuide?.pose(st.pose || 'idle');
  // Bölüm değişince düzen oturduktan sonra ölç.
  requestAnimationFrame(() => requestAnimationFrame(() => placeTour(st)));
}
function placeTour(st) {
  const hole = $('tourHole'), card = $('tourCard');
  const r = st.target ? st.target() : null;
  const W = innerWidth, H = innerHeight;
  card.classList.toggle('center', !r);
  hole.hidden = !r;
  if (!r) { card.style.left = card.style.top = ''; return; }
  Object.assign(hole.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.right - r.left}px`, height: `${r.bottom - r.top}px` });
  const cw = card.offsetWidth, chh = card.offsetHeight, gap = 18;
  let x, y;
  if (r.right + gap + cw < W - 12) { x = r.right + gap; y = r.top + (r.bottom - r.top) / 2 - chh / 2; } // sağında
  else if (r.bottom + gap + chh < H - 12) { x = r.left + (r.right - r.left) / 2 - cw / 2; y = r.bottom + gap; } // altında
  else { x = r.left + (r.right - r.left) / 2 - cw / 2; y = r.top - gap - chh; } // üstünde
  card.style.left = `${Math.round(Math.max(12, Math.min(W - cw - 12, x)))}px`;
  card.style.top = `${Math.round(Math.max(12, Math.min(H - chh - 12, y)))}px`;
}
function endTour() {
  if (tourAt < 0) return;
  tourAt = -1;
  $('tour').hidden = true;
  window.masa.tourDone?.();
}
$('tourNext').addEventListener('click', () => { tourAt++; showTourStep(); });
$('tourBack').addEventListener('click', () => { tourAt = Math.max(0, tourAt - 1); showTourStep(); });
$('tourSkip').addEventListener('click', endTour);
$('tourAgain').addEventListener('click', startTour);
document.addEventListener('keydown', (e) => {
  if (tourAt < 0) return;
  if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); endTour(); } else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); $('tourNext').click(); } else if (e.key === 'ArrowLeft' && tourAt > 0) { e.preventDefault(); $('tourBack').click(); }
}, true);
addEventListener('resize', () => { if (tourAt >= 0) placeTour(TOUR[tourAt]); });
// Kendiliğinden: kurulum bitmiş, yenilikler kapanmış, rehber görülmemişse bu pencerede bir kez.
function renderTour() {
  if (!state?.tour || tourAsked || tourAt >= 0 || !$('setup').hidden || !$('news').hidden) return;
  tourAsked = true;
  setTimeout(startTour, 500);
}
$('news').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeNews(); } });

// ── Kendi fotoğrafın (Görünüm): seç, kaldır, pixel seçenekleri, küçük önizleme.
function photoKey() {
  const p = state?.settings.photo || {};
  return [window.MasaPhoto.id(), p.block, p.palette, p.colors, p.dither, p.light].join(',');
}
async function pickPhoto() {
  $('phErr').hidden = true;
  const res = await window.masa.photoPick();
  if (!res.ok && res.error) { $('phErr').hidden = false; $('phErr').textContent = res.error; }
}
let phDrawn = '';
function renderPhoto() {
  if (!state) return;
  const p = state.settings.photo || {};
  const has = !!p.id;
  $('photoBox').classList.toggle('none', !has);
  $('phPick').textContent = has ? 'Başka fotoğraf' : 'Fotoğraf seç';
  $('phRemove').hidden = !has;
  $('phUse').hidden = !has || state.settings.wallStyle === 'foto';
  $('phNote').textContent = has
    ? (state.settings.wallStyle === 'foto' ? 'Duvar kağıdın bu fotoğraf. Seçenekleri değiştirince hemen uygulanır.' : 'Fotoğrafın hazır; duvar kağıdı başka bir tarzda.')
    : 'Bir fotoğraf seç: pixel resme çevrilip duvar kağıdın olur, istersen odanın duvarına poster olarak asılır.';
  for (const [id, k] of [['phBlock', 'block'], ['phPalette', 'palette'], ['phColors', 'colors']]) if (document.activeElement !== $(id)) $(id).value = String(p[k] ?? '');
  $('phDither').checked = !!p.dither;
  $('phLight').checked = p.light !== false;
  $('phPoster').checked = !!p.poster;
  const c = $('phPreview');
  const key = [photoKey(), state.settings.theme, c.clientWidth].join('|');
  if (key === phDrawn || !c.clientWidth) return;
  phDrawn = key;
  const dpr = devicePixelRatio || 1;
  c.width = Math.round(c.clientWidth * dpr); c.height = Math.round(c.clientHeight * dpr);
  const g = c.getContext('2d', READ);
  if (!has || !window.MasaPhoto.ready()) { g.clearRect(0, 0, c.width, c.height); return; }
  window.Flow.render(g, c.width, c.height, { ...window.Flow.viewFrom(state), style: 'foto', wx: 'none', photo: { ...p, light: false } });
}
$('phPick').addEventListener('click', pickPhoto);
$('phUse').addEventListener('click', () => window.masa.setSetting('wallStyle', 'foto'));
$('phRemove').addEventListener('click', () => window.masa.photoRemove());
for (const [id, k, num] of [['phBlock', 'block'], ['phPalette', 'palette'], ['phColors', 'colors', true]]) {
  $(id).addEventListener('change', (e) => window.masa.setSetting('photo', { [k]: num ? Number(e.target.value) : e.target.value }));
}
for (const [id, k] of [['phDither', 'dither'], ['phLight', 'light'], ['phPoster', 'poster']]) {
  $(id).addEventListener('change', (e) => window.masa.setSetting('photo', { [k]: e.target.checked }));
}
// Fotoğraf yüklenince önizlemeler yeniden çizilir.
window.MasaPhoto.onChange(() => { phDrawn = ''; lpWallKey = ''; renderPhoto(); renderLooks(); });

// ── Hata raporu (Genel): açıklama + isteğe bağlı kart görüntüsü → İndirilenler'de .zip.
$('repBuild').addEventListener('click', async () => {
  const btn = $('repBuild');
  btn.disabled = true;
  btn.textContent = 'Hazırlanıyor…';
  const res = await window.masa.buildReport($('repNote').value, $('repShot').checked);
  btn.disabled = false;
  btn.textContent = 'Raporu hazırla';
  $('repMsg').hidden = false;
  $('repMsg').textContent = res.ok ? `Hazır: İndirilenler'de ${res.name}. Dosya Gezgin'de seçili; WhatsApp ya da e-postayla gönderebilirsin.` : res.error || 'Rapor hazırlanamadı.';
  if (res.ok) $('repNote').value = '';
});

// ── Özet: dönem seç, kart çizilir; kopyala ya da kaydet.
let recapPeriod = 'week', recapData = null, recapSeq = 0, recapDrawing = null;
// Çizim sürerken Kaydet/Kopyala basılırsa bitmesi beklenir (yazı tipleri yüklenirken yarım kart kaydediliyordu).
function loadRecap() {
  if (!state) return Promise.resolve();
  const seq = ++recapSeq;
  recapDrawing = (async () => {
    const data = await window.masa.recapGet(recapPeriod);
    if (seq !== recapSeq) return;
    await window.MasaRecap.draw($('rcpCanvas'), data, state);
    if (seq === recapSeq) recapData = data;
  })();
  return recapDrawing;
}
// Durum henüz gelmediyse (sayfa erken açıldı) ya da çizim yenisiyle yarıda kaldıysa birkaç kez yeniden denenir;
// eskiden bu durumda Kaydet/Kopyala sessizce hiçbir şey yapmıyordu.
async function recapReady() {
  for (let i = 0; i < 40 && !recapData; i++) {
    if (!state) { await new Promise((r) => setTimeout(r, 250)); continue; }
    try { await (recapDrawing || loadRecap()); } catch { /* çizim düştü: yeniden dene */ }
    if (!recapData) { try { await loadRecap(); } catch { /* yeniden dene */ } }
  }
  if (!recapData) $('rcpMsg').textContent = 'Özet hazırlanamadı, biraz sonra yeniden dene.';
  return !!recapData;
}
document.querySelectorAll('.rcp-seg button').forEach((b) => b.addEventListener('click', () => {
  recapPeriod = b.dataset.period;
  recapData = null;
  document.querySelectorAll('.rcp-seg button').forEach((x) => x.classList.toggle('on', x === b));
  $('rcpMsg').textContent = "Kopyalayıp WhatsApp'a ya da hikâyene yapıştırabilirsin.";
  loadRecap();
}));
const recapBytes = () => new Promise((resolve) => $('rcpCanvas').toBlob(async (b) => resolve(new Uint8Array(await b.arrayBuffer())), 'image/png'));
$('rcpCopy').addEventListener('click', async () => {
  if (!(await recapReady())) return;
  const res = await window.masa.recapCopy(await recapBytes());
  $('rcpMsg').textContent = res.ok ? 'Panoya kopyalandı. Ctrl+V ile yapıştır.' : res.error;
});
$('rcpSave').addEventListener('click', async () => {
  if (!(await recapReady())) return; // kart çizilmeden basıldıysa önce çizilir (eskiden hiçbir şey olmuyordu)
  const res = await window.masa.recapSave(recapData.key, await recapBytes());
  $('rcpMsg').textContent = res.ok ? `Kaydedildi: ${res.name}` : res.error;
});
$('recaps').addEventListener('change', (e) => window.masa.setSetting('recaps', e.target.checked));

// Klasör aç · ek arama yerleri: ad + yol, × ile çıkar (ana sürece yalnız sıra numarası gider).
let fdRootsKey = '';
function renderFinderRoots(roots) {
  const key = JSON.stringify(roots);
  if (key === fdRootsKey) return;
  fdRootsKey = key;
  $('fdRoots').replaceChildren(...roots.map((p, i) => {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = p.split(/[\\/]/).filter(Boolean).pop() || p;
    const full = document.createElement('small');
    full.textContent = p;
    name.append(full);
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'del';
    del.textContent = '×';
    del.setAttribute('aria-label', `${name.firstChild.textContent} yerini çıkar`);
    del.addEventListener('click', async () => showFdErr(await window.masa.finderRemoveRoot(i)));
    li.append(name, del);
    return li;
  }));
}
const showFdErr = (res) => { $('fdErr').hidden = !!res?.ok; $('fdErr').textContent = res?.error || ''; };
$('fdAdd').addEventListener('click', async () => showFdErr(await window.masa.finderAddRoot()));

$('autoUpdate').addEventListener('change', (e) => window.masa.setSetting('autoUpdate', e.target.checked));
$('notch').addEventListener('change', (e) => window.masa.setSetting('notch', e.target.checked));
$('dock').addEventListener('change', (e) => window.masa.setSetting('dock', e.target.checked));
$('notchMode').addEventListener('change', (e) => window.masa.setSetting('notchMode', e.target.value));
$('dockMode').addEventListener('change', (e) => window.masa.setSetting('dockMode', e.target.value));
