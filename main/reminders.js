// Hatırlatmalar: sayaçlı tarihler (30/7/3/1/0 gün kala) ve gece yatma vakti.
const { powerMonitor } = require('electron');
const store = require('../store');

function createReminders(ctx) {
  function run() {
    for (const r of store.dueReminders(ctx.data)) {
      ctx.notify(r.title, r.left === 0 ? 'Bugün.' : r.left === 1 ? 'Yarın.' : `${r.left} gün kaldı.`);
    }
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

  return { run, checkBedtime };
}

module.exports = { createReminders };
