// Görünmeyen pencere: arka planı ekranın gerçek çözünürlüğünde üretip PNG olarak kaydettirir.
const params = new URLSearchParams(location.search);
const cv = document.getElementById('c');
cv.width = Number(params.get('w')) || 1920;
cv.height = Number(params.get('h')) || 1080;
const g = cv.getContext('2d');
let state = null;
let key = '';

function refresh(force) {
  if (!state || state.settings.mode !== 'scene') return;
  const view = window.Flow.viewFrom(state);
  const next = window.Flow.keyOf(view);
  if (!force && next === key) return;
  key = next;
  window.Flow.render(g, cv.width, cv.height, view);
  cv.toBlob(async (blob) => window.masa.saveWall(await blob.arrayBuffer()), 'image/png');
}

window.masa.onRedraw(() => refresh(true));
window.masa.onState((s) => { state = s; refresh(false); });
setInterval(() => refresh(false), 60000);
window.masa.ready();
