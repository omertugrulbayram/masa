// Ctrl+Alt+Boşluk penceresi: açılınca kutu boş ve odakta; Esc, klasör açmak ya da kutunun dışına tıklamak kapatır.
const box = document.getElementById('box');
const fd = window.Finder.mount(box, { limit: 7, onEsc: () => window.masa.finderHide() });
const enter = () => requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('out')));
window.masa.onFinderShow(() => { fd.reset(); fd.focus(); enter(); });
// Kapanırken kısa çıkış; önizleme sayfasında (sahte window.masa) bu olay yok, sayfa düz görünür.
if (window.masa.onFinderOut) {
  document.body.classList.add('out');
  window.masa.onFinderOut(() => document.body.classList.add('out'));
}
document.addEventListener('mousedown', (e) => { if (!box.contains(e.target)) window.masa.finderHide(); });
