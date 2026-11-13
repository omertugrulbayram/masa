// Her pencereye giden tek durum nesnesi: saniyede birkaç kez gönderilir.
// Kapak, şarkı sözü, maç ve oyun listeleri gibi büyük veriler kendi kanallarından ve yalnızca değişince gider.
const { app } = require('electron');
const store = require('../store');

const LOOKS_LIST = store.looksList(); // görünüm seçeneklerinin adları (sabit)
const DESK_ICONS = Object.entries(store.DESK_ICON_NAMES);

function createState(ctx) {
  return function pushState() {
    const { data } = ctx;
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
      cat: data.cat,
      weather: ctx.feeds.state.weather,
      sys: ctx.feeds.state.sys,
      claude: ctx.claude.limits(),
      claudeProblem: ctx.claude.problem(),
      claudeLinked: !!data.settings.claudeLinked,
      live: ctx.sampler.live,
      settings: data.settings,
      looks: LOOKS_LIST,
      lookCode: store.encodeLook(data.settings),
      layout: store.cleanLayout(data.settings.layout), // kartların yeri (Düzen modu); kayıt yoksa varsayılan
      poem: ctx.poem.today(),
      postcard: data.postcard || null,
      desk: ctx.desk.status(), // masaüstünü toplama klasörü: var mı, içinde kaç öğe, geri alınabilir mi
      deskIcons: DESK_ICONS,
    };
    // Sayfalar store.js'i kullanamaz: odanın bugünkü özel durumları ve kilit saatinin cümlesi burada hesaplanır.
    state.room = store.roomEvents(state);
    state.quiet = store.quietLine(new Date(), state.weather);
    ctx.hang.sync(); // odak turu sarkan saat görünümündeyse saat açılır, bitince kapanır
    ctx.full.sync(); // tam ekran görünümündeyse siyah ekran
    ctx.windows.setFocusAway(ctx.focus.locked()); // odak sürerken kartlar çekilir
    for (const name of ['wall', 'panels', 'control', 'clock', 'hang', 'full', 'chooser']) ctx.send(name, 'state', state);
  };
}

module.exports = { createState };
