// Ctrl+Alt+Boşluk penceresi: açılınca kutu boş ve odakta; Esc, klasör açmak ya da kutunun dışına tıklamak kapatır.
const box = document.getElementById('box');
const fd = window.Finder.mount(box, { limit: 7, onEsc: () => window.masa.finderHide() });
window.masa.onFinderShow(() => { fd.reset(); fd.focus(); });
document.addEventListener('mousedown', (e) => { if (!box.contains(e.target)) window.masa.finderHide(); });
