// Etkinlikler: Ömer'in sitesi etkinliktürkiye.com'un etkinlik tablosu (Supabase, sitenin kendi kullandığı herkese açık
// okuma anahtarıyla). 30 dakikada bir ve gün değişince yenilenir; liste ayrı kanaldan ve yalnızca değişince panele gider.
// Panel yalnızca id gönderir: açılacak adres buradaki listeden kurulur (sitenin etkinlik sayfası).
const { net, shell } = require('electron');
const store = require('../store');
const { EVENTS_URL, EVENTS_KEY, EVENTS_SITE, eventPage } = require('./sources');
const { createCache } = require('./cache');

function createEvents(ctx) {
  // Ham yanıt saklanır, açılışta bugünün tarihiyle yeniden ayıklanır (biten etkinlikler düşer).
  const cache = createCache(ctx, 'etkinlikler', 14 * 86400000);
  let list = null;
  let primed = false; // önbellek ilk kullanımda okunur (modül kullanıcı verisinden önce kurulur)
  function prime() {
    if (primed) return;
    primed = true;
    const raw = cache.load();
    if (!list && raw) { try { list = store.parseEtkinlikler(raw, new Date()); } catch { /* bozuk önbellek */ } }
  }
  let sent = '';
  let day = '';
  let retry = null;
  let fails = 0;
  const enabled = () => !(ctx.data.settings.hidden || []).includes('etkinlik');

  function send() {
    prime();
    const out = enabled() ? store.starEtkinlikler(list, ctx.data.etkStars) : null;
    const text = JSON.stringify(out);
    if (text === sent) return;
    sent = text;
    ctx.send('panels', 'etkinlik', out);
  }

  function resend() {
    sent = '';
    send();
  }

  async function update() {
    clearTimeout(retry);
    if (!enabled()) { fails = 0; return send(); }
    try {
      const res = await net.fetch(EVENTS_URL, { headers: { apikey: EVENTS_KEY, Authorization: `Bearer ${EVENTS_KEY}` }, signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      list = store.parseEtkinlikler(json, new Date());
      cache.save(json);
      day = store.dayKey(new Date());
      if (fails) { ctx.log('etkinlikler yeniden alındı'); fails = 0; }
    } catch (e) {
      ctx.logOnce(`etkinlikler alınamadı: ${e.message}`);
      // Açılışta internet henüz yoksa 30 dk beklemesin.
      retry = setTimeout(update, store.retryDelay(++fails));
    }
    send();
  }

  // Gün değişince biten etkinlikler düşsün (veri yeniden çekilir).
  function tick() { if (list && store.dayKey(new Date()) !== day) update(); }

  function open(id) {
    if (id === 'site') return shell.openExternal(EVENTS_SITE);
    const ev = (list || []).find((e) => e.id === id);
    if (ev) shell.openExternal(eventPage(ev.slug));
  }

  // Yıldız: kartta hep başta durur; yalnız listedeki etkinlik yıldızlanır.
  function star(id) {
    if (!(list || []).some((e) => String(e.id) === String(id))) return;
    store.toggleEtkStar(ctx.data, id);
    ctx.persist();
    send();
  }

  return { update, send, resend, tick, open, star };
}

module.exports = { createEvents };
