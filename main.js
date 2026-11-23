// Masa: giriş noktası. Uygulama yaşam döngüsü, modüllerin kurulumu ve zamanlayıcılar.
// Her özellik main/ altında kendi dosyasında; saf veri mantığı store.js'de (test/ altında testleri var).
const { app, globalShortcut, powerMonitor, screen } = require('electron');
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
const { createFeeds } = require('./main/feeds');
const { createShortcuts } = require('./main/shortcuts');
const { createFinder } = require('./main/finder');
const { createPoem } = require('./main/poem');
const { createPostcard } = require('./main/postcard');
const { createRecap } = require('./main/recap');
const { createPhoto } = require('./main/photo');
const { createReport } = require('./main/report');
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

// Duvar kağıdı görünmeyen pencerede çizilir, ekran kartı gerekmez.
app.disableHardwareAcceleration();
// Sayfalarda V8 bellek öncelikli çalışır: ölçümde kartlar sayfası ~25 MB az tuttu, işlemci kullanımı değişmedi.
app.commandLine.appendSwitch('js-flags', '--optimize-for-size');
app.setAppUserModelId('com.omerbayram.masa');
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
ctx.sampler = createSampler(ctx);
ctx.media = createMedia(ctx);
ctx.lyrics = createLyrics(ctx);
ctx.matches = createMatches(ctx);
ctx.deals = createDeals(ctx);
ctx.events = createEvents(ctx);
ctx.kyk = createKyk(ctx);
ctx.feeds = createFeeds(ctx);
ctx.shortcuts = createShortcuts(ctx);
ctx.finder = createFinder(ctx);
ctx.poem = createPoem(ctx);
ctx.postcard = createPostcard(ctx);
ctx.recap = createRecap(ctx);
ctx.photo = createPhoto(ctx);
ctx.report = createReport(ctx);
ctx.claude = createClaude(ctx);
ctx.focus = createFocus(ctx);
ctx.hang = createHang(ctx);
ctx.full = createFull(ctx);
ctx.chooser = createChooser(ctx);
ctx.reminders = createReminders(ctx);
ctx.school = createSchool(ctx);
ctx.lockClock = createLockClock(ctx);
ctx.desk = createDesktop(ctx);
ctx.settings = createSettings(ctx);
ctx.updater = createUpdater(ctx);
ctx.pushState = createState(ctx);
registerIpc(ctx);

app.on('second-instance', (_e, argv) => {
  if (argv.includes('--saat-onizle')) return ctx.data && ctx.lockClock.open(true);
  if (!ctx.data) return;
  if (argv.includes('--klasor-ac')) return ctx.windows.toggleFinder();
  ctx.windows.toggleControl();
});
// Yardımcı burada öldürülmez: Masa kapanınca eski duvar kağıdını kendisi geri koyup çıkar.
app.on('before-quit', () => { ctx.flags.quitting = true; ctx.persist(); });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', (e) => e?.preventDefault?.());

function loadData() {
  ctx.dataFile = path.join(app.getPath('userData'), 'veri.json');
  // Geliştirme kopyası ilk açılışta kurulu Masa'nın verisiyle başlar (sonra ayrı yaşar).
  if (DEV && !DATA_DIR && !fs.existsSync(ctx.dataFile)) {
    try { fs.mkdirSync(path.dirname(ctx.dataFile), { recursive: true }); fs.copyFileSync(path.join(PROD_DATA, 'veri.json'), ctx.dataFile); } catch {}
  }
  ctx.data = store.load(ctx.dataFile);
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
  ctx.guard.rotateLog();
  loadData();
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
  windows.createPanels();
  sampler.pollGpu();

  feeds.updateWeather();
  feeds.updateSys();
  feeds.pollNet();
  feeds.updateRates();
  claude.readLimits();
  claude.fetchUsage();
  matches.find();
  deals.update();
  ctx.events.update();
  ctx.kyk.update();
  ctx.shortcuts.loadAll().then(ctx.pushState).catch((e) => ctx.log(`kısayol simgeleri: ${e.message}`));
  ctx.updater.start();

  // Klasör listesi açılıştan biraz sonra çıkarılır (ilk saniyelerde diski meşgul etmesin), sonra 10 dk'da bir.
  setTimeout(ctx.finder.refresh, 8000);
  ctx.postcard.start();
  setInterval(ctx.finder.refresh, 10 * 60000);
  setInterval(claude.readLimits, 5000);
  setInterval(claude.fetchUsage, 5 * 60000);
  setInterval(feeds.updateWeather, 1800000);
  setInterval(feeds.updateSys, 5000);
  // Fare kartların üstüne gelince pencere tıklama alır; hafif modda daha seyrek bakılır.
  const track = () => { windows.trackCursor(); setTimeout(track, ctx.lite() ? 160 : 80); };
  track();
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
  setInterval(focus.checkRest, 15000);
  setInterval(reminders.checkBedtime, 60000);
  setInterval(lockClock.check, 1000);
  setTimeout(reminders.run, 3000);
  setInterval(reminders.run, 3600000);
  setInterval(ctx.persist, 30000);
  setInterval(ctx.guard.rotateLog, 6 * 3600000);
  setInterval(prune, 6 * 3600000);
  setTimeout(ctx.recap.check, 20000);
  setInterval(ctx.recap.check, 30 * 60000);

  globalShortcut.register(DEV ? 'Control+Alt+Shift+M' : 'Control+Alt+M', windows.toggleControl);
  const finderKey = DEV ? 'Control+Alt+Shift+Space' : 'Control+Alt+Space';
  if (!globalShortcut.register(finderKey, windows.toggleFinder)) ctx.log(`${finderKey} başka bir uygulamada kayıtlı; klasör bulucu yalnız masaüstü kartından açılır`);
  for (const ev of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on(ev, windows.onDisplayChange);
  powerMonitor.on('lock-screen', () => { ctx.flags.locked = true; lockClock.onLock(); });
  powerMonitor.on('unlock-screen', () => {
    ctx.flags.locked = false;
    sampler.resetCount();
    focus.resetRest();
    lockClock.close('kilit açıldı');
  });
  powerMonitor.on('suspend', () => lockClock.close('uyku'));
  powerMonitor.on('resume', () => {
    sampler.resetCount();
    feeds.onResume();
    setTimeout(matches.find, 15000);
  });
});
