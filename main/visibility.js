// Kartlar şu an görünüyor mu. Görünmüyorsa (başka pencereler kartları tamamen örtüyor, tam ekran oyun/video, ekran
// kilitli, uyku, uzun süredir kimse bilgisayarın başında değil) kart sayfası bütün görsel işi durdurur: pixel sahne,
// ses göstergesi, şarkı sözü, imleç takibi. Odak sayacı, bildirimler ve ölçümler ana süreçte sürer.
// Örtülme bilgisi yardımcıdan gelir (Sampler.cs Covered: kart alanlarının üstünde görünür uygulama penceresi var mı);
// pencere olaylarıyla hemen, arada saniyede bir bakılır. Yalnız başka uygulamaya odak geçmesi kartları uyutmaz:
// yan yana kullanımda görünen kartlar çalışmaya devam eder.
const { powerMonitor } = require('electron');

// Bu kadar saniye klavye/fare kullanılmazsa ekranın kapandığı ya da kimsenin bakmadığı varsayılır.
// Müzik çalarken (sözler, ses göstergesi) daha uzun beklenir.
const IDLE_AWAY_S = Number(process.env.MASA_IDLE_AWAY_S) || 10 * 60;
const IDLE_AWAY_MUSIC_S = 30 * 60;

function createVisibility(ctx) {
  let covered = false;
  let idleAway = false;
  let suspended = false;
  let visible = true;
  const listeners = [];

  function update() {
    const v = !covered && !idleAway && !suspended && !ctx.flags.locked;
    if (v === visible) return;
    visible = v;
    ctx.log(`kartlar ${v ? 'görünüyor' : `görünmüyor (${[covered && 'örtülü', idleAway && 'boşta', suspended && 'uyku', ctx.flags.locked && 'kilitli'].filter(Boolean).join(', ')})`}`);
    for (const fn of listeners) {
      try { fn(v); } catch (e) { ctx.guard.report('görünürlük', e); }
    }
  }

  // Yardımcının her ölçüm satırında (2 sn) boşta kalma süresine bakılır.
  function checkIdle() {
    const playing = ctx.media?.current()?.status === 'Playing';
    const idle = powerMonitor.getSystemIdleTime();
    const away = !process.env.MASA_ALWAYS_VISIBLE && idle >= (playing ? IDLE_AWAY_MUSIC_S : IDLE_AWAY_S);
    if (away !== idleAway) { idleAway = away; update(); }
  }

  return {
    visible: () => visible,
    onChange: (fn) => listeners.push(fn),
    // MASA_ALWAYS_VISIBLE=1: ölçüm için örtülme yok sayılır (kartlar başka pencerenin altındayken "görünür" maliyeti).
    setCovered(on) { covered = !!on && !process.env.MASA_ALWAYS_VISIBLE; update(); },
    setSuspended(on) { suspended = !!on; update(); },
    // Kilit/kilit açma ctx.flags.locked'ı değiştirir; ardından bu çağrılır.
    refresh: update,
    checkIdle,
    // Yardımcı yeniden başlayınca son bilinen örtülme bilgisi geçersizdir.
    resetCover() { covered = false; update(); },
  };
}

module.exports = { createVisibility };
