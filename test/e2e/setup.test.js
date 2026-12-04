// İlk açılış sihirbazı + ders ve takvim düzenleme, uçtan uca. Boş geçici veri klasörüyle açılır.
// Tıklama/yazma Playwright ile sayfanın içine gider (masaüstü odağını almaz). MASA_SHOTS=<klasör> verilirse
// her adımın ekran görüntüsü oraya kaydedilir. Şehir adımı internet ister (open-meteo).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');
const store = require('../../store');

const ROOT = path.join(__dirname, '..', '..');
const SHOTS = process.env.MASA_SHOTS || '';

test('ilk açılış sihirbazı, ders ve takvim ekleme', { timeout: 120000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-e2e-'));
  const data = () => JSON.parse(fs.readFileSync(path.join(dir, 'veri.json'), 'utf8'));
  const app = await electron.launch({ args: ['.'], cwd: ROOT, env: { ...process.env, MASA_DATA_DIR: dir } });
  const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }); };
  try {
    let page = null;
    for (let i = 0; i < 80 && !page; i++) {
      page = app.windows().find((p) => p.url().includes('index.html')) || null;
      if (!page) await new Promise((r) => setTimeout(r, 250));
    }
    assert.ok(page, 'ayar penceresi yok');
    // Ayar penceresi büyük bir ekran: kart sütununun solunda, çalışma alanının içinde.
    const ctl = await app.evaluate(({ BrowserWindow, screen }) => {
      const b = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('index.html')).getBounds();
      return { b, a: screen.getPrimaryDisplay().workArea };
    });
    // Küçük ekranda (GitHub'ın Windows makinesi 1024×720) pencere en az CONTROL_MIN_W = 640 px olur.
    assert.ok(ctl.b.width >= 640 && ctl.b.height >= Math.min(560, ctl.a.height - 40), `ayar penceresi küçük: ${JSON.stringify(ctl)}`);
    assert.ok(ctl.b.x >= ctl.a.x && ctl.b.y >= ctl.a.y && ctl.b.x + ctl.b.width <= ctl.a.x + ctl.a.width && ctl.b.y + ctl.b.height <= ctl.a.y + ctl.a.height, `ekrandan taşıyor: ${JSON.stringify(ctl)}`);
    await page.waitForSelector('#setup:not([hidden])', { timeout: 20000 });
    // Karşılama: canlı pixel sahne + şehir.
    await page.waitForFunction(() => document.getElementById('sScene').width > 0, null, { timeout: 15000 });
    await shot(page, '1-hosgeldin');

    // Şehir: 81 il listesi, yazdıkça süzülür ("sa" → Sakarya, Samsun önce); Enter ilk öneriyi seçer.
    await page.click('#sCity');
    await page.waitForSelector('#sCityList:not([hidden]) li');
    assert.equal(await page.$$eval('#sCityList li', (l) => l.length), 81);
    await page.fill('#sCity', 'sa');
    const sa = await page.$$eval('#sCityList li', (l) => l.map((x) => x.textContent));
    assert.deepEqual(sa.slice(0, 2), ['Sakarya', 'Samsun']);
    await page.fill('#sCity', 'ank');
    await page.press('#sCity', 'Enter');
    assert.equal(await page.inputValue('#sCity'), 'Ankara');
    assert.equal(await page.isVisible('#sCityList'), false);
    // Şehir internetten aranır (open-meteo); GitHub'ın makinesinde istek ara sıra hata verir ya da takılır:
    // hata yazısı çıkarsa ya da 20 sn'de geçilmezse üç kez yeniden denenir.
    // İstek 20 sn'den uzun sürüp sonra biterse ikinci adıma kendisi geçer: yeniden basmadan önce adıma bakılır.
    const onStep2 = () => page.isVisible('.step[data-step="2"]:not([hidden])');
    for (let i = 0; ; i++) {
      if (await onStep2()) break;
      await page.waitForFunction(() => !document.getElementById('sNext').disabled, null, { timeout: 30000 }).catch(() => {});
      if (await onStep2()) break;
      await page.click('#sNext');
      const ok = await page.waitForSelector('.step[data-step="2"]:not([hidden])', { timeout: 20000 }).then(() => true, () => false);
      if (ok) break;
      const err = await page.textContent('#sCityErr').catch(() => '');
      if (i >= 3) assert.fail(`şehir adımı geçilmedi: "${err}"`);
    }
    await page.waitForFunction(() => !document.querySelector('#setup .step.leave'), null, { timeout: 5000 }).catch(() => {});
    // Seçim kartları: öğrenci (okul seçimi açılır), maç (takım listesi açılır), müzik varsayılan açık.
    assert.equal(await page.getAttribute('#sMusicPick', 'aria-pressed'), 'true');
    assert.equal(await page.isVisible('#sStudentMore'), false);
    await page.click('#sStudent');
    await page.selectOption('#sSchool', 'subu-2026-27');
    await page.click('#sFootball');
    await page.waitForSelector('#sTeams label', { timeout: 20000 });
    // Varsayılan listeden (milli takım + 4 büyükler) Trabzonspor'u çıkar.
    await page.uncheck('#sTeams input[value="997"]');
    await shot(page, '2-sen');
    await page.click('#sNext');
    // Kart seçimi: örnekli kartlar; yeni kullanıcıda varsayılanlar seçili (hava, tarihler…), piyasa seçili değil.
    await page.waitForSelector('.step[data-step="3"]:not([hidden]) .cpick[data-id="fx"]', { timeout: 20000 });
    assert.equal(await page.getAttribute('.cpick[data-id="weather"]', 'aria-pressed'), 'true');
    assert.equal(await page.getAttribute('.cpick[data-id="fx"]', 'aria-pressed'), 'false');
    await page.click('.cpick[data-id="fx"]');
    await page.click('.cpick[data-id="tasks"]');
    assert.equal(await page.getAttribute('.cpick[data-id="fx"]', 'aria-pressed'), 'true');
    await shot(page, '3-kartlar');
    await page.click('#sNext');
    // Görünüm: 4 hazır görünüm, önizlemeli; tıklayınca hemen uygulanır.
    await page.waitForSelector('.preset[data-id="kamp"]', { timeout: 20000 });
    assert.equal(await page.$$eval('.preset', (l) => l.length), 4);
    await page.waitForFunction(() => document.querySelector('.preset[data-id="kamp"] .pv-room').width > 0, null, { timeout: 10000 });
    await page.click('.preset[data-id="kamp"]');
    await page.waitForSelector('.preset.on[data-id="kamp"]');
    for (let i = 0; i < 40 && data().settings.pixelScene !== 'kamp'; i++) await new Promise((r) => setTimeout(r, 100));
    assert.deepEqual([data().settings.wallStyle, data().settings.pixelScene], ['yildiz', 'kamp']);
    // Geri oda: sonraki adımlar (oda rengi kutucukları) odayla çalışır.
    await page.click('.preset[data-id="oda"]');
    await page.waitForSelector('.preset.on[data-id="oda"]');
    await shot(page, '4-gorunum');
    await page.click('#sNext');
    await page.waitForSelector('.step[data-step="5"]:not([hidden])', { timeout: 20000 });
    await shot(page, '5-hazir');

    let d = data();
    assert.equal(d.onboarded, true);
    assert.equal(d.settings.city.name, 'Ankara');
    assert.equal(d.academic.preset, 'subu-2026-27');
    assert.deepEqual([...d.settings.teams].sort(), ['1895', '432', '436', '465']);
    assert.equal(d.settings.deals, false);
    assert.deepEqual([d.settings.wallStyle, d.settings.pixelScene, d.settings.pixel], ['ipek', 'oda', true]);
    assert.equal(d.settings.lockImage, false, 'kilit ekranı resmi sorulmadan açılmaz');
    assert.equal(d.settings.lockClock, false, 'kilit saati sorulmadan açılmaz');
    assert.ok(!d.settings.hidden.includes('classes'));
    assert.ok(d.settings.hidden.includes('sys'), 'seçilmeyen kart gizli');
    assert.ok(!d.settings.hidden.includes('fx'), 'seçilen piyasa kartı açık');
    assert.ok(d.settings.hidden.includes('tasks'), 'seçimi kaldırılan yapılacaklar gizli');
    await page.click('#sNext');
    await page.waitForSelector('#setup', { state: 'hidden' });
    // Öğrenci: Ders sekmesi açık, ders ekleme formu açık.
    assert.equal(await page.isVisible('#paneClasses'), true);
    assert.equal(await page.isVisible('#clsForm'), true);

    // Ders ekle (hatalı, sonra doğru), ikinci ders, sil.
    await page.fill('#clsName', 'Web Güvenliği');
    await page.selectOption('#clsDay', '2');
    await page.fill('#clsStart', '11:00');
    await page.fill('#clsEnd', '10:00');
    await page.click('#clsForm button[type=submit]');
    await page.waitForSelector('#clsErr:not([hidden])');
    assert.match(await page.textContent('#clsErr'), /Bitiş/);
    await page.fill('#clsEnd', '12:50');
    await page.fill('#clsRoom', 'A-109');
    await page.click('#clsForm button[type=submit]');
    await page.waitForFunction(() => document.querySelectorAll('#clsWeek li').length === 1);
    await page.fill('#clsName', 'İngilizce');
    await page.selectOption('#clsDay', '3');
    await page.fill('#clsStart', '07:00');
    await page.fill('#clsEnd', '10:50');
    await page.check('#clsOnline');
    await page.click('#clsForm button[type=submit]');
    await page.waitForFunction(() => document.querySelectorAll('#clsWeek li').length === 2);
    await shot(page, '5-program');
    d = data();
    assert.deepEqual(d.schedule.map((c) => [c.day, c.start, c.name, c.online]), [[2, '11:00', 'Web Güvenliği', false], [3, '07:00', 'İngilizce', true]]);
    assert.ok(['guz-2026', 'bahar-2027'].includes(d.scheduleTerm), d.scheduleTerm);
    await page.hover('#clsWeek li >> nth=1');
    await page.click('#clsWeek li >> nth=1 >> .del');
    await page.waitForFunction(() => document.querySelectorAll('#clsWeek li').length === 1);

    // Takvim: hazır takvime olay ekleyince "kendi takvimim"e döner.
    await page.click('.seg.sub button[data-sub="Cal"]');
    assert.equal(await page.inputValue('#calPreset'), 'subu-2026-27');
    await page.fill('#evName', 'Proje teslimi');
    await page.selectOption('#evKind', 'other');
    await page.fill('#evFrom', '2026-12-15');
    await page.click('#evForm button[type=submit]');
    await page.waitForFunction(() => [...document.querySelectorAll('#cal li .n')].some((n) => n.textContent === 'Proje teslimi'));
    assert.equal(await page.inputValue('#calPreset'), 'custom');
    await shot(page, '6-takvim');
    d = data();
    assert.equal(d.academic.preset, 'custom');
    assert.ok(d.academic.events.some((e) => e.name === 'Proje teslimi' && e.from === '2026-12-15' && e.to === '2026-12-15'));

    // Ayarlar açıkken masaüstü kartları yerinde kalır (eskiden kenara çekiliyordu).
    const scene = app.windows().find((p) => p.url().includes('scene.html'));
    assert.equal(await scene.evaluate(() => document.body.classList.contains('away')), false, 'ayarlar açıkken kartlar çekilmemeli');
    // Ayar penceresi ekranın sol yarısında biter ve hiçbir kartın (yan sütun dahil) üstüne binmez.
    const lay = await app.evaluate(async ({ BrowserWindow, screen, ipcMain }) => {
      const get = (u) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(u));
      BrowserWindow.prototype.show = BrowserWindow.prototype.showInactive; // test odağı almasın
      BrowserWindow.prototype.focus = () => {};
      ipcMain.emit('control:hide', {});
      await new Promise((r) => setTimeout(r, 400));
      ipcMain.emit('control:toggle', {}); // yeniden açılınca güncel kart yerleriyle konumlanır
      await new Promise((r) => setTimeout(r, 400));
      const scene = get('scene.html');
      const rects = await scene.webContents.executeJavaScript('[...document.querySelectorAll(".glass")].map((c) => c.getBoundingClientRect()).filter((r) => r.width > 4 && r.height > 4).map((r) => r.left)');
      return { ctl: get('index.html').getBounds(), sx: scene.getBounds().x, a: screen.getPrimaryDisplay().workArea, lefts: rects };
    });
    const ctlRight = lay.ctl.x + lay.ctl.width;
    assert.ok(ctlRight <= lay.a.x + lay.a.width / 2 + 1 || lay.ctl.width <= 641, `ayar penceresi ortayı geçiyor: ${JSON.stringify(lay)}`);
    // Kartların solunda yer varsa pencere kartlara binmez; yoksa (küçük ekran, ör. 1024 px) en küçük boyuta (640) iner.
    const room = lay.sx + Math.min(...lay.lefts) - lay.a.x;
    if (room >= 640 + 28) assert.ok(lay.lefts.every((l) => lay.sx + l >= ctlRight), `ayar penceresi bir kartın üstüne biniyor: ${JSON.stringify(lay)}`);
    else assert.ok(lay.ctl.width <= 641, `yer yokken pencere küçülmedi: ${JSON.stringify(lay)}`);
    await page.waitForSelector('.nav.on');

    // Görünüm: soldaki menüden Görünüm → kutucuk; kaydedilir. Bilinmeyen seçenek reddedilir.
    await page.click('.nav[data-cat="looks"]');
    await page.waitForSelector('.cat[data-cat="looks"]:not([hidden]) .look[data-key="theme"][data-id="ocean"]');
    await page.waitForSelector('#lpSlotLooks #lookPreview:not([hidden])');
    assert.equal(await page.isVisible('#paneClasses'), false, 'tek bölüm görünür');
    await page.click('#looksBody .look[data-key="theme"][data-id="ocean"]');
    await page.click('#looksBody .look[data-key="wallStyle"][data-id="pixel"]');
    for (let i = 0; i < 40 && data().settings.wallStyle !== 'pixel'; i++) await new Promise((r) => setTimeout(r, 100));
    assert.equal(data().settings.theme, 'ocean');
    assert.equal(data().settings.wallStyle, 'pixel');
    await page.waitForSelector('#looksBody .look.on[data-key="wallStyle"][data-id="pixel"]');
    assert.equal(await page.$$eval('#looksBody .look.on[data-key="wallStyle"]', (l) => l.length), 1, 'grupta tek seçili');
    // Oda kutucukları kendi seçeneklerini çizer: iki farklı oda rengi farklı görünür.
    const px = (id) => page.$eval(`#looksBody .look[data-key="roomColor"][data-id="${id}"] canvas`, (c) => c.toDataURL());
    assert.notEqual(await px('mor'), await px('beton'));
    await shot(page, '7-gorunum-ayar');
    const bad = await page.evaluate(() => window.masa.setSetting('theme', 'yok-boyle-tema'));
    assert.equal(bad.ok, false);
    assert.equal(data().settings.theme, 'ocean');

    // Görünüm kodu: ekrandaki kod kayıtlı ayarların kodu; başka bir kodu yapıştırınca hepsi birden değişir.
    assert.equal(await page.textContent('#lookCode'), store.encodeLook(data().settings));
    const want = { ...data().settings, wallStyle: 'topo', theme: 'sand', roomView: 'col', cardStyle: 'pixel', font: 'lora', clockStyle: 'flip', musicStyle: 'kaset', cardAlpha: 55 };
    await page.fill('#lookCodeIn', 'yanlış kod');
    await page.click('#lookCodeForm button[type=submit]');
    await page.waitForSelector('#lookCodeErr:not([hidden])');
    await page.fill('#lookCodeIn', store.encodeLook(want).toLowerCase());
    await page.click('#lookCodeForm button[type=submit]');
    await page.waitForSelector('#lookCodeErr', { state: 'hidden' });
    for (let i = 0; i < 40 && data().settings.font !== 'lora'; i++) await new Promise((r) => setTimeout(r, 100));
    for (const key of ['wallStyle', 'theme', 'roomView', 'cardStyle', 'font', 'clockStyle', 'musicStyle', 'cardAlpha']) assert.equal(data().settings[key], want[key], key);
    await page.waitForSelector('#looksBody .look.on[data-key="clockStyle"][data-id="flip"]');
    // Masaüstü kartları yeni tarzı, yazıyı ve müzik kartı görünümünü aldı.
    await scene.waitForFunction(() => document.body.classList.contains('card-pixel') && document.body.classList.contains('font-lora'));
    assert.equal(await scene.$eval('#music', (m) => m.dataset.look), 'kaset');
    assert.equal(await scene.evaluate(() => document.body.style.getPropertyValue('--ga')), '0.55');
    await shot(page, '8-kod');

    // Kartlar bölümü: önizleme kapanır; takım listesi ayrı bir düğmeye gerek kalmadan açık gelir, seçim kaydedilir.
    await page.click('.nav[data-cat="cards"]');
    await page.waitForSelector('#lookPreview', { state: 'hidden' });
    await page.waitForSelector('#teams input[value="997"]', { timeout: 20000 });
    assert.equal(await page.isChecked('#teams input[value="432"]'), true, 'kayıtlı takım seçili gelir');
    await page.check('#teams input[value="997"]');
    for (let i = 0; i < 40 && !data().settings.teams.includes('997'); i++) await new Promise((r) => setTimeout(r, 100));
    assert.ok(data().settings.teams.includes('997'), 'takım seçimi kaydedilmedi');
    // Kart kapatma da aynı bölümde.
    await page.uncheck('.cat[data-cat="cards"] input[data-card="fx"]');
    for (let i = 0; i < 40 && !data().settings.hidden.includes('fx'); i++) await new Promise((r) => setTimeout(r, 100));
    assert.ok(data().settings.hidden.includes('fx'), 'kart gizlenmedi');
    // Tepsiden bir bölüme gidilebilir (pencere açıkken yalnız bölüm değişir).
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('index.html')).webContents.send('control:cat', 'general');
    });
    await page.waitForSelector('.cat[data-cat="general"]:not([hidden])');
    assert.equal(await page.textContent('#catTitle'), 'Genel');
    const log = fs.existsSync(path.join(dir, 'yardimci.log')) ? fs.readFileSync(path.join(dir, 'yardimci.log'), 'utf8') : '';
    assert.doesNotMatch(log, /uncaught|unhandled|TypeError|ReferenceError/i);
  } finally {
    await app.evaluate(({ app: a }) => a.quit()).catch(() => {});
    await app.close().catch(() => {});
    await new Promise((r) => setTimeout(r, 500));
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }); } catch { /* Electron alt süreçleri geçici klasörü geç bırakabilir; temizlik testin konusu değil */ }
  }
});
