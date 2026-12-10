// Masa: giriş noktası. Uygulama yaşam döngüsü, modüllerin kurulumu ve zamanlayıcılar.
// Her özellik main/ altında kendi dosyasında; saf veri mantığı store.js'de (test/ altında testleri var).
const { app, globalShortcut, powerMonitor, screen, session } = require('electron');
const fs = require('fs');
const path = require('path');
const store = require('./store');
const { createContext } = require('./main/context');
const { createState } = require('./main/state');
const { createSampler } = require('./main/sampler');
const { createMedia } = require('./main/media');
const { createLyrics } = require('./main/lyrics');
const { createMatches } = require('./main/matches');
const { createDeals } = require('./main/deals');
const { createEvents } = require('./main/events');
const { createKyk } = require('./main/kyk');
const { createNamaz } = require('./main/namaz');
const { createFeeds } = require('./main/feeds');
const { createShortcuts } = require('./main/shortcuts');
const { createPano } = require('./main/pano');
const { createFinder } = require('./main/finder');
const { createPoem } = require('./main/poem');
const { createPostcard } = require('./main/postcard');
const { createRecap } = require('./main/recap');
const { createPhoto } = require('./main/photo');
const { createReport } = require('./main/report');
const { createUninstall } = require('./main/uninstall');
const { createClaude } = require('./main/claude');
const { createFocus } = require('./main/focus');
const { createHang } = require('./main/hang');
const { createFull } = require('./main/full');
const { createChooser } = require('./main/chooser');
const { createReminders } = require('./main/reminders');
const { createSchool } = require('./main/school');
const { createLockClock } = require('./main/lockclock');
const { createDesktop } = require('./main/desktop');
const { createWindows } = require('./main/windows');
const { createSettings } = require('./main/settings');
const { registerIpc } = require('./main/ipc');
const { createGuard } = require('./main/guard');
const { createUpdater } = require('./main/updater');
const { createVisibility } = require('./main/visibility');
const { createClaudeCode } = require('./main/claudecode');
const { createMixer } = require('./main/mixer');
const { createArrange } = require('./main/arrange');
const { createNews } = require('./main/news');
const { createScreen2 } = require('./main/screen2');
const { createNotch } = require('./main/notch');
const { createIntro } = require('./main/intro');
const { createLogoIcon } = require('./main/logoicon');

// Duvar kağıdı görünmeyen pencerede çizilir, ekran kartı gerekmez.
app.disableHardwareAcceleration();
// Sayfalarda V8 bellek öncelikli çalışır: ölçümde kartlar sayfası ~25 MB az tuttu, işlemci kullanımı değişmedi.
app.commandLine.appendSwitch('js-flags', '--optimize-for-size');
// Geliştirme/test kopyası (electron.exe) ayrı kimlikle: aynı kimlik kullanınca Windows görev çubuğu kurulu Masa'nın
// düğmesine electron.exe'nin atom simgesini bağlıyordu.
app.setAppUserModelId(app.isPackaged ? 'com.omerbayram.masa' : 'com.omerbayram.masa.dev');
// Bütün istekler açık bir kimlikle gider. Electron'un varsayılanı ("… Chrome/x Electron/y") bazı servislerde
// (ESPN) bot sayılıp 403 alıyor.
app.userAgentFallback = `Masa/${app.getVersion()} (+https://github.com/omertugrulbayram/masa)`;
// Kaynaktan çalışınca (npm start) ayrı veri klasörü kullanılır; duvar kağıdına, kilit ekranına ve
// Windows başlangıcına dokunulmaz. Böylece kurulu Masa açıkken yanında denenebilir.
const DEV = !app.isPackaged;
const PROD_DATA = app.getPath('userData');
// MASA_DATA_DIR: testler boş, geçici bir veri klasörüyle açar.
const DATA_DIR = process.env.MASA_DATA_DIR || '';
if (DATA_DIR) app.setPath('userData', DATA_DIR);
else if (DEV) app.setPath('userData', `${PROD_DATA}-dev`);
const primary = app.requestSingleInstanceLock();
if (!primary) app.quit();

