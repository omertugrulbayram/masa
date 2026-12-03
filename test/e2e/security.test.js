// Güvenlik testi, uçtan uca (3.67): gerçek Masa geçici veriyle açılır ve saldırı senaryoları denenir.
//  - Her pencere: contextIsolation + sandbox açık, nodeIntegration kapalı, webSecurity açık.
//  - Sayfadan Node'a (require, process) erişilemez; window.masa ham ipcRenderer vermez.
//  - Yeni pencere açılamaz, dış adrese gidilemez; CSP satır içi betiği ve eval'i durdurur.
//  - Kamera/mikrofon/konum/bildirim izinleri reddedilir.
//  - Uygulama dışı bir sayfadan (data: adresi, Masa'nın preload'uyla) gelen IPC istekleri işlenmez.
//  - Bütün güvenli IPC çağrıları bozuk/kötü niyetli girdiyle çağrılır: Masa çökmez, prototip kirlenmez, veri dosyası
//    bozulmaz, yol atlatma (../) ile dosya açılmaz.
// Müzik, ses, pencere taşıma, Claude Code ayarı, tarayıcı açan ve dosya penceresi açan çağrılar denenmez (yan etki).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Yan etkisi olan ya da kullanıcıya pencere açan çağrılar (bilerek denenmez).
const SKIP = new Set(['media', 'audioSet', 'arrangeApply', 'arrangeHide', 'claudeHook', 'linkClaude', 'openDeal', 'openEtkinlik', 'openKyk',
  'openShortcut', 'addShortcut', 'shortcutMenu', 'dropShortcuts', 'finderAddRoot', 'photoPick', 'postcardOpen', 'appDo', 'clockPreview',
  'clockWake', 'deskGather', 'deskUndo', 'deskIcons', 'toggleControl', 'closeControl', 'goSettings', 'focus', 'chooserClose', 'finderHide',
  'buildReport', 'setupDone', 'refreshClaude', 'weekParty', 'saveWall', 'postcardNow', 'postcardSave', 'recapSave', 'recapCopy', 'feedCat',
  'ready', 'sendRects', 'sendHangRect', 'teamList', 'setCity', 'finderOpen', 'uninstall', 'panoOpen', 'panoRemove', 'panoClear']);

