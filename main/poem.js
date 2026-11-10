// Günün şiiri: data/siirler.json (tools/siir/topla.js, Vikikaynak'tan kamu malı dörtlükler) uygulamayla gelir,
// internet gerekmez. Her gün başka bir dörtlük; karttaki ↻ o gün için sıradakine geçer (data.poem.offset).
const fs = require('fs');
const store = require('../store');

function createPoem(ctx) {
  let list = null;

  function load() {
    if (list) return list;
    try {
      const j = JSON.parse(fs.readFileSync(ctx.file('data', 'siirler.json'), 'utf8'));
      list = Array.isArray(j.poems) ? j.poems.filter((p) => Array.isArray(p.l) && p.l.length === 4) : [];
    } catch (e) {
      ctx.log(`şiirler okunamadı: ${e.message}`);
      list = [];
    }
    return list;
  }

  function today(now = new Date()) {
    const all = load();
    const day = store.dayKey(now);
    const p = ctx.data.poem;
    const offset = p?.day === day ? p.offset || 0 : 0;
    const i = store.poemIndex(day, all.length, offset);
    return i < 0 ? null : { ...all[i], n: all.length };
  }

  function next() {
    const day = store.dayKey();
    const p = ctx.data.poem;
    ctx.data.poem = { day, offset: (p?.day === day ? p.offset || 0 : 0) + 1 };
    ctx.persist();
    ctx.pushState();
    return { ok: true };
  }

  return { today, next, count: () => load().length };
}

module.exports = { createPoem };