// Geliştirme kopyası ya da test (geçici veri klasörü): yan etkisi olan işler kapalı.
const ctx = createContext({ dev: DEV || !!DATA_DIR });
ctx.guard = createGuard(ctx);
ctx.guard.install();
ctx.windows = createWindows(ctx);
ctx.intro = createIntro(ctx);
ctx.logoIcon = createLogoIcon(ctx);
ctx.visibility = createVisibility(ctx);
ctx.sampler = createSampler(ctx);
ctx.media = createMedia(ctx);
ctx.lyrics = createLyrics(ctx);
ctx.matches = createMatches(ctx);
ctx.deals = createDeals(ctx);
ctx.events = createEvents(ctx);
ctx.kyk = createKyk(ctx);
ctx.namaz = createNamaz(ctx);
ctx.feeds = createFeeds(ctx);
ctx.shortcuts = createShortcuts(ctx);
ctx.pano = createPano(ctx);
ctx.finder = createFinder(ctx);
ctx.poem = createPoem(ctx);
ctx.postcard = createPostcard(ctx);
ctx.recap = createRecap(ctx);
ctx.photo = createPhoto(ctx);
ctx.report = createReport(ctx);
ctx.claude = createClaude(ctx);
ctx.claudeCode = createClaudeCode(ctx);
ctx.mixer = createMixer(ctx);
ctx.arrange = createArrange(ctx);
ctx.news = createNews(ctx);
ctx.screen2 = createScreen2(ctx);
ctx.notch = createNotch(ctx);
ctx.dock = require('./main/dock').createDock(ctx);
ctx.focus = createFocus(ctx);
ctx.hang = createHang(ctx);
ctx.full = createFull(ctx);
ctx.chooser = createChooser(ctx);
ctx.reminders = createReminders(ctx);
ctx.school = createSchool(ctx);
ctx.lockClock = createLockClock(ctx);
ctx.desk = createDesktop(ctx);
ctx.uninstall = createUninstall(ctx);
ctx.settings = createSettings(ctx);
ctx.updater = createUpdater(ctx);
ctx.pushState = createState(ctx);
registerIpc(ctx);
// Testler (geçici veri klasörü) uyku/kilit durumunu elle değiştirebilir: test/e2e/sleep.test.js.
// tools/debug.js bütün pencereleri açmak için ctx'e de erişir (yalnız geçici veri klasörüyle).
if (DATA_DIR) { global.masaVisibility = ctx.visibility; global.masaArrange = ctx.arrange; global.masaCtx = ctx; }

// Görünüm paylaşma bağlantısı (masa://gorunum/MASA-…): yalnız kurulu Masa kendini bu adres için kaydeder.
// "--": bağlantıdaki metin komut satırı bayrağı (--inspect gibi) olarak okunamaz, yalnız sıradan argüman olur.
if (!DEV && !DATA_DIR) { try { app.setAsDefaultProtocolClient('masa', process.execPath, ['--']); } catch {} }

// Güvenlik (3.67): her web içeriği (bugün ve ileride açılacak her pencere) yeni pencere açamaz, başka adrese gidemez,
// webview ekleyemez. Kamera, mikrofon, konum, bildirim gibi izin istekleri reddedilir; yalnız panoya yazma serbest
// (Görünüm kodu "Kopyala").
const ALLOWED_PERMISSIONS = new Set(['clipboard-sanitized-write']);
app.on('web-contents-created', (_e, wc) => {
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) e.preventDefault(); });
  wc.on('will-attach-webview', (e) => e.preventDefault());
});
const lookArg = (argv) => argv.map(store.lookFromArg).find(Boolean) || null;

app.on('second-instance', (_e, argv) => {
  if (argv.includes('--saat-onizle')) return ctx.data && ctx.lockClock.open(true);
  if (!ctx.data) return;
  const look = lookArg(argv);
  if (look) return ctx.settings.offerLook(look);
  if (argv.includes('--klasor-ac')) return ctx.windows.toggleFinder();
  ctx.windows.toggleControl();
});
// Yardımcı burada öldürülmez: Masa kapanınca eski duvar kağıdını kendisi geri koyup çıkar.
app.on('before-quit', () => { ctx.flags.quitting = true; ctx.persist(); ctx.guard.bootDone(); });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', (e) => e?.preventDefault?.());

function loadData() {
  ctx.dataFile = path.join(app.getPath('userData'), 'veri.json');
  // Geliştirme kopyası ilk açılışta kurulu Masa'nın verisiyle başlar (sonra ayrı yaşar).
  if (DEV && !DATA_DIR && !fs.existsSync(ctx.dataFile)) {
    try { fs.mkdirSync(path.dirname(ctx.dataFile), { recursive: true }); fs.copyFileSync(path.join(PROD_DATA, 'veri.json'), ctx.dataFile); } catch {}
  }
  ctx.data = store.load(ctx.dataFile);
  // Dil: eski kurulumlar Türkçe kalır; yeni kurulumda Windows dili Türkçe değilse English başlar (Ayarlar → Genel → Dil).
  if (!ctx.data.settings.lang) ctx.data.settings.lang = ctx.data.onboarded || /^tr/i.test(app.getLocale() || 'tr') || DATA_DIR ? 'tr' : 'en';
  prune();
}
// Eski günler: ekran süresi, odak ve şarkı geçmişi (Masa özeti) bir yıldan biraz fazla tutulur.
function prune() {
  store.pruneUsage(ctx.data);
  store.pruneFocus(ctx.data);
  store.pruneSongs(ctx.data);
}

