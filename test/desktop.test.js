// Masaüstünü toplama: geçici klasörde taşıma, ad çakışması, kilitli dosya, geri alma, desktop.ini.
// Gerçek masaüstüne, kayıt defterine ve Gezgin'e dokunmaz (system: false).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createDesktopCore, cleanName } = require('../main/desktop');

function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-desk-'));
  const desk = path.join(root, 'Masaüstü'), user = path.join(root, 'veri');
  fs.mkdirSync(desk); fs.mkdirSync(user);
  const logs = [];
  const core = createDesktopCore({ desktopDir: () => desk, userDir: () => user, assetsDir: path.join(__dirname, '..', 'assets'), system: false, log: (t) => logs.push(t), powershell: () => { throw new Error('çağrılmamalı'); } });
  return { root, desk, user, core, logs };
}

test('masaüstü: her şey tek klasöre taşınır, geri alınca eski yerine döner', () => {
  const { desk, core, user } = setup();
  fs.writeFileSync(path.join(desk, 'not.txt'), 'a');
  fs.writeFileSync(path.join(desk, 'Ödev.pdf'), 'b');
  fs.mkdirSync(path.join(desk, 'Projeler')); fs.writeFileSync(path.join(desk, 'Projeler', 'x.js'), 'c');
  fs.writeFileSync(path.join(desk, 'desktop.ini'), 'gizli');
  const res = core.gather('masaüstü');
  assert.equal(res.moved, 3);
  assert.deepEqual(fs.readdirSync(desk).sort(), ['desktop.ini', 'masaüstü'].sort(), 'masaüstünde yalnız klasör ve desktop.ini kalır');
  assert.equal(fs.readFileSync(path.join(desk, 'masaüstü', 'Projeler', 'x.js'), 'utf8'), 'c');
  assert.ok(fs.existsSync(path.join(user, 'masaustu-tasima.json')));
  let st = core.status('masaüstü');
  assert.equal(st.exists, true); assert.equal(st.inside, 3); assert.equal(st.loose, 0); assert.equal(st.undo, 3);
  // Sonradan masaüstüne düşen dosya ve klasörde aynı adlı dosya: ikinci toplamada ad çakışmaz.
  fs.writeFileSync(path.join(desk, 'not.txt'), 'yeni');
  const again = core.gather('masaüstü');
  assert.equal(again.moved, 1);
  assert.equal(fs.readFileSync(path.join(desk, 'masaüstü', 'not (2).txt'), 'utf8'), 'yeni');
  // Geri al: hepsi eski yerine; klasörü biz açtığımız için boşalınca kalkar.
  const back = core.undo();
  assert.equal(back.restored, 4);
  assert.ok(fs.existsSync(path.join(desk, 'Ödev.pdf')));
  assert.ok(fs.existsSync(path.join(desk, 'Projeler', 'x.js')));
  assert.ok(!fs.existsSync(path.join(desk, 'masaüstü')), 'boşalan klasör kaldırılır');
  assert.ok(!fs.existsSync(path.join(user, 'masaustu-tasima.json')));
  st = core.status('masaüstü');
  assert.equal(st.exists, false); assert.equal(st.undo, 0);
  assert.throws(() => core.undo(), /Geri alınacak/);
});

test('masaüstü: var olan klasörün içindekilere dokunulmaz, geri almada klasör kalır', () => {
  const { desk, core } = setup();
  fs.mkdirSync(path.join(desk, 'arşiv')); fs.writeFileSync(path.join(desk, 'arşiv', 'eski.txt'), 'e');
  fs.writeFileSync(path.join(desk, 'yeni.txt'), 'y');
  core.gather('arşiv');
  core.undo();
  assert.ok(fs.existsSync(path.join(desk, 'arşiv', 'eski.txt')), 'önceden olan dosya yerinde');
  assert.ok(fs.existsSync(path.join(desk, 'yeni.txt')));
});

test('masaüstü: simge tarzı desktop.ini yazar (UTF-16, Türkçe yol), windows tarzı siler', () => {
  const { desk, core, user } = setup();
  core.gather('masaüstü');
  core.setIcons('pixel', 'masaüstü');
  const raw = fs.readFileSync(path.join(desk, 'masaüstü', 'desktop.ini'));
  assert.deepEqual([...raw.subarray(0, 2)], [0xff, 0xfe], 'BOM');
  const text = raw.subarray(2).toString('utf16le');
  assert.match(text, /\[\.ShellClassInfo\]/);
  const icon = /IconResource=(.+),0/.exec(text)[1];
  assert.equal(icon, path.join(user, 'simgeler', 'pixel-klasor.ico'));
  assert.ok(fs.statSync(icon).size > 1000);
  assert.ok(fs.existsSync(path.join(user, 'simgeler', 'pixel-cop-bos.ico')));
  core.setIcons('windows', 'masaüstü');
  assert.ok(!fs.existsSync(path.join(desk, 'masaüstü', 'desktop.ini')));
  assert.throws(() => core.setIcons('yok', 'masaüstü'), /Bilinmeyen/);
});

test('masaüstü: klasör adı doğrulanır; her tarzın üç simgesi var', () => {
  assert.equal(cleanName('  Masaüstüm  '), 'Masaüstüm');
  assert.equal(cleanName('dosyalar.'), 'dosyalar');
  for (const bad of ['', '   ', 'a/b', 'a:b', 'x*', '..', 'a'.repeat(61)]) assert.throws(() => cleanName(bad), bad);
  const store = require('../store');
  for (const id of Object.keys(store.DESK_ICON_NAMES)) {
    if (id === 'windows') continue;
    for (const f of ['klasor.ico', 'cop-bos.ico', 'cop-dolu.ico']) {
      const buf = fs.readFileSync(path.join(__dirname, '..', 'assets', 'simgeler', id, f));
      assert.equal(buf.readUInt16LE(2), 1, `${id}/${f} ico`);
      assert.ok(buf.readUInt16LE(4) >= 8, `${id}/${f} boyut sayısı`);
    }
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'ui', 'img', 'simge', `${id}.png`)), `${id} önizleme`);
  }
});
