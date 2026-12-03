// Geri bildirim düzeltmeleri, uçtan uca:
// - Kısayollar: .url (Epic/Steam oyunu) ve .lnk kısayolları kendisi saklanır, Gezgin'deki simgesiyle görünür (Windows),
//   sürükleyerek sıralanır, sürükle bırakla eklenir, 8'den fazla olur.
// - Kartlardaki ipucu tıklanınca ayar penceresi ilgili bölümde, ilgili kutuya odaklı açılır; ayar penceresi her zaman
//   üstte değildir ve taşınabilir; ayarlarda arama ayarı bulup vurgular.
// - Claude limiti alınamazsa sebebi kartta ve ayarlarda görünür.
// Gerçek Claude Code dosyalarına dokunulmaz (CLAUDE_CONFIG_DIR geçici klasör).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const win32 = process.platform === 'win32';

test('kısayollar, ayara götüren ipuçları, ayarlarda arama, Claude hatası', { timeout: 180000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-e2e-'));
  const files = fs.mkdtempSync(path.join(os.tmpdir(), 'kisayol-'));
  const claudeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-yok-'));
  // Epic/Steam oyunu gibi bir .url: simgesi IconFile'dan (burada Not Defteri) gelmeli, tarayıcı simgesi değil.
  const game = path.join(files, 'Oyun.url');
  fs.writeFileSync(game, `[InternetShortcut]\r\nURL=com.epicgames.launcher://apps/deneme?action=launch\r\nIconIndex=0\r\nIconFile=${path.join(process.env.SystemRoot || 'C:\\Windows', 'notepad.exe')}\r\n`);
  const folder = path.join(files, 'Dersler');
  fs.mkdirSync(folder);
  const shortcuts = [
    { id: 'k1', name: 'Oyun', target: game, kind: 'file' },
    { id: 'k2', name: 'Dersler', target: folder, kind: 'folder' },
  ];
  fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify({ v: 3, onboarded: true, settings: { hidden: ['limits'] }, shortcuts }));
  const data = () => JSON.parse(fs.readFileSync(path.join(dir, 'veri.json'), 'utf8'));
  const app = await electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir, MASA_FINDER_ROOTS: files, CLAUDE_CONFIG_DIR: claudeDir } });
  try {
    await app.evaluate(({ BrowserWindow }) => {
      global.__opened = [];
      global.__masaShell = { openPath: async (p) => { global.__opened.push(p); return ''; }, showItemInFolder: () => {} };
      // Paralel koşan testlerin penceresinden odak çalınmasın (klasör bulucu testi yazı kutusu odakta kalmalı).
      BrowserWindow.prototype.show = BrowserWindow.prototype.showInactive;
      BrowserWindow.prototype.focus = () => {};
    });
    const pageOf = async (file) => {
      for (let i = 0; i < 80; i++) {
        const p = app.windows().find((w) => w.url().includes(file));
        if (p) return p;
        await sleep(250);
      }
      throw new Error(`${file} açılmadı`);
    };
    const scene = await pageOf('scene.html');
    const opts = { polling: 100, timeout: 30000 };

    // ── Kısayollar: simgeler ayrı kanaldan gelir; .url'nin simgesi gerçek (PNG) simgedir.
    await scene.waitForFunction(() => document.querySelectorAll('#tiles .tile[data-id]').length === 2, null, opts);
    if (win32) {
      await scene.waitForFunction(() => !!document.querySelector('#tiles .tile[data-id="k1"] img'), null, opts);
      assert.ok(fs.existsSync(path.join(dir, 'kisayol-simge', 'k1.png')), 'simge diske yazılmadı');
    }
    // Sürükle bırakla ekleme (ana süreç var olan yolları kabul eder; olmayan yol yok sayılır).
    const extra = Array.from({ length: 8 }, (_, i) => path.join(files, `uygulama${i}.txt`));
    for (const p of extra) fs.writeFileSync(p, '');
    await app.evaluate(({ ipcMain }, paths) => { ipcMain.emit('shortcut:drop', {}, paths); }, [...extra, path.join(files, 'yok.exe')]);
    await scene.waitForFunction(() => document.querySelectorAll('#tiles .tile[data-id]').length === 10, null, opts);
    assert.equal(data().shortcuts.length, 10, '8\'den fazla kısayol olabilmeli');
    assert.equal(data().shortcuts[0].target, game, '.url kendisi saklanmalı');

    // Sürükleyerek sıralama: ilk kutucuk üçüncünün üstüne taşınır.
    const box = (id) => scene.evaluate((i) => { const r = document.querySelector(`#tiles .tile[data-id="${i}"]`).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, id);
    const ids = await scene.evaluate(() => [...document.querySelectorAll('#tiles .tile[data-id]')].map((t) => t.dataset.id));
    const a = await box(ids[0]), c = await box(ids[2]);
    await scene.mouse.move(a.x, a.y);
    await scene.mouse.down();
    for (let i = 1; i <= 12; i++) { await scene.mouse.move(a.x + ((c.x - a.x) * i) / 12, a.y + ((c.y - a.y) * i) / 12); await sleep(30); }
    await sleep(300);
    await scene.mouse.up();
    await scene.waitForFunction((first) => {
      const list = [...document.querySelectorAll('#tiles .tile[data-id]')].map((t) => t.dataset.id);
      return list.indexOf(first) === 2;
    }, ids[0], opts);
    for (let i = 0; i < 150 && data().shortcuts[2].id !== ids[0]; i++) await sleep(100); // kayıt gecikmeli yazılır; yükte 4 sn yetmedi
    assert.deepEqual(data().shortcuts.slice(0, 3).map((s) => s.id), [ids[1], ids[2], ids[0]], `yeni sıra kaydedilmedi; önce ${ids.slice(0, 4)} ekran ${await scene.evaluate(() => [...document.querySelectorAll('#tiles .tile[data-id]')].slice(0, 4).map((t) => t.dataset.id))} veri ${data().shortcuts.slice(0, 4).map((x) => x.id)}`);
    assert.deepEqual(await app.evaluate(() => global.__opened), [], 'sürükleme kısayolu açmamalı');
    // Tıklama açar: kısayolun kendisi (.url), hedefi değil.
    await sleep(300); // bırakmanın ardından gelen tıklama yutulur (linkMoved): gerçek kullanıcı gibi biraz bekle
    await scene.evaluate(() => document.querySelector('#tiles .tile[data-id="k1"]').click());
    for (let i = 0; i < 20 && !(await app.evaluate(() => global.__opened.length)); i++) await sleep(100);
    assert.deepEqual(await app.evaluate(() => global.__opened), [game]);

    // ── İpucu → ayar: boş Yapılacaklar kartındaki yazı İşler bölümünü açar, yazı kutusu odaklanır.
    await scene.evaluate(() => document.querySelector('#taskList [data-go]').click());
    const control = await pageOf('index.html');
    await control.waitForFunction(() => !document.querySelector('.cat[data-cat="todos"]').hidden && document.activeElement?.id === 'todoText', null, opts);
    const cw = await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('index.html'));
      return { top: w.isAlwaysOnTop(), movable: w.isMovable(), taskbar: true };
    });
    assert.equal(cw.top, false, 'ayar penceresi her zaman üstte olmamalı');
    assert.equal(cw.movable, true, 'ayar penceresi taşınabilmeli');
    assert.equal(await control.evaluate(() => window.getComputedStyle(document.querySelector(".top")).webkitAppRegion), 'drag');

    // ── Ayarlarda ara: "sicaklik" (Türkçe harfsiz) → Sıcaklık uyarı sınırı; Enter Kartlar bölümünde vurgular.
    await control.fill('#setSearch', 'sicaklik');
    await control.waitForFunction(() => !document.getElementById('searchList').hidden && /Sıcaklık/.test(document.querySelector('#searchList li b')?.textContent || ''), null, opts);
    await control.press('#setSearch', 'Enter');
    await control.waitForFunction(() => !document.querySelector('.cat[data-cat="cards"]').hidden && !!document.querySelector('.cat[data-cat="cards"] .hit'), null, opts);
    await control.fill('#setSearch', 'geri donusum');
    await control.waitForFunction(() => [...document.querySelectorAll('#searchList li b')].some((b) => /kartların altında/.test(b.textContent)), null, opts);
    await control.fill('#setSearch', '');

    // ── Claude: giriş yokken açılırsa sebebi kartta ve ayarlarda görünür.
    const res = await control.evaluate(() => window.masa.linkClaude(true));
    assert.equal(res.ok, true);
    await scene.waitForFunction(() => /Claude Code girişi yok/.test(document.getElementById('limitNone').textContent) && !document.getElementById('limitNone').hidden, null, opts);
    await control.waitForFunction(() => !document.getElementById('claudeProb').hidden && /giriş yap/.test(document.getElementById('claudeProbFix').textContent), null, opts);
    assert.ok(fs.existsSync(path.join(claudeDir, 'settings.json')), 'durum çubuğu geçici Claude klasörüne yazılmalı');
  } finally {
    await app.close().catch(() => {});
  }
});
