// Odak zamanlayıcısı (pomodoro) ve mola hatırlatıcısı.
// Çalışırken bitiş anı, duraklatılmışken kalan süre tutulur.
// Süre dolunca tur kendiliğinden ilerlemez: 'done' aşamasında beklenir, sarkan saat "bitir / devam / mola" diye sorar
// (after: biten aşama, 'work' ya da 'break').
const { powerMonitor } = require('electron');
const store = require('../store');

const IDLE = () => ({ phase: 'idle', running: false, endsAt: 0, left: 0, total: 0 });

function createFocus(ctx) {
  let focus = IDLE();
  let lastRest = Date.now();
  const restCheck = store.breakWatcher();

  function start() {
    if (focus.running) return;
    if (focus.phase === 'idle' || focus.phase === 'done') {
      const mins = ctx.data.settings.focusMin;
      focus = { phase: 'work', running: true, total: mins * 60, left: mins * 60, endsAt: 0 };
    }
    focus.running = true;
    focus.endsAt = Date.now() + focus.left * 1000;
  }

  function pause() {
    if (!focus.running) return;
    focus.left = Math.max(0, Math.round((focus.endsAt - Date.now()) / 1000));
    focus.running = false;
  }

  function stop() {
    focus = IDLE();
  }

  function rest() {
    const mins = ctx.data.settings.breakMin;
    focus = { phase: 'break', running: true, total: mins * 60, left: mins * 60, endsAt: Date.now() + mins * 60000 };
  }

  function act(what) {
    if (what === 'start') start();
    else if (what === 'pause') pause();
    else if (what === 'toggle') { if (focus.running) pause(); else start(); }
    else if (what === 'stop') stop();
    else if (what === 'continue') { focus = IDLE(); start(); }
    else if (what === 'break') rest();
  }

  function tick() {
    if (!focus.running || Date.now() < focus.endsAt) return;
    if (focus.phase === 'work') {
      store.addFocus(ctx.data, Math.round(focus.total / 60));
      ctx.persist();
      ctx.notify('Odak bitti', 'Güzel iş. Bitirmek mi istiyorsun, devam mı edeceksin?');
      focus = { phase: 'done', after: 'work', running: false, total: focus.total, left: 0, endsAt: 0 };
    } else {
      ctx.notify('Mola bitti', 'Yeni bir odak turuna hazırsın.');
      focus = { phase: 'done', after: 'break', running: false, total: focus.total, left: 0, endsAt: 0 };
    }
    ctx.pushState();
  }

  // Aralıksız ekran başında geçen süre ayardaki dakikayı aşınca hatırlatır; 5 dk boşta kalmak sayacı sıfırlar.
  function checkRest() {
    const now = Date.now();
    const dt = Math.min((now - lastRest) / 1000, 30);
    lastRest = now;
    if (ctx.flags.locked || focus.phase === 'break') return;
    if (restCheck(powerMonitor.getSystemIdleTime(), dt, ctx.data.settings.breakEvery)) {
      ctx.notify('Mola zamanı', `${ctx.data.settings.breakEvery} dakikadır ekran başındasın. Kalk, biraz uzağa bak.`);
    }
  }

  // Odak turu sürerken Masa'nın ayar ekranı açılmaz (önce duraklatmak gerekir).
  const locked = () => focus.phase === 'work' && focus.running;

  // Kilitliyken açılmaya çalışıldı: sarkan saat sallanıp "önce duraklat" der, çocuk başını sallar.
  // İkisi de kapalıysa bildirim gösterilir.
  function nudge() {
    if (ctx.win.hang || ctx.win.pet) {
      ctx.send('hang', 'hang:nudge');
      ctx.send('pet', 'pet:nudge');
    } else {
      ctx.notify('Odak sürüyor', "Masa'yı açmak için önce odağı duraklat.");
    }
  }

  return {
    act,
    locked,
    nudge,
    tick,
    checkRest,
    resetRest: () => { lastRest = Date.now(); },
    state: () => ({ ...focus, today: store.focusToday(ctx.data), week: store.focusWeek(ctx.data) }),
  };
}

module.exports = { createFocus };
