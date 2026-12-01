// Logo seçilince Masa kısayolunun simgesi de değişir (main/logoicon.js); asıl logoya dönünce exe simgesine döner.
// Gerçek masaüstüne dokunmamak için kısayol geçici klasörde (MASA_SHORTCUT_DIR). Hedefi başka exe olan kısayola dokunulmaz.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('logo kısayol simgesi: seçilen logo kısayola işlenir', { skip: process.platform !== 'win32', timeout: 90000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-e2e-'));
  const links = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-kisayol-'));
  fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify({ v: 3, onboarded: true, settings: { hidden: ['limits'] } }));
  const app = await electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir, MASA_FINDER_ROOTS: dir, MASA_SHORTCUT_DIR: links } });
  try {
    const lnk = path.join(links, 'Masa.lnk');
    let scene = null;
    for (let i = 0; i < 80 && !scene; i++) { scene = app.windows().find((w) => w.url().includes('scene.html')); if (!scene) await sleep(250); }
    assert.ok(scene);
    assert.ok(await app.evaluate(({ shell }, p) => shell.writeShortcutLink(p, 'create', { target: process.execPath }), lnk), 'deneme kısayolu yazılamadı');
    const read = () => app.evaluate(({ shell }, p) => shell.readShortcutLink(p), lnk);

    assert.equal((await scene.evaluate(() => window.masa.setSetting('logo', 'kedi'))).ok, true);
    const link = await read();
    assert.match(path.basename(link.icon), /^kedi-[\d.]+\.ico$/, link.icon);
    assert.equal(path.basename(path.dirname(link.icon)), 'logo-simge', link.icon);
    const ico = fs.readFileSync(link.icon);
    assert.equal(ico.readUInt16LE(2), 1, '.ico başlığı');
    assert.equal(ico.readUInt16LE(4), 6, 'altı boy');
    assert.equal((await read()).target.toLowerCase(), (await app.evaluate(() => process.execPath)).toLowerCase(), 'hedef değişmez');

    assert.equal((await scene.evaluate(() => window.masa.setSetting('logo', 'masa'))).ok, true);
    assert.equal((await read()).icon.toLowerCase(), (await app.evaluate(() => process.execPath)).toLowerCase(), 'asıl logoda exe simgesi');

    // Başka programın kısayolu (hedefi farklı) değişmez.
    const notepad = path.join(process.env.SystemRoot || path.join('C:', 'Windows'), 'notepad.exe');
    await app.evaluate(({ shell }, [p, t]) => shell.writeShortcutLink(p, 'replace', { target: t }), [lnk, notepad]);
    await scene.evaluate(() => window.masa.setSetting('logo', 'buz'));
    assert.doesNotMatch((await read()).icon || '', /\.ico$/i, 'yabancı kısayola dokunulmamalı');
  } finally {
    await app.close().catch(() => {});
  }
});
