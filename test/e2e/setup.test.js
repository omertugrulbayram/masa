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
    // Ayar penceresinin genişliği (Görünüm önizlemesi açıkken 980, değilken 340).
    const ctlWidth = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('index.html')).getBounds().width);
    // Ölçekli ekranda DIP genişliği ±2 px yuvarlanabilir.
    const widthIs = async (w) => { for (let i = 0; i < 30 && Math.abs((await ctlWidth()) - w) > 2; i++) await new Promise((r) => setTimeout(r, 100)); return Math.abs((await ctlWidth()) - w) <= 2; };
    await page.waitForSelector('#setup:not([hidden])', { timeout: 20000 });
    await shot(page, '1-hosgeldin');

    await page.fill('#sCity', 'Ankara');
    await page.click('#sNext');
    await page.waitForSelector('.step[data-step="2"]:not([hidden])', { timeout: 20000 });
    await page.check('#sSchool input[value="subu-2026-27"]');
    await shot(page, '2-ogrenci');
    await page.click('#sNext');
    await page.waitForSelector('#sTeams label', { timeout: 20000 });
    await shot(page, '3-takimlar');
    // Varsayılan listeden (milli takım + 4 büyükler) Trabzonspor'u çıkar.
    await page.uncheck('#sTeams input[value="997"]');
    await page.click('#sNext');
    // Görünüm: kutucuklar önizlemeli; seçim hemen kaydedilir.
    await page.waitForSelector('#sLooks .look[data-key="wallStyle"][data-id="ebru"]', { timeout: 20000 });
    assert.ok(await page.$eval('#sLooks .look[data-key="wallStyle"][data-id="ipek"]', (t) => t.classList.contains('on')), 'varsayılan tarz seçili');
    assert.ok(await page.$eval('#sLooks .look[data-key="roomView"][data-id="deniz"] canvas', (c) => c.width > 0), 'oda önizlemesi çizildi');
    for (const [key, id] of [['wallStyle', 'ebru'], ['theme', 'lavender'], ['roomView', 'istanbul'], ['roomColor', 'nane'], ['catCoat', 'sarman']]) {
      await page.click(`#sLooks .look[data-key="${key}"][data-id="${id}"]`);
      await page.waitForSelector(`#sLooks .look.on[data-key="${key}"][data-id="${id}"]`, { timeout: 10000 });
    }
    // Görünüm adımında pencere genişler, solda önizleme; üzerine gelinen seçenek önizlemede denenir.
    await page.waitForSelector('#lookPreview:not([hidden])');
    assert.ok(await widthIs(980), 'görünüm adımında pencere genişler');
    await page.waitForFunction(() => window.innerWidth > 900, null, { timeout: 5000 }).catch(() => {});
    assert.ok(await page.evaluate(() => window.innerWidth) > 900, 'sayfa da genişler (önizleme görünür)');
    await page.hover('#sLooks .look[data-key="font"][data-id="caveat"]');
    await page.waitForFunction(() => /Caveat/.test(document.getElementById('lpCards').style.fontFamily));
    await shot(page, '4-gorunum');
    await page.click('#sNext');
    await page.waitForSelector('#lookPreview', { state: 'hidden' });
    assert.ok(await widthIs(340), 'sonraki adımda pencere eski boyuna döner');
    await page.uncheck('#sDeals');
    assert.equal(await page.isChecked('#sLayout'), true, 'düzen modu varsayılan önerilir');
    await page.uncheck('#sLayout'); // bu test ders akışını dener (düzen modu scene.test.js'te)
    await shot(page, '5-neler');
    await page.click('#sNext');
    await page.waitForSelector('#setup', { state: 'hidden' });

    let d = data();
    assert.equal(d.onboarded, true);
    assert.equal(d.settings.city.name, 'Ankara');
    assert.equal(d.academic.preset, 'subu-2026-27');
    assert.deepEqual([...d.settings.teams].sort(), ['1895', '432', '436', '465']);
    assert.equal(d.settings.deals, false);
    assert.deepEqual([d.settings.wallStyle, d.settings.theme, d.settings.roomView, d.settings.roomColor, d.settings.catCoat], ['ebru', 'lavender', 'istanbul', 'nane', 'sarman']);
    assert.equal(d.settings.lockImage, false, 'kilit ekranı resmi sorulmadan açılmaz');
    assert.ok(!d.settings.hidden.includes('classes'));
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
    await page.click('#evAdd summary');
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

    // Görünüm: Ayarlar → Görünüm → kutucuk; kaydedilir (tepsi menüsü de bu sırada yeniden kurulur). Bilinmeyen seçenek reddedilir.
    await page.click('#gear');
    await page.waitForSelector('#settings:not([hidden])');
    await page.click('#looksOpen');
    assert.ok(await widthIs(980), 'Görünüm ekranı önizlemeyle açılır');
    await page.waitForSelector('#looks:not([hidden]) .look[data-key="theme"][data-id="ocean"]');
    assert.equal(await page.isVisible('#settings'), false, 'görünüm ekranı ayarların yerine açılır');
    await page.click('#looks .look[data-key="theme"][data-id="ocean"]');
    await page.click('#looks .look[data-key="wallStyle"][data-id="pixel"]');
    for (let i = 0; i < 40 && data().settings.wallStyle !== 'pixel'; i++) await new Promise((r) => setTimeout(r, 100));
    assert.equal(data().settings.theme, 'ocean');
    assert.equal(data().settings.wallStyle, 'pixel');
    await page.waitForSelector('#looks .look.on[data-key="wallStyle"][data-id="pixel"]');
    assert.equal(await page.$$eval('#looks .look.on[data-key="wallStyle"]', (l) => l.length), 1, 'grupta tek seçili');
    // Oda kutucukları kendi seçeneklerini çizer: iki farklı oda rengi farklı görünür.
    const px = (id) => page.$eval(`#looks .look[data-key="roomColor"][data-id="${id}"] canvas`, (c) => c.toDataURL());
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
    await page.waitForSelector('#looks .look.on[data-key="clockStyle"][data-id="flip"]');
    // Masaüstü kartları yeni tarzı, yazıyı ve müzik kartı görünümünü aldı.
    const scene = app.windows().find((p) => p.url().includes('scene.html'));
    await scene.waitForFunction(() => document.body.classList.contains('card-pixel') && document.body.classList.contains('font-lora'));
    assert.equal(await scene.$eval('#music', (m) => m.dataset.look), 'kaset');
    assert.equal(await scene.evaluate(() => document.body.style.getPropertyValue('--ga')), '0.55');
    await shot(page, '8-kod');
    await page.click('#closeLooks');
    assert.ok(await widthIs(340), 'Bitti deyince pencere daralır');
    await page.waitForSelector('#settings:not([hidden])');
    const log = fs.existsSync(path.join(dir, 'yardimci.log')) ? fs.readFileSync(path.join(dir, 'yardimci.log'), 'utf8') : '';
    assert.doesNotMatch(log, /uncaught|unhandled|TypeError|ReferenceError/i);
  } finally {
    await app.evaluate(({ app: a }) => a.quit()).catch(() => {});
    await app.close().catch(() => {});
    await new Promise((r) => setTimeout(r, 500));
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  }
});
