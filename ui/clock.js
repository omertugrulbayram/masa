// Kilit saati: büyük saat + tarih, altında sıradaki tarih, seçili takımların maçı, hava; en altta çalan şarkı.
// Herhangi bir dokunuşta ana sürece haber verir (ana süreç de boşta kalma süresini ayrıca izler).
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const pad = (n) => String(n).padStart(2, '0');
let state = null;
let matches = [];
let lyrics = null;
const LEAD = 0.3; // Windows'un bildirdiği konum biraz geride: satır bir tık erken gelsin (kartlardaki gibi).

function lineAt(lines, pos) {
  let lo = 0, hi = lines.length - 1, at = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].t <= pos) { at = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return at;
}

// Söz satırı: çalan şarkının o anki dizesi; söz yoksa ya da müzik çalmıyorsa günün cümlesi (ana süreç: store.quietLine).
let verseText = null, verseTimer = null;
function setVerse(text, quiet) {
  if (text === verseText) return;
  verseText = text;
  const v = $('verse');
  clearTimeout(verseTimer);
  v.classList.add('out');
  verseTimer = setTimeout(() => {
    v.textContent = text;
    v.classList.toggle('quiet', quiet);
    v.classList.remove('out');
  }, 480);
}
function renderVerse() {
  const m = state?.media;
  const playing = m && m.status === 'Playing' && m.title && m.dur > 0;
  const key = m ? `${m.title}|${m.artist || ''}` : '';
  if (playing && lyrics?.key === key && lyrics.lines?.length && state.settings?.lyrics !== false) {
    const pos = Math.min(m.dur, m.pos + (Date.now() - m.at) / 1000) + LEAD;
    const i = lineAt(lyrics.lines, pos);
    const text = i >= 0 ? lyrics.lines[i].text : '';
    // Sözsüz ara (enstrümantal) bir önceki satırı tutmaz, boşalır.
    setVerse(text || '', false);
    return;
  }
  setVerse(state?.quiet || '', true);
}

function weatherWord(code) {
  if (code === 0) return 'açık';
  if (code <= 2) return 'parçalı bulutlu';
  if (code === 3) return 'bulutlu';
  if (code <= 48) return 'sisli';
  if (code <= 67) return 'yağmurlu';
  if (code <= 77) return 'karlı';
  if (code <= 82) return 'sağanak';
  if (code <= 86) return 'kar yağışlı';
  return 'fırtınalı';
}

function tick() {
  const d = new Date();
  // Saat yüzü ayardan (settings.clockStyle): ince, kalın, klasik, flip, analog, pixel.
  window.Faces.render($('time'), state?.settings?.clockStyle, { a: pad(d.getHours()), b: pad(d.getMinutes()), h: d.getHours(), m: d.getMinutes(), s: d.getSeconds() });
  $('date').textContent = d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
}

function line(parts) {
  const li = el('li');
  parts.forEach((p, i) => {
    if (i) li.append(el('span', 'sep', '·'));
    li.append(p);
  });
  return li;
}

// Canlı maç önce, sonra sıradaki, en son biten; en fazla iki satır.
function matchLines() {
  const rank = { in: 0, pre: 1, post: 2 };
  return [...matches].sort((a, b) => rank[a.state] - rank[b.state] || a.at - b.at).slice(0, 2).map((m) => {
    const names = el('span');
    const team = (t) => el(t.big ? 'b' : 'span', '', t.name);
    if (m.state === 'pre' || m.home.score == null) {
      names.append(team(m.home), ' – ', team(m.away));
      return line([names, new Date(m.at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })]);
    }
    names.append(team(m.home), ` ${m.home.score}–${m.away.score} `, team(m.away));
    if (m.state === 'post') return line([names, 'maç sonu']);
    const ht = m.status === 'STATUS_HALFTIME' || /^HT$/i.test(m.detail);
    names.prepend(el('i', 'live'));
    return line([names, ht ? 'devre arası' : m.clock && m.clock !== "0'" ? m.clock : 'canlı']);
  });
}

function render() {
  if (!state) return;
  const list = [];
  const cls = state.classes || {};
  if (cls.weekEnd && !cls.current && !cls.next) list.push(line([el('span', 'soon', 'Hafta bitti'), 'iyi hafta sonları']));
  const next = (state.dates || []).filter((d) => d.left >= 0)[0];
  if (next) list.push(line([el('span', '', next.title), el('span', next.left <= 7 ? 'soon' : '', next.left === 0 ? 'bugün' : `${next.left} gün`)]));
  if (state.settings?.matches !== false) list.push(...matchLines());
  const w = state.weather;
  // Müzik yokken üstteki cümle havayı zaten söylüyor; satır tekrar etmesin.
  const quietShown = !(state.media && state.media.status === 'Playing' && state.media.title);
  if (w && !quietShown) list.push(line([`${w.temp}° ${weatherWord(w.code)}`]));
  $('info').replaceChildren(...list);

  const m = state.media;
  const playing = m && m.status === 'Playing' && m.title;
  $('song').hidden = !playing;
  if (playing) {
    $('song').replaceChildren(el('span', 'note', '♪'), `${m.title}${m.artist ? ` – ${m.artist}` : ''}`);
  }
}

// Ekran izi kalmasın diye saat dakikada bir birkaç piksel kayar.
function drift() {
  const r = (n) => `${Math.round((Math.random() * 2 - 1) * n)}px`;
  const f = $('face').style;
  f.setProperty('--dx', r(window.innerWidth * 0.018));
  f.setProperty('--dy', r(window.innerHeight * 0.02));
}

window.masa.onState((s) => { state = s; render(); tick(); });
window.masa.onMatches((list) => { matches = Array.isArray(list) ? list : []; render(); });
window.masa.onLyrics((l) => { lyrics = l && Array.isArray(l.lines) ? l : null; renderVerse(); });
window.masa.onClockBg((url) => { if (url) $('bg').style.backgroundImage = `url("${url}")`; });

let moved = 0;
let last = null;
const wake = () => window.masa.clockWake();
for (const ev of ['keydown', 'mousedown', 'wheel', 'touchstart']) window.addEventListener(ev, wake);
window.addEventListener('mousemove', (e) => {
  if (last) moved += Math.abs(e.screenX - last[0]) + Math.abs(e.screenY - last[1]);
  last = [e.screenX, e.screenY];
  if (moved > 12) wake();
});

tick();
setInterval(tick, 1000);
setInterval(renderVerse, 250);
setInterval(drift, 60000);
window.masa.ready();
requestAnimationFrame(() => document.body.classList.add('on'));
