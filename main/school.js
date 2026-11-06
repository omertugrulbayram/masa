// Okul: ders programı kartı, hafta bitti kutlaması, not girişi ve hesabı.
const { powerMonitor } = require('electron');
const store = require('../store');

function createSchool(ctx) {
  // Kutlama (party) haftada bir kez, kullanıcı bilgisayarın başındayken.
  function classes() {
    const { data } = ctx;
    const c = store.classNow(data.schedule, new Date(), data.scheduleTerm);
    if (c.weekEnd) {
      const seen = !!data.notified?.[`week:${c.weekEnd.key}`];
      c.weekEnd.party = !seen && !ctx.flags.locked && !ctx.win.clock && powerMonitor.getSystemIdleTime() < 120;
    }
    return c;
  }

  // Programdaki her ders (kısa ada göre tekil).
  function courseNames() {
    return [...new Set((ctx.data.schedule || []).map((c) => c.short || c.name))].sort((a, b) => a.localeCompare(b, 'tr'));
  }

  function grades() {
    const names = courseNames();
    const g = ctx.data.grades || {};
    return {
      courses: names.map((n) => ({ name: n, ...(g[n] || {}), view: store.gradeView(g[n]) })),
      average: store.termAverage(g, names),
    };
  }

  // Not girişi: alan başına doğrulama; boş değer alanı siler.
  function setGrade(name, field, value) {
    const { data } = ctx;
    name = String(name || '');
    if (!courseNames().includes(name)) return { ok: false, error: 'Bilinmeyen ders.' };
    const g = { ...((data.grades || {})[name] || {}) };
    const empty = value === '' || value == null;
    if (field === 'mid' || field === 'fin') {
      const n = Number(String(value).replace(',', '.'));
      if (empty) delete g[field];
      else if (!(n >= 0 && n <= 100)) return { ok: false, error: '0 ile 100 arasında bir not gir.' };
      else g[field] = Math.round(n * 100) / 100;
    } else if (field === 'w') {
      const n = Number(value);
      if (!store.VIZE_W.includes(n)) return { ok: false, error: 'Vize ağırlığı %40, %50 ya da %60 olabilir.' };
      g.w = n;
    } else if (field === 'ects') {
      const n = Number(value);
      if (empty) delete g.ects;
      else if (!(Number.isInteger(n) && n >= 1 && n <= 30)) return { ok: false, error: 'AKTS 1 ile 30 arasında tam sayı olmalı.' };
      else g.ects = n;
    } else return { ok: false, error: 'Bilinmeyen alan.' };
    data.grades = { ...(data.grades || {}), [name]: g };
    ctx.persist();
    ctx.pushState();
    return { ok: true };
  }

  // Panel kutlamayı oynattı: bu hafta bir daha oynamaz.
  function weekParty() {
    const { data } = ctx;
    const w = store.weekEnd(data.schedule, new Date(), data.scheduleTerm);
    if (!w) return;
    data.notified = { ...(data.notified || {}), [`week:${w.key}`]: Date.now() };
    ctx.persist();
    ctx.pushState();
  }

  return { classes, grades, setGrade, weekParty };
}

module.exports = { createSchool };
