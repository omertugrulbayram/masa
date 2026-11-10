// Odak zamanlayıcısı (pomodoro) ve mola hatırlatıcısı.
// Çalışırken bitiş anı, duraklatılmışken kalan süre tutulur.
// Süre dolunca tur kendiliğinden ilerlemez: 'done' aşamasında beklenir, sarkan saat "bitir / devam / mola" diye sorar
// (after: biten aşama, 'work' ya da 'break').
// Görünüm (view): 'hang' sarkan saat ya da 'full' tam ekran siyah sayaç. Yeni tur başlarken ayar 'ask' ise seçim
// penceresi sorar (main/chooser.js); "devam" ve duraklatıp sürdürme aynı görünümle devam eder.
const { powerMonitor } = require('electron');
const store = require('../store');

const IDLE = () => ({ phase: 'idle', running: false, endsAt: 0, left: 0, total: 0 });
const VIEWS = ['hang', 'full'];

function createFocus(ctx) {
  let focus = IDLE();
  let view = 'hang';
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

  // Yeni tur: görünüm ayardan; 'ask' (varsayılan) ise önce seçim penceresi açılır, tur seçilince başlar.
  function fresh() {
    const pref = ctx.data.settings.focusView;
    if (VIEWS.includes(pref)) { view = pref; start(); } else ctx.chooser.open();
  }

  function act(what) {
    what = String(what);
    if (what.startsWith('start:')) {
      const v = what.slice(6);
      if (!VIEWS.includes(v) || focus.running) return;
      view = v;
      if (focus.phase === 'done') focus = IDLE();
      start();
    } else if (what.startsWith('view:')) {
      const v = what.slice(5);
      if (VIEWS.includes(v) && focus.phase !== 'idle') view = v;
    } else if (what === 'start' || what === 'toggle') {
      if (focus.running) { if (what === 'toggle') pause(); }
      else if (focus.phase === 'idle') fresh();
      else if (focus.phase === 'done') { focus = IDLE(); start(); }
      else start(); // duraklatılmış tur sürer
    } else if (what === 'pause') pause();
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

  // Kilitliyken açılmaya çalışıldı: sarkan saat sallanıp "önce duraklat" der; saat kapalıysa bildirim gösterilir.
  function nudge() {
    if (ctx.win.hang) {
      ctx.send('hang', 'hang:nudge');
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
    state: () => ({ ...focus, view, today: store.focusToday(ctx.data), week: store.focusWeek(ctx.data) }),
  };
}

module.exports = { createFocus };
