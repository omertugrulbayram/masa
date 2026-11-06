// Okul: ders programı (düzenleme dahil), akademik takvim (hazır takvim ya da kendi takvimi), hafta bitti
// kutlaması, not girişi ve hesabı.
const { powerMonitor } = require('electron');
const crypto = require('crypto');
const store = require('../store');

function createSchool(ctx) {
  const events = () => store.academicEvents(ctx.data);

  // Kutlama (party) haftada bir kez, kullanıcı bilgisayarın başındayken.
  function classes() {
    const { data } = ctx;
    const c = store.classNow(data.schedule, new Date(), data.scheduleTerm, events());
    if (c.weekEnd) {
      const seen = !!data.notified?.[`week:${c.weekEnd.key}`];
      c.weekEnd.party = !seen && !ctx.flags.locked && !ctx.win.clock && powerMonitor.getSystemIdleTime() < 120;
    }
    return c;
  }

  const academic = () => store.academicView(events());

  // Ayar penceresi için: seçili takvim, hazır takvimler, olay türleri.
  function calendarInfo() {
    const a = ctx.data.academic || { preset: 'none' };
    return {
      preset: a.preset,
      presets: Object.entries(store.ACADEMIC_PRESETS).map(([id, p]) => ({ id, name: p.name, source: p.source })),
      kinds: store.EVENT_KINDS,
    };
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

  // Değişiklik: kaydet + pencereleri güncelle, hatayı sayfaya mesaj olarak döndür.
  const change = (fn) => {
    try {
      fn();
      ctx.persist();
      ctx.pushState();
      return { ok: true };
    } catch (e) { return { ok: false, error: e.message }; }
  };

  // Program bir döneme bağlanır (takvimde dönem varsa): ilk ders eklenirken süren ya da sıradaki dönem seçilir.
  function bindTerm() {
    const ev = events();
    if (!store.termOf(ev, ctx.data.scheduleTerm)) ctx.data.scheduleTerm = store.termFor(ev);
  }

  const addClass = (c) => change(() => { store.addClass(ctx.data, c, crypto.randomUUID()); bindTerm(); });
  const removeClass = (id) => change(() => store.removeClass(ctx.data, String(id)));
  // Yeni dönem: program boşalır, sıradaki eklemede yeni döneme bağlanır. Notlar ders adına bağlı, kalır.
  const clearClasses = () => change(() => { ctx.data.schedule = []; ctx.data.scheduleTerm = null; });

  const setPreset = (id) => change(() => {
    store.setAcademicPreset(ctx.data, String(id));
    ctx.data.scheduleTerm = null;
    if (ctx.data.schedule?.length) bindTerm();
  });
  const addEvent = (ev) => change(() => { store.addEvent(ctx.data, ev, crypto.randomUUID()); if (ctx.data.schedule?.length) bindTerm(); });
  const removeEvent = (key) => change(() => store.removeEvent(ctx.data, String(key)));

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
      if (!store.VIZE_W.includes(n)) return { ok: false, error: `Vize ağırlığı ${store.VIZE_W.map((w) => `%${w}`).join(', ')} olabilir.` };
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
    const w = store.weekEnd(data.schedule, new Date(), data.scheduleTerm, events());
    if (!w) return;
    data.notified = { ...(data.notified || {}), [`week:${w.key}`]: Date.now() };
    ctx.persist();
    ctx.pushState();
  }

  return { classes, academic, calendarInfo, grades, setGrade, weekParty, addClass, removeClass, clearClasses, setPreset, addEvent, removeEvent };
}

module.exports = { createSchool };
