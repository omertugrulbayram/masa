// Pano kartı (3.81): Ctrl+Alt+V → panodaki resim, link ya da yazı masaüstündeki Pano kartına iğnelenir.
// Resimler userData\pano\<id>.png (en çok 1600 px) + kart için küçük önizleme (ayrı kanaldan, yalnız değişince).
// Tıklayınca: link tarayıcıda açılır (yalnız http/https), resim varsayılan görüntüleyicide, yazı panoya geri kopyalanır.
// Kâğıtlar store.PIN_DAYS gün sonra kendiliğinden kalkar (saatte bir bakılır).
const { clipboard, shell, nativeImage, globalShortcut } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const store = require('../store');

function createPano(ctx) {
  const dir = () => ctx.userFile('pano');
  const file = (id) => path.join(dir(), `${id}.png`);
  const thumbs = new Map(); // id → dataURL
  let sent = '';

  function thumbOf(id) {
    if (thumbs.has(id)) return thumbs.get(id);
    try {
      const img = nativeImage.createFromPath(file(id));
      if (img.isEmpty()) return '';
      const { width, height } = img.getSize();
      const k = Math.min(1, 320 / Math.max(width, height));
      const url = img.resize({ width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)), quality: 'good' }).toDataURL();
      thumbs.set(id, url);
      return url;
    } catch { return ''; }
  }
  function sendImages(force = false) {
    const map = Object.fromEntries((ctx.data.pins || []).filter((p) => p.kind === 'image').map((p) => [p.id, thumbOf(p.id)]));
    const text = JSON.stringify(Object.keys(map));
    if (!force && text === sent) return;
    sent = text;
    ctx.send('panels', 'pano:images', map);
  }
  function forget(list) {
    for (const p of list) if (p.kind === 'image') { thumbs.delete(p.id); try { fs.unlinkSync(file(p.id)); } catch { /* yok */ } }
  }
  function changed() { ctx.persist(); ctx.pushState(); sendImages(); }

  // Panodaki resim (Electron 44: eşzamansız clipboard.read() + ClipboardItem; image/png'si olan ilk öğe).
  async function readImage() {
    try {
      for (const item of await clipboard.read()) {
        const type = item.types.find((t) => /^image\/(png|jpeg|bmp|gif|webp)$/.test(t));
        if (!type) continue;
        const blob = await item.getType(type);
        const img = nativeImage.createFromBuffer(Buffer.from(await blob.arrayBuffer()));
        if (!img.isEmpty()) return img;
      }
    } catch (e) { ctx.log(`pano okunamadı: ${e.message}`); }
    return null;
  }

  // Panodakini iğneler. Resim önce (ekran görüntüsü), sonra yazı/link.
  let busy = false;
  async function capture() {
    if (busy) return { ok: false };
    busy = true;
    try { return await grab(); } finally { busy = false; }
  }
  async function grab() {
    const id = crypto.randomUUID();
    let pin = null;
    const img = await readImage();
    if (img) {
      const { width, height } = img.getSize();
      const k = Math.min(1, 1600 / Math.max(width, height));
      const out = k < 1 ? img.resize({ width: Math.round(width * k), height: Math.round(height * k), quality: 'best' }) : img;
      fs.mkdirSync(dir(), { recursive: true });
      fs.writeFileSync(file(id), out.toPNG());
      pin = { kind: 'image' };
    } else pin = store.pinFromText(await clipboard.readText().catch(() => ''));
    if (!pin) { ctx.notify('Pano boş', 'Önce bir link, yazı ya da resim kopyala, sonra Ctrl+Alt+V.'); return { ok: false }; }
    const { dropped } = store.addPin(ctx.data, pin, id);
    forget(dropped);
    ctx.log(`pano: ${pin.kind} iğnelendi`);
    changed();
    return { ok: true, kind: pin.kind };
  }

  async function open(id) {
    const p = (ctx.data.pins || []).find((x) => x.id === id);
    if (!p) return;
    const sh = global.__masaShell || shell; // testler yakalar
    if (p.kind === 'link' && /^https?:\/\//i.test(p.url)) await sh.openExternal(p.url);
    else if (p.kind === 'image') { const err = await sh.openPath(file(p.id)); if (err) ctx.notify('Açılamadı', 'Resim dosyası bulunamadı.'); }
    else if (p.kind === 'text') { await clipboard.writeText(p.text); ctx.notify('Kopyalandı', 'Yazı panoya geri kopyalandı, istediğin yere yapıştırabilirsin.'); }
  }

  function remove(id) { forget(store.removePin(ctx.data, String(id))); changed(); }
  // Kartın "Temizle" düğmesi: bütün kâğıtlar (kart boşalınca kendiliğinden gizlenir).
  function clear() { forget(ctx.data.pins || []); ctx.data.pins = []; changed(); }

  // Kısayol yalnız kart açıkken kayıtlı (kart gizlenince Ctrl+Alt+V başka uygulamalara kalır).
  let key = null, registered = false;
  const enabled = () => !(ctx.data.settings.hidden || []).includes('pano');
  function syncKey() {
    if (!key) return;
    const want = enabled();
    if (want === registered) return;
    if (want) {
      registered = globalShortcut.register(key, capture);
      if (!registered) ctx.log(`${key} başka bir uygulamada kayıtlı; pano kartına iğneleme kısayolu çalışmaz`);
    } else { globalShortcut.unregister(key); registered = false; }
  }
  function setKey(k) { key = k; syncKey(); }

  // Süresi dolanlar ve kayıtta olmayan artık resim dosyaları.
  function prune() {
    const gone = store.prunePins(ctx.data);
    forget(gone);
    try {
      const keep = new Set((ctx.data.pins || []).filter((p) => p.kind === 'image').map((p) => `${p.id}.png`));
      for (const f of fs.readdirSync(dir())) if (!keep.has(f)) { try { fs.unlinkSync(path.join(dir(), f)); } catch { /* kilitli */ } }
    } catch { /* klasör yok */ }
    if (gone.length) changed();
  }

  return { capture, open, remove, clear, prune, setKey, syncKey, sendImages: () => sendImages(true) };
}

module.exports = { createPano };
