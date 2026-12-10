// Ayar penceresinden gelen değişiklikler: doğrulama + ilgili modülü uyarma.
const { app } = require('electron');
const store = require('../store');

const POEM_THEMES = ['parsomen', 'masa', 'gece', 'ebru', 'ferman', 'papirus', 'washi', 'defter', 'hazine', 'ayaz', 'sakura', 'orman', 'kadife', 'tebesir'];
const CARD_IDS = ['dates', 'usage', 'focus', 'weather', 'sys', 'fx', 'links', 'limits', 'classes', 'note', 'pano', 'tasks', 'finder', 'poem', 'music', 'matches', 'deals', 'etkinlik', 'yemek', 'abone', 'ses', 'namaz', 'dini'];
const FLAGS = ['pixel', 'wxWall', 'lockClock', 'postcards', 'notify', 'iconGuard', 'recaps', 'decor', 'ccNotify', 'intro', 'namazNotify', 'cumaNotify', 'mascotTalk', 'diniNotify', 'autoUpdate', 'notch', 'dock'];
const FOCUS_VIEWS = ['ask', 'hang', 'full'];
const HOLE_STYLES = ['cekmece', 'dither', 'ucak']; // ui/holes.js ile aynı sıra

// Sayı ayarları: [en az, en çok].
const RANGES = { cardAlpha: store.CARD_ALPHA, pixelH: store.PIXEL_H, tempLimit: [50, 105], lockClockMin: [1, 120], focusMin: [1, 180], breakMin: [1, 180], breakEvery: [0, 240] };

