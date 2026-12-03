// Masa özeti: hafta, ay ya da yıl. Hesap store.recap'te; kart ayar penceresinde çizilir (ui/recap.js),
// PNG olarak %APPDATA%\Masa\ozetler\ içine kaydedilir ya da panoya kopyalanır.
// Yeni hafta / yeni ay başlayınca bir kez bildirim gelir; tıklayınca ayar penceresinde o özet açılır.
const { clipboard, nativeImage, shell, ClipboardItem } = require('electron');
const fs = require('fs');
const path = require('path');
const store = require('../store');

const PERIOD_IDS = { week: 'rcpWeek', lastweek: 'rcpLastweek', month: 'rcpMonth', lastmonth: 'rcpLastmonth', year: 'rcpYear' };

function createRecap(ctx) {
  const dir = () => ctx.userFile('ozetler');

  // Yıl özetinde yılın pikselleri de çizilir (ruh hâli / odak / ekran süresi, gün gün).
  const get = (period) => {
    const p = period in store.RECAP_PERIODS ? period : 'week';
    const r = store.recap(ctx.data, p);
    if (p === 'year') r.pixels = store.yearPixels(ctx.data).days.map((d) => [d.mood, d.focus, d.secs, d.future ? 1 : 0, d.day]);
    return r;
  };

  const image = (bytes) => {
    if (!(bytes instanceof Uint8Array) && !Buffer.isBuffer(bytes)) return null;
    const img = nativeImage.createFromBuffer(Buffer.from(bytes));
    return img.isEmpty() ? null : img;
  };

  function save(key, bytes) {
    if (!/^\d{4}(-\d\d|-H\d\d)?$/.test(String(key))) return { ok: false, error: 'Geçersiz dönem.' };
    if (!image(bytes)) return { ok: false, error: 'Resim boş.' };
    try {
      fs.mkdirSync(dir(), { recursive: true });
      const file = path.join(dir(), `ozet-${key}.png`);
      fs.writeFileSync(file, Buffer.from(bytes));
      ctx.log(`özet yazıldı: ${path.basename(file)}`);
      shell.showItemInFolder(file);
      return { ok: true, name: path.basename(file) };
    } catch (e) {
      ctx.log(`özet yazılamadı: ${e.message}`);
      return { ok: false, error: 'Kaydedilemedi.' };
    }
  }

  // Electron 44: pano eşzamansız, ClipboardItem ile (eski clipboard.writeImage yok).
  async function copy(bytes) {
    const img = image(bytes);
    if (!img) return { ok: false, error: 'Resim boş.' };
    try {
      await clipboard.write([new ClipboardItem({ 'image/png': new Blob([img.toPNG()], { type: 'image/png' }) })]);
      return { ok: true };
    } catch (e) { ctx.log(`özet panoya kopyalanamadı: ${e.message}`); return { ok: false, error: 'Kopyalanamadı.' }; }
  }

  function check() {
    for (const due of store.recapDue(ctx.data)) {
      ctx.persist();
      const what = due.period === 'lastweek' ? 'Geçen haftanın' : 'Geçen ayın';
      ctx.notify(`${what} Masa özeti hazır`, `${due.label}: ekran süren, odak turların ve en çok dinlediğin şarkılar. Görmek için tıkla.`,
        () => ctx.windows.openControl(`recap#${PERIOD_IDS[due.period]}`));
    }
  }

  return { get, save, copy, check };
}

module.exports = { createRecap, PERIOD_IDS };
