// Pencerelerden gelen istekler (preload.js'deki window.masa). Sayfalar sandbox'ta: her girdi burada doğrulanır,
// dosya yolu ya da adres hiçbir zaman sayfadan alınmaz (yalnızca id).
const { ipcMain: rawIpc } = require('electron');
const crypto = require('crypto');
const path = require('path');
const { pathToFileURL } = require('url');
const store = require('../store');

// Güvenlik (3.67): istek yalnız uygulamanın kendi dosyalarından (file://…/ui/…) açılmış bir sayfadan gelirse işlenir.
// Bütün sayfalar yerel ve CSP'li; bu ikinci bir kilit: bir gün bir pencere dış bir adrese giderse bile ana sürece
// ulaşamaz. Ana süreç içinden yayılan olaylar (ipcMain.emit, gönderen yok) geçer.
const UI_URL = pathToFileURL(path.join(__dirname, '..', 'ui')).href.toLowerCase() + '/';
function trusted(e) {
  if (!e || !e.sender) return true;
  const url = String(e.senderFrame?.url || '').toLowerCase();
  return url.startsWith(UI_URL);
}
let rejected = 0;
const ipcMain = {
  handle: (ch, fn) => rawIpc.handle(ch, (e, ...a) => (trusted(e) ? fn(e, ...a) : (rejected++, null))),
  on: (ch, fn) => rawIpc.on(ch, (e, ...a) => { if (trusted(e)) fn(e, ...a); else rejected++; }),
};

