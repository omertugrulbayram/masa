// Sarkan saat sayfası. Durum ana süreçten gelir (state.focus); sayaç saniye sınırlarına hizalı çalışır:
// her güncelleme bitiş anına göre bir sonraki tam saniyenin hemen arkasına kurulur, kalan süre yukarı yuvarlanır.
// Böylece setInterval kayması yüzünden bir saniye atlanmaz ya da iki kez gösterilmez.
const $ = (id) => document.getElementById(id);
const CIRC = 2 * Math.PI * 92;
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
  $('note').textContent = !done && !f.running ? 'duraklatıldı' : count ? `bugün ${count} tur` : '';
  $('fill').style.strokeDashoffset = String(done ? 0 : CIRC * (left / (f.total || 1)));
  $('face').title = done ? '' : f.running ? 'Duraklatmak için tıkla' : 'Devam için tıkla';

  const ask = $('ask');
  ask.hidden = !done;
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

// Tıklama yalnız saatin, durdurma düğmesinin ve soru kartının üstünde alınır; geri kalan yer tıklamayı geçirir.
let lastRect = '';
function publishRect() {
  const boxes = ['face', 'stop', 'ask'].map($).filter((e) => !e.hidden && getComputedStyle(e).display !== 'none').map((e) => e.getBoundingClientRect());
  if (!boxes.length) return;
  const r = {
    left: Math.floor(Math.min(...boxes.map((b) => b.left)) - 4), top: Math.floor(Math.min(...boxes.map((b) => b.top)) - 4),
    right: Math.ceil(Math.max(...boxes.map((b) => b.right)) + 4), bottom: Math.ceil(Math.max(...boxes.map((b) => b.bottom)) + 4),
  };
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
window.masa.onHangOut(() => { document.body.classList.remove('in'); document.body.classList.add('out'); });
window.masa.onHangIn(() => { document.body.classList.remove('out'); document.body.classList.add('in'); });
requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('in')));
