// Pencere yerleştirici sayfası: ana süreç (main/arrange.js) açılınca öndeki pencereleri ve düzenleri gönderir.
// Kutucuk = küçük bir ekran çizimi; tıklayınca ya da numarasıyla seçilir. Esc ya da dışına tıklamak kapatır.
const $ = (id) => document.getElementById(id);
let tiles = [];

function screenOf(rects) {
  const s = document.createElement('span');
  s.className = 'ar-scr';
  for (const [x, y, w, h] of rects) {
    const i = document.createElement('i');
    // Kutucukta da pencereler arasında ince boşluk.
    i.style.left = `calc(${x * 100}% + 2px)`; i.style.top = `calc(${y * 100}% + 2px)`;
    i.style.width = `calc(${w * 100}% - 4px)`; i.style.height = `calc(${h * 100}% - 4px)`;
    s.append(i);
  }
  return s;
}

function tile(id, name, rects, n, disabled) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'ar-tile';
  b.disabled = !!disabled;
  b.append(screenOf(rects));
  const label = document.createElement('small');
  label.textContent = n ? `${n} · ${name}` : name;
  b.append(label);
  b.addEventListener('click', () => window.masa.arrangeApply(id));
  return b;
}

window.masa.onArrangeShow((d) => {
  const wins = d.windows || [];
  const t = $('target');
  t.replaceChildren();
  if (wins[0]) {
    const b = document.createElement('b');
    b.textContent = wins[0].app || 'Pencere';
    t.append(b, ` · ${wins[0].title}`);
  } else t.textContent = 'Yerleştirilecek pencere bulunamadı.';
  tiles = [];
  $('one').replaceChildren(...d.one.map((o, i) => { const el = tile(o.id, o.name, [o.r], i < 9 ? i + 1 : 0, !wins.length); tiles.push(el); return el; }));
  $('many').replaceChildren(...d.many.map((o) => tile(o.id, o.name, o.rs, 0, wins.length < 2)));
  $('manyNote').textContent = wins.length > 1 ? wins.slice(0, 4).map((w) => w.app).join(' · ') : 'tek pencere açık';
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('out')));
  (tiles[0] || document.body).focus();
});
if (window.masa.onArrangeOut) window.masa.onArrangeOut(() => document.body.classList.add('out'));
document.body.classList.add('out');
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { window.masa.arrangeHide(); return; }
  const n = Number(e.key);
  if (n >= 1 && n <= 9 && tiles[n - 1] && !tiles[n - 1].disabled) tiles[n - 1].click();
});
document.addEventListener('mousedown', (e) => { if (!$('box').contains(e.target)) window.masa.arrangeHide(); });
