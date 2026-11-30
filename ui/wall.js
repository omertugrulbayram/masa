// Görünmeyen pencere: arka planı ekranın gerçek çözünürlüğünde üretip PNG olarak kaydettirir.
const params = new URLSearchParams(location.search);
const cv = document.getElementById('c');
const W = Number(params.get('w')) || 1920;
const H = Number(params.get('h')) || 1080;
// Her çizimde Flow.render tüm tuvali okur (getImageData, gren): okumaya uygun tuval, Chrome uyarısı da susar.
const g = cv.getContext('2d', { willReadFrequently: true });
let state = null;
let key = '';
let base = '';
let drawnAt = 0;
// Sıcaklık eşik çevresinde gidip gelince her ölçümde (10 sn) baştan çizilip duvar kağıdı + kilit resmi
// yeniden yazılıyordu: değişen yalnızca ısıysa en fazla 5 dakikada bir çizilir.
const HEAT_EVERY_MS = 5 * 60000;

function refresh(force) {
  if (!state || state.settings.mode !== 'scene') return;
  const view = window.Flow.viewFrom(state);
  // Fotoğraf tarzı: fotoğraf yüklenmeden çizilmez (önce ipek, sonra fotoğraf diye iki kez yazılmasın).
  if (view.style === 'foto' && state.settings.photo?.id && window.MasaPhoto.id() !== state.settings.photo.id) return;
  const next = window.Flow.keyOf(view);
  if (!force && next === key) return;
  const nextBase = window.Flow.keyOf({ ...view, heat: 0 });
  if (!force && nextBase === base && Date.now() - drawnAt < HEAT_EVERY_MS) return;
  key = next;
  base = nextBase;
  drawnAt = Date.now();
  cv.width = W;
  cv.height = H;
  window.Flow.render(g, W, H, view);
  cv.toBlob(async (blob) => {
    // Çizimler arasında (en az 15 dk) tam ekran tuval bellekte durmaz.
    cv.width = cv.height = 1;
    window.masa.saveWall(await blob.arrayBuffer());
  }, 'image/png');
}

window.masa.onRedraw(() => refresh(true));
window.masa.onState((s) => { state = s; window.MasaPhoto.sync(s); refresh(false); });
window.MasaPhoto.onChange(() => refresh(false));
setInterval(() => refresh(false), 60000);
window.masa.ready();
