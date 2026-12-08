// Dışarıdan gelen küçük veriler: hava durumu (open-meteo), döviz/altın (truncgil), sistem (bellek/disk),
// internet bağlantısı (ping, olmazsa sayfa isteği). Kopma ve geri gelişte bildirim.
const { app, net } = require('electron');
const { execFile } = require('child_process');
const fs = require('fs');
const https = require('https');
const os = require('os');
const store = require('../store');
const { RATES_URL, weatherUrl } = require('./sources');
const { createCache } = require('./cache');

function createFeeds(ctx) {
  const state = {
    weather: null,
    rates: null,
    sys: { ram: 0, disk: 0, uptime: 0 },
    net: { online: true, ms: null, since: Date.now() },
  };
  // Hava ve kur son hâlleriyle açılır (internet gelene kadar kart boş kalmasın); kurun saati kartta zaten yazıyor.
  const weatherCache = createCache(ctx, 'hava', 6 * 3600000);
  const ratesCache = createCache(ctx, 'kur', 3 * 86400000);
  // Modül kullanıcı verisi yüklenmeden kurulur: önbellek ilk denemede okunur (ctx.data o zaman hazır).
  let primed = false;
  function prime() {
    if (primed) return;
    primed = true;
    const w = weatherCache.load();
    if (!state.weather && w && w.weather && w.city === ctx.data?.settings?.city?.name && w.day === store.dayKey(new Date())) state.weather = w.weather;
    const r = ratesCache.load();
    if (!state.rates && r) state.rates = r;
    if (state.weather || state.rates) ctx.pushState();
  }
  let netFails = 0;
  let netGrace = 0;
  let weatherRetry = null;
  let weatherFails = 0;

  async function updateWeather() {
    prime();
    clearTimeout(weatherRetry);
    const { lat, lon, name } = ctx.data.settings.city;
    try {
      state.weather = store.parseWeather(await ctx.fetchJson(weatherUrl(lat, lon)), name);
      weatherCache.save({ city: name, day: store.dayKey(new Date()), weather: state.weather });
      if (weatherFails) ctx.log('hava durumu yeniden alındı');
      weatherFails = 0;
      ctx.pushState();
      ctx.reminders?.rain();
    } catch (e) {
      ctx.logOnce(`hava durumu alınamadı: ${e.message}`);
      weatherRetry = setTimeout(updateWeather, store.retryDelay(++weatherFails));
    }
  }

  // İnternete bağlı ama kendi yeniden denemesi olmayan ya da seyrek yenilenen veriler.
  function refreshRemote() {
    updateWeather();
    updateRates();
    ctx.deals?.update();
    ctx.events?.update();
    ctx.kyk?.update();
    ctx.namaz?.update();
    ctx.claude?.wake();
  }

  // 81 il (data/iller.json, tools/iller/olustur.js) internetsiz; başka yer yazılırsa open-meteo'da aranır.
  const ILLER = require('../data/iller.json');
  const fold = (t) => String(t).trim().toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i');
  async function findCity(query) {
    const il = ILLER.find((c) => fold(c.name) === fold(query));
    if (il) return { name: il.name, lat: il.lat, lon: il.lon };
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=10&language=tr&format=json`;
    const j = await ctx.fetchJson(url);
    const list = j.results || [];
    const hit = list.find((r) => r.country_code === 'TR') || list[0];
    if (!hit) throw new Error('Bu şehir bulunamadı.');
    return { name: hit.name, lat: hit.latitude, lon: hit.longitude };
  }

  // Sunucu dosyayı 10 yıl önbellekte tut diye gönderiyor: önbellek atlanır. Bildirdiği uzunluk da sık sık yanlış;
  // Chromium bunu HTTP/2'de protokol hatası sayıp yanıtı atıyor → Node'un fetch'iyle (HTTP/1.1) bir daha denenir.
  // Uzunluk tutmayınca Node'un fetch'i de yanıtı tamamen atıyor ("fetch failed"): bu yüzden ikinci yol ham https
  // isteği, bağlantı erken kapansa bile gelen kadarını verir (parseRatesText yarım metinden de okur).
  // İkisi de olmazsa 30 sn sonra yeniden (sunucu dakikanın bir kısmında bağlantıyı yanıtsız kapatıyor).
  function rawText(url) {
    return new Promise((resolve, reject) => {
      const req = https.get(url, { headers: { 'User-Agent': `Masa/${app.getVersion()}`, 'Accept-Encoding': 'identity' }, timeout: 10000 }, (res) => {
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
  async function ratesText() {
    try {
      const res = await net.fetch(RATES_URL, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) {
      try { return await rawText(RATES_URL); } catch (e2) { throw new Error(`net: ${e.message}; https: ${e2.message}`); }
    }
  }
  let ratesRetry = null;
  let ratesFailing = false;
  async function updateRates() {
    prime();
    clearTimeout(ratesRetry);
    try {
      state.rates = { ...store.parseRatesText(await ratesText()), at: Date.now() };
      ratesCache.save(state.rates);
      if (ratesFailing) ctx.log('kur yeniden alındı');
      ratesFailing = false;
      ctx.pushState();
    } catch (e) {
      ratesFailing = true;
      ctx.logOnce(`kur alınamadı: ${e.message}`);
      ratesRetry = setTimeout(updateRates, 30000);
    }
  }

  // Bellek her çağrıda, disk dakikada bir; açık kalma süresi dakikaya yuvarlanır. Değişmediyse durum dağıtılmaz.
  let diskAt = 0;
  async function updateSys() {
    const ram = Math.round((1 - os.freemem() / os.totalmem()) * 100);
    let disk = state.sys.disk;
    if (Date.now() - diskAt > 60000) {
      diskAt = Date.now();
      try {
        const root = process.platform === 'win32' ? `${process.env.SystemDrive || 'C:'}\\` : '/';
        const st = await fs.promises.statfs(root);
        disk = Math.round((1 - st.bavail / st.blocks) * 100);
      } catch (e) { ctx.log(`disk okunamadı: ${e.message}`); }
    }
    const uptime = Math.floor(os.uptime() / 60) * 60;
    const old = state.sys;
    state.sys = { ram, disk, uptime };
    if (old.ram !== ram || old.disk !== disk || old.uptime !== uptime) ctx.pushState();
  }

  // İnternet: önce ping, ping engelliyse sayfa isteğiyle bağlantı denenir.
  function pingOnce() {
    return new Promise((resolve) => {
      execFile('ping', ['-n', '1', '-w', '2000', '1.1.1.1'], { windowsHide: true, timeout: 4000 }, (err, out) => {
        resolve(err ? null : store.parsePing(out));
      });
    });
  }

  async function reachable() {
    try {
      const res = await net.fetch('https://www.google.com/generate_204', { method: 'HEAD', signal: AbortSignal.timeout(4000) });
      return res.status < 500;
    } catch { return false; }
  }

  // Yardımcı (masa-yardimci.exe) 10 sn'de bir kendi içinde ping atar (onPing); o çalışmıyorsa ping.exe.
  async function pollNet() {
    if (ctx.sampler?.pingFresh?.()) return;
    await netResult(process.platform === 'win32' ? await pingOnce() : null);
  }
  let netBusy = false;
  async function onPing(ms) {
    if (netBusy) return; // önceki sayfa isteği sürüyor: aynı denetim iki kez başlamasın
    netBusy = true;
    try { await netResult(Number.isFinite(ms) ? Math.round(ms) : null); } finally { netBusy = false; }
  }
  async function netResult(ms) {
    const before = JSON.stringify(state.net);
    const ok = ms != null || await reachable();
    if (ok) {
      netFails = 0;
      if (!state.net.online) {
        const mins = Math.round((Date.now() - state.net.since) / 60000);
        ctx.notify('İnternet geri geldi', mins >= 1 ? `${mins} dakika kesikti.` : 'Bağlantı yeniden kuruldu.');
        state.net = { online: true, ms, since: Date.now() };
        refreshRemote();
        ctx.matches.find();
      } else state.net = { ...state.net, ms };
    } else if (++netFails >= 2 && state.net.online && Date.now() > netGrace) {
      state.net = { online: false, ms: null, since: Date.now() };
      ctx.notify('İnternet koptu', 'Bağlantı gelince haber vereceğim.');
    }
    if (JSON.stringify(state.net) !== before) ctx.pushState();
  }

  // Uykudan dönüşte ağ birkaç saniye geç gelir: 30 sn kopma bildirimi verilmez.
  function onResume() {
    netFails = 0;
    netGrace = Date.now() + 30000;
    refreshRemote();
  }

  return { state, updateWeather, updateRates, updateSys, pollNet, onPing, findCity, onResume };
}

module.exports = { createFeeds };
