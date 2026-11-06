// Oyun fırsatları: Epic'in haftalık bedava oyunları + Steam'in öne çıkan büyük indirimleri (ikisi de anahtarsız).
// 3 saatte bir ve Epic'in teklif değişim anında yenilenir; yeni bedava oyun çıkınca bir kez bildirim gelir.
// Kapaklar küçültülüp dataURL olarak, liste ayrı kanaldan ve yalnızca değişince panele gider.
const { net, shell } = require('electron');
const store = require('../store');

const EPIC_URL = 'https://store-site-backend-static-ipv4.ak.epicgames.com/freeGamesPromotions?locale=tr&country=TR&allowCountries=TR';
const STEAM_URL = 'https://store.steampowered.com/api/featuredcategories?cc=tr&l=turkish';
const IMG_HOSTS = /^https:\/\/[a-z0-9.-]+\.(?:epicgames\.com|unrealengine\.com|steamstatic\.com|akamaihd\.net)\//i;
const STORE_URL = /^https:\/\/store\.(?:epicgames\.com|steampowered\.com)\//;

function createDeals(ctx) {
  let deals = null;
  let sent = '';
  let timer = null;
  const imgs = new Map();
  const enabled = () => ctx.data.settings.deals !== false;

  async function imgData(url) {
    if (!IMG_HOSTS.test(url)) return '';
    if (imgs.has(url)) return imgs.get(url);
    try {
      const epic = /epicgames\.com|unrealengine\.com/i.test(url);
      const res = await net.fetch(epic ? `${url}${url.includes('?') ? '&' : '?'}resize=1&w=320&h=180&quality=medium` : url, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const type = (res.headers.get('content-type') || 'image/jpeg').split(';')[0];
      const bytes = Buffer.from(await res.arrayBuffer());
      if (!/^image\//.test(type) || bytes.length > 600 * 1024) throw new Error(`uygun değil: ${type} ${bytes.length}`);
      const dataUrl = `data:${type};base64,${bytes.toString('base64')}`;
      if (imgs.size > 40) imgs.delete(imgs.keys().next().value);
      imgs.set(url, dataUrl);
      return dataUrl;
    } catch (e) { ctx.logOnce(`oyun kapağı alınamadı: ${e.message}`); return ''; }
  }

  async function send() {
    const d = enabled() ? deals : null;
    let out = null;
    if (d) {
      const withImg = async (x) => ({ ...x, img: await imgData(x.imgUrl), imgUrl: undefined, url: undefined });
      out = { epic: await Promise.all(d.epic.map(withImg)), steam: await Promise.all(d.steam.map(withImg)) };
    }
    const text = JSON.stringify(out);
    if (text === sent) return;
    sent = text;
    ctx.send('panels', 'deals', out);
  }

  function resend() {
    sent = '';
    return send();
  }

  async function update() {
    clearTimeout(timer);
    if (!enabled()) { deals = null; return send(); }
    const next = { epic: deals?.epic || [], steam: deals?.steam || [] };
    try { next.epic = store.parseEpic(await ctx.fetchJson(EPIC_URL)); } catch (e) { ctx.logOnce(`Epic alınamadı: ${e.message}`); }
    try { next.steam = store.parseSteam(await ctx.fetchJson(STEAM_URL)); } catch (e) { ctx.logOnce(`Steam alınamadı: ${e.message}`); }
    deals = next;
    const now = Date.now();
    for (const g of deals.epic) {
      const key = `deal:${g.id}:${g.start}`;
      if (g.start <= now && now < g.end && !ctx.data.notified[key]) {
        ctx.data.notified[key] = true;
        const until = new Date(g.end).toLocaleString('tr-TR', { weekday: 'long', hour: '2-digit', minute: '2-digit' });
        ctx.notify('Epic\'te bedava oyun', `${g.title} ücretsiz. Son gün: ${until}. Masaüstündeki karta tıklayıp alabilirsin.`);
      }
    }
    ctx.persist();
    // Epic'in teklifi değişince (genelde Perşembe 19:00) bir dakika sonra yeniden bakılır.
    const flips = deals.epic.flatMap((g) => [g.start, g.end]).filter((t) => t > now).sort((a, b) => a - b);
    if (flips[0]) timer = setTimeout(update, Math.min(flips[0] - now + 60000, 2 ** 31 - 1));
    await send();
  }

  // Panel yalnızca id gönderir; adres main'deki listeden alınır ve yalnızca mağaza adresleri açılır.
  function open(id) {
    const g = [...(deals?.epic || []), ...(deals?.steam || [])].find((x) => x.id === id);
    if (g && STORE_URL.test(g.url)) shell.openExternal(g.url);
  }

  return { update, send, resend, open };
}

module.exports = { createDeals };
