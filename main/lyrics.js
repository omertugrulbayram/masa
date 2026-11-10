// Senkron şarkı sözleri: LRCLIB (anahtarsız, ücretsiz). Şarkı başına bir kez aranır; sonuç (bulunamadıysa
// o da) diskte saklanır, aynı şarkı tekrar çalınca internete çıkılmaz. Panele { key, lines } gider.
const { app, net } = require('electron');
const fs = require('fs');
const store = require('../store');

const LYRICS_MAX = 150;
const MISS_MS = 24 * 3600000;
const songKey = (m) => `${m.title}|${m.artist || ''}`;

function createLyrics(ctx) {
  let disk = null;
  let key = '';
  let msg = null;
  let wait = null;
  const file = () => ctx.userFile('sozler.json');

  function db() {
    if (disk) return disk;
    try { disk = JSON.parse(fs.readFileSync(file(), 'utf8')); } catch { disk = {}; }
    return disk;
  }

  function remember(k, lines) {
    const all = db();
    all[k] = { lines, at: Date.now() };
    const keys = Object.keys(all);
    if (keys.length > LYRICS_MAX) keys.sort((a, b) => all[a].at - all[b].at).slice(0, keys.length - LYRICS_MAX).forEach((x) => delete all[x]);
    try {
      fs.writeFileSync(`${file()}.tmp`, JSON.stringify(all));
      fs.renameSync(`${file()}.tmp`, file());
    } catch (e) { ctx.log(`sözler kaydedilemedi: ${e.message}`); }
  }

  async function lrclib(params) {
    const url = `https://lrclib.net/api/search?${new URLSearchParams(params)}`;
    const res = await net.fetch(url, { headers: { 'User-Agent': `Masa/${app.getVersion()}` }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function find(m) {
    const dur = m.dur > 0 ? m.dur : 0;
    const tries = store.songQuery(m);
    for (const q of tries) {
      const hit = store.pickLyrics(await lrclib(q.artist ? { track_name: q.track, artist_name: q.artist } : { track_name: q.track }), dur);
      if (hit) return store.parseLrc(hit.syncedLyrics);
    }
    if (tries[0]) {
      const hit = store.pickLyrics(await lrclib({ q: `${tries[0].artist} ${tries[0].track}`.trim() }), dur);
      if (hit) return store.parseLrc(hit.syncedLyrics);
    }
    return null;
  }

  function send() {
    // Kilit saati de çalan şarkının sözünü gösterir.
    ctx.send('panels', 'media:lyrics', msg);
    ctx.send('clock', 'media:lyrics', msg);
  }

  function check() {
    const m = ctx.media.current();
    if (!m || !m.title || ctx.data.settings.lyrics === false) return;
    const k = songKey(m);
    if (k === key) return;
    // Süre şarkı adından biraz sonra gelebilir: doğru kaydı seçmek için en fazla 3 sn beklenir.
    if (!(m.dur > 0)) {
      if (!wait || wait.key !== k) {
        clearTimeout(wait?.timer);
        wait = { key: k, timer: setTimeout(() => { if (wait?.key === k) { wait.force = true; check(); } }, 3000) };
      }
      if (!wait.force) return;
    }
    clearTimeout(wait?.timer);
    wait = null;
    key = k;
    const known = db()[k];
    if (known && (known.lines || Date.now() - known.at < MISS_MS)) {
      msg = { key: k, lines: known.lines };
      send();
      return;
    }
    find(m).then((lines) => {
      remember(k, lines && lines.length ? lines : null);
      if (key !== k) return;
      msg = { key: k, lines: lines && lines.length ? lines : null };
      send();
    }).catch((e) => {
      ctx.logOnce(`sözler alınamadı: ${e.message}`);
      // Ağ hatası kalıcı "yok" sayılmaz: şarkı tekrar gelince yeniden denenir.
      if (key === k) { key = ''; msg = { key: k, lines: null }; send(); }
    });
  }

  function enable(on) {
    key = '';
    msg = null;
    send();
    if (on) check();
  }

  return { check, send, enable };
}

module.exports = { createLyrics };
