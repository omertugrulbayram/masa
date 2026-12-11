// Dock (main/dock.js) ve çentik rafı: pencere gruplama, sabitler, sayfadan gelen yol/tutamaç denetimi.
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const opened = [];
const load = Module._load;
Module._load = function (req, ...rest) {
  if (req === 'electron') {
    return { app: {}, BrowserWindow: class {}, desktopCapturer: {}, dialog: {}, nativeImage: {}, screen: {}, powerMonitor: { isOnBatteryPower: () => false },
      shell: { openPath: (p) => opened.push(p), openExternal() {}, readShortcutLink: () => ({}) } };
  }
  return load.call(this, req, ...rest);
};
const { createDock, groupWindows } = require('../main/dock');
const { createNotch } = require('../main/notch');
Module._load = load;

function setup() {
  const calls = [];
  const ctx = {
    data: { settings: { dock: true }, dockPins: [{ name: 'Not Defteri', path: 'C:\\Windows\\notepad.exe', icon: null, is_running: false }] },
    flags: {}, persist() {}, log() {}, logOnce() {},
    sampler: { command: (...a) => { calls.push(a); return true; }, ask: async () => null },
    settings: { set: (k, v) => calls.push(['set', k, v]) },
    windows: { openControl() {} }, win: {}, file: (...p) => p.join('/'), userFile: (n) => path.join(os.tmpdir(), n),
  };
  ctx.notch = createNotch(ctx);
  ctx.dock = createDock(ctx);
  return { ctx, calls, d: ctx.dock, n: ctx.notch };
}

test('pencereler uygulama başına gruplanır; tarayıcı pencereleri adına göre ayrılır', () => {
  const g = groupWindows([
    { h: 1, title: 'a.txt', app: 'notepad', name: 'Not Defteri', path: 'C:\\Windows\\notepad.exe' },
    { h: 2, title: 'b.txt', app: 'notepad', name: 'Not Defteri', path: 'C:\\Windows\\NOTEPAD.EXE' },
    { h: 3, title: 'YouTube', app: 'chrome', name: 'YouTube', path: 'C:\\x\\chrome.exe' },
    { h: 4, title: 'Gmail', app: 'chrome', name: 'Gmail', path: 'C:\\x\\chrome.exe' },
  ]);
  assert.equal(g.length, 3);
  assert.deepEqual(g[0].all_hwnds, [[1, 'a.txt'], [2, 'b.txt']]);
  assert.equal(g[0].is_running, true);
});

test('dock: sabitler veri.json\'dan; kaydedilen liste temizlenir', () => {
  const { ctx, d } = setup();
  assert.equal(d.invoke('load_pinned_apps')[0].name, 'Not Defteri');
  d.invoke('save_pinned_apps', { apps: [{ name: 'X', path: 'C:\\x.exe', evil: 1 }, { name: 'boş' }] });
  assert.deepEqual(ctx.data.dockPins.map((a) => [a.name, a.path, a.evil]), [['X', 'C:\\x.exe', undefined]]);
});

test('dock: bilinmeyen pencere tutamacına komut gitmez; kabuk tuşları ve mod', () => {
  const { ctx, d, calls } = setup();
  d.invoke('focus_window', { hwnd: 999 });
  d.invoke('close_window', { hwnd: 999 });
  d.invoke('open_app', { appName: 'C:\\kotu.exe' }); // dock'ta olmayan program açılmaz
  assert.deepEqual(calls, []);
  d.invoke('open_app', { appName: 'start' });
  assert.deepEqual(calls, [['keys', 'start']]);
  d.invoke('change_dock_mode', { mode: 'peek' });
  assert.equal(ctx.data.nectar['nectar-dock-mode'], 'peek');
  d.invoke('change_dock_mode', { mode: 'garip' });
  assert.equal(d.invoke('get_dock_mode_for_window'), 'peek');
});

test('çentikteki Dock düğmesi Masa ayarını değiştirir', () => {
  const { n, calls } = setup();
  // 3.91.3: dock kullanıma kapalı → çentik de kapalı gösterir.
  assert.equal(n.invoke('load_settings')['nectar-dock-enabled'], 'false');
  n.invoke('save_setting', { key: 'nectar-dock-enabled', value: false });
  n.invoke('toggle_dock', { enable: false });
  assert.deepEqual(calls.filter((c) => c[0] === 'set'), [['set', 'dock', false], ['set', 'dock', false]]);
});

test('raf: yalnız bırakılan dosyalar açılır/önizlenir', () => {
  const { n } = setup();
  const f = path.join(os.tmpdir(), `masa-raf-${process.pid}.txt`);
  fs.writeFileSync(f, 'merhaba raf');
  opened.length = 0;
  n.invoke('shelf_open', { path: f });
  assert.equal(n.invoke('shelf_text_preview', { path: f }), null);
  assert.deepEqual(opened, []);
  n.invoke('shelf_register', { paths: [f, 'goreli/yol.txt'] });
  assert.equal(n.invoke('shelf_text_preview', { path: f }), 'merhaba raf');
  n.invoke('shelf_open', { path: f });
  assert.deepEqual(opened, [f]);
  assert.deepEqual(n.invoke('shelf_prune', { paths: [f, 'C:\\yok.txt'] }), [f]);
  fs.unlinkSync(f);
  assert.deepEqual(n.invoke('shelf_prune', { paths: [f] }), []);
});

test('paketli (Mağaza) uygulama: WindowsApps yolundan shell:AppsFolder kimliği', () => {
  const { packagedAumid } = require('../main/dock');
  assert.equal(packagedAumid('C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe'), null);
  assert.equal(packagedAumid('C:\\Program Files\\WindowsApps\\Yok.Paket_1.0.0.0_x64__abc123xyz\\Yok.exe'), 'Yok.Paket_abc123xyz!App');
  assert.equal(packagedAumid('C:\\Program Files\\WindowsApps\\a"b_1_x64__p\\x.exe'), null);
});
