// Odak seçimi: iki seçenekten biri işaretli (son kullanılan görünüm); tıklayınca ya da Enter'la tur başlar.
// 1/2 ya da ←/→ seçer, Esc vazgeçer. "Hep bunu kullan" işaretliyse seçim ayara yazılır, bir daha sorulmaz.
const $ = (id) => document.getElementById(id);
const opts = [...document.querySelectorAll('.opt')];
let pick = 'hang';
let started = false;

function select(view) {
  pick = view;
  for (const o of opts) o.setAttribute('aria-checked', String(o.dataset.view === view));
}

async function go(view = pick) {
  if (started) return;
  started = true;
  if ($('keep').checked) await window.masa.setSetting('focusView', view);
  await window.masa.focus(`start:${view}`); // ana süreç pencereyi kapatır
}

for (const o of opts) {
  o.addEventListener('click', () => { select(o.dataset.view); go(o.dataset.view); });
}
$('go').addEventListener('click', () => go());
$('cancel').addEventListener('click', () => window.masa.chooserClose());
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') window.masa.chooserClose();
  else if (e.key === 'Enter') { e.preventDefault(); go(); }
  else if (e.key === '1') go('hang');
  else if (e.key === '2') go('full');
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') select(pick === 'hang' ? 'full' : 'hang');
});

let first = true;
window.masa.onState((s) => {
  const st = s.settings || {};
  $('sub').textContent = `${st.focusMin || 25} dk odak · ${st.breakMin || 5} dk mola`;
  // Pencere açılınca son kullanılan görünüm işaretli gelir.
  if (first) { first = false; select(s.focus?.view === 'full' ? 'full' : 'hang'); $('go').focus(); }
});