app.whenReady().then(() => {
  // Masa zaten açıksa bu kopya kapanıyor: başlangıç kaydına kendi yolunu yazmasın, veriye ve pencerelere dokunmasın.
  if (!primary) return;
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(ALLOWED_PERMISSIONS.has(permission)));
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => ALLOWED_PERMISSIONS.has(permission));
  ctx.guard.rotateLog();
  loadData();
  // Güvenli açılış: önceki iki açılış ilk 45 sn içinde düzgün kapanmadan bittiyse görünüm ve yerleşim varsayılana döner.
  if (ctx.guard.bootStart() >= 2) {
    try { fs.copyFileSync(ctx.dataFile, ctx.userFile('veri-guvenli.json')); } catch {}
    const changed = store.safeReset(ctx.data);
    ctx.log(`güvenli açılış: üst üste iki kez açılışta kapandı, varsayılana dönenler: ${changed.join(', ') || 'yok'}`);
    ctx.persist();
    setTimeout(() => ctx.notify('Masa güvenli modda açıldı', 'Üst üste iki kez açılırken kapandığı için kartların yerleşimi ve görünüm varsayılana döndü. Eski ayarların veri-guvenli.json dosyasında.'), 6000);
  }
  ctx.settings.applyStartup();
  ctx.sampler.writeRestore();
  for (const f of fs.readdirSync(app.getPath('userData'))) {
    if (/^masa-duvar-\d\.jpg$/.test(f)) fs.rmSync(ctx.userFile(f), { force: true });
  }
  const { windows, sampler, feeds, matches, deals, focus, reminders, lockClock, claude } = ctx;
  windows.createWall();
  // İlk açılış: ayar penceresi kurulum sihirbazıyla kendiliğinden açılır.
  // Geliştirme/test kopyasında odak alınmaz: o sırada başka yerde yazılan tuşları yakalamasın.
  if (!ctx.data.onboarded) windows.toggleControl(ctx.dev);
  windows.createTray();
  ctx.intro.prepare(); // açılış animasyonu varsa kartlar gizli başlar, logo uçup gelince çıkar
  windows.createPanels();
  sampler.pollGpu();

  feeds.updateWeather();
  feeds.updateSys();
  feeds.pollNet();
  feeds.updateRates();
  claude.readLimits();
  claude.fetchUsage();
  ctx.claudeCode.start();
  matches.find();
  deals.update();
  ctx.events.update();
  ctx.kyk.update();
  ctx.namaz.update();
  ctx.shortcuts.loadAll().then(ctx.pushState).catch((e) => ctx.log(`kısayol simgeleri: ${e.message}`));
  ctx.updater.start();
  ctx.news.start();
  ctx.screen2.sync();
  ctx.notch.sync(); // Nectar çentiği (Ayarlar → Genel → Çentik)
  ctx.dock.sync(); // Nectar dock'u (Ayarlar → Genel → Çentik), varsayılan açık
  setTimeout(() => ctx.logoIcon.apply(), 8000); // kurulum/güncelleme kısayolları exe simgesiyle yazar: seçili logo yeniden işlenir
  { const look = lookArg(process.argv); if (look) setTimeout(() => ctx.settings.offerLook(look), 1500); }

  // Klasör listesi açılıştan bir dakika sonra bir kez çıkarılır (ilk dakikada diski meşgul etmesin). Sonra arka
  // planda taranmaz: arama yapılınca liste 10 dakikadan eskiyse o an tazelenir (finder.query).
  setTimeout(ctx.finder.refresh, 60000);
  ctx.postcard.start();
  setInterval(claude.readLimits, 5000);
  setInterval(claude.fetchUsage, 5 * 60000);
  setInterval(feeds.updateWeather, 1800000);
  setInterval(feeds.updateSys, 5000);
  // Fare kartların üstüne gelince pencere tıklama alır. İmleç kartlara yakınken sık (hafif modda daha seyrek),
  // uzaktayken 4 kez daha seyrek bakılır; kartlar görünmezken hiç bakılmaz (görünür olunca yeniden başlar).
  let trackTimer = null;
  const track = () => {
    trackTimer = null;
    if (!ctx.visibility.visible()) return;
    const near = windows.trackCursor();
    const base = ctx.lite() ? 160 : 80;
    trackTimer = setTimeout(track, near ? base : base * 4);
  };
  track();
  ctx.visibility.onChange((v) => {
    ctx.send('panels', 'scene:visible', v);
    windows.refreshCards(); // yardımcıya: ses seviyesi ve süreç listesi gerekiyor mu
    ctx.mixer.wake();
    if (v) {
      ctx.pushState.flushPanels();
      if (!trackTimer) track();
    } else {
      clearTimeout(trackTimer); trackTimer = null;
      windows.releaseCursor();
    }
  });
  setInterval(focus.tick, 1000);
  setInterval(feeds.pollNet, 10000);
  setInterval(feeds.updateRates, 900000);
  setInterval(matches.find, 1800000);
  setInterval(matches.tick, 60000);
  setInterval(deals.update, 3 * 3600000);
  setInterval(ctx.events.update, 30 * 60000);
  setInterval(ctx.events.tick, 60000);
  setInterval(ctx.kyk.update, 3 * 3600000);
  setInterval(ctx.kyk.tick, 60000);
  setInterval(ctx.namaz.tick, 30000);
  // Dini günler (3.86): kart açıksa kandil/bayram günü ve sünnet oruçtan önceki akşam bildirim (store.dueDini).
  setInterval(() => {
    const st = ctx.data.settings;
    if ((st.hidden || []).includes('dini') || st.diniNotify === false) return;
    const list = store.dueDini(ctx.data);
    if (!list.length) return;
    ctx.persist();
    for (const n of list) ctx.notify(n.title, n.body);
  }, 60000);
  setInterval(focus.checkRest, 15000);
  setInterval(reminders.checkBedtime, 60000);
  setInterval(lockClock.check, 1000);
  setTimeout(reminders.run, 3000);
  setInterval(reminders.run, 3600000);
  setInterval(ctx.persist, 60000); // değişmediyse yazılmaz (context.js)
  setInterval(ctx.guard.rotateLog, 6 * 3600000);
  setInterval(prune, 6 * 3600000);
  setTimeout(ctx.recap.check, 20000);
  setInterval(ctx.recap.check, 30 * 60000);

  globalShortcut.register(DEV ? 'Control+Alt+Shift+M' : 'Control+Alt+M', windows.toggleControl);
  const finderKey = DEV ? 'Control+Alt+Shift+Space' : 'Control+Alt+Space';
  if (!globalShortcut.register(finderKey, windows.toggleFinder)) ctx.log(`${finderKey} başka bir uygulamada kayıtlı; klasör bulucu yalnız masaüstü kartından açılır`);
  const arrangeKey = DEV ? 'Control+Alt+Shift+Y' : 'Control+Alt+Y';
  if (!globalShortcut.register(arrangeKey, ctx.arrange.toggle)) ctx.log(`${arrangeKey} başka bir uygulamada kayıtlı; pencere yerleştirici tepsiden açılır`);
  // Pano kartı: panodaki link/yazı/resim masaüstüne iğnelenir (main/pano.js).
  // Kart gizliyken (Ayarlar → Kartlar → Pano ya da Düzen modu) kısayol kayıtlı değildir: başka uygulamalarda boşa gitmez.
  ctx.pano.setKey(DEV ? 'Control+Alt+Shift+V' : 'Control+Alt+V');
  ctx.pano.prune();
  setInterval(ctx.pano.prune, 3600000);
  for (const ev of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on(ev, () => { windows.onDisplayChange(); ctx.screen2.onDisplayChange(); ctx.notch.onDisplayChange(); ctx.dock.onDisplayChange(); });
  powerMonitor.on('lock-screen', () => { ctx.flags.locked = true; ctx.visibility.refresh(); lockClock.onLock(); ctx.screen2.sleep(true); });
  powerMonitor.on('unlock-screen', () => {
    ctx.screen2.sleep(false);
    ctx.flags.locked = false;
    ctx.visibility.refresh();
    sampler.resetCount();
    focus.resetRest();
    lockClock.close('kilit açıldı');
  });
  powerMonitor.on('suspend', () => { ctx.visibility.setSuspended(true); lockClock.close('uyku'); ctx.screen2.sleep(true); });
  // Pil/prize geçiş hafif modu (Otomatik) değiştirebilir.
  for (const ev of ['on-battery', 'on-ac']) powerMonitor.on(ev, () => { windows.refreshCards(); ctx.pushState(); });
  powerMonitor.on('resume', () => {
    ctx.screen2.sleep(!!ctx.flags.locked);
    ctx.visibility.setSuspended(false);
    sampler.resetCount();
    feeds.onResume();
    setTimeout(matches.find, 15000);
  });
});
