// Sarkan saat sayfası. Durum ana süreçten gelir (state.focus); sayaç saniye sınırlarına hizalı çalışır:
// her güncelleme bitiş anına göre bir sonraki tam saniyenin hemen arkasına kurulur, kalan süre yukarı yuvarlanır.
// Böylece setInterval kayması yüzünden bir saniye atlanmaz ya da iki kez gösterilmez.
const $ = (id) => document.getElementById(id);
const CIRC = 2 * Math.PI * 17;
let state = null;
let timer = 0;

const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const leftOf = (f) => (f.running ? Math.max(0, Math.ceil((f.endsAt - Date.now()) / 1000)) : f.left);

function render() {
  const f = state?.focus;
  if (!f || f.phase === 'idle') return;
  const done = f.phase === 'done';
  const rest = f.phase === 'break' || (done && f.after === 'break');
  document.body.classList.toggle('done', done);
  document.body.classList.toggle('rest', rest);
  document.body.classList.toggle('paused', !done && !f.running);
  const left = done ? 0 : leftOf(f);
  $('phase').textContent = done ? 'Bitti' : rest ? 'Mola' : 'Odak';
  $('time').textContent = done ? 'Süre doldu' : clock(left);
  const count = f.today?.count || 0;
  $('note').textContent = document.body.classList.contains('nudge') ? 'önce duraklat' : !done && !f.running ? 'duraklatıldı' : count ? `bugün ${count} tur` : 'ilk tur';
  const gone = done ? 1 : 1 - left / (f.total || 1); // geçen kısım
  $('fill').style.strokeDashoffset = String(CIRC * (1 - gone));
  $('bar').style.width = `${(gone * 100).toFixed(2)}%`;
  $('face').title = done ? '' : f.running ? 'Duraklatmak için tıkla' : 'Devam için tıkla';

  $('ask').setAttribute('aria-hidden', String(!done));
  if (done) {
    const afterBreak = f.after === 'break';
    $('askText').textContent = afterBreak ? 'Mola bitti. Yeni bir tura başlayalım mı?' : 'Tur bitti. Bitirmek mi istiyorsun, devam mı edeceksin?';
    $('askGo').textContent = afterBreak ? 'Başla' : 'Devam et';
    $('askBreak').hidden = afterBreak;
    $('askBreak').textContent = `${state.settings.breakMin} dk mola ver`;
  }
}

function schedule() {
  clearTimeout(timer);
  const f = state?.focus;
  // Bir sonraki tam saniyeden 15 ms sonra (çalışırken); duraklatılmışken ya da beklerken seyrek.
  const delay = f?.running ? ((((f.endsAt - Date.now()) % 1000) + 1000) % 1000) + 15 : 500;
  timer = setTimeout(() => { render(); schedule(); }, delay);
}

// Tıklama yalnız kapsülün (ve açıkken içindeki sorunun) üstünde alınır; geri kalan yer tıklamayı geçirir.
let lastRect = '';
function publishRect() {
  const b = $('pill').getBoundingClientRect();
  if (!b.width) return;
  const r = { left: Math.floor(b.left - 4), top: Math.floor(b.top - 4), right: Math.ceil(b.right + 4), bottom: Math.ceil(b.bottom + 4) };
  const text = JSON.stringify(r);
  if (text !== lastRect) { lastRect = text; window.masa.sendHangRect(r); }
}
setInterval(publishRect, 200);

const act = (what) => window.masa.focus(what);
$('face').addEventListener('click', () => { if (state?.focus?.phase !== 'done') act('toggle'); });
$('stop').addEventListener('click', () => act('stop'));
$('askStop').addEventListener('click', () => act('stop'));
$('askGo').addEventListener('click', () => act('continue'));
$('askBreak').addEventListener('click', () => act('break'));

window.masa.onState((s) => {
  state = s;
  render();
  schedule();
});
let nudgeTimer = 0;
window.masa.onHangNudge(() => {
  document.body.classList.remove('nudge');
  void document.body.offsetWidth;
  document.body.classList.add('nudge');
  clearTimeout(nudgeTimer);
  nudgeTimer = setTimeout(() => { document.body.classList.remove('nudge'); render(); }, 3000);
  render();
});
window.masa.onHangOut(() => { document.body.classList.remove('in'); document.body.classList.add('out'); });
window.masa.onHangIn(() => { document.body.classList.remove('out'); document.body.classList.add('in'); });
requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('in')));
