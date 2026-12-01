// Kartlar şu an görünebilir mi. Yalnız ekran kilitliyken ve bilgisayar uykudayken "görünmüyor" sayılır: o sırada
// kart sayfası görsel işi (pixel sahne, ses göstergesi, şarkı sözü, imleç takibi) durdurur, açılınca kaldığı yerden
// sürer. Kartlar başka pencerelerin altında kalınca ya da bilgisayar boştayken her şey çalışmaya devam eder
// (3.59.0'daki "örtülünce dur" Ömer'in isteğiyle 3.61.0'da kaldırıldı; pixel sahne zaten GIF gibi döngüde ucuz).
function createVisibility(ctx) {
  let suspended = false;
  let visible = true;
  const listeners = [];

  function update() {
    const v = !suspended && !ctx.flags.locked;
    if (v === visible) return;
    visible = v;
    ctx.log(`kartlar ${v ? 'yeniden çalışıyor' : `durdu (${[suspended && 'uyku', ctx.flags.locked && 'kilitli'].filter(Boolean).join(', ')})`}`);
    for (const fn of listeners) {
      try { fn(v); } catch (e) { ctx.guard.report('görünürlük', e); }
    }
  }

  return {
    visible: () => visible,
    suspended: () => suspended,
    onChange: (fn) => listeners.push(fn),
    setSuspended(on) { suspended = !!on; update(); },
    // Kilit/kilit açma ctx.flags.locked'ı değiştirir; ardından bu çağrılır.
    refresh: update,
  };
}

module.exports = { createVisibility };
