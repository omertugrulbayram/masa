// Kullanıcı kendi duvar kağıdını koyunca Masa onu ezmez: yardımcı Masa'nın resminden başka bir resme geçişi bildirirse
// Masa arka planı kapanır, yeni resim "eski duvar kağıdı" olarak saklanır (kapanışta geri konur).
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');

const load = Module._load;
Module._load = function (req, ...rest) {
  if (req === 'electron') return { powerMonitor: { getSystemIdleTime: () => 0 } };
  return load.call(this, req, ...rest);
};
const { createSampler } = require('../main/sampler');
Module._load = load;

function setup(mode = 'scene') {
  const notes = [];
  const ctx = {
    data: { settings: { mode }, originalWallpaper: '' },
    dev: true, flags: {}, log() {}, persist() {}, pushState() {},
    notify: (t, b) => notes.push([t, b]),
    userFile: (n) => path.join(os.tmpdir(), `masa-wall-test-${process.pid}-${n}`),
    wantsScene: () => ctx.data.settings.mode === 'scene',
  };
  return { ctx, notes, s: createSampler(ctx) };
}
const MASA = 'C:\\Users\\x\\AppData\\Roaming\\Masa\\masa-duvar-1.png';

test('açılışta kullanıcının resmi saklanır, Masa arka planı açık kalır', () => {
  const { ctx, notes, s } = setup();
  s.onSample({ wallpaper: 'C:\\resim\\eski.jpg' });
  assert.equal(ctx.data.originalWallpaper, 'C:\\resim\\eski.jpg');
  assert.equal(ctx.data.settings.mode, 'scene');
  assert.equal(notes.length, 0);
});

test('Masa resmi dururken kullanıcı kendi resmini koyarsa Masa arka planı kapanır', () => {
  const { ctx, notes, s } = setup();
  s.onSample({ wallpaper: 'C:\\resim\\eski.jpg' });
  s.onSample({ wallpaper: MASA });
  assert.equal(ctx.data.settings.mode, 'scene');
  s.onSample({ wallpaper: 'C:\\resim\\filistin.jpg' });
  assert.equal(ctx.data.settings.mode, 'text');
  assert.equal(ctx.data.originalWallpaper, 'C:\\resim\\filistin.jpg');
  assert.equal(notes.length, 1);
});

test('arka plan zaten kapalıyken geçiş yalnız saklanır, bildirim yok', () => {
  const { ctx, notes, s } = setup('text');
  s.onSample({ wallpaper: MASA });
  s.onSample({ wallpaper: 'C:\\resim\\eski.jpg' });
  assert.equal(ctx.data.originalWallpaper, 'C:\\resim\\eski.jpg');
  assert.equal(notes.length, 0);
});

// Kurulu Masa (dev değil): hedef dosyası gerçekten yazılır/silinir.
const fs = require('node:fs');
function setupReal(mode, saved) {
  const r = setup(mode);
  r.ctx.dev = false;
  if (saved !== undefined) r.ctx.data.originalWallpaper = saved;
  else delete r.ctx.data.originalWallpaper;
  r.target = r.ctx.userFile('hedef.txt');
  return r;
}

test('Masa kapalıyken kullanıcı duvar kağıdını değiştirdiyse açılışta Masa arka planı kapanır', () => {
  const { ctx, notes, s, target } = setupReal('scene', 'C:\\resim\\eski.jpg');
  fs.writeFileSync(target, MASA);
  s.onSample({ wallpaper: 'C:\\resim\\yeni.jpg' });
  assert.equal(ctx.data.settings.mode, 'text');
  assert.equal(ctx.data.originalWallpaper, 'C:\\resim\\yeni.jpg');
  assert.equal(fs.existsSync(target), false);
  assert.equal(notes.length, 1);
});

test('açılışta geri konan resim yerindeyse (büyük/küçük harf farkı olsa da) Masa arka planı açık kalır', () => {
  const { ctx, notes, s } = setupReal('scene', 'C:\\Resim\\Eski.jpg');
  s.onSample({ wallpaper: 'c:\\resim\\eski.jpg' });
  assert.equal(ctx.data.settings.mode, 'scene');
  assert.equal(notes.length, 0);
});

test('ilk kurulumda (saklı resim yok) Masa arka planı açık kalır', () => {
  const { ctx, notes, s } = setupReal('scene');
  s.onSample({ wallpaper: 'C:\\resim\\eski.jpg' });
  assert.equal(ctx.data.settings.mode, 'scene');
  assert.equal(notes.length, 0);
});

test('arka plan kapalıyken Masa resmi duruyorsa kullanıcının resmi geri konur', () => {
  const { ctx, s, target } = setupReal('text', 'C:\\resim\\eski.jpg');
  s.onSample({ wallpaper: MASA });
  assert.equal(fs.readFileSync(target, 'utf8'), 'C:\\resim\\eski.jpg');
  assert.equal(ctx.data.settings.mode, 'text');
  fs.rmSync(target, { force: true });
});

// Arka plan kendi duvar kağıdın yüzünden kapandıktan sonra Ayarlar'dan bir Masa duvar kağıdı seçilirse yeniden açılır.
test('arka plan kapalıyken duvar kağıdı seçmek Masa arka planını yeniden açar', () => {
  const ModuleL = require('node:module');
  const orig = ModuleL._load;
  ModuleL._load = function (req, ...rest) {
    if (req === 'electron') return { app: { isPackaged: false } };
    return orig.call(this, req, ...rest);
  };
  const { createSettings } = require('../main/settings');
  ModuleL._load = orig;
  let redraws = 0;
  const ctx = {
    data: { settings: { mode: 'text', wallStyle: 'ipek' } },
    log() {}, persist() {}, pushState() {},
    windows: { redrawWall: () => { redraws++; } },
  };
  const st = createSettings(ctx);
  assert.deepEqual(st.set('wallStyle', 'ipek'), { ok: true });
  assert.equal(ctx.data.settings.mode, 'scene');
  assert.equal(redraws, 1);
  // Açıkken yeniden çizim zorlanmaz (duvar sayfası durum değişikliğinden kendisi çizer).
  st.set('theme', 'dark');
  st.set('wallStyle', 'ipek');
  assert.equal(redraws, 1);
});
