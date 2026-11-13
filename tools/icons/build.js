// Masaüstü klasörü ve Geri Dönüşüm Kutusu simgelerini üretir: `npm run icons`.
// tools/icons/icons.html'deki SVG'ler Electron'da her boyutta tuvale çizilir, PNG'ler .ico'ya paketlenir.
// Çıktı: assets/simgeler/<tarz>/{klasor,cop-bos,cop-dolu}.ico ve ayar penceresi için ui/img/simge/<tarz>.png.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const SIZES = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256];
const NAMES = { folder: 'klasor', bin: 'cop-bos', binFull: 'cop-dolu' };

// PNG sıkıştırılmış girişlerle .ico (Windows Vista ve sonrası her boyutta okur).
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let off = head.length;
  pngs.forEach(([size, buf], i) => {
    const e = 6 + i * 16;
    head.writeUInt8(size >= 256 ? 0 : size, e); head.writeUInt8(size >= 256 ? 0 : size, e + 1);
    head.writeUInt8(0, e + 2); head.writeUInt8(0, e + 3);
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(buf.length, e + 8); head.writeUInt32LE(off, e + 12);
    off += buf.length;
  });
  return Buffer.concat([head, ...pngs.map(([, b]) => b)]);
}

app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, width: 800, height: 600 });
  await w.loadFile(path.join(__dirname, 'icons.html'), { search: 'build' });
  const out = await w.webContents.executeJavaScript(`window.render(${JSON.stringify(SIZES)})`);
  const prevDir = path.join(ROOT, 'ui', 'img', 'simge');
  fs.mkdirSync(prevDir, { recursive: true });
  for (const [style, parts] of Object.entries(out)) {
    const dir = path.join(ROOT, 'assets', 'simgeler', style);
    fs.mkdirSync(dir, { recursive: true });
    for (const [part, bySize] of Object.entries(parts)) {
      const pngs = SIZES.map((s) => [s, Buffer.from(bySize[s].split(',')[1], 'base64')]);
      fs.writeFileSync(path.join(dir, `${NAMES[part]}.ico`), ico(pngs));
    }
    // Önizleme: klasör + boş kutu + dolu kutu yan yana (96 px).
    const url = await w.webContents.executeJavaScript(`(async () => {
      const c = document.createElement('canvas'); c.width = 300; c.height = 96;
      const g = c.getContext('2d');
      let x = 0;
      for (const p of ['folder', 'bin', 'binFull']) {
        const img = new Image(); img.src = ${JSON.stringify('')} + (${JSON.stringify(out)})[${JSON.stringify(style)}][p][96]; await img.decode();
        g.drawImage(img, x, 0, 96, 96); x += 102;
      }
      return c.toDataURL('image/png');
    })()`);
    fs.writeFileSync(path.join(prevDir, `${style}.png`), Buffer.from(url.split(',')[1], 'base64'));
    console.log('ok', style);
  }
  app.quit();
});
