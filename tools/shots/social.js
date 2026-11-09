// GitHub paylaşım görseli: docs/img/sosyal.png (1280×640). Masaüstü görüntüsü + ad, masaustu.jpg'den üretilir.
// GitHub'a elle yüklenir: Settings → General → Social preview.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const url = (...p) => pathToFileURL(path.join(ROOT, ...p)).href;
const face = (w, sub, range = '') => `@font-face{font-family:Outfit;font-weight:${w};src:url(${url('ui', 'fonts', `outfit-${sub}-${w}-normal.woff2`)});${range}}`;
const ext = 'unicode-range:U+0100-02BA;';

const html = `<!doctype html><meta charset="utf-8"><style>
${[300, 600].map((w) => face(w, 'latin') + face(w, 'latin-ext', ext)).join('')}
*{margin:0;box-sizing:border-box}
body{width:1280px;height:640px;overflow:hidden;background:#0d0f19;position:relative;font-family:Outfit,sans-serif;color:#f3f4fa}
img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:right center}
.fade{position:absolute;inset:0;background:linear-gradient(90deg,#0b0d16 0,rgba(11,13,22,.92) 34%,rgba(11,13,22,.25) 62%,rgba(11,13,22,0) 76%)}
.t{position:absolute;left:72px;top:50%;transform:translateY(-50%);width:560px}
h1{font-size:128px;font-weight:600;letter-spacing:-3px;line-height:1}
p{font-size:35px;font-weight:300;line-height:1.28;margin-top:20px;color:#dcdcf0}
small{display:block;font-size:22px;font-weight:300;margin-top:30px;color:#b9b6ff}
</style><img src="${url('docs', 'img', 'masaustu.jpg')}" alt=""><div class="fade"></div>
<div class="t"><h1>Masa</h1><p>Windows masaüstün için cam kartlar ve yaşayan duvar kağıtları</p><small>Ücretsiz · Açık kaynak · Hesap gerekmez</small></div>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 640 } });
  // Yerel görsel ve yazı tipleri yalnız file:// sayfadan yüklenebilir.
  const file = path.join(os.tmpdir(), `masa-sosyal-${process.pid}.html`);
  fs.writeFileSync(file, html);
  await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(ROOT, 'docs', 'img', 'sosyal.png') });
  fs.rmSync(file);
  await browser.close();
})();
