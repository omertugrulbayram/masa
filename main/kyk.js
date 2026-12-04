// Yemekhane: KYK yurdunda kalanlar için kykyemek.com'dan bugünün ve yarının kahvaltısı ve akşam yemeği.
// Sitenin ana sayfası seçili şehrin bu ayki listesini çizer; şehir ve öğün çerezle seçilir (iki istek: kahvaltı,
// akşam). 3 saatte bir ve gün değişince yenilenir; şehir seçilmemişse ya da kart gizliyse hiç istek atılmaz.
// Son alınan liste userData\yemek.json'da saklanır: Masa yeniden açılınca ya da site cevap vermeyince kart eldeki
// listeyle durur; hiç liste yoksa kart kaybolmaz, "alınamıyor" yazar.
const fs = require('fs');
const { net, shell } = require('electron');
const store = require('../store');
const { KYK_SITE } = require('./sources');

function createKyk(ctx) {
  const cacheFile = () => ctx.userFile('yemek.json');
  let menus = null; // { city, breakfast: { gün: {items, kcal} }, dinner: {...} }
  try {
    const c = JSON.parse(fs.readFileSync(cacheFile(), 'utf8'));
    if (c && typeof c.city === 'string' && c.breakfast && c.dinner) menus = { city: c.city, breakfast: c.breakfast, dinner: c.dinner };
  } catch { /* önbellek yok ya da bozuk */ }
  let sent = '';
  let day = '';
  let retry = null;
  let fails = 0;
  const city = () => (store.KYK_CITIES.includes(ctx.data.settings.kyk) ? ctx.data.settings.kyk : '');
  const enabled = () => !!city() && !(ctx.data.settings.hidden || []).includes('yemek');

  function send() {
    const own = menus?.city === city() ? menus : null;
    const note = fails ? 'Yemek listesi şu an alınamıyor (site cevap vermiyor).' : '';
    const out = enabled() ? store.kykView(city(), own, new Date(), note) : null;
    const text = JSON.stringify(out);
    if (text === sent) return;
    sent = text;
    ctx.send('panels', 'kyk', out);
  }

  function resend() {
    sent = '';
    send();
  }

  async function page(name, dinner) {
    const res = await net.fetch(KYK_SITE, {
      headers: { Cookie: `city=${encodeURIComponent(name)}; mealType=${dinner}` },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return store.parseKykMenu(await res.text());
  }

  async function update() {
    clearTimeout(retry);
    if (!enabled()) { fails = 0; return send(); }
    const name = city();
    try {
      const [breakfast, dinner] = await Promise.all([page(name, false), page(name, true)]);
      if (!Object.keys(breakfast).length && !Object.keys(dinner).length) throw new Error('menü bulunamadı');
      if (name !== city()) return; // beklerken şehir değişti: yenisinin isteği zaten yolda
      menus = { city: name, breakfast, dinner };
      day = store.dayKey(new Date());
      try { fs.writeFileSync(cacheFile(), JSON.stringify(menus)); } catch { /* önbellek yazılamadı */ }
      if (fails) { ctx.log('yemek listesi yeniden alındı'); fails = 0; }
    } catch (e) {
      ctx.logOnce(`yemek listesi alınamadı: ${e.message}`);
      retry = setTimeout(update, store.retryDelay(++fails));
    }
    send();
  }

  // Gece yarısı bugün/yarın kayar; ay başında yeni ayın listesi gerekir.
  function tick() { if (menus && store.dayKey(new Date()) !== day) update(); }

  const open = () => shell.openExternal(KYK_SITE);

  return { update, send, resend, tick, open };
}

module.exports = { createKyk };
