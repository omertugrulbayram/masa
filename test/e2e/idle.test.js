// Ayar penceresi açılışta kurulmaz, istenince açılır, gizli kalınca kapanıp belleği boşaltır ve yeniden açılabilir.
// MASA_IDLE_MS kısa tutulur; pencere odak almaz.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('ayar penceresi gerektiğinde kurulur, boşta kapanır, yeniden açılır', { timeout: 60000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-e2e-'));
  fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify({ v: 3, onboarded: true, settings: { hidden: ['limits'] } }));
  const app = await electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir, MASA_IDLE_MS: '1500' } });
  const pages = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.webContents.getURL().split('/').pop().split('?')[0]));
  const until = async (what, fn) => {
    for (let i = 0; i < 120; i++) { if (await fn()) return; await sleep(100); }
    throw new Error(`zaman aşımı: ${what}`);
  };
  const toggle = () => app.evaluate(({ BrowserWindow, ipcMain }) => {
    BrowserWindow.prototype.show = BrowserWindow.prototype.showInactive;
    BrowserWindow.prototype.focus = () => {};
    ipcMain.emit('control:toggle', {});
  });
  const visible = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.webContents.getURL().includes('index.html') && w.isVisible()));
  try {
    await until('kartlar', async () => (await pages()).includes('scene.html'));
    assert.ok(!(await pages()).includes('index.html'), 'açılışta ayar penceresi kurulmamalı');
    assert.ok(!(await pages()).includes('finder.html'), 'açılışta klasör penceresi kurulmamalı');

    for (let round = 0; round < 2; round++) {
      await toggle();
      await until('pencere görünür', visible);
      await toggle();
      await until('pencere gizli', async () => !(await visible()));
      await until('boşta kapandı', async () => !(await pages()).includes('index.html'));
    }
  } finally {
    await app.evaluate(({ app: a }) => a.quit()).catch(() => {});
    await app.close().catch(() => {});
    await sleep(500);
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }); } catch { /* Electron alt süreçleri geçici klasörü geç bırakabilir; temizlik testin konusu değil */ }
  }
});

// Duvar kağıdı penceresi yalnız çizerken açık: çizer, kaydeder, kapanır; görünüm değişmedikçe durum güncellemeleri
// onu yeniden açmaz; "Masaüstünü şimdi güncelle" açar, çizer, yine kapanır.
test('duvar kağıdı penceresi çizip kapanır', { timeout: 60000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-e2e-'));
  fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify({ v: 3, onboarded: true, settings: { mode: 'scene' } }));
  const app = await electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir, MASA_WALL_CLOSE_MS: '300' } });
  const pages = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.webContents.getURL().split('/').pop().split('?')[0]));
  const until = async (what, fn) => {
    for (let i = 0; i < 200; i++) { if (await fn()) return; await sleep(100); }
    throw new Error(`zaman aşımı: ${what}`);
  };
  const log = () => { try { return fs.readFileSync(path.join(dir, 'yardimci.log'), 'utf8'); } catch { return ''; } };
  const saves = () => (log().match(/duvar kağıdı güncellendi/g) || []).length;
  try {
    await until('ilk çizim', () => saves() >= 1);
    await until('pencere kapandı', async () => !(await pages()).includes('wall.html'));
    // Durum saniyede birkaç kez güncellenir; görünüm değişmedikçe pencere açılmaz. (Hava durumu internetten geç
    // gelirse görünüm bir kez değişebilir: en çok bir çizim daha.)
    const n = saves();
    await sleep(4000);
    assert.ok(saves() - n <= 1, `görünüm değişmeden yeniden çizilmemeli: ${saves() - n} çizim`);
    await until('pencere kapalı', async () => !(await pages()).includes('wall.html'));
    const m = saves();
    await app.evaluate(({ ipcMain }) => ipcMain.emit('app:do', {}, 'redraw'));
    await until('yeniden çizim', () => saves() >= m + 1);
    await until('yine kapandı', async () => !(await pages()).includes('wall.html'));
  } finally {
    await app.evaluate(({ app: a }) => a.quit()).catch(() => {});
    await app.close().catch(() => {});
    await sleep(500);
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }); } catch { /* Electron alt süreçleri geçici klasörü geç bırakabilir; temizlik testin konusu değil */ }
  }
});
