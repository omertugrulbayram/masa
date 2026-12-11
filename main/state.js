// Her pencereye giden tek durum nesnesi: saniyede birkaç kez gönderilir.
// Kapak, şarkı sözü, maç ve oyun listeleri gibi büyük veriler kendi kanallarından ve yalnızca değişince gider.
const { app } = require('electron');
const store = require('../store');

const LOOKS_LIST = store.looksList(); // görünüm seçeneklerinin adları (sabit)
const DESK_ICONS = Object.entries(store.DESK_ICON_NAMES);
const LOGOS = Object.entries(store.LOGO_NAMES);

function createState(ctx) {
  function pushState() {
    const { data } = ctx;
    ctx.notch?.onState(); // çentiğin takvimi ve yapılacakları (yalnız değiştiyse gönderir)
    const state = {
      today: store.today(data),
      week: store.week(data),
      days: store.lastDays(data),
      dates: store.datesView(data),
      todos: data.todos,
      note: data.note,
      schedule: data.schedule || [],
      classes: ctx.school.classes(),
      academic: ctx.school.academic(),
      calendar: ctx.school.calendarInfo(),
      onboarded: !!data.onboarded,
      version: app.getVersion(),
      update: ctx.updater?.ready() || null, // indirilmiş, kurulmayı bekleyen sürüm
      scheduleTerm: data.scheduleTerm,
      grades: ctx.school.grades(),
      shortcuts: ctx.shortcuts.list(),
      shortcutMax: ctx.shortcuts.max,
      net: ctx.feeds.state.net,
      media: ctx.media.state(),
      rates: ctx.feeds.state.rates,
      focus: ctx.focus.state(),
      focusTotal: store.focusTotal(data), // bütün zamanların odak turu: dövüş arenasında dövüşçünün seviyesi
      streak: store.focusStreak(data), // alışkanlık zinciri: odak turu bitirilen günlerin serisi
      cat: data.cat,
      weather: ctx.feeds.state.weather,
      sys: ctx.feeds.state.sys,
      claude: ctx.claude.limits(),
      claudeProblem: ctx.claude.problem(),
      claudeLinked: !!data.settings.claudeLinked,
      subs: store.subsView(data.subs, ctx.feeds.state.rates), // abonelikler: sonraki ödeme, TL karşılığı, aylık toplam
      subPresets: store.SUB_PRESETS,
      cc: ctx.claudeCode?.view() || [], // Claude Code'un o an ne yaptığı (main/claudecode.js)
      ccHook: ctx.claudeCode?.hook() || null,
      live: ctx.sampler.live,
      settings: data.settings,
      nectarModes: { notch: data.nectar?.['nectar-notch-mode'] || 'smart', dock: data.nectar?.['nectar-dock-mode'] || 'fixed' },
      looks: LOOKS_LIST,
      lookCode: store.encodeLook(data.settings),
      logos: LOGOS, // Ayarlar → Logo seçenekleri [id, ad]
      tour: ctx.news?.tourPending() || false, // rehber (3.87): kurulumdan sonra ve eski kullanıcılara bir kez
      news: ctx.news?.pending() || null, // güncellemeden sonra gösterilecek sürüm notları (main/news.js)
      displays: ctx.screen2?.count() || 1, // ekran sayısı: ikinci ekran seçeneği yalnız birden çok ekranda görünür
      layout: store.cleanLayout(data.settings.layout), // kartların yeri (Düzen modu); kayıt yoksa varsayılan
      poem: ctx.poem.today(),
      pins: store.pinsView(data), // pano kartı (main/pano.js)
      postcard: data.postcard || null,
      desk: ctx.desk.status(), // masaüstünü toplama klasörü: var mı, içinde kaç öğe, geri alınabilir mi
      deskIcons: DESK_ICONS,
    };
    // Sayfalar store.js'i kullanamaz: odanın bugünkü özel durumları ve kilit saatinin cümlesi burada hesaplanır.
    state.rewards = store.focusRewards(state.focusTotal.count); // pixel sahnelerde biriken odak ödülleri
    state.lookLink = store.lookLink(state.lookCode);
    state.lite = ctx.lite();
    state.hw = { gb: Math.round(ctx.hw.mem / 1024 ** 3), cpus: ctx.hw.cpus, weak: store.weakMachine(ctx.hw) };
    state.room = store.roomEvents(state);
    state.decor = store.decorOf(state); // pixel sahnelerin üst kenarında özel gün süsü
    state.decorName = state.decor ? store.DECOR_NAMES[state.decor] : null;
    state.quiet = store.quietLine(new Date(), state.weather);
    state.rain = store.rainNote(state.weather); // hava kartında yağmur satırı
    ctx.hang.sync(); // odak turu sarkan saat görünümündeyse saat açılır, bitince kapanır
    ctx.full.sync(); // tam ekran görünümündeyse siyah ekran
    ctx.windows.setFocusAway(ctx.focus.locked()); // odak sürerken kartlar çekilir
    ctx.windows.wallTick(state); // duvar kağıdı değişecekse çizim penceresi açılır
    ctx.mixer?.wake(); // ses kartı açıldıysa okumaya başlar
    ctx.windows.refreshCards(); // yardımcının bayrakları (sistem kartı açık mı, hafif mod); değişmediyse yazılmaz
    // Aynı durum aynı pencereye bir daha gitmez. Kartlar görünmüyorsa (örtülü, kilitli…) kart sayfasına gönderilmez;
    // görünür olunca son durum tek seferde gider (flushPanels).
    const json = JSON.stringify(state);
    for (const name of ['wall', 'panels', 'control', 'clock', 'hang', 'full', 'chooser', 'screen2']) {
      const w = ctx.win[name];
      if (!w || w.isDestroyed()) continue;
      if (!hooked.has(w)) { hooked.add(w); w.webContents.on('did-start-loading', () => sent.delete(w)); }
      if (sent.get(w) === json) continue;
      if (name === 'panels' && ctx.visibility && !ctx.visibility.visible()) { pendingPanels = true; continue; }
      sent.set(w, json);
      w.webContents.send('state', state);
    }
  }
  // Sayfa yeniden yüklenirse (çöktü, toparlandı) son gönderilen bilinmez sayılır.
  const sent = new WeakMap();
  const hooked = new WeakSet();
  let pendingPanels = false;
  pushState.flushPanels = () => { if (pendingPanels) { pendingPanels = false; pushState(); } };
  return pushState;
}

module.exports = { createState };
