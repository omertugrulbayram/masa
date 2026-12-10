// Kendi fotoğrafın: duvar kağıdı tarzı "foto" ve pixel odadaki poster.
// Seçilen resim userData\foto.png olarak (uzun kenarı en çok 1600 px) saklanır; sayfalara küçültülmüş PNG baytları
// gider, pixelleştirme sayfada (ui/photo.js) yapılır. Yol hiçbir zaman sayfadan alınmaz: dosya seçme penceresi burada.
const { dialog, nativeImage } = require('electron');
const fs = require('fs');
const store = require('../store');

const KEEP_PX = 1600; // diskte saklanan
const SEND_PX = 720; // sayfaya giden (duvar kağıdında en çok 320 blok, poster 9 piksel)
const EXTS = ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif'];

function fit(img, max) {
  const { width, height } = img.getSize();
  if (Math.max(width, height) <= max) return img;
  return img.resize(width >= height ? { width: max, quality: 'best' } : { height: max, quality: 'best' });
}

function createPhoto(ctx) {
  const file = () => ctx.userFile('foto.png');
  let cache = null;

  // Dosyadan fotoğrafı alır; duvar kağıdını fotoğrafa geçirir.
  function use(src) {
    const img = nativeImage.createFromPath(src);
    if (img.isEmpty()) return { ok: false, error: 'Bu dosya açılamadı. JPG ya da PNG bir fotoğraf dene.' };
    try { fs.writeFileSync(file(), fit(img, KEEP_PX).toPNG()); } catch (e) {
      ctx.log(`fotoğraf yazılamadı: ${e.message}`);
      return { ok: false, error: 'Fotoğraf kaydedilemedi.' };
    }
    const s = ctx.data.settings;
    s.photo = store.cleanPhoto({ id: Date.now().toString(36) }, s.photo);
    s.wallStyle = 'foto';
    cache = null;
    ctx.settings?.enableScene();
    ctx.persist();
    ctx.pushState();
    return { ok: true };
  }

  async function pick() {
    const owner = ctx.win.control && !ctx.win.control.isDestroyed() ? ctx.win.control : undefined;
    const res = await dialog.showOpenDialog(owner, {
      title: 'Bir fotoğraf seç', properties: ['openFile'], filters: [{ name: 'Fotoğraf', extensions: EXTS }],
    });
    if (res.canceled || !res.filePaths[0]) return { ok: false, canceled: true };
    return use(res.filePaths[0]);
  }

  // Sayfalar için küçültülmüş PNG baytları (fotoğraf yoksa null).
  function get() {
    const id = ctx.data.settings.photo?.id;
    if (!id) return null;
    if (cache?.id === id) return cache.bytes;
    const img = nativeImage.createFromPath(file());
    if (img.isEmpty()) return null;
    cache = { id, bytes: fit(img, SEND_PX).toPNG() };
    return cache.bytes;
  }

  function remove() {
    try { fs.unlinkSync(file()); } catch {}
    const s = ctx.data.settings;
    s.photo = store.cleanPhoto({ id: '', poster: false }, s.photo);
    if (s.wallStyle === 'foto') s.wallStyle = store.LOOKS.wallStyle[0];
    cache = null;
    ctx.persist();
    ctx.pushState();
    return { ok: true };
  }

  return { pick, use, get, remove };
}

module.exports = { createPhoto };
