// Hatırlatmalar: sayaçlı tarihler (30/7/3/1/0 gün kala) ve gece yatma vakti.
const { powerMonitor } = require('electron');
const store = require('../store');

function createReminders(ctx) {
  function run() {
    for (const r of store.dueReminders(ctx.data)) {
      ctx.notify(r.title, r.left === 0 ? 'Bugün.' : r.left === 1 ? 'Yarın.' : `${r.left} gün kaldı.`);
    }
    // Abonelik yarın yenileniyorsa (her ödeme için bir kez).
    for (const v of store.dueSubs(ctx.data, ctx.feeds.state.rates)) {
      const price = `${v.price.toLocaleString('tr-TR', { minimumFractionDigits: v.price % 1 ? 2 : 0, maximumFractionDigits: 2 })} ${store.SUB_CURS[v.cur]}`;
      ctx.notify(`${v.name} yarın yenileniyor`, `${price}${v.cur !== 'TRY' && v.tl != null ? ` (≈ ${Math.round(v.tl).toLocaleString('tr-TR')} ₺)` : ''} · istemiyorsan bugün iptal et.`);
    }
    rain();
    ctx.persist();
  }

  // Gece 01:00-05:00 arası hâlâ bilgisayar başındaysan kedi bir kez esner.
  function checkBedtime() {
    const d = new Date();
    if (d.getHours() < 1 || d.getHours() >= 5 || ctx.flags.locked || powerMonitor.getSystemIdleTime() > 120) return;
    const key = `bed:${store.dayKey(d)}`;
    if (ctx.data.notified[key]) return;
    ctx.data.notified[key] = true;
    ctx.persist();
    ctx.notify('Kedin esniyor', `Saat ${d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} oldu. Yatma vakti, yarın devam edersin.`);
  }

  // Yağmur/kar uyarısı: hava her yenilendiğinde (30 dk) ve saatlik turda bakılır.
  function rain() {
    const list = store.dueRain(ctx.data, ctx.feeds?.state.weather);
    if (!list.length) return;
    ctx.persist();
    for (const n of list) ctx.notify(n.title, n.body);
  }

  return { run, checkBedtime, rain };
}

module.exports = { createReminders };
