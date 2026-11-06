// Dışarıdan gelen küçük veriler: hava durumu (open-meteo), döviz/altın (truncgil), sistem (bellek/disk),
// internet bağlantısı (ping, olmazsa sayfa isteği). Kopma ve geri gelişte bildirim.
const { app, net } = require('electron');
const { execFile } = require('child_process');
const fs = require('fs');
const https = require('https');
const os = require('os');
const store = require('../store');

function createFeeds(ctx) {
  const state = {
    weather: null,
    rates: null,
    sys: { ram: 0, disk: 0, uptime: 0 },
    net: { online: true, ms: null, since: Date.now() },
  };
  let netFails = 0;
  let netGrace = 0;

  async function updateWeather() {
    const { lat, lon, name } = ctx.data.settings.city;
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&timezone=auto&forecast_days=4`;
      const j = await ctx.fetchJson(url);
      state.weather = {
        city: name,
        temp: Math.round(j.current.temperature_2m),
        code: j.current.weather_code,
        isDay: !!j.current.is_day,
        max: Math.round(j.daily.temperature_2m_max[0]),
        min: Math.round(j.daily.temperature_2m_min[0]),
        sunrise: j.daily.sunrise?.[0] || '',
        sunset: j.daily.sunset?.[0] || '',
        days: j.daily.time.slice(1, 4).map((t, i) => ({
          date: t,
          code: j.daily.weather_code[i + 1],
          max: Math.round(j.daily.temperature_2m_max[i + 1]),
          min: Math.round(j.daily.temperature_2m_min[i + 1]),
        })),
      };
      ctx.pushState();
    } catch (e) { ctx.logOnce(`hava durumu alınamadı: ${e.message}`); }
  }

  async function findCity(query) {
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
  const RATES_URL = 'https://finans.truncgil.com/v4/today.json';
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
    clearTimeout(ratesRetry);
    try {
      state.rates = { ...store.parseRatesText(await ratesText()), at: Date.now() };
      if (ratesFailing) ctx.log('kur yeniden alındı');
      ratesFailing = false;
      ctx.pushState();
    } catch (e) {
      ratesFailing = true;
      ctx.logOnce(`kur alınamadı: ${e.message}`);
      ratesRetry = setTimeout(updateRates, 30000);
    }
  }

  async function updateSys() {
    const ram = Math.round((1 - os.freemem() / os.totalmem()) * 100);
    let disk = state.sys.disk;
    try {
      const root = process.platform === 'win32' ? `${process.env.SystemDrive || 'C:'}\\` : '/';
      const st = await fs.promises.statfs(root);
      disk = Math.round((1 - st.bavail / st.blocks) * 100);
    } catch (e) { ctx.log(`disk okunamadı: ${e.message}`); }
    state.sys = { ram, disk, uptime: Math.round(os.uptime()) };
    ctx.pushState();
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

  async function pollNet() {
    const ms = process.platform === 'win32' ? await pingOnce() : null;
    const ok = ms != null || await reachable();
    if (ok) {
      netFails = 0;
      if (!state.net.online) {
        const mins = Math.round((Date.now() - state.net.since) / 60000);
        ctx.notify('İnternet geri geldi', mins >= 1 ? `${mins} dakika kesikti.` : 'Bağlantı yeniden kuruldu.');
        state.net = { online: true, ms, since: Date.now() };
        updateWeather();
        updateRates();
        ctx.matches.find();
      } else state.net = { ...state.net, ms };
    } else if (++netFails >= 2 && state.net.online && Date.now() > netGrace) {
      state.net = { online: false, ms: null, since: Date.now() };
      ctx.notify('İnternet koptu', 'Bağlantı gelince haber vereceğim.');
    }
    ctx.pushState();
  }

  // Uykudan dönüşte ağ birkaç saniye geç gelir: 30 sn kopma bildirimi verilmez.
  function onResume() {
    netFails = 0;
    netGrace = Date.now() + 30000;
    updateWeather();
    updateRates();
  }

  return { state, updateWeather, updateRates, updateSys, pollNet, findCity, onResume };
}

module.exports = { createFeeds };
