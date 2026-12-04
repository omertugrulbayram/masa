// Klasör bulucu, uçtan uca: masaüstü kartına ve Ctrl+Alt+Boşluk penceresine yazılan komut doğru klasörü ya da
// dosyayı açar. Arama geçici bir klasörde yapılır (MASA_FINDER_ROOTS); Gezgin açılmaz, shell.openPath ve
// shell.showItemInFolder yerine kayıt tutulur.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('klasör bulucu: kart ve pencere doğru klasörü açar', { timeout: 120000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-e2e-'));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'fd-kok-'));
  const extra = fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ekyer-'));
  fs.mkdirSync(path.join(extra, 'Projeler', 'masa'), { recursive: true });
  for (const p of ['Okul/Ders Notları', 'Okul/Ders Notları Eski', 'Okul/Vize/Sorular', 'Belgeler/Notlar', 'proje/node_modules/paket']) {
    fs.mkdirSync(path.join(home, p), { recursive: true });
  }
  fs.writeFileSync(path.join(home, 'Okul', 'Vize', 'vize.pdf'), '');
  fs.writeFileSync(path.join(home, 'Okul', 'Vize', 'kayit.txt'), ''); // .txt listeye girmez
  // Sihirbaz bitmiş say: ayar penceresi açılışta açılmasın (açıkken kartlar çekilir, karta tıklanamaz).
  fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify({ v: 3, onboarded: true, settings: { hidden: ['limits'] } }));
  const data = () => JSON.parse(fs.readFileSync(path.join(dir, 'veri.json'), 'utf8'));
  const app = await electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir, MASA_FINDER_ROOTS: home } });
  try {
    await app.evaluate(() => {
      global.__opened = []; global.__shown = [];
      global.__masaShell = {
        openPath: async (p) => { global.__opened.push(p); return ''; },
        showItemInFolder: (p) => { global.__shown.push(p); },
      };
    });
    const opened = () => app.evaluate(() => global.__opened);
    const shown = () => app.evaluate(() => global.__shown);
    const pageOf = async (file) => {
      for (let i = 0; i < 80; i++) {
        const p = app.windows().find((w) => w.url().includes(file));
        if (p) return p;
        await sleep(250);
      }
      throw new Error(`${file} açılmadı`);
    };

    // Masaüstü kartı
    const scene = await pageOf('scene.html');
    await scene.waitForSelector('#finder .fd-in');
    await scene.click('#finder .fd-in');
    await scene.fill('#finder .fd-in', 'ders notlarım klasörünü aç');
    await scene.waitForFunction(() => document.querySelector('#finder .fd-list li b')?.textContent === 'Ders Notları', null, { timeout: 15000 });
    assert.equal(await scene.textContent('#finder .fd-list li span'), `${path.basename(home)} › Okul`);
    await scene.press('#finder .fd-in', 'Enter');
    for (let i = 0; i < 70 && !(await opened()).length; i++) await sleep(100);
    // GitHub'ın yavaş Windows sunucusunda Enter ara sıra boşa gidiyor: kartın yazdığı mesaj kaydedilir, bir kez daha basılır.
    let note = '';
    if (!(await opened()).length) {
      note = `ilk Enter boşa gitti; kutu: "${await scene.inputValue('#finder .fd-in')}", mesaj: "${await scene.textContent('#finder .fd-msg')}"`;
      console.log(note);
      // Kutu odağını kaybedince kendini temizler (yükte pencere odağı bir an kaçabiliyor): yazı yeniden yazılır.
      await scene.click('#finder .fd-in');
      await scene.fill('#finder .fd-in', 'ders notlarım klasörünü aç');
      await scene.waitForFunction(() => document.querySelector('#finder .fd-list li b')?.textContent === 'Ders Notları', null, { timeout: 15000 });
      await scene.press('#finder .fd-in', 'Enter');
      for (let i = 0; i < 80 && !(await opened()).length; i++) await sleep(100);
    }
    assert.deepEqual(await opened(), [path.join(home, 'Okul', 'Ders Notları')], note);
    assert.equal(await scene.inputValue('#finder .fd-in'), '', 'açınca kutu boşalır');
    let used = data().finder.used[path.join(home, 'Okul', 'Ders Notları')];
    assert.equal(used.n, 1);
    assert.equal(used.q, 'ders notlarim');

    // Bulunamayan ve listeye girmeyen (node_modules içi) klasör
    await scene.fill('#finder .fd-in', 'paket');
    await scene.waitForFunction(() => document.querySelector('#finder .fd-msg')?.textContent.includes('bulamadım'));

    // Ctrl+Alt+Boşluk penceresi: yazım hatasıyla, Enter'a hemen basınca da güncel sonucu açar.
    // Pencere ilk istekte kurulur. Test odağı almaz (o sırada başka yerde yazılan tuşları yakalamasın).
    await app.evaluate(({ app: a, BrowserWindow }) => {
      BrowserWindow.prototype.show = BrowserWindow.prototype.showInactive;
      BrowserWindow.prototype.focus = () => {};
      a.emit('second-instance', {}, ['--klasor-ac']);
    });
    const pop = await pageOf('finder.html');
    await pop.fill('.fd-in', 'vize sorulr');
    await pop.press('.fd-in', 'Enter');
    for (let i = 0; i < 40 && (await opened()).length < 2; i++) await sleep(100);
    assert.equal((await opened())[1], path.join(home, 'Okul', 'Vize', 'Sorular'));
    // Boş kutu son açılanları gösterir.
    await pop.focus('.fd-in');
    await pop.fill('.fd-in', '');
    await pop.dispatchEvent('.fd-in', 'input');
    // Açınca pencere gizlenir; gizli sayfada requestAnimationFrame çalışmaz, zamanlayıcıyla yoklanır.
    await pop.waitForFunction(() => document.querySelector('.fd-msg')?.textContent === 'Son açılanlar', null, { polling: 100 });
    assert.equal(await pop.locator('.fd-list li').count(), 2);
    used = data().finder.used;
    assert.equal(Object.keys(used).length, 2);

    // Dosya: tür sözcüğüyle dosya öne gelir, Enter kendi programında açar; Shift+Enter Gezgin'de yerini gösterir.
    const pdf = path.join(home, 'Okul', 'Vize', 'vize.pdf');
    await scene.click('#finder .fd-in');
    await scene.fill('#finder .fd-in', 'vize pdf');
    await scene.waitForFunction(() => document.querySelector('#finder .fd-list li b')?.textContent === 'vize.pdf', null, { timeout: 15000 });
    assert.equal(await scene.textContent('#finder .fd-list li .fd-ic'), '📄');
    assert.equal(await scene.locator('#finder .fd-list li.on .fd-rev').count(), 1, 'dosya satırında klasörde göster düğmesi');
    await scene.press('#finder .fd-in', 'Enter');
    for (let i = 0; i < 40 && (await opened()).length < 3; i++) await sleep(100);
    assert.equal((await opened())[2], pdf);
    await scene.click('#finder .fd-in');
    await scene.fill('#finder .fd-in', 'vize dosyası');
    await scene.waitForFunction(() => document.querySelector('#finder .fd-list li b')?.textContent === 'vize.pdf', null, { timeout: 15000 });
    await scene.press('#finder .fd-in', 'Shift+Enter');
    for (let i = 0; i < 40 && !(await shown()).length; i++) await sleep(100);
    assert.deepEqual(await shown(), [pdf]);
    assert.equal((await opened()).length, 3, 'klasörde göster dosyayı açmaz');
    assert.equal(data().finder.used[pdf].n, 2);
    // Klasör yazınca klasör önde; .txt hiç listelenmez.
    await scene.click('#finder .fd-in');
    await scene.fill('#finder .fd-in', 'vize klasörü');
    await scene.waitForFunction(() => document.querySelector('#finder .fd-list li b')?.textContent === 'Vize', null, { timeout: 15000 });
    assert.equal(await scene.textContent('#finder .fd-list li .fd-ic'), '📂');
    await scene.fill('#finder .fd-in', 'kayit');
    await scene.waitForFunction(() => document.querySelector('#finder .fd-msg')?.textContent.includes('bulamadım'));

    // Ayarlardan ek arama yeri: klasör seçme penceresi yerine sabit yanıt; eklenince oradaki klasör de bulunur.
    await app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }); }, extra);
    // Ayar penceresi açılınca kartlar yerinde kalır (pencere kartların solunda açılır).
    await app.evaluate(({ ipcMain }) => ipcMain.emit('control:toggle', {}));
    const control = await pageOf('index.html');
    await control.waitForFunction(() => !!document.querySelector('.nav.on'), null, { timeout: 15000 });
    assert.equal(await scene.evaluate(() => document.body.classList.contains('away')), false, 'ayarlar açıkken kartlar çekilmemeli');
    // Ek arama yerleri Kartlar bölümünde, Klasör aç kartının yanında.
    await control.evaluate(() => document.querySelector('.nav[data-cat="cards"]').click());
    // Pencere odak almadan gösterildi: düğmelere sayfa içinden basılır.
    const press = (sel) => control.evaluate((q) => document.querySelector(q).click(), sel);
    await press('#fdAdd');
    await control.waitForFunction(() => document.querySelectorAll('#fdRoots li').length === 1);
    assert.deepEqual(data().settings.finderRoots, [extra]);
    await press('#fdAdd');
    await control.waitForFunction(() => document.querySelector('#fdErr')?.textContent.includes('zaten'));
    for (let i = 0; i < 40; i++) {
      await scene.fill('#finder .fd-in', 'masa projesi');
      await sleep(250);
      if (await scene.locator('#finder .fd-list li b', { hasText: 'masa' }).count()) break;
    }
    assert.equal(await scene.textContent('#finder .fd-list li b'), 'masa');
    await press('#fdRoots .del');
    await control.waitForFunction(() => document.querySelectorAll('#fdRoots li').length === 0);
    assert.deepEqual(data().settings.finderRoots, []);
    // Kapanış: pencere çıkış animasyonu (CONTROL_OUT_MS) bitince gizlenir. Gizlenme anı ana süreçte ölçülür; dışarıdan
    // "hâlâ açık mı" yoklaması yavaş makinede (CI) animasyon süresiyle yarışıyordu.
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('index.html'));
      const t0 = Date.now();
      globalThis.__ctlHidAfter = null;
      w.once('hide', () => { globalThis.__ctlHidAfter = Date.now() - t0; });
    });
    await press('#closeControl');
    const ctlVisible = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()
      .some((x) => x.webContents.getURL().includes('index.html') && x.isVisible()));
    for (let i = 0; i < 30 && (await ctlVisible()); i++) await sleep(100);
    assert.equal(await ctlVisible(), false, 'çıkış animasyonundan sonra ayar penceresi gizlenir');
    const hidAfter = await app.evaluate(() => globalThis.__ctlHidAfter);
    assert.ok(hidAfter >= 200, `pencere çıkış animasyonunu beklemeden gizlendi (${hidAfter} ms)`);
  } finally {
    await app.evaluate(({ app: a }) => a.quit()).catch(() => {});
    await app.close().catch(() => {});
    await sleep(500);
    for (const d of [dir, home, extra]) try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }); } catch { /* Electron alt süreçleri geçici klasörü geç bırakabilir; temizlik testin konusu değil */ }
  }
});
