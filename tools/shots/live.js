// README görselleri için canlı veri: maçlar, oyun fırsatları, hava ve kurlar o an, Masa'nın kendi adresleri
// (main/sources.js) ve ayrıştırıcılarıyla (store.js) çekilir. Kapaklar ve armalar uygulamadaki gibi dataURL olur.
// Yalnız açık, anahtarsız servisler; kişisel veri yok. Biri alınamazsa o kart örnek veriyle kalır ve söylenir.
const https = require('https');
const store = require('../../store');
const src = require('../../main/sources');

const UA = { 'User-Agent': 'Masa-README' };

async function getJson(url) {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.json();
}

// Kur sunucusu yanıtı sık sık yarım kapatır (bkz. main/feeds.js): ham https ile gelen kadarı okunur.
function rawText(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { ...UA, 'Accept-Encoding': 'identity' }, timeout: 10000 }, (res) => {
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`HTTP ${res.statusCode}`)); }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; });
      const done = () => (body ? resolve(body) : reject(new Error('boş yanıt')));
      res.on('end', done);
      res.on('aborted', done);
      res.on('error', done);
    });
    req.on('timeout', () => req.destroy(new Error('zaman aşımı')));
    req.on('error', reject);
  });
}

async function image(url) {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  const type = (res.headers.get('content-type') || 'image/jpeg').split(';')[0];
  if (!/^image\//.test(type)) throw new Error(`görsel değil: ${type}`);
  return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
}

async function deals(now) {
  const [epicJ, steamJ] = await Promise.all([getJson(src.EPIC_URL), getJson(src.STEAM_URL)]);
  const withImg = async (x) => ({ ...x, img: src.IMG_HOSTS.test(x.imgUrl) ? await image(src.coverUrl(x.imgUrl)) : '', imgUrl: undefined, url: undefined });
  const out = {
    epic: await Promise.all(store.parseEpic(epicJ, now).map(withImg)),
    steam: await Promise.all(store.parseSteam(steamJ).map(withImg)),
  };
  if (!out.epic.length && !out.steam.length) throw new Error('fırsat listesi boş');
  return out;
}

// main/matches.js find + live ile aynı yol: takım takvimleri, sonra başlamış maçlar için lig skor tablosu.
async function matches(now, teams = store.DEFAULT_TEAMS) {
  const found = new Map();
  for (const id of teams) for (const fixture of [true, false]) {
    for (const e of (await getJson(src.scheduleUrl(id, fixture))).events || []) {
      const m = store.parseMatch(e, undefined, teams);
      if (m && store.matchShown(m, now)) found.set(m.id, { ...found.get(m.id), ...m });
    }
  }
  const list = [...found.values()].sort((a, b) => a.at - b.at);
  const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');
  for (const m of list.filter((x) => x.state !== 'post' && now >= x.at - 10 * 60000)) {
    for (const e of (await getJson(src.scoreboardUrl(m.league, utcDay(m.at)))).events || []) {
      const s = store.parseMatch(e, m.league, teams);
      if (s?.id === m.id) Object.assign(m, s, { league: s.league || m.league, comp: s.comp || m.comp });
    }
  }
  const logo = (id) => (/^\d+$/.test(id) ? image(src.logoUrl(id)).catch(() => '') : '');
  return Promise.all(list.map(async (m) => ({ ...m, home: { ...m.home, logo: await logo(m.home.id) }, away: { ...m.away, logo: await logo(m.away.id) } })));
}

async function weather(city) {
  return store.parseWeather(await getJson(src.weatherUrl(city.lat, city.lon)), city.name);
}

async function rates(now) {
  return { ...store.parseRatesText(await rawText(src.RATES_URL)), at: now };
}

// main/lyrics.js find ile aynı sıra: önce şarkı + sanatçı denemeleri, sonra serbest arama; süresi tutan senkron söz.
async function lyrics(m) {
  const search = (params) => getJson(`https://lrclib.net/api/search?${new URLSearchParams(params)}`);
  const dur = m.dur > 0 ? m.dur : 0;
  const tries = store.songQuery(m);
  for (const q of tries) {
    const hit = store.pickLyrics(await search(q.artist ? { track_name: q.track, artist_name: q.artist } : { track_name: q.track }), dur);
    if (hit) return store.parseLrc(hit.syncedLyrics);
  }
  const hit = tries[0] && store.pickLyrics(await search({ q: `${tries[0].artist} ${tries[0].track}`.trim() }), dur);
  if (hit) return store.parseLrc(hit.syncedLyrics);
  throw new Error('senkron söz bulunamadı');
}

// { at, deals, matches, weather, rates, lyrics, failed: [ad…] } — alınamayanlar null. song verilirse sözleri de aranır.
async function liveData(now = Date.now(), { city = { name: 'İstanbul', lat: 41.01, lon: 28.98 }, song } = {}) {
  const jobs = { deals: deals(now), matches: matches(now), weather: weather(city), rates: rates(now) };
  if (song) jobs.lyrics = lyrics(song);
  const out = { at: now, failed: [] };
  for (const [k, p] of Object.entries(jobs)) {
    try { out[k] = await p; } catch (e) { out[k] = null; out.failed.push(k); console.warn(`canlı ${k} alınamadı: ${e.message}`); }
  }
  return out;
}

module.exports = { liveData };