function registerIpc(ctx) {
  // Çentik (Nectar): Tauri invoke'larının karşılığı (main/notch.js); sayfadan sayfaya olaylar (emit) yine çentiğe döner.
  ipcMain.handle('nectar:invoke', (e, cmd, args) => {
    const fromDock = ctx.win.dock && !ctx.win.dock.isDestroyed() && e.sender === ctx.win.dock.webContents;
    try { return (fromDock ? ctx.dock : ctx.notch).invoke(String(cmd), args); } catch (e) { ctx.log(`çentik komutu ${cmd}: ${e.message}`); return null; }
  });
  ipcMain.on('nectar:emit', (_e, event, payload) => ctx.notch.emit(String(event), payload));
  ctx.ipcRejected = () => rejected; // güvenlik testi (test/e2e/security.test.js)
  // Veriyi değiştiren işlem: kaydet, pencereleri güncelle, hatayı sayfaya mesaj olarak döndür.
  const action = (fn) => (_e, ...args) => {
    try {
      fn(...args);
      ctx.persist();
      ctx.pushState();
      return { ok: true };
    } catch (e) { return { ok: false, error: e.message }; }
  };

  ipcMain.on('ready', () => {
    ctx.pushState();
    ctx.media.sendArt();
    ctx.lyrics.send();
    ctx.matches.resend();
    ctx.deals.resend();
    ctx.events.resend();
    ctx.kyk.resend();
    ctx.namaz.resend();
    ctx.shortcuts.sendIcons();
    ctx.pano.sendImages();
  });

  // Duvar kağıdı ve paneller
  ipcMain.handle('wall:save', (_e, bytes) => ctx.windows.saveWall(bytes));
  ipcMain.on('panel:rects', (_e, rects) => ctx.windows.setRects(rects));
  ipcMain.on('hang:rect', (_e, r) => ctx.hang.setRect(r));
  ipcMain.on('chooser:close', () => ctx.chooser.close());
  ipcMain.on('control:toggle', () => ctx.windows.toggleControl());
  // Kartlardaki 'ayarlardan ekle' bağlantıları: bölüm ve öğe adı windows.openControl'da doğrulanır.
  ipcMain.on('control:go', (_e, target) => ctx.windows.openControl(String(target || '')));
  ipcMain.on('layout:edit', (_e, on) => ctx.windows.setEditing(on !== false));
  ipcMain.on('control:hide', () => ctx.windows.hideControl());
  // Ayar penceresinin Genel bölümü: yardım, güncelleme, çıkış (yalnız bilinen işler).
  ipcMain.on('app:do', (_e, what) => { if (['report', 'log', 'recaps', 'redraw', 'update', 'quit'].includes(what)) ctx.windows.appAction(what); });
  // Hata raporu: açıklama metni sayfadan gelir, dosya İndirilenler'e yazılır (yol sayfadan alınmaz).
  // Pano kartı (main/pano.js): kâğıda tıklayınca aç/kopyala, × ile kaldır.
  ipcMain.on('pano:open', (_e, id) => ctx.pano.open(String(id)));
  ipcMain.on('pano:remove', (_e, id) => ctx.pano.remove(String(id)));
  ipcMain.on('pano:clear', () => ctx.pano.clear());
  // Tam kaldırma (main/uninstall.js): Masa + bütün verisi; sayfa önce onay ister.
  ipcMain.handle('app:uninstall', () => ctx.uninstall.run());
  ipcMain.handle('report:build', (_e, note, shot) => ctx.report.build({ note: typeof note === 'string' ? note : '', shot: shot !== false }));

  // Masa özeti: dönem adı doğrulanır; PNG baytları sayfada çizilir.
  ipcMain.handle('recap:get', (_e, period) => ctx.recap.get(String(period)));
  // Yılın pikselleri: yıl ızgarası (istenince) ve bir günün ruh hâli (bugün ya da geçmiş, gelecek olmaz).
  ipcMain.handle('year:get', (_e, year) => store.yearPixels(ctx.data, Number(year) || new Date().getFullYear()));
  ipcMain.handle('mood:set', (_e, day, mood) => {
    if (String(day) > store.dayKey(new Date())) return { ok: false };
    if (!store.setMood(ctx.data, String(day), mood)) return { ok: false };
    ctx.persist();
    return { ok: true };
  });
  ipcMain.handle('recap:save', (_e, key, bytes) => ctx.recap.save(key, bytes));
  ipcMain.handle('recap:copy', (_e, bytes) => ctx.recap.copy(bytes));

  // Kendi fotoğrafın: seçme penceresi ana süreçte; sayfalara yalnız küçültülmüş baytlar gider.
  ipcMain.handle('photo:pick', () => ctx.photo.pick());
  ipcMain.handle('photo:get', () => ctx.photo.get());
  ipcMain.handle('photo:remove', () => ctx.photo.remove());

  // Masaüstünü tek klasöre topla / geri al / simge tarzı (yalnız bilinen tarzlar; ad desktop.js'te doğrulanır).
  const desk = (fn) => (_e, ...args) => {
    try { const res = fn(...args); ctx.persist(); ctx.pushState(); return { ok: true, ...res }; } catch (e) { return { ok: false, error: e.message }; }
  };
  const deskStyle = (s) => { if (s != null && !(s in store.DESK_ICON_NAMES)) throw new Error('Bilinmeyen simge tarzı.'); return s; };
  ipcMain.handle('desk:gather', desk((name, style) => ctx.desk.gather(typeof name === 'string' ? name : undefined, deskStyle(style ?? null))));
  ipcMain.handle('desk:undo', desk(() => ctx.desk.undo()));
  ipcMain.handle('desk:icons', desk((style, name) => ctx.desk.setIcons(deskStyle(style) || 'cam', typeof name === 'string' ? name : undefined)));

  // Kilit saati
  ipcMain.on('clock:wake', () => ctx.lockClock.wake());
  ipcMain.on('clock:preview', () => { ctx.windows.hideControl(); ctx.lockClock.open(true); });

  // Müzik ve oyunlar
  ipcMain.on('media:do', (_e, what) => ctx.media.command(String(what)));
  ipcMain.on('deal:open', (_e, id) => ctx.deals.open(String(id)));
  ipcMain.on('etkinlik:open', (_e, id) => ctx.events.open(String(id)));
  ipcMain.on('etkinlik:star', (_e, id) => ctx.events.star(String(id)));
  ipcMain.on('kyk:open', () => ctx.kyk.open());

  // Okul
  ipcMain.on('week:party', () => ctx.school.weekParty());
  ipcMain.handle('grades:set', (_e, name, field, value) => ctx.school.setGrade(name, field, value));
  ipcMain.handle('schedule:add', (_e, c) => ctx.school.addClass(c && typeof c === 'object' ? c : {}));
  ipcMain.handle('schedule:remove', (_e, id) => ctx.school.removeClass(id));
  ipcMain.handle('schedule:clear', () => ctx.school.clearClasses());
  ipcMain.handle('academic:preset', (_e, id) => ctx.school.setPreset(id));
  ipcMain.handle('academic:add', (_e, ev) => ctx.school.addEvent(ev && typeof ev === 'object' ? ev : {}));
  ipcMain.handle('academic:remove', (_e, key) => ctx.school.removeEvent(key));

  // Dil (ui/i18n.js): durum almayan pencereler (klasör bulucu, yerleştirici) açılışta sorar.
  ipcMain.handle('lang:get', () => ctx.data?.settings?.lang || 'tr');

  // Yenilikler penceresi kapatıldı
  ipcMain.on('news:seen', () => ctx.news.seen());
  // Rehber bitti ya da geçildi (3.87): bir daha kendiliğinden açılmaz.
  ipcMain.on('tour:done', () => { if (ctx.data.tourDone) return; ctx.data.tourDone = true; ctx.persist(); ctx.pushState(); });

  // Takımlar, ilk açılış
  ipcMain.handle('teams:list', () => ctx.matches.teamList());
  ipcMain.handle('setup:done', () => {
    ctx.data.onboarded = true;
    ctx.data.seenVersion = require('electron').app.getVersion(); // ilk kurulumda "Yenilikler" gösterilmez
    ctx.persist();
    ctx.pushState();
    return { ok: true };
  });

  // Tarihler, yapılacaklar, not
  ipcMain.handle('dates:add', (_e, title, date, time, end) => {
    try {
      store.addDate(ctx.data, title, date, crypto.randomUUID(), time, end);
      ctx.reminders.run();
      ctx.pushState();
      return { ok: true };
    } catch (e) { return { ok: false, error: e.message }; }
  });
  ipcMain.handle('dates:remove', (_e, id) => {
    store.removeDate(ctx.data, String(id));
    ctx.persist();
    ctx.pushState();
  });
  ipcMain.handle('todos:add', action((text) => store.addTodo(ctx.data, text, crypto.randomUUID())));
  ipcMain.handle('todos:toggle', action((id) => store.toggleTodo(ctx.data, String(id))));
  ipcMain.handle('todos:remove', action((id) => store.removeTodo(ctx.data, String(id))));
  ipcMain.handle('note:set', action((text) => store.setNote(ctx.data, text)));

  // Kısayollar
  ipcMain.on('shortcut:open', (_e, id) => ctx.shortcuts.open(String(id)));
  ipcMain.on('shortcut:add', () => ctx.shortcuts.addMenu());
  ipcMain.on('shortcut:menu', (_e, id) => ctx.shortcuts.itemMenu(String(id)));
  ipcMain.on('shortcut:order', (_e, ids) => ctx.shortcuts.reorder(ids));
  // Sürükle bırak: yollar sayfadan gelir (kullanıcının bıraktığı dosyalar), shortcuts.drop var olanları kabul eder.
  ipcMain.on('shortcut:drop', (_e, paths) => ctx.shortcuts.drop(paths));

  // Kedi, odak
  ipcMain.on('cat:feed', () => {
    ctx.data.cat = { ...(ctx.data.cat || {}), fedAt: Date.now() };
    ctx.persist();
    ctx.pushState();
  });
  ipcMain.handle('focus:do', (_e, what) => {
    ctx.focus.act(what);
    if (String(what).startsWith('start:')) ctx.chooser.close();
    if (ctx.focus.locked()) ctx.windows.hideControl();
    ctx.pushState();
    return { ok: true };
  });

  // Ayarlar
  ipcMain.handle('city:set', async (_e, query) => {
    try {
      ctx.data.settings.city = await ctx.feeds.findCity(String(query).trim().slice(0, 60));
      ctx.persist();
      ctx.namaz.update();
      await ctx.feeds.updateWeather();
      ctx.pushState();
      return { ok: true };
    } catch { return { ok: false, error: 'Şehir bulunamadı. İnternet bağlantını kontrol et.' }; }
  });
  ipcMain.handle('claude:link', action((on) => ctx.claude.link(!!on)));
  ipcMain.on('claude:refresh', () => ctx.claude.refresh());
  ipcMain.handle('claudecode:hook', action((on) => ctx.claudeCode.setHook(!!on)));
  ipcMain.on('audio:set', (_e, what) => ctx.mixer.set(what));
  ipcMain.on('arrange:apply', (_e, id) => ctx.arrange.apply(id));
  ipcMain.on('arrange:hide', () => ctx.arrange.hide());
  ipcMain.handle('subs:add', action((input) => store.addSub(ctx.data, input, crypto.randomUUID())));
  ipcMain.handle('subs:remove', action((id) => store.removeSub(ctx.data, String(id))));
  ipcMain.handle('settings:set', (_e, key, value) => ctx.settings.set(key, value));

  // Klasör bulucu: sorgu metni gelir, sonuçta yol değil kimlik gider; açınca bulucu penceresi kapanır.
  ipcMain.handle('finder:query', (_e, text) => ctx.finder.query(typeof text === 'string' ? text : ''));
  ipcMain.handle('finder:open', async (e, id, text, reveal) => {
    const res = await ctx.finder.open(id, typeof text === 'string' ? text : '', reveal === true);
    if (res.ok && e.sender === ctx.win.finder?.webContents) ctx.windows.hideFinder();
    return res;
  });
  ipcMain.on('finder:hide', () => ctx.windows.hideFinder());
  // Günün şiiri: ↻ o gün için sıradaki dörtlüğe geçer.
  ipcMain.handle('poem:next', () => ctx.poem.next());
  // Kartpostal: sayfa PNG baytlarını gönderir, dosya adı ana süreçte doğrulanır (gün ya da hafta anahtarı).
  ipcMain.handle('postcard:save', (_e, kind, name, bytes) => ctx.postcard.save(kind === 'week' ? 'week' : 'day', name, bytes));
  ipcMain.handle('postcard:now', () => ctx.postcard.make(true));
  ipcMain.handle('postcard:open', () => ctx.postcard.openFolder());
  // Ek arama yeri: yol sayfadan gelmez, ana süreç klasör seçme penceresiyle alır; silmede yalnız sıra numarası.
  ipcMain.handle('finder:addRoot', () => ctx.finder.addRoot());
  ipcMain.handle('finder:removeRoot', (_e, i) => ctx.finder.removeRoot(i));
}

module.exports = { registerIpc };
