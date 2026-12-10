// Çentiğin Şu an sayfası (main/baglam.js): başlık temizliği, pano türü, yalnız İndirilenler'deki dosyalar açılır.
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dl = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-indir-'));
const opened = [];
let clip = '';
const load = Module._load;
Module._load = function (req, ...rest) {
  if (req === 'electron') {
    return { app: { getPath: () => dl, getFileIcon: async () => ({ toDataURL: () => 'data:image/png;base64,' }) },
      clipboard: { readText: () => clip, writeText: (t) => { clip = t; } }, shell: { openPath: (p) => opened.push(p), showItemInFolder() {}, openExternal: (u) => opened.push(u) } };
  }
  return load.call(this, req, ...rest);
};
const { createBaglam, tidyTitle, clipKind } = require('../main/baglam');
Module._load = load;

test('başlıktan tarayıcı adı atılır; kopyalananın türü', () => {
  assert.equal(tidyTitle('TYT Fizik - YouTube - Brave', 'Brave Browser'), 'TYT Fizik - YouTube');
  assert.equal(tidyTitle('Gelen Kutusu - Google Chrome'), 'Gelen Kutusu');
  assert.equal(clipKind('https://masa.app/x'), 'link');
  assert.equal(clipKind('a@b.co'), 'mail');
  assert.equal(clipKind('merhaba dünya'), 'text');
});

test('Şu an: öndeki uygulama, bugünkü süre, indirilenler; dışarıdan yol açılmaz', async () => {
  fs.writeFileSync(path.join(dl, 'deneme.pdf'), 'x');
  fs.writeFileSync(path.join(dl, 'yarim.crdownload'), 'x');
  const day = new Date(); const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  const ctx = {
    data: { settings: { focusMin: 25 }, usage: { [key]: { 'Brave Browser': 600, Kod: 120 } } },
    sampler: { fgName: () => 'Brave Browser', fgExe: () => 'brave', ask: async () => [{ fg: true, name: 'Brave Browser', app: 'brave', title: 'Ders - Brave', path: 'C:\\b\\brave.exe' }] },
  };
  const b = createBaglam(ctx);
  const c = await b.invoke('masa_context');
  assert.deepEqual([c.app.name, c.app.title, c.app.browser, c.app.secs, c.today], ['Brave Browser', 'Ders', true, 600, 720]);
  assert.deepEqual(c.downloads.map((d) => d.name), ['deneme.pdf']);
  b.invoke('dl_open', { path: 'C:\\Windows\\System32\\cmd.exe' });
  b.invoke('dl_open', { path: path.join(dl, 'deneme.pdf') });
  assert.deepEqual(opened, [path.join(dl, 'deneme.pdf')]);
});

test('pano: açılıştaki atlanır, yenisi listeye girer, parola yöneticisi öndeyken girmez', async () => {
  let fg = 'brave';
  clip = 'eski';
  const b = createBaglam({ data: { settings: {}, usage: {} }, sampler: { fgExe: () => fg } });
  const poll = () => { b.start(); b.stop(); }; // start() hemen bir kez yoklar
  poll();
  clip = 'https://ornek.com'; poll();
  fg = 'Bitwarden'; clip = 'gizli-parola'; poll();
  fg = 'brave'; clip = 'not'; poll();
  const c = await b.invoke('masa_context');
  assert.deepEqual(c.clips.map((x) => [x.text, x.kind]), [['not', 'text'], ['https://ornek.com', 'link']]);
  assert.equal(b.invoke('clip_copy', { id: c.clips[1].id }), true);
  assert.equal(clip, 'https://ornek.com');
});