function createSettings(ctx) {
  function applyStartup() {
    if (app.isPackaged && !ctx.dev) app.setLoginItemSettings({ openAtLogin: !!ctx.data.settings.startup });
  }

  // Masa arka planı kapalıyken (ör. kullanıcı kendi duvar kağıdını koyunca otomatik kapanmıştı) Masa'nın bir duvar
  // kağıdı ya da fotoğrafı seçilirse arka plan yeniden açılır: seçim yapıp hiçbir şeyin değişmemesi kafa karıştırıyordu.
  function enableScene() {
    const s = ctx.data.settings;
    if (s.mode === 'scene') return false;
    s.mode = 'scene';
    ctx.log('duvar kağıdı seçildi, Masa arka planı yeniden açıldı');
    ctx.windows.redrawWall();
    return true;
  }

  function set(key, value) {
    const s = ctx.data.settings;
    if (key in RANGES) {
      const n = Math.round(Number(value));
      const [lo, hi] = RANGES[key];
      if (!(n >= lo && n <= hi)) return { ok: false, error: `${lo} ile ${hi} arasında bir değer gir.` };
      s[key] = n;
    } else if (FLAGS.includes(key)) {
      s[key] = !!value;
      if (key === 'iconGuard') ctx.windows.refreshCards();
      if (key === 'pixel') ctx.windows.rebuild(); // geniş pixel kart kartlar penceresini genişletir
      if (key === 'notch') ctx.notch?.sync();
      if (key === 'dock') ctx.dock?.sync();
    } else if (key === 'notchMode' || key === 'dockMode') {
      // Çentik/dock davranışı Nectar ayarlarında (veri.json → nectar); iki sayfaya settings-changed gider.
      if (!['fixed', 'smart', 'peek'].includes(value)) return { ok: false, error: 'Bilinmeyen seçim.' };
      ctx.notch?.invoke('save_setting', { key: key === 'notchMode' ? 'nectar-notch-mode' : 'nectar-dock-mode', value });
    } else if (key === 'scene') {
      s.mode = value ? 'scene' : 'text';
      if (value) ctx.windows.redrawWall();
      else ctx.sampler.applyWallpaper(ctx.data.originalWallpaper || '');
    } else if (key === 'layout') {
      // Düzen modu: kartların yeri ve boyutu; hidden verilirse gizlenen kartlar da (yalnız bilinen kartlar).
      s.layout = store.cleanLayout(value);
      if (Array.isArray(value?.hidden)) s.hidden = [...new Set(value.hidden.map(String).filter((id) => CARD_IDS.includes(id)))];
    } else if (key === 'arenaFighter') {
      if (!(value in store.ARENA_FIGHTERS)) return { ok: false, error: 'Bilinmeyen dövüşçü.' };
      s.arenaFighter = value;
    } else if (key === 'arenaStage') {
      if (!(value in store.ARENA_STAGES)) return { ok: false, error: 'Bilinmeyen arena.' };
      s.arenaStage = value;
    } else if (key === 'lite') {
      if (!store.LITE_MODES.includes(value)) return { ok: false, error: 'Bilinmeyen seçim.' };
      s.lite = value;
    } else if (key === 'focusView') {
      if (!FOCUS_VIEWS.includes(value)) return { ok: false, error: 'Bilinmeyen görünüm.' };
      s.focusView = value;
    } else if (key === 'holeStyle') {
      if (!HOLE_STYLES.includes(value)) return { ok: false, error: 'Bilinmeyen tarz.' };
      s.holeStyle = value;
    } else if (key === 'poemTheme') {
      if (!POEM_THEMES.includes(value)) return { ok: false, error: 'Bilinmeyen tema.' };
      s.poemTheme = value;
    } else if (key === 'pixelWidth') {
      if (!(value in store.PIXEL_WIDTHS)) return { ok: false, error: 'Bilinmeyen genişlik.' };
      s.pixelWidth = value;
      ctx.windows.rebuild(); // ekranın yarısı / tam genişlik için kartlar penceresi genişler
    } else if (key === 'pixelFrame') {
      if (!(value in store.PIXEL_FRAMES)) return { ok: false, error: 'Bilinmeyen çerçeve.' };
      s.pixelFrame = value;
    } else if (key === 'mascotPos') {
      // Maskot sürüklenip bırakıldığı yer (kartlar penceresine göre 0–1 oranı); null = kartların altındaki yerine.
      if (value == null) s.mascotPos = null;
      else {
        const x = Number(value.x), y = Number(value.y);
        if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return { ok: false, error: 'Geçersiz konum.' };
        s.mascotPos = { x: Math.round(x * 1e4) / 1e4, y: Math.round(y * 1e4) / 1e4 };
      }
    } else if (key === 'mascot') {
      if (!(value in store.MASCOTS)) return { ok: false, error: 'Bilinmeyen maskot seçimi.' };
      s.mascot = value;
    } else if (key === 'pixelMotion') {
      if (!(value in store.PIXEL_MOTIONS)) return { ok: false, error: 'Bilinmeyen seçim.' };
      s.pixelMotion = value;
    } else if (key === 'logo') {
      if (!(value in store.LOGO_NAMES)) return { ok: false, error: 'Bilinmeyen seçim.' };
      s.logo = value;
      ctx.windows.applyLogo();
    } else if (key === 'lang') {
      if (!['tr', 'en'].includes(value)) return { ok: false, error: 'Bilinmeyen seçim.' };
      s.lang = value;
      ctx.persist();
      ctx.windows.refreshTray();
    } else if (key === 'screen2') {
      if (!['yok', 'oda'].includes(value)) return { ok: false, error: 'Bilinmeyen seçim.' };
      s.screen2 = value;
      ctx.persist();
      ctx.screen2.sync();
    } else if (key === 'pixelWalker') {
      if (!(value in store.PIXEL_WALKERS)) return { ok: false, error: 'Bilinmeyen gezgin.' };
      s.pixelWalker = value;
    } else if (key === 'card') {
      // Masaüstü kartını gizle / göster: gizlenenler listesi tutulur, yerleşimi panel kendisi yeniden kurar.
      const id = String(value?.id || '');
      if (!CARD_IDS.includes(id)) return { ok: false, error: 'Bilinmeyen kart.' };
      const off = new Set(Array.isArray(s.hidden) ? s.hidden : []);
      if (value.on) off.delete(id); else off.add(id);
      s.hidden = [...off];
      if (id === 'etkinlik') ctx.events.update();
      if (id === 'yemek') ctx.kyk.update();
      if (id === 'namaz') ctx.namaz.update();
    } else if (key === 'kyk') {
      // KYK yemekhanesi şehri: boş = kart kapalı. Şehir seçilince kart gizliyse de açılır.
      const city = String(value || '');
      if (city && !store.KYK_CITIES.includes(city)) return { ok: false, error: "Bu şehrin listesi kykyemek.com'da yok." };
      s.kyk = city;
      if (city) s.hidden = (s.hidden || []).filter((id) => id !== 'yemek');
      ctx.kyk.update();
    } else if (key === 'deals') {
      s.deals = !!value;
      ctx.deals.update();
    } else if (key === 'matches') {
      s.matches = !!value;
      if (value) ctx.matches.find(); else ctx.matches.send();
    } else if (key === 'teams') {
      try { s.teams = store.cleanTeams(value); } catch (e) { return { ok: false, error: e.message }; }
      s.matches = s.teams.length > 0;
      ctx.matches.find();
    } else if (key === 'lyrics') {
      s.lyrics = !!value;
      ctx.lyrics.enable(!!value);
    } else if (key === 'music') {
      s.music = !!value;
      ctx.media.enable(!!value);
    } else if (key === 'lockImage') {
      s.lockImage = !!value;
      if (value) ctx.lockClock.syncImage(true); else ctx.lockClock.undoImage();
    } else if (key === 'photo') {
      // Fotoğraf seçenekleri (fotoğrafın kendisi photo.js'te seçilir; kimliği buradan değişmez).
      if (!value || typeof value !== 'object') return { ok: false, error: 'Geçersiz seçenek.' };
      const { id: _id, ...opts } = value;
      s.photo = store.cleanPhoto(opts, s.photo);
    } else if (key === 'lookCode') {
      // Görünüm kodu: bütün görünüm ayarları birden.
      try { Object.assign(s, store.decodeLook(store.lookFromArg(String(value || '').trim()) || value)); } catch (e) { return { ok: false, error: e.message }; }
    } else if (key in store.LOOKS) {
      // Görünüm: duvar kağıdı tarzı ve renk teması, pixel odanın manzarası, renkleri ve kedisi.
      if (!(value in store.LOOKS[key][1])) return { ok: false, error: 'Bilinmeyen seçenek.' };
      s[key] = value;
      if (key === 'wallStyle') enableScene();
    } else if (key === 'startup') {
      s.startup = !!value;
      applyStartup();
    } else {
      return { ok: false, error: 'Bilinmeyen ayar.' };
    }
    ctx.pano?.syncKey(); // pano kartı gizlendiyse Ctrl+Alt+V de kapanır
    ctx.persist();
    ctx.pushState();
    return { ok: true };
  }

  // Görünüm bağlantısı açıldı (masa://gorunum/…): ayarlar Görünüm bölümünde açılır, kod kutuya yazılır ve
  // önizlenir; uygulamak için kullanıcı "Uygula"ya basar (bağlantı tek başına ayar değiştirmez).
  function offerLook(code) {
    let look;
    try { look = store.decodeLook(code); } catch (e) { ctx.notify('Görünüm bağlantısı açılamadı', e.message); return; }
    ctx.windows.openControl('looks', (win) => win.webContents.send('look:incoming', { code, look }));
  }

  return { set, applyStartup, offerLook, enableScene };
}

module.exports = { createSettings, CARD_IDS };
