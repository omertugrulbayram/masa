// Namaz vakitleri: hava durumundaki şehrin koordinatından aladhan.com'un aylık takvimi (Diyanet hesabı, method 13).
// Takvim userData\namaz.json'da saklanır: vakitler değişmediği için bugünün ve yarının vakitleri eldeyse hiç istek
// atılmaz (internetsiz açılışta da kart dolu gelir). Şehir değişince ya da ay dönünce yeniden alınır; kart gizliyse
// istek atılmaz. Vakit girince (açıksa) bildirim; cuma günü öğleden 45 dk önce cuma hatırlatması.
const fs = require('fs');
const store = require('../store');
const { namazUrl } = require('./sources');

function createNamaz(ctx) {
  const cacheFile = () => ctx.userFile('namaz.json');
  let cache = null; // { lat, lon, days: { 'YYYY-MM-DD': {...} } }
  try {
    const c = JSON.parse(fs.readFileSync(cacheFile(), 'utf8'));
    if (c && Number.isFinite(c.lat) && Number.isFinite(c.lon) && c.days && typeof c.days === 'object') cache = c;
  } catch { /* önbellek yok ya da bozuk */ }
  let sent = '';
  let retry = null;
  let fails = 0;
  let busy = false;
  const enabled = () => !(ctx.data.settings.hidden || []).includes('namaz');
  const city = () => ctx.data.settings.city || {};
  const same = (c) => !!c && Math.abs(c.lat - city().lat) < 0.005 && Math.abs(c.lon - city().lon) < 0.005;
  const days = () => (same(cache) ? cache.days : null);

  function send() {
    const note = fails && !days() ? 'Vakitler şu an alınamıyor (internet yok ya da servis cevap vermiyor).' : '';
    const out = enabled() ? store.namazView(city().name || '', days(), new Date(), note) : null;
    const text = JSON.stringify(out);
    if (text === sent) return;
    sent = text;
    ctx.send('panels', 'namaz', out);
  }

  function resend() {
    sent = '';
    send();
  }

  // Bugün ve yarın eldeyse istek yok.
  function have(now = new Date()) {
    const d = days();
    const t = new Date(now); t.setDate(t.getDate() + 1);
    return !!(d && d[store.dayKey(now)] && d[store.dayKey(t)]);
  }

  async function update() {
    clearTimeout(retry);
    if (!enabled()) { fails = 0; return send(); }
    if (have() || busy) return send();
    busy = true;
    const { lat, lon } = city();
    try {
      const months = await Promise.all(store.namazMonths(new Date()).map(([y, m]) => ctx.fetchJson(namazUrl(y, m, lat, lon))));
      const got = Object.assign({}, ...months.map(store.parseNamaz));
      if (!Object.keys(got).length) throw new Error('vakit bulunamadı');
      if (lat !== city().lat || lon !== city().lon) return; // beklerken şehir değişti
      // Aynı şehirde eski günler atılır (son 40 gün tutulur), yeni şehirde baştan.
      const keep = same(cache) ? cache.days : {};
      const from = new Date(); from.setDate(from.getDate() - 40);
      const all = { ...keep, ...got };
      for (const k of Object.keys(all)) if (k < store.dayKey(from)) delete all[k];
      cache = { lat, lon, days: all };
      try { fs.writeFileSync(cacheFile(), JSON.stringify(cache)); } catch { /* önbellek yazılamadı */ }
      if (fails) { ctx.log('namaz vakitleri yeniden alındı'); fails = 0; }
    } catch (e) {
      ctx.logOnce(`namaz vakitleri alınamadı: ${e.message}`);
      retry = setTimeout(update, store.retryDelay(++fails));
    } finally { busy = false; }
    send();
  }

  // Dakikada bir: gün dönünce karta yeni gün, gerekirse yeni ay; vakit girdiyse bildirim.
  function tick() {
    if (!enabled()) return;
    if (!have()) update();
    else send();
    const s = ctx.data.settings;
    const list = s.namazNotify === false ? [] : store.dueNamaz(ctx.data, days());
    const cuma = s.cumaNotify === false ? null : store.dueCuma(ctx.data, days());
    if (cuma) list.push(cuma);
    if (!list.length) return;
    ctx.persist();
    for (const n of list) ctx.notify(n.title, n.body);
  }

  return { update, send, resend, tick };
}

module.exports = { createNamaz };
