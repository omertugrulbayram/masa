// Yeni bölümlerin gerçek Electron'da görüntüsü (geçici veri, odak almaz): Odak → Seri ve ödüller,
// Özet → Yılın pikselleri, Genel → Hafif mod, masaüstü kartları (akvaryum + etkinlik yıldızı).
// Kullanım: node tools/stress/look-new.js <klasör>
const fs = require('fs');
const os = require('os');
const path = require('path');
const { _electron: electron } = require('playwright');
const ROOT = path.join(__dirname, '..', '..');
const out = process.argv[2] || os.tmpdir();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-look-'));
  const focusLog = {}, moods = {}, usage = {};
  const now = new Date();
  for (let i = 1; i < 320; i++) {
    const d = new Date(now); d.setDate(d.getDate() - i);
    if (d.getFullYear() !== now.getFullYear()) break;
    const k = key(d);
    if (i < 6 || (i > 8 && Math.sin(i * 1.7) > -0.2)) focusLog[k] = { count: 1 + (i % 4), mins: 25 * (1 + (i % 4)) };
    usage[k] = { Chrome: 3600 * (1 + (i % 5)) };
    if (i % 3 === 0) moods[k] = 1 + (i % 5);
  }
  fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify({ v: 3, onboarded: true, focusLog, moods, usage,
    settings: { pixel: true, pixelScene: 'akvaryum', pixelWidth: 'kart', mode: 'scene', lite: 'auto' } }));
  const app = await electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir } });
  try {
    const win = async (name) => { for (let i = 0; i < 100; i++) { const w = app.windows().find((p) => p.url().includes(name)); if (w) return w; await sleep(200); } throw new Error(name); };
    const scene = await win('scene.html');
    await sleep(6000);
    await scene.screenshot({ path: path.join(out, 'kartlar.png') });
    await app.evaluate(({ BrowserWindow, ipcMain }) => {
      BrowserWindow.prototype.show = BrowserWindow.prototype.showInactive;
      BrowserWindow.prototype.focus = () => {};
      ipcMain.emit('control:toggle', {});
    });
    const ctl = await win('index.html');
    await ctl.waitForSelector('.nav[data-cat="focus"]');
    await sleep(800);
    for (const cat of ['focus', 'recap', 'general']) {
      await ctl.click(`.nav[data-cat="${cat}"]`);
      await sleep(cat === 'recap' ? 2500 : 900);
      if (cat === 'recap') { await ctl.click('#rcpYear'); await sleep(2000); }
      await ctl.screenshot({ path: path.join(out, `ayar-${cat}.png`) });
    }
    await ctl.evaluate(() => document.querySelector('#yearCv').scrollIntoView());
    await ctl.click('.nav[data-cat="recap"]'); await sleep(1500);
    await ctl.evaluate(() => document.querySelector('.year-box').scrollIntoView({ block: 'center' }));
    await sleep(300);
    await ctl.screenshot({ path: path.join(out, 'ayar-yil.png') });
    const log = fs.readFileSync(path.join(dir, 'yardimci.log'), 'utf8');
    console.log(log.split('\n').filter((l) => /hata|exe|PowerShell|yardımcı/.test(l)).slice(-10).join('\n'));
  } finally {
    await app.evaluate(({ app: a }) => a.quit()).catch(() => {});
    await app.close().catch(() => {});
    await sleep(500);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  }
})();
