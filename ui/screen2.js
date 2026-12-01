// İkinci ekran kartı (main/screen2.js): pixel sahne (döngü modunda, tıklanmaz) + saat ve tarih.
let state = null;
let visible = true;
const $ = (id) => document.getElementById(id);
const DAYS = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });

window.PixelRoom.start($('s2Room'), () => ({ state: state && { ...state, focus: state.focus || {} }, room: state?.room || null }), {}, {
  sleeping: () => !visible || !state || document.hidden,
  motion: () => 'dongu',
});

function tick() {
  const d = new Date();
  $('s2Time').textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  $('s2Day').textContent = DAYS.format(d);
  const w = state?.weather;
  const next = (state?.dates || []).find((x) => x.left >= 0);
  $('s2Sub').textContent = [w && Number.isFinite(w.temp) ? `${Math.round(w.temp)}°` : '', next ? `${next.title}: ${next.left ? `${next.left} gün` : 'bugün'}` : ''].filter(Boolean).join(' · ');
  setTimeout(tick, 1000 * (60 - d.getSeconds()) + 30);
}
window.masa.onState((s) => {
  const first = !state;
  state = s;
  document.body.classList.toggle('light', s.settings?.theme === 'light');
  if (first) tick();
});
window.masa.onVisible((on) => { visible = on; });
window.masa.ready();
