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
