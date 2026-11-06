// Odak zamanlayıcısı (pomodoro) ve mola hatırlatıcısı.
// Çalışırken bitiş anı, duraklatılmışken kalan süre tutulur.
const { powerMonitor } = require('electron');
const store = require('../store');

const IDLE = () => ({ phase: 'idle', running: false, endsAt: 0, left: 0, total: 0 });

function createFocus(ctx) {
  let focus = IDLE();
  let lastRest = Date.now();
  const restCheck = store.breakWatcher();

  function start() {
    if (focus.running) return;
    if (focus.phase === 'idle') {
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

  function act(what) {
    if (what === 'start') start();
    else if (what === 'pause') pause();
    else if (what === 'toggle') { if (focus.running) pause(); else start(); }
    else if (what === 'stop') stop();
  }

  function tick() {
    if (!focus.running || Date.now() < focus.endsAt) return;
    if (focus.phase === 'work') {
      store.addFocus(ctx.data, Math.round(focus.total / 60));
      ctx.persist();
      const mins = ctx.data.settings.breakMin;
      ctx.notify('Odak bitti', `Güzel iş. ${mins} dakika mola ver.`);
      focus = { phase: 'break', running: true, total: mins * 60, left: mins * 60, endsAt: Date.now() + mins * 60000 };
    } else {
      ctx.notify('Mola bitti', 'Yeni bir odak turuna hazırsın.');
      stop();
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

  return {
    act,
    tick,
    checkRest,
    resetRest: () => { lastRest = Date.now(); },
    state: () => ({ ...focus, today: store.focusToday(ctx.data), week: store.focusWeek(ctx.data) }),
  };
}

module.exports = { createFocus };