test('güvenlik: pencere ayarları, sayfa kafesi, izinler, yabancı IPC, bozuk girdi', { timeout: 180000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-sec-'));
  fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify({ v: 3, onboarded: true, seenVersion: '99.0.0', settings: { hidden: [] } }));
  const app = await electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir, MASA_FINDER_ROOTS: dir } });
  try {
    let scene = null;
    for (let i = 0; i < 80 && !scene; i++) { scene = app.windows().find((w) => w.url().includes('scene.html')); if (!scene) await sleep(250); }
    assert.ok(scene, 'kartlar sayfası açılmadı');
    await scene.waitForFunction(() => window.Layout, null, { timeout: 15000 });
    await app.evaluate(({ ipcMain }) => ipcMain.emit('control:toggle', {}));
    await sleep(2500);

    // 1) Her pencerenin ayarları
    const prefs = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => {
      const p = w.webContents.getLastWebPreferences() || {};
      return { url: w.webContents.getURL().split('/').pop(), ci: p.contextIsolation, sb: p.sandbox, ni: p.nodeIntegration, ws: p.webSecurity };
    }));
    assert.ok(prefs.length >= 2, 'pencere bulunamadı');
    for (const p of prefs) {
      assert.equal(p.ci, true, `${p.url}: contextIsolation kapalı`);
      assert.equal(p.sb, true, `${p.url}: sandbox kapalı`);
      assert.notEqual(p.ni, true, `${p.url}: nodeIntegration açık`);
      assert.notEqual(p.ws, false, `${p.url}: webSecurity kapalı`);
    }

    // 2) Sayfa kafesi, 3) yeni pencere / gezinme, CSP
    for (const page of app.windows().filter((w) => /scene\.html|index\.html/.test(w.url()))) {
      const r = await page.evaluate(async () => {
        const out = {};
        out.require = typeof require;
        out.process = typeof process;
        out.ipc = Object.keys(window.masa || {}).some((k) => /ipc|send$|invoke|require/i.test(k));
        out.open = window.open('https://example.com') === null;
        // Playwright'ın evaluate'i CSP dışında çalışır; metinden kod derleyen yol sayfanın kendi bağlamında denenir
        // (setTimeout metni = eval) ve CSP kuralının kendisi okunur.
        window.__ev = false;
        try { setTimeout('window.__ev = true', 0); } catch { /* engellendi */ }
        await new Promise((res) => setTimeout(res, 200));
        const csp = document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || '';
        out.eval = !window.__ev && /script-src 'self'/.test(csp) && !/unsafe-eval|unsafe-inline/.test(csp.match(/script-src[^;]*/)?.[0] || '') ? 'engellendi' : `çalıştı (${csp})`;
        window.__xss = false;
        const d = document.createElement('div');
        d.innerHTML = '<img src="x" onerror="window.__xss = true">';
        document.body.append(d);
        const s = document.createElement('script');
        s.textContent = 'window.__xss = true';
        document.body.append(s);
        await new Promise((res) => setTimeout(res, 400));
        out.xss = window.__xss;
        d.remove(); s.remove();
        // İzinler
        try { await navigator.mediaDevices.getUserMedia({ audio: true }); out.mic = 'verildi'; } catch { out.mic = 'reddedildi'; }
        out.notif = await window.Notification.requestPermission();
        out.geo = await new Promise((res) => navigator.geolocation.getCurrentPosition(() => res('verildi'), () => res('reddedildi'), { timeout: 3000 }));
        return out;
      });
      const name = page.url().split('/').pop();
      assert.equal(r.require, 'undefined', `${name}: require erişilebilir`);
      assert.equal(r.process, 'undefined', `${name}: process erişilebilir`);
      assert.equal(r.ipc, false, `${name}: ham IPC açığa çıkmış`);
      assert.equal(r.open, true, `${name}: window.open pencere açtı`);
      assert.equal(r.eval, 'engellendi', `${name}: CSP eval'i durdurmadı`);
      assert.equal(r.xss, false, `${name}: satır içi betik çalıştı`);
      assert.equal(r.mic, 'reddedildi', `${name}: mikrofon izni verildi`);
      assert.notEqual(r.notif, 'granted', `${name}: bildirim izni verildi`);
      assert.equal(r.geo, 'reddedildi', `${name}: konum izni verildi`);
      const before = page.url();
      await page.evaluate(() => { window.location.href = 'https://example.com/'; }).catch(() => {});
      await sleep(800);
      assert.equal(page.url(), before, `${name}: dış adrese gidebildi`);
    }
    assert.equal(app.windows().some((w) => /^https?:/.test(w.url())), false, 'dış adresli pencere açıldı');

    // 4) Uygulama dışı sayfadan IPC: Masa'nın preload'uyla data: adresi açılır, istekler işlenmemeli.
    const foreign = await app.evaluate(async ({ BrowserWindow }) => {
      const ctx = global.masaCtx;
      const before = ctx.ipcRejected();
      const w = new BrowserWindow({ show: false, webPreferences: { preload: ctx.file('preload.js'), contextIsolation: true, sandbox: true } });
      await w.loadURL('data:text/html,<p>yabanci</p>');
      const res = await w.webContents.executeJavaScript("window.masa.addTodo('ZARARLI-GOREV').then((r) => JSON.stringify(r))");
      w.destroy();
      return { res, rejected: ctx.ipcRejected() - before, todos: (ctx.data.todos || []).map((t) => t.text) };
    });
    assert.equal(foreign.res, 'null', `yabancı sayfanın isteği işlendi: ${foreign.res}`);
    assert.ok(foreign.rejected >= 1, 'yabancı istek reddedilmiş sayılmadı');
    assert.ok(!foreign.todos.includes('ZARARLI-GOREV'), 'yabancı sayfa veriyi değiştirdi');

    // 5) Bozuk ve kötü niyetli girdiler: güvenli bütün çağrılar
    const results = await scene.evaluate(async (skip) => {
      const bad = [null, undefined, 42, -1, NaN, '', 'x'.repeat(200000), '../../../../Windows/win.ini', 'C:\\Windows\\System32\\calc.exe',
        '<img src=x onerror=alert(1)>', { __proto__: { polluted: 1 } }, JSON.parse('{"__proto__":{"polluted":1}}'), ['a', { b: 1 }], { length: 1e9 }];
      const names = Object.keys(window.masa).filter((k) => typeof window.masa[k] === 'function' && !k.startsWith('on') && !skip.includes(k));
      let calls = 0;
      const errors = [];
      for (const n of names) {
        for (const v of bad) {
          try { await Promise.race([Promise.resolve(window.masa[n](v, v, v)), new Promise((r) => setTimeout(r, 1500))]); } catch (e) { if (!/could not be cloned|An object could not be cloned/i.test(e.message)) errors.push(`${n}: ${e.message}`); }
          calls++;
        }
      }
      return { calls, names: names.length, errors: errors.slice(0, 5) };
    }, [...SKIP]);
    assert.ok(results.calls > 100, `az çağrı denendi: ${results.calls}`);
    // Yol atlatma: kimlik yerine yol verilirse dosya açılmaz.
    const traversal = await scene.evaluate(async () => [await window.masa.finderOpen('../../../../Windows/win.ini', '', false), await window.masa.finderOpen('C:\\Windows\\win.ini', '', true)]);
    for (const t of traversal) assert.equal(t?.ok, false, `yol atlatma işlendi: ${JSON.stringify(t)}`);
    await sleep(800);
    const after = await app.evaluate(({ BrowserWindow }) => ({
      polluted: ({}).polluted, windows: BrowserWindow.getAllWindows().length,
      saved: (() => { global.masaCtx.persist(); return global.masaCtx.dataFile; })(),
    })).catch((e) => ({ crashed: e.message }));
    if (after.saved) { try { JSON.parse(fs.readFileSync(after.saved, 'utf8')); after.data = 'geçerli'; } catch (e) { after.data = e.message; } }
    assert.equal(after.crashed, undefined, `ana süreç çöktü: ${after.crashed}`);
    assert.equal(after.polluted, undefined, 'ana süreçte prototip kirlendi');
    assert.ok(after.windows >= 2, 'pencereler kapandı');
    assert.equal(after.data, 'geçerli', `veri dosyası bozuldu: ${after.data}`);
    assert.equal(await scene.evaluate(() => ({}).polluted), undefined, 'sayfada prototip kirlendi');
    console.log(`bozuk girdi: ${results.names} çağrı türü, ${results.calls} deneme`);
  } finally {
    await app.close().catch(() => {});
  }
  // Bozuk girdiler ana süreçte yakalanmamış hataya yol açmamalı (guard.js bunları günlüğe yazar).
  let log = '';
  try { log = fs.readFileSync(path.join(dir, 'yardimci.log'), 'utf8'); } catch {}
  const crashes = log.split(/\r?\n/).filter((l) => /yakalanmayan|sayfası kapandı|sayfasında hata/.test(l) && !/Content Security Policy/.test(l)); // CSP kayıtları: testin kendi saldırısı engellendi
  assert.deepEqual(crashes, [], `bozuk girdiden sonra hata: ${crashes.slice(0, 3).join(' | ')}`);
});
