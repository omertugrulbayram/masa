// Seçili takımların (varsayılan milli takım + 4 büyükler) bugünkü maçları: ESPN'in açık (anahtarsız) verisi. Takım takvimlerinden bugünün maçları bulunur;
// maç saati yaklaşınca lig skor tablosundan skor ve dakika 1 dk'da bir yenilenir. Logolar bir kez indirilip saklanır.
// Panele ayrı kanaldan ve yalnızca değişince gider (logolar her saniyelik state'e girmesin).
const { net } = require('electron');
const fs = require('fs');
const path = require('path');
const store = require('../store');
const { ESPN, logoUrl, scheduleUrl, scoreboardUrl } = require('./sources');

const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');

function createMatches(ctx) {
  let matches = [];
  let next = null;
  let day = '';
  let sent = '';
  let busy = false;
  const logos = new Map();
  const enabled = () => ctx.data.settings.matches !== false;

  async function logoOf(id) {
    if (!/^\d+$/.test(id)) return '';
    if (logos.has(id)) return logos.get(id);
    const dir = ctx.userFile('logolar');
    const file = path.join(dir, `${id}.png`);
    try {
      const url = `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;
      logos.set(id, url);
      return url;
    } catch {}
    try {
      const res = await net.fetch(logoUrl(id));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const bytes = Buffer.from(await res.arrayBuffer());
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file, bytes);
      const url = `data:image/png;base64,${bytes.toString('base64')}`;
      logos.set(id, url);
      return url;
    } catch (e) { ctx.logOnce(`logo alınamadı (${id}): ${e.message}`); return ''; }
  }

  async function send() {
    const withLogos = async (m) => ({ ...m, home: { ...m.home, logo: await logoOf(m.home.id) }, away: { ...m.away, logo: await logoOf(m.away.id) } });
    const out = [];
    for (const m of enabled() ? matches : []) out.push(await withLogos(m));
    const upcoming = enabled() && next ? await withLogos(next) : null;
    const text = JSON.stringify([out, upcoming]);
    ctx.send('clock', 'matches', out);
    if (text === sent) return;
    sent = text;
    ctx.send('panels', 'match:next', upcoming);
    ctx.send('panels', 'matches', out);
  }

  // Pencere yeniden yüklenince liste değişmemiş olsa da gönderilir.
  function resend() {
    sent = '';
    return send();
  }

  function merge(m) {
    const i = matches.findIndex((x) => x.id === m.id);
    if (i < 0) return false;
    const old = matches[i];
    const endedAt = old.endedAt || (old.state !== 'post' && m.state === 'post' ? Date.now() : undefined);
    matches[i] = store.noteGoal(old, { ...old, ...m, league: m.league || old.league, comp: m.comp || old.comp, endedAt });
    return true;
  }

  // Başlamak üzere ya da oynanan maçlar: lig skor tablosundan güncel skor ve dakika.
  async function live() {
    const now = Date.now();
    const due = matches.filter((m) => m.state !== 'post' && now >= m.at - 10 * 60000 && /^[a-z0-9._]+$/.test(m.league));
    for (const board of new Set(due.map((m) => `${m.league}|${utcDay(m.at)}`))) {
      const [slug, d] = board.split('|');
      try {
        const j = await ctx.fetchJson(scoreboardUrl(slug, d));
        for (const e of j.events || []) { const m = store.parseMatch(e, slug, ctx.data.settings.teams || store.DEFAULT_TEAMS); if (m) merge(m); }
      } catch (e) { ctx.logOnce(`canlı skor alınamadı (${slug}): ${e.message}`); }
    }
  }

  async function find() {
    if (busy) return;
    busy = true;
    try {
      if (!enabled()) { matches = []; next = null; return; }
      const today = store.dayKey();
      const now = Date.now();
      const found = new Map();
      const all = new Map();
      let ok = 0;
      // Önce fikstür, sonra sonuçlar: bitmiş maçın skorlu hâli üstüne yazılır.
      const teams = ctx.data.settings.teams || store.DEFAULT_TEAMS;
      for (const id of teams) for (const q of [true, false]) {
        try {
          const j = await ctx.fetchJson(scheduleUrl(id, q));
          ok++;
          for (const e of j.events || []) {
            const m = store.parseMatch(e, undefined, teams);
            if (m) all.set(m.id, m);
            if (m && store.matchShown(m, now)) found.set(m.id, { ...found.get(m.id), ...m });
          }
        } catch (e) { ctx.logOnce(`maç takvimi alınamadı (${id}): ${e.message}`); }
      }
      if (!ok) return; // İnternet yoksa eldeki liste kalır.
      next = store.nextMatch([...all.values()], now);
      const old = new Map(matches.map((m) => [m.id, m]));
      matches = [...found.values()].map((m) => {
        const o = old.get(m.id);
        if (!o) return m;
        if (o.state !== 'pre' && m.state === 'pre') return o;
        return store.noteGoal(o, { ...m, endedAt: o.endedAt || (o.state !== 'post' && m.state === 'post' ? now : undefined) }, now);
      }).filter((m) => store.matchShown(m, now)).sort((a, b) => a.at - b.at);
      day = today;
      await live();
    } finally {
      busy = false;
      await send();
    }
  }

  async function tick() {
    if (!enabled() || busy) return;
    if (store.dayKey() !== day) return find();
    const now = Date.now();
    // Gece yarısını geçen maç bitip süresi dolunca karttan düşer (30 dk'lık takvim yenilemesini beklemeden).
    const kept = matches.filter((m) => store.matchShown(m, now));
    if (kept.length !== matches.length) { matches = kept; await send(); }
    if (!matches.some((m) => m.state !== 'post' && now >= m.at - 10 * 60000)) return;
    busy = true;
    try { await live(); } finally { busy = false; }
    await send();
  }

  // Ayar penceresi için milli takım + Süper Lig takımları (günde bir kez çekilir). Seçili olup listede olmayan
  // (küme düşmüş ya da yabancı) takımlar da adıyla görünür.
  let teamCache = null;
  async function teamList() {
    if (!teamCache || Date.now() - teamCache.at > 86400000) {
      try {
        teamCache = { at: Date.now(), list: store.parseTeams(await ctx.fetchJson(`${ESPN}/tur.1/teams`)) };
      } catch (e) {
        ctx.logOnce(`takım listesi alınamadı: ${e.message}`);
        if (!teamCache) return { ok: false, error: 'Takım listesi alınamadı. İnternet bağlantını kontrol et.' };
      }
    }
    const selected = ctx.data.settings.teams || store.DEFAULT_TEAMS;
    const known = new Set([...store.NATIONAL_TEAMS, ...teamCache.list].map((t) => t.id));
    const seen = (id) => matches.flatMap((m) => [m.home, m.away]).find((t) => t.id === id)?.name;
    const extra = selected.filter((id) => !known.has(id)).map((id) => ({ id, name: seen(id) || `Takım ${id}` }));
    return { ok: true, list: [...store.NATIONAL_TEAMS, ...teamCache.list, ...extra], selected, max: store.MAX_TEAMS };
  }

  return { find, tick, send, resend, teamList };
}

module.exports = { createMatches };
