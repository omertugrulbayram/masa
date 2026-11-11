const $ = (id) => document.getElementById(id);
document.body.dataset.side = new URLSearchParams(location.search).get('side') || 'left';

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
    $('tempNote').textContent = 'Sensör okunamadı';
    return;
  }
  const hottest = Math.max(live.temp?.value ?? -1, live.gpuTemp ?? -1);
  $('temp').textContent = `${Math.round(hottest)}°C`;
  if (hottest >= settings.tempLimit) box.className = 'hot';
  else if (hottest >= settings.tempLimit - 10) box.className = 'warn';
  const parts = [];
  if (live.temp) parts.push(live.temp.source === 'sensor' ? `İşlemci ${Math.round(live.temp.value)}°` : `Anakart ${Math.round(live.temp.value)}°`);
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
    when.textContent = dateFmt.format(new Date(y, m - 1, day));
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
  $('notify').checked = state.settings.notify !== false;
  $('poemTheme').value = state.settings.poemTheme || 'parsomen';
  $('postcards').checked = state.settings.postcards !== false;
  $('pcNote').textContent = state.postcard?.last ? `Son: ${new Date(`${state.postcard.last}T12:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}` : 'Henüz yok';
  $('lockImage').checked = state.settings.lockImage !== false;
  if (document.activeElement !== $('lockClockMin')) $('lockClockMin').value = state.settings.lockClockMin || 10;
  const off = new Set(state.settings.hidden || []);
  document.querySelectorAll('input[data-card]').forEach((box) => { box.checked = !off.has(box.dataset.card); });
  $('pixelSize').value = state.settings.pixelSize || 'm';
  $('wxWall').checked = state.settings.wxWall !== false;
  $('claudeLink').checked = state.claudeLinked;
  renderFinderRoots(state.settings.finderRoots || []);
  document.documentElement.dataset.theme = state.settings.theme === 'flow' ? 'flow' : 'dark';
  renderLooks();
  for (const k of ['focusMin', 'breakMin', 'breakEvery']) if (document.activeElement !== $(k)) $(k).value = state.settings[k];
  if (document.activeElement !== $('note')) $('note').value = state.note || '';
  renderFocus();
}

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

function toggleSettings(open) {
  if (open) $('looks').hidden = true;
  $('settings').hidden = !open;
  $('gear').setAttribute('aria-expanded', String(open));
}
$('gear').addEventListener('click', () => toggleSettings($('settings').hidden));
$('closeSettings').addEventListener('click', () => toggleSettings(false));

$('limit').addEventListener('change', async (e) => {
  const res = await window.masa.setSetting('tempLimit', e.target.value);
  $('limitErr').hidden = res.ok;
  $('limitErr').textContent = res.error || '';
});
$('scene').addEventListener('change', (e) => window.masa.setSetting('scene', e.target.checked));
$('claudeLink').addEventListener('change', async (e) => {
  const res = await window.masa.linkClaude(e.target.checked);
  $('claudeErr').hidden = res.ok;
  $('claudeErr').textContent = res.error || '';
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
$('notify').addEventListener('change', (e) => window.masa.setSetting('notify', e.target.checked));
$('poemTheme').addEventListener('change', (e) => window.masa.setSetting('poemTheme', e.target.value));
$('postcards').addEventListener('change', (e) => window.masa.setSetting('postcards', e.target.checked));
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
$('pixelSize').addEventListener('change', (e) => window.masa.setSetting('pixelSize', e.target.value));
$('wxWall').addEventListener('change', (e) => window.masa.setSetting('wxWall', e.target.checked));

$('dateForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await window.masa.addDate($('dateTitle').value, $('dateValue').value);
  $('dateErr').hidden = res.ok;
  $('dateErr').textContent = res.error || '';
  if (res.ok) e.target.reset();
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

const PANES = ['Dates', 'Classes', 'Todos', 'Focus', 'Note'];
function setPane(name) {
  for (const p of PANES) {
    $(`pane${p}`).hidden = p !== name;
    $(`tab${p}`).classList.toggle('on', p === name);
  }
}
for (const p of PANES) $(`tab${p}`).addEventListener('click', () => setPane(p));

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
  $('clsAdd').open ||= !schedule.length;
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

$('cityForm').addEventListener('submit', async (e) => {
  e.preventDefault();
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
}
const teamsText = (ids) => (ids.length ? ids.map((id) => teamNames.get(id) || id).join(', ') : 'Takım seçilmedi');

$('teamsBtn').addEventListener('click', () => {
  const box = $('teams');
  box.hidden = !box.hidden;
  $('teamsBtn').textContent = box.hidden ? 'Seç' : 'Kapat';
  if (box.hidden) return;
  fillTeams(box, state.settings.teams || [], async (ids, input) => {
    if (ids.length > teamMax) { input.checked = false; $('teamsErr').hidden = false; $('teamsErr').textContent = `En fazla ${teamMax} takım seçebilirsin.`; return; }
    const res = await window.masa.setSetting('teams', ids);
    $('teamsErr').hidden = res.ok;
    $('teamsErr').textContent = res.error || '';
  });
});

// ── Görünüm seçimi: her seçenek kendi önizlemesiyle bir kutucuk. Duvar kağıdı kutucukları flow.js, oda kutucukları
// pixel.js ile (tek kare) çizilir; seçenekler ve adlar ana süreçten state.looks ile gelir. Seçim hemen uygulanır.
const LOOK_GROUPS = [
  ['wallStyle', 'Arka plan tarzı', 'ipek'],
  ['theme', 'Renk', 'dark'],
  ['roomView', 'Pencereden manzara', 'sehir'],
  ['roomColor', 'Oda renkleri', 'mor'],
  ['catCoat', 'Kedi', 'kara'],
];
const lookOf = (key) => state?.settings[key] || LOOK_GROUPS.find((g) => g[0] === key)[2];
const roomLook = (over = {}) => ({ view: lookOf('roomView'), color: lookOf('roomColor'), cat: lookOf('catCoat'), ...over });

function buildLooks(root) {
  if (root.childElementCount || !state?.looks) return;
  for (const [key, title] of LOOK_GROUPS) {
    const sec = document.createElement('section');
    sec.className = 'look-sec';
    const grid = Object.assign(document.createElement('div'), { className: 'look-grid' });
    for (const [id, name] of state.looks[key] || []) {
      const tile = Object.assign(document.createElement('button'), { type: 'button', className: 'look', title: name });
      tile.dataset.key = key;
      tile.dataset.id = id;
      const canvas = document.createElement('canvas');
      // Kedi kutucuğu odanın pervaz kısmını büyütüp gösterir.
      const frame = Object.assign(document.createElement('span'), { className: key === 'catCoat' ? 'pic crop' : 'pic' });
      frame.append(canvas);
      tile.append(frame, Object.assign(document.createElement('span'), { className: 'name', textContent: name }));
      tile.addEventListener('click', async () => {
        await window.masa.setSetting(key, id);
      });
      grid.append(tile);
    }
    sec.append(Object.assign(document.createElement('h3'), { textContent: title }), grid);
    root.append(sec);
  }
}

// Önizlemeler yalnız görünürken ve ilgili seçim, saat ya da hava değişince yeniden çizilir.
const lookDrawn = new WeakMap();
function drawLooks(root, force) {
  if (!state || root.closest('[hidden]')) return;
  const view = window.Flow.viewFrom(state);
  const sky = [Math.floor(view.hour * 4), state.weather?.code ?? '', state.weather?.isDay ?? ''].join('|');
  const dpr = devicePixelRatio || 1;
  root.querySelectorAll('.look').forEach((tile) => {
    const { key, id } = tile.dataset;
    tile.classList.toggle('on', lookOf(key) === id);
    tile.setAttribute('aria-pressed', String(lookOf(key) === id));
    const wall = key === 'wallStyle' || key === 'theme';
    const dep = wall ? [lookOf('wallStyle'), lookOf('theme')] : [lookOf('roomView'), lookOf('roomColor'), lookOf('catCoat')];
    const k = [sky, ...dep].join('|');
    if (!force && lookDrawn.get(tile) === k) return;
    const canvas = tile.querySelector('canvas');
    const pic = tile.querySelector('.pic');
    const w = pic.clientWidth, h = pic.clientHeight;
    if (!w || !h) return;
    lookDrawn.set(tile, k);
    if (wall) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      window.Flow.render(canvas.getContext('2d'), canvas.width, canvas.height, { ...view, wx: 'none', [key === 'theme' ? 'theme' : 'style']: id });
      return;
    }
    const over = { roomView: { view: id }, roomColor: { color: id }, catCoat: { cat: id } }[key];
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

function renderLooks() {
  const style = state.looks?.wallStyle.find(([id]) => id === lookOf('wallStyle'))?.[1];
  const theme = state.looks?.theme.find(([id]) => id === lookOf('theme'))?.[1];
  if (style && theme) $('looksNote').textContent = `${style} · ${theme}`;
  for (const root of [$('looksBody'), $('sLooks')]) if (root.childElementCount) drawLooks(root);
}

function toggleLooks(open) {
  $('looks').hidden = !open;
  if (!open) return;
  toggleSettings(false);
  buildLooks($('looksBody'));
  $('looks').scrollTop = 0;
  drawLooks($('looksBody'), true);
}
$('looksOpen').addEventListener('click', () => toggleLooks(true));
$('closeLooks').addEventListener('click', () => { toggleLooks(false); toggleSettings(true); });
window.masa.onLooksOpen(() => { if ($('setup').hidden) toggleLooks(true); });

// İlk açılış: 5 adım. Seçimler son adımda birlikte uygulanır; şehir ilk adımda doğrulanır.
const setup = { step: 1, school: 'none', teams: BASE_TEAMS.map((t) => t.id), started: false };
const STEPS = 5;
function showStep(n) {
  setup.step = n;
  document.querySelectorAll('#setup .step').forEach((s) => { s.hidden = Number(s.dataset.step) !== n; });
  $('sBack').style.visibility = n === 1 ? 'hidden' : 'visible';
  $('sNext').textContent = n === STEPS ? 'Başla' : 'İleri';
  $('sDots').replaceChildren(...Array.from({ length: STEPS }, (_, i) => Object.assign(document.createElement('i'), { className: i + 1 === n ? 'on' : '' })));
  if (n === 4) { buildLooks($('sLooks')); drawLooks($('sLooks'), true); }
  if (n === 3 && !$('sTeams').childElementCount) {
    fillTeams($('sTeams'), setup.teams, (ids, input) => {
      if (ids.length > teamMax) { input.checked = false; return; }
      setup.teams = ids;
    });
  }
}
function openSetup() {
  setup.started = true;
  toggleSettings(false);
  const c = state.calendar;
  const opts = [['none', 'Hayır, okul kartı olmasın'], ...c.presets.map((p) => [p.id, `Evet · ${p.name} takvimi`]), ['custom', 'Evet · takvimimi kendim gireceğim']];
  $('sSchool').replaceChildren(...opts.map(([v, text]) => {
    const label = document.createElement('label');
    const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'sSchool', value: v, checked: v === setup.school });
    input.addEventListener('change', () => { setup.school = v; });
    label.append(input, text);
    return label;
  }));
  $('sCity').value = state.settings.city?.name || '';
  $('setup').hidden = false;
  showStep(1);
  $('sCity').focus();
}
$('sBack').addEventListener('click', () => showStep(Math.max(1, setup.step - 1)));
$('sCity').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('sNext').click(); });
$('sNext').addEventListener('click', async () => {
  if (setup.step === 1) {
    const city = $('sCity').value.trim();
    if (city && city !== state.settings.city?.name) {
      $('sNext').disabled = true;
      const res = await window.masa.setCity(city);
      $('sNext').disabled = false;
      $('sCityErr').hidden = res.ok;
      $('sCityErr').textContent = res.error || '';
      if (!res.ok) return;
    }
  }
  if (setup.step < STEPS) return showStep(setup.step + 1);
  // Bitti: seçimleri uygula.
  $('sNext').disabled = true;
  const student = setup.school !== 'none';
  await window.masa.setCalendar(setup.school);
  await window.masa.setSetting('card', { id: 'classes', on: student });
  await window.masa.setSetting('teams', setup.teams);
  await window.masa.setSetting('music', $('sMusic').checked);
  await window.masa.setSetting('lyrics', $('sMusic').checked);
  await window.masa.setSetting('pixel', $('sPixel').checked);
  await window.masa.setSetting('deals', $('sDeals').checked);
  await window.masa.setSetting('lockClock', $('sLock').checked);
  await window.masa.setSetting('startup', $('sStartup').checked);
  await window.masa.setupDone();
  await window.masa.setSetting('lockImage', $('sLockImage').checked); // kurulum bitmeden uygulanmaz
  $('sNext').disabled = false;
  $('setup').hidden = true;
  // İstediyse masaüstünde Düzen modu açılır (ayar penceresi kapanır); yoksa öğrenciye sıradaki iş ders programı.
  if ($('sLayout').checked) window.masa.layoutEdit(true);
  else if (student) { setPane('Classes'); $('clsAdd').open = true; $('clsName').focus(); }
});
$('setupAgain').addEventListener('click', openSetup);
$('layoutEdit').addEventListener('click', () => window.masa.layoutEdit(true));

window.masa.onState((s) => {
  state = s;
  render();
  $('version').textContent = s.version || '';
  $('teamsNote').textContent = `${teamsText(s.settings.teams || [])} · solda`;
  if (!s.onboarded && !setup.started) openSetup();
});
window.masa.ready();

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
