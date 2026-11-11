// Tam ekran odak sayfası. Sayaç saniye sınırlarına hizalı (bkz. hang.js): bitiş anına göre bir sonraki tam saniyenin
// hemen arkasında güncellenir, kalan süre yukarı yuvarlanır. Fare 2,5 sn durunca imleç ve alt düğmeler gizlenir.
// Esc sarkan saate geçirir (tur sürer); süre dolunca ortada "bitir / devam / mola" sorulur.
const $ = (id) => document.getElementById(id);
let state = null;
let timer = 0;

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
  $('phase').textContent = done ? 'Bitti' : rest ? 'Mola' : !f.running ? 'Duraklatıldı' : 'Odak';
  const total = f.total || 1;
  window.Faces.render($('time'), state.settings?.clockStyle, done ? { text: 'Süre doldu' }
    : { a: String(Math.floor(left / 60)).padStart(2, '0'), b: String(left % 60).padStart(2, '0'), frac: 1 - left / total });
  $('bar').style.width = `${((done ? 1 : 1 - left / (f.total || 1)) * 100).toFixed(2)}%`;
  const count = f.today?.count || 0;
  $('note').textContent = done ? '' : count ? `bugün ${count} tur` : '';
  $('toggle').textContent = f.running ? 'Duraklat' : 'Devam et';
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
  const delay = f?.running ? ((((f.endsAt - Date.now()) % 1000) + 1000) % 1000) + 15 : 500;
  timer = setTimeout(() => { render(); schedule(); }, delay);
}

// Fare durunca imleç ve düğmeler gizlenir, oynayınca gelir.
let stillTimer = 0;
const wake = () => {
  document.body.classList.remove('still');
  clearTimeout(stillTimer);
  stillTimer = setTimeout(() => document.body.classList.add('still'), 2500);
};
addEventListener('mousemove', wake);
wake();

const act = (what) => window.masa.focus(what);
$('toggle').addEventListener('click', () => act('toggle'));
$('stop').addEventListener('click', () => act('stop'));
$('small').addEventListener('click', () => act('view:hang'));
$('askStop').addEventListener('click', () => act('stop'));
$('askGo').addEventListener('click', () => act('continue'));
$('askBreak').addEventListener('click', () => act('break'));
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') act('view:hang');
  else if (e.key === ' ' && state?.focus?.phase !== 'done') { e.preventDefault(); act('toggle'); }
});

window.masa.onState((s) => { state = s; render(); schedule(); });
window.masa.onFullOut(() => { document.body.classList.add('out'); document.body.classList.remove('on'); });
window.masa.onFullIn(() => { document.body.classList.remove('out'); document.body.classList.add('on'); });
requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('on')));
