// Gün sonu kartpostalı: her akşam 21:30'dan sonra (Masa açıksa ilk fırsatta) kartlar sayfası o günün küçük bir
// kartpostalını çizer: oda, tarih, hava, en çok dinlenen şarkı, odak, ekran süresi. PNG olarak
// %APPDATA%\Masa\kartpostallar\ içine yazılır. Pazar günü haftanın kartları tek kolajda birleşir.
// Günün şarkısı için çalan şarkı 30 saniyede bir sayılır (data.songDay, store.addSongTime).
const { nativeImage, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const store = require('../store');

const TICK_MS = 30000;

function createPostcard(ctx) {
  let asked = '';
  const dir = () => ctx.userFile('kartpostallar');
  const fileFor = (name) => path.join(dir(), `${name}.png`);

  function info(now = new Date()) {
    const f = store.focusToday(ctx.data, now);
    const screen = store.today(ctx.data, now).reduce((s, x) => s + x.secs, 0);
    const w = ctx.feeds.state.weather;
    return {
      day: store.dayKey(now),
      week: store.isoWeek(now),
      sunday: now.getDay() === 0,
      date: now.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' }),
      city: ctx.data.settings.city?.name || '',
      weather: w ? { temp: w.temp, code: w.code } : null,
      song: store.topSong(ctx.data, now)?.name || '',
      focus: { count: f.count || 0, mins: f.mins || 0 },
      screen,
      poem: ctx.poem.today(now),
    };
  }

  // Kartlar sayfasından çizim istenir; sayfa 'postcard:save' ile PNG'yi geri gönderir.
  function make(force = false) {
    const now = new Date();
    if (!force && !store.postcardDue(ctx.data, now)) return { ok: false };
    const panels = ctx.win.panels;
    if (!panels || panels.isDestroyed() || panels.webContents.isLoading()) return { ok: false, error: 'Kartlar hazır değil.' };
    const card = info(now);
    asked = card.day;
    ctx.send('panels', 'postcard:make', card);
    return { ok: true };
  }

  function save(kind, name, bytes) {
    if (!(bytes instanceof Uint8Array) && !Buffer.isBuffer(bytes)) return { ok: false };
    if (!/^(\d{4}-\d\d-\d\d|\d{4}-H\d\d)$/.test(String(name))) return { ok: false };
    try {
      fs.mkdirSync(dir(), { recursive: true });
      const file = fileFor(kind === 'week' ? `hafta-${name}` : name);
      fs.writeFileSync(file, Buffer.from(bytes));
      ctx.log(`kartpostal yazıldı: ${path.basename(file)}`);
    } catch (e) {
      ctx.log(`kartpostal yazılamadı: ${e.message}`);
      return { ok: false };
    }
    if (kind === 'day') {
      ctx.data.postcard = { last: name };
      ctx.persist();
      ctx.pushState();
      if (new Date().getDay() === 0 && asked === name) collage();
    }
    return { ok: true };
  }

  // Pazar: pazartesiden bugüne yazılmış kartlar kolaj için sayfaya gönderilir (en az 2 kart varsa).
  function collage() {
    const now = new Date();
    const cards = store.weekDays(now).map((d) => fileFor(d)).filter((f) => fs.existsSync(f)).map((f) => {
      const img = nativeImage.createFromPath(f);
      return img.isEmpty() ? null : img.resize({ width: 800 }).toDataURL();
    }).filter(Boolean);
    if (cards.length >= 2) ctx.send('panels', 'postcard:collage', { week: store.isoWeek(now), cards });
  }

  function openFolder() {
    fs.mkdirSync(dir(), { recursive: true });
    shell.openPath(dir());
    return { ok: true };
  }

  function tick() {
    const m = ctx.media.current();
    if (m?.status === 'Playing' && m.title) store.addSongTime(ctx.data, m, TICK_MS / 1000);
    make(false);
  }

  function start() { setInterval(tick, TICK_MS); }

  return { start, make, save, openFolder, info };
}

module.exports = { createPostcard, TICK_MS };
