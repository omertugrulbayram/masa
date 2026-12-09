// Yenilikler: Masa güncellenince ayar penceresi bir kez kendiliğinden açılır ve yeni sürümün notlarını gösterir
// (CHANGELOG.md, tek kaynak; ui/renderer.js #news). İlk kurulumda gösterilmez. Geliştirme/test kopyasında yalnız
// MASA_NEWS=1 ile (tools/debug.js).
const { app } = require('electron');
const fs = require('fs');
const store = require('../store');

const OPEN_AFTER_MS = 8000;

function createNews(ctx) {
  // English seçiliyse CHANGELOG.en.md (yoksa ya da o sürüm orada yoksa Türkçesi).
  const lists = {};
  const read = (file) => {
    if (!lists[file]) {
      try { lists[file] = store.parseChangelog(fs.readFileSync(ctx.file(file), 'utf8')); } catch (e) { lists[file] = []; ctx.log(`sürüm notları okunamadı (${file}): ${e.message}`); }
    }
    return lists[file];
  };
  const all = () => {
    const tr = read('CHANGELOG.md');
    if (ctx.data?.settings?.lang !== 'en') return tr;
    const en = read('CHANGELOG.en.md');
    return tr.map((v) => en.find((x) => x.version === v.version) || v);
  };
  const enabled = () => !ctx.dev || process.env.MASA_NEWS === '1';

  function pending() {
    if (!ctx.data?.onboarded || !enabled()) return null;
    const items = store.newsFor(all(), ctx.data.seenVersion, app.getVersion());
    return items.length ? items : null;
  }
  function seen() {
    if (ctx.data.seenVersion === app.getVersion()) return;
    ctx.data.seenVersion = app.getVersion();
    ctx.persist();
    ctx.pushState();
  }
  // Rehber (3.87): kurulumu bitmiş ve rehberi görmemiş herkese (güncelleyen eski kullanıcılar dahil) bir kez.
  // Geliştirme/test kopyasında yalnız MASA_TOUR=1 ile.
  const tourPending = () => !!ctx.data?.onboarded && !ctx.data.tourDone && (!ctx.dev || process.env.MASA_TOUR === '1');
  function start() {
    if (pending() || tourPending()) setTimeout(() => { if ((pending() || tourPending()) && !ctx.flags.quitting) ctx.windows.openControl(''); }, OPEN_AFTER_MS);
  }
  return { pending, seen, start, tourPending };
}

module.exports = { createNews };
