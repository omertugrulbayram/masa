// store.js saf fonksiyon testleri: `npm test`.
// Tarihler yerel saatle kurulur; saat dilimi sabitlenir ki her makinede aynı sonuç çıksın.
process.env.TZ = 'Europe/Istanbul';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const store = require('../store');

const at = (y, mo, d, h = 12, mi = 0) => new Date(y, mo - 1, d, h, mi);

test('hata bildirme adresi yalnız sürüm ve Windows bilgisini taşır', () => {
  const url = new URL(require('../main/sources').issueUrl('3.24.0', '10.0.26200'));
  assert.equal(url.origin + url.pathname, 'https://github.com/omertugrulbayram/masa/issues/new');
  assert.deepEqual([...url.searchParams.keys()], ['template', 'surum', 'windows']);
  assert.equal(url.searchParams.get('template'), 'hata.yml');
  assert.equal(url.searchParams.get('surum'), '3.24.0');
  assert.equal(url.searchParams.get('windows'), '10.0.26200');
});

test('kayıt: yoksa varsayılan, bozuksa yedek + varsayılan, ayarlar birleşir', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-test-'));
  const file = path.join(dir, 'veri.json');
  assert.deepEqual(store.load(file), store.DEFAULTS());

  const data = store.load(file);
  data.settings.city = { name: 'Ankara', lat: 39.9, lon: 32.8 };
  store.save(file, data);
  assert.equal(fs.existsSync(`${file}.tmp`), false);
  assert.equal(store.load(file).settings.city.name, 'Ankara');

  // Eski sürümün dosyası: yeni ayar anahtarları varsayılanla gelir.
  fs.writeFileSync(file, JSON.stringify({ settings: { theme: 'flow' }, dates: [] }));
  const old = store.load(file);
  assert.equal(old.settings.theme, 'flow');
  assert.equal(old.settings.lockClockMin, 10);
  assert.deepEqual(old.todos, []);

  fs.writeFileSync(file, '{yarım');
  assert.deepEqual(store.load(file), store.DEFAULTS());
  assert.equal(fs.readFileSync(`${file}.bozuk`, 'utf8'), '{yarım');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('ekran süresi: gün, hafta, eski günleri silme', () => {
  const data = store.DEFAULTS();
  store.addUsage(data, 'Chrome', 60, at(2026, 11, 6));
  store.addUsage(data, 'Chrome', 30, at(2026, 11, 6));
  store.addUsage(data, 'Code', 120, at(2026, 11, 6));
  store.addUsage(data, 'Chrome', 500, at(2026, 11, 1));
  store.addUsage(data, 'Chrome', 999, at(2026, 10, 30)); // 7 günün dışında
  assert.deepEqual(store.today(data, at(2026, 11, 6)), [{ name: 'Code', secs: 120 }, { name: 'Chrome', secs: 90 }]);
  assert.deepEqual(store.week(data, at(2026, 11, 6))[0], { name: 'Chrome', secs: 590 });
  const days = store.lastDays(data, at(2026, 11, 6));
  assert.equal(days.length, 7);
  assert.equal(days[6].today, true);
  assert.equal(days[6].secs, 210);

  store.pruneUsage(data, at(2027, 12, 8)); // 400 gün tutulur
  assert.deepEqual(Object.keys(data.usage), ['2026-11-06']);
});

test('eski günler: iki haftadan eskide yalnız en çok kullanılan 15 uygulama kalır', () => {
  const data = store.DEFAULTS();
  for (let i = 0; i < 20; i++) store.addUsage(data, `app${i}`, 100 + i, at(2026, 11, 1));
  for (let i = 0; i < 20; i++) store.addUsage(data, `app${i}`, 100 + i, at(2026, 11, 10));
  store.pruneUsage(data, at(2026, 11, 20));
  assert.equal(Object.keys(data.usage['2026-11-01']).length, 15);
  assert.ok(data.usage['2026-11-01'].app19 && !data.usage['2026-11-01'].app0);
  assert.equal(Object.keys(data.usage['2026-11-10']).length, 20);
});

test('şarkı geçmişi: günlük kayıt, eski günde 1 dakikadan azı düşer', () => {
  const data = store.DEFAULTS();
  const song = { title: 'Yol Gözümü Dağlıyor', artist: 'Hayko Cepkin' };
  store.addSongTime(data, song, 30, at(2026, 11, 10));
  store.addSongTime(data, song, 60, at(2026, 11, 10));
  store.addSongTime(data, { title: 'Kısa', artist: '' }, 30, at(2026, 11, 10));
  store.addSongTime(data, song, 30, at(2026, 11, 12));
  assert.equal(data.songLog['2026-11-10']['Yol Gözümü Dağlıyor|Hayko Cepkin'], 90);
  store.pruneSongs(data, at(2026, 11, 12));
  assert.deepEqual(Object.keys(data.songLog['2026-11-10']), ['Yol Gözümü Dağlıyor|Hayko Cepkin']);
  assert.ok(data.songLog['2026-11-12'], 'bugün dokunulmaz');
  store.pruneSongs(data, at(2028, 1, 1));
  assert.deepEqual(data.songLog, {});
});

test('Masa özeti: dönem aralığı, toplamlar, şarkılar, unvan, bildirim bir kez', () => {
  const r = (p, d) => store.recapRange(p, d);
  assert.equal(r('week', at(2026, 11, 13)).label, '9–15 Kasım');
  assert.deepEqual([r('week', at(2026, 11, 13)).from, r('week', at(2026, 11, 13)).to], ['2026-11-09', '2026-11-13']);
  assert.equal(r('lastweek', at(2026, 12, 2)).label, '23–29 Kasım');
  assert.equal(r('week', at(2026, 11, 30)).label, '30 Kasım – 6 Aralık');
  assert.equal(r('lastmonth', at(2026, 1, 3)).label, 'Aralık 2025');
  assert.equal(r('lastmonth', at(2026, 3, 3)).days.length, 28);
  assert.equal(r('year', at(2026, 2, 1)).days.length, 32);
  assert.equal(r('yok', at(2026, 11, 13)).period, 'week');

  const data = store.DEFAULTS();
  store.addUsage(data, 'Code', 5 * 3600, at(2026, 11, 10));
  store.addUsage(data, 'Chrome', 3600, at(2026, 11, 10));
  store.addUsage(data, 'Code', 2 * 3600, at(2026, 11, 11));
  store.addUsage(data, 'Code', 9999, at(2026, 11, 2)); // geçen hafta
  store.addFocus(data, 25, at(2026, 11, 10));
  store.addFocus(data, 50, at(2026, 11, 11));
  store.addSongTime(data, { title: 'A', artist: 'X' }, 600, at(2026, 11, 10));
  store.addSongTime(data, { title: 'B', artist: 'X' }, 120, at(2026, 11, 11));
  store.addSongTime(data, { title: 'C', artist: '' }, 30, at(2026, 11, 11));
  const w = store.recap(data, 'week', at(2026, 11, 13));
  assert.equal(w.screen, 8 * 3600);
  assert.equal(w.activeDays, 2);
  assert.deepEqual(w.apps.map((a) => a.name), ['Code', 'Chrome']);
  assert.equal(w.best.day, '2026-11-10');
  assert.deepEqual(w.focus, { count: 2, mins: 75, days: 2, streak: 2 });
  assert.deepEqual(w.music.songs.map((s) => s.title), ['A', 'B']);
  assert.deepEqual(w.music.artists, [{ name: 'X', secs: 720 }]);
  assert.equal(w.persona, 'Code tutkunu');
  assert.equal(store.recap(store.DEFAULTS(), 'month', at(2026, 11, 13)).empty, true);

  // Bildirim: yeni haftada bir kez, saat 9'dan sonra; veri yoksa sessiz.
  assert.deepEqual(store.recapDue(data, at(2026, 11, 16, 8)), []);
  assert.deepEqual(store.recapDue(data, at(2026, 11, 16, 10)), [{ period: 'lastweek', label: '9–15 Kasım' }]);
  assert.deepEqual(store.recapDue(data, at(2026, 11, 17, 10)), []);
  assert.deepEqual(store.recapDue(data, at(2026, 12, 1, 10)).map((x) => x.period), ['lastmonth']);
  data.settings.recaps = false;
  assert.deepEqual(store.recapDue(data, at(2026, 12, 8, 10)), []);
});

test('fotoğraf ayarları temizlenir; kaldırılan ambiyans ayarı yüklenirken silinir', () => {
  const p = store.cleanPhoto({ block: 'kaba', palette: 'yok', colors: 99, dither: 0, id: '../x' }, store.PHOTO_DEFAULTS);
  assert.deepEqual(p, { ...store.PHOTO_DEFAULTS, block: 'kaba', dither: false, id: '' });
  assert.equal(store.cleanPhoto({ id: 'mh7k2x' }).id, 'mh7k2x');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'masa-')), 'veri.json');
  fs.writeFileSync(file, JSON.stringify({ v: 3, settings: { ambient: { on: true }, musicViz: 'dalga', hidden: ['ambient', 'fx'] } }));
  const loaded = store.load(file).settings;
  assert.ok(!('ambient' in loaded) && !('musicViz' in loaded));
  assert.deepEqual(loaded.hidden, ['fx', 'namaz', 'dini']); // v3 → v5: namaz ve dini günler kartları kapalı başlar
});

test('tarihler: doğrulama, sıralama, hatırlatma bir kez', () => {
  assert.equal(store.validDate('2026-02-28'), true);
  assert.equal(store.validDate('2026-02-30'), false);
  assert.equal(store.validDate('6.11.2026'), false);
  assert.equal(store.daysUntil('2026-11-13', at(2026, 11, 6, 23, 59)), 7);
  // Yaz saati geçişi gün sayısını kaydırmasın (TR'de yok ama kural genel).
  assert.equal(store.daysUntil('2027-04-01', at(2027, 3, 1, 0, 30)), 31);

  const data = store.DEFAULTS();
  assert.throws(() => store.addDate(data, '  ', '2026-11-13', 'x'), /ad yaz/);
  assert.throws(() => store.addDate(data, 'Vize', '2026-13-01', 'x'), /tarih/);
  store.addDate(data, 'Geçti', '2026-11-01', 'a');
  store.addDate(data, 'Uzak', '2026-12-28', 'b');
  store.addDate(data, 'Vize', '2026-11-13', 'c');
  assert.deepEqual(store.datesView(data, at(2026, 11, 6)).map((d) => d.id), ['c', 'b', 'a']);

  assert.deepEqual(store.dueReminders(data, at(2026, 11, 6)), [{ title: 'Vize', left: 7 }]);
  assert.deepEqual(store.dueReminders(data, at(2026, 11, 6, 18)), []);
  store.removeDate(data, 'c');
  assert.equal(Object.keys(data.notified).some((k) => k.startsWith('c:')), false);

  // 3.91: isteğe bağlı saat / saat aralığı
  assert.throws(() => store.addDate(data, 'Ders', '2026-11-20', 'x', '25:00'), /saat/);
  assert.throws(() => store.addDate(data, 'Ders', '2026-11-20', 'x', '', '12:00'), /başlangıç/);
  assert.throws(() => store.addDate(data, 'Ders', '2026-11-20', 'x', '14:00', '13:00'), /sonra/);
  store.addDate(data, 'Öğleden sonra', '2026-11-20', 't2', '14:00', '16:30');
  store.addDate(data, 'Sabah', '2026-11-20', 't1', '09:15');
  store.addDate(data, 'Gün boyu', '2026-11-20', 't3');
  const day = store.datesView(data, at(2026, 11, 6)).filter((d) => d.date === '2026-11-20');
  assert.deepEqual(day.map((d) => [d.id, d.hours]), [['t1', '09:15'], ['t2', '14:00–16:30'], ['t3', '']]);
  assert.equal('end' in data.dates.find((d) => d.id === 't1'), false);
});

test('yapılacaklar ve not', () => {
  const data = store.DEFAULTS();
  assert.throws(() => store.addTodo(data, '', 1));
  store.addTodo(data, 'x'.repeat(100), 1);
  assert.equal(data.todos[0].text.length, 80);
  store.toggleTodo(data, 1);
  assert.equal(data.todos[0].done, true);
  store.toggleTodo(data, 99);
  store.removeTodo(data, 1);
  assert.deepEqual(data.todos, []);
  store.setNote(data, null);
  assert.equal(data.note, '');
  store.setNote(data, 'a'.repeat(3000));
  assert.equal(data.note.length, 2000);
});

test('odak günlüğü: gün, 7 gün, silme', () => {
  const data = store.DEFAULTS();
  store.addFocus(data, 25, at(2026, 11, 6));
  store.addFocus(data, 25, at(2026, 11, 6));
  store.addFocus(data, 50, at(2026, 11, 1));
  store.addFocus(data, 25, at(2026, 10, 1));
  assert.deepEqual(store.focusToday(data, at(2026, 11, 6)), { count: 2, mins: 50 });
  assert.deepEqual(store.focusToday(data, at(2026, 11, 7)), { count: 0, mins: 0 });
  assert.equal(store.focusWeek(data, at(2026, 11, 6)), 3);
  assert.deepEqual(store.focusTotal(data), { count: 4, mins: 125 }); // dövüş arenasında seviye
  assert.deepEqual(store.focusTotal({}), { count: 0, mins: 0 });
  assert.ok(store.DEFAULTS().settings.arenaFighter in store.ARENA_FIGHTERS);
  store.pruneFocus(data, at(2027, 11, 15)); // 400 gün
  assert.ok(data.focusLog['2026-11-01']);
  assert.equal(data.focusLog['2026-10-01'], undefined);
});

test('kısayollar: ad, tekrar, sınır', () => {
  const data = store.DEFAULTS();
  assert.equal(store.addShortcut(data, 'C:\\Uygulamalar\\Chrome.lnk', 'file', 1).name, 'Chrome');
  assert.equal(store.addShortcut(data, 'D:\\Dersler\\', 'folder', 2).name, 'Dersler');
  assert.throws(() => store.addShortcut(data, 'c:\\uygulamalar\\chrome.LNK', 'file', 3), /zaten/);
  for (let i = 3; i <= store.MAX_SHORTCUTS; i++) store.addShortcut(data, `C:\\a${i}.exe`, 'file', i);
  assert.throws(() => store.addShortcut(data, 'C:\\b.exe', 'file', 99), /En fazla 24/);
  // Sürükleyerek sıralama: bilinmeyen kimlik yok sayılır, unutulanlar sona eklenir.
  store.orderShortcuts(data, [5, 'yok', 1]);
  assert.deepEqual(data.shortcuts.slice(0, 3).map((s) => s.id), [5, 1, 2]);
  assert.equal(data.shortcuts.length, store.MAX_SHORTCUTS);
  store.removeShortcut(data, 1);
  assert.equal(data.shortcuts.length, store.MAX_SHORTCUTS - 1);
  assert.equal(store.addShortcut(data, 'C:\\Oyunlar\\Fortnite.url', 'file', 50).name, 'Fortnite');
});

test('klasör aç: Başlat menüsündeki oyun kısayolu adıyla bulunur ve öne geçer', () => {
  assert.equal(store.fileKind('VALORANT.lnk'), 'app');
  assert.equal(store.fileKind('Fortnite.url'), 'app');
  const E = [
    { path: 'C:/sm/Riot Games/VALORANT.lnk', name: 'VALORANT.lnk', parent: 'Riot Games', depth: 0, where: 'Başlat menüsü', file: true, kind: 'app' },
    { path: 'C:/d/valorant notlar', name: 'valorant notlar', parent: 'd', depth: 2, where: 'Belgeler' },
    { path: 'C:/d/valorant.png', name: 'valorant.png', parent: 'd', depth: 2, where: 'Resimler', file: true, kind: 'image' },
  ];
  assert.equal(store.rankFolders(E, 'valorant')[0].name, 'VALORANT.lnk');
  assert.equal(store.rankFolders(E, 'valo')[0].name, 'VALORANT.lnk');
  assert.equal(store.rankFolders(E, 'valorant klasörü')[0].name, 'valorant notlar');
});

test('Claude limiti: hata sınıfları ve Retry-After', () => {
  assert.equal(store.claudeProblem({ status: 401 }).code, 'auth');
  assert.equal(store.claudeProblem({ status: 403 }).code, 'scope');
  assert.equal(store.claudeProblem({ status: 503 }).code, 'server');
  assert.equal(store.claudeProblem({ status: 418 }).code, 'http');
  assert.equal(store.claudeProblem({ code: 'expired' }).text, 'Claude Code açılınca güncellenir');
  assert.equal(store.claudeProblem({ code: 'expired' }).soft, true);
  assert.equal(store.claudeProblem({ status: 401 }).soft, undefined);
  const busy = store.claudeProblem({ status: 429, retryAfter: '120' });
  assert.deepEqual([busy.code, busy.retryMs], ['busy', 120000]);
  const now = Date.parse('2026-11-13T10:00:00Z');
  assert.equal(store.claudeProblem({ status: 429, retryAfter: 'Fri, 13 Nov 2026 10:10:00 GMT' }, now).retryMs, 600000);
  assert.equal(store.claudeProblem({ code: 'nope' }).text, 'Limit alınamadı');
});

test('ping ve kur ayrıştırma', () => {
  assert.equal(store.parsePing('Reply from 1.1.1.1: bytes=32 time=12ms TTL=57'), 12);
  assert.equal(store.parsePing('1.1.1.1 yanıtı: bayt=32 süre<1ms TTL=57'), 1);
  assert.equal(store.parsePing('Request timed out.'), null);
  assert.deepEqual(store.parseRates({ USD: { Selling: 42.1, Change: '0.3' } }), { usd: { v: 42.1, ch: 0.3 }, eur: null, gold: null });
  assert.throws(() => store.parseRates({}), /boş/);

  // truncgil yanıtı: tam, sonu eksik, sonunda artık bayt.
  const full = '{"Update_Date":"2026-11-06 14:54:01","USD":{"Buying":50.1,"Selling":50.16,"Change":0.22},"EUR":{"Selling":56.11,"Change":-0.29},"GRA":{"Type":"Gold","Selling":4321.5,"Change":1.1},"GRAMPALADYUM":{"Selling":1660.3,"Change":-1.32}}';
  const want = { usd: { v: 50.16, ch: 0.22 }, eur: { v: 56.11, ch: -0.29 }, gold: { v: 4321.5, ch: 1.1 } };
  assert.deepEqual(store.parseRatesText(full), want);
  assert.deepEqual(store.parseRatesText(full.slice(0, -1)), want);
  assert.deepEqual(store.parseRatesText(full.slice(0, -30)), want);
  assert.deepEqual(store.parseRatesText(`${full}1}`), want);
  assert.deepEqual(store.parseRatesText(full.slice(0, full.indexOf('"GRA"') + 20)), { ...want, gold: null });
  assert.throws(() => store.parseRatesText('<html>'), /boş/);
});

test('mola ve sıcaklık bekçileri', () => {
  const rest = store.breakWatcher();
  const hits = [];
  for (let i = 1; i <= 50; i++) hits.push(rest(0, 60, 50));
  assert.deepEqual([hits.indexOf(true), hits.lastIndexOf(true)], [49, 49]);
  for (let i = 0; i < 49; i++) rest(0, 60, 50);
  assert.equal(rest(300, 1, 50), false); // 5 dk boşta: sayaç sıfırlanır
  assert.equal(rest(0, 60, 50), false);
  assert.equal(rest(0, 60, 0), false); // kapalı

  const heat = store.heatWatcher();
  assert.equal(heat(95, 90, 0), false);
  assert.equal(heat(95, 90, 1000), false);
  assert.equal(heat(95, 90, 2000), true);
  assert.equal(heat(95, 90, 3000), false); // bekleme süresi
  assert.equal(heat(null, 90, 4000), false);
  assert.equal(heat(95, 90, 700000), false);
  assert.equal(heat(95, 90, 701000), false);
  assert.equal(heat(95, 90, 702000), true);
});

test('şarkı sözleri: LRC, satır bulma, arama adayı, seçim', () => {
  const lines = store.parseLrc('[ar:x]\n[offset:+500]\n[00:01.00]bir\n[00:03.50][00:05.00]<00:03.60>iki\n\n[00:02.00]');
  assert.deepEqual(lines, [{ t: 0.5, text: 'bir' }, { t: 1.5, text: '' }, { t: 3, text: 'iki' }, { t: 4.5, text: 'iki' }]);
  assert.equal(store.lineAt(lines, 0.2), -1);
  assert.equal(store.lineAt(lines, 3.1), 2);
  assert.equal(store.lineAt(lines, 99), 3);

  assert.deepEqual(store.songQuery({ title: 'Tarkan - Şımarık (Official Video)', artist: 'TarkanVEVO' }), [{ track: 'Şımarık', artist: 'Tarkan' }]);
  assert.deepEqual(store.songQuery({ title: 'Bu Akşam', artist: 'Duman - Topic' }), [{ track: 'Bu Akşam', artist: 'Duman' }]);
  assert.deepEqual(store.songQuery({ title: 'Ahiyan - Tersine [Lyrics]', artist: 'Sözler Kanalı' })[0], { track: 'Tersine', artist: 'Ahiyan' });

  const list = [{ syncedLyrics: 'a', duration: 200 }, { syncedLyrics: 'b', duration: 181 }, { syncedLyrics: 'c', duration: 180, instrumental: true }, { plainLyrics: 'd', duration: 180 }];
  assert.equal(store.pickLyrics(list, 180).syncedLyrics, 'b');
  assert.equal(store.pickLyrics(list, 0).syncedLyrics, 'a');
  assert.equal(store.pickLyrics(list, 300), null);
  assert.equal(store.pickLyrics(null, 180), null);
});

const SUBU = () => store.academicEvents({ academic: { preset: 'subu-2026-27' } });

test('akademik takvim: hafta, süren ve sıradaki olay', () => {
  const EV = SUBU();
  const v = store.academicView(EV, at(2026, 11, 6));
  assert.equal(v.term.id, 'guz-2026');
  assert.equal(v.term.week, 8);
  assert.equal(v.next[0].name, 'Vize haftası');
  assert.equal(v.next[0].inDays, 1);
  assert.deepEqual(store.academicView(EV, at(2026, 11, 10)).current.map((e) => e.kind), ['midterm']);
  assert.equal(store.academicView(EV, at(2026, 10, 29)).holiday.name, 'Cumhuriyet Bayramı');
  assert.equal(store.academicView(EV, at(2027, 2, 1)).term, null);
  // Takvimsiz kullanıcı: yalnız resmi tatiller.
  const none = store.academicView(store.academicEvents({ academic: { preset: 'none' } }), at(2026, 11, 6));
  assert.equal(none.term, null);
  assert.ok(none.events.every((e) => e.kind === 'holiday'));
  assert.equal(store.termFor(EV, at(2026, 11, 6)), 'guz-2026');
  assert.equal(store.termFor(EV, at(2027, 1, 20)), 'bahar-2027'); // dönem arası → sıradaki dönem
  assert.equal(store.termFor([], at(2027, 1, 20)), null);
});

test('akademik takvim: hazır takvim, kendi takvimim, olay ekle/sil', () => {
  const data = store.DEFAULTS();
  assert.throws(() => store.setAcademicPreset(data, 'yok-boyle'), /Bilinmeyen/);
  store.setAcademicPreset(data, 'subu-2026-27');
  const n = store.academicEvents(data).length;
  // Hazır takvime olay eklemek onu kendi takvimine (kopya) çevirir.
  store.addEvent(data, { kind: 'midterm', name: 'Ara sınav', from: '2026-11-20', to: '2026-11-21' }, 'u1');
  assert.equal(data.academic.preset, 'custom');
  assert.equal(store.academicEvents(data).length, n + 1);
  assert.throws(() => store.addEvent(data, { name: '', from: '2026-11-20' }, 'u2'), /ad yaz/);
  assert.throws(() => store.addEvent(data, { name: 'x', from: '2026-11-20', to: '2026-11-19' }, 'u2'), /Bitiş/);
  assert.throws(() => store.addEvent(data, { name: 'x', from: '20.11.2026' }, 'u2'), /tarih/);
  assert.equal(store.addEvent(data, { name: 'Tek gün', kind: 'uydurma', from: '2026-12-01' }, 'u3').kind, 'other');
  const term = store.addEvent(data, { name: 'Yaz okulu', kind: 'term', from: '2027-07-20', to: '2027-08-30' }, 'u4');
  assert.equal(term.id, 'term-2027-07-20');
  // Sil: kendi olayı uid ile, kopyalanan olay tarih + adla.
  store.removeEvent(data, 'u1');
  store.removeEvent(data, store.eventKey({ kind: 'midterm', from: '2026-11-07', name: 'Vize haftası' }));
  const names = store.academicEvents(data).map((e) => `${e.from} ${e.name}`);
  assert.ok(!names.includes('2026-11-20 Ara sınav'));
  assert.ok(!names.includes('2026-11-07 Vize haftası'));
  assert.ok(names.includes('2027-04-17 Vize haftası'));
  store.setAcademicPreset(data, 'none');
  assert.deepEqual(data.academic, { preset: 'none', events: [] });
});

test('ders programı: ekle, doğrula, çakışma, sil', () => {
  const data = store.DEFAULTS();
  assert.throws(() => store.addClass(data, { day: 1, start: '09:00', end: '10:50' }, 'a'), /adını/);
  assert.throws(() => store.addClass(data, { day: 8, start: '09:00', end: '10:50', name: 'X' }, 'a'), /gün/);
  assert.throws(() => store.addClass(data, { day: 1, start: '9:00', end: '10:50', name: 'X' }, 'a'), /SS:DD/);
  assert.throws(() => store.addClass(data, { day: 1, start: '11:00', end: '10:50', name: 'X' }, 'a'), /Bitiş/);
  store.addClass(data, { day: 3, start: '11:00', end: '14:50', name: 'Veritabanı Güvenliği', short: 'Veritabanı', room: 'A-104' }, 'b');
  store.addClass(data, { day: 1, start: '07:00', end: '10:50', name: 'İnkılap Tarihi', short: 'İnkılap Tarihi', online: 1 }, 'a');
  assert.throws(() => store.addClass(data, { day: 3, start: '14:00', end: '15:00', name: 'Z' }, 'c'), /Veritabanı var/);
  store.addClass(data, { day: 3, start: '14:50', end: '15:50', name: 'Bitişik' }, 'c'); // bitişik çakışma değil
  assert.deepEqual(data.schedule.map((c) => c.id), ['a', 'b', 'c']);
  assert.equal(data.schedule[0].online, true);
  assert.equal('short' in data.schedule[0], false); // ad ile aynıysa kısa ad saklanmaz
  store.removeClass(data, 'b');
  assert.deepEqual(data.schedule.map((c) => c.id), ['a', 'c']);
});

test('ders programı: şu anki, sıradaki, tatil, dönem dışı, hafta bitti', () => {
  const S = [
    { day: 1, start: '07:00', end: '10:50', name: 'İnkılap Tarihi' },
    { day: 1, start: '11:00', end: '13:50', name: 'Sızma Testi' },
    { day: 4, start: '15:00', end: '16:50', name: 'Web Güvenliği' },
    { day: 5, start: '14:00', end: '16:50', name: 'İletişim ve Etik' },
  ];
  const T = 'guz-2026';
  const EV = SUBU();
  let c = store.classNow(S, at(2026, 11, 2, 9), T, EV); // Pazartesi
  assert.equal(c.current.name, 'İnkılap Tarihi');
  assert.equal(c.next.name, 'Sızma Testi');
  assert.equal(c.later, null);
  c = store.classNow(S, at(2026, 11, 2, 14), T, EV);
  assert.equal(c.current, null);
  assert.equal(c.later.name, 'Web Güvenliği');
  assert.equal(c.later.inDays, 3);
  c = store.classNow(S, at(2026, 10, 29, 15, 30), T, EV); // Perşembe, resmi tatil
  assert.equal(c.holiday, 'Cumhuriyet Bayramı');
  assert.deepEqual(c.today, []);
  // Takvimsiz kullanıcıda da resmi tatilde ders yok.
  assert.deepEqual(store.classNow(S, at(2026, 10, 29, 15, 30)).today, []);
  c = store.classNow(S, at(2026, 12, 28, 9), T, EV); // final haftası, yarıyıl bitti
  assert.equal(c.outOfTerm, true);
  assert.deepEqual(c.today, []);
  assert.equal(store.classNow(S, at(2026, 12, 28, 9), null, EV).current.name, 'İnkılap Tarihi'); // döneme bağlı değilse filtre yok

  assert.equal(store.weekEnd(S, at(2026, 11, 6, 16, 49), T, EV), null);
  assert.equal(store.weekEnd(S, at(2026, 11, 6, 16, 50), T, EV).key, '2026-11-02');
  assert.equal(store.weekEnd(S, at(2026, 11, 8, 23), T, EV).key, '2026-11-02');
  assert.equal(store.weekEnd([], at(2026, 11, 8, 23), T, EV), null);
});

test('takımlar: seçim temizliği, ESPN listesi, maçta seçili takım', () => {
  assert.deepEqual(store.cleanTeams(['432', 432, 'x', '1895']), ['432', '1895']);
  assert.throws(() => store.cleanTeams('432'), /geçersiz/);
  assert.throws(() => store.cleanTeams(['1', '2', '3', '4', '5', '6', '7', '8', '9']), /En fazla 8/);
  const list = store.parseTeams({ sports: [{ leagues: [{ teams: [
    { team: { id: '1895', shortDisplayName: 'Besiktas' } }, { team: { id: '3', displayName: 'Antalyaspor' } }, { team: { id: 'x' } },
  ] }] }] });
  assert.deepEqual(list, [{ id: '3', name: 'Antalyaspor' }, { id: '1895', name: 'Beşiktaş' }]);
  assert.deepEqual(store.parseTeams(null), []);
  const ev = { id: '1', date: '2026-11-08T16:00Z', competitions: [{ competitors: [
    { homeAway: 'home', team: { id: '3', displayName: 'Antalyaspor' } }, { homeAway: 'away', team: { id: '7', displayName: 'Rizespor' } },
  ], status: { type: { state: 'pre' } } }] };
  assert.equal(store.parseMatch(ev), null); // 4 büyüklerden biri yok
  const m = store.parseMatch(ev, 'tur.1', ['3']);
  assert.equal(m.home.big, true);
  assert.equal(m.away.big, false);
});

test('milli takım: varsayılanda, Türkçe rakip ve turnuva adı, eski kuruluma eklenir', () => {
  assert.ok(store.DEFAULT_TEAMS.includes('465'));
  assert.ok(store.DEFAULTS().settings.teams.includes('465'));
  const ev = { id: '401861145', date: '2026-11-12T17:00Z', league: { slug: 'uefa.nations', name: 'UEFA Nations League' }, competitions: [{ competitors: [
    { homeAway: 'home', team: { id: '465', shortDisplayName: 'Türkiye' } }, { homeAway: 'away', team: { id: '459', shortDisplayName: 'Belgium' } },
  ], status: { type: { state: 'pre' } } }] };
  const m = store.parseMatch(ev);
  assert.equal(m.comp, 'UEFA Uluslar Ligi');
  assert.equal(m.league, 'uefa.nations');
  assert.equal(m.home.name, 'Türkiye');
  assert.equal(m.home.big, true);
  assert.equal(m.away.name, 'Belçika');
  assert.equal(store.trTeam('USA'), 'ABD');
  assert.equal(store.trTeam('Rep Ireland'), 'İrlanda');
  assert.equal(store.compName('fifa.worldq.uefa', 'x'), 'Dünya Kupası Elemeleri');

  const add = (teams) => store.migrate({ v: 2, settings: { teams } }).settings.teams;
  assert.deepEqual(add(['432', '436']), ['432', '436', '465']);
  assert.deepEqual(add(['465', '432']), ['465', '432']); // zaten var
  assert.deepEqual(add([]), []); // maçları kapatmış
  assert.equal(add(['1', '2', '3', '4', '5', '6', '7', '8']).length, 8); // liste dolu
  assert.equal(store.migrate({ v: 2, settings: {} }).v, store.DATA_VERSION);
  assert.deepEqual(store.migrate({ settings: { teams: ['432'] } }).settings.teams, ['432', '465']); // v'siz çok eski dosya
  assert.deepEqual(store.migrate({ v: 3, settings: { teams: ['432'] } }).settings.teams, ['432']); // çıkardıysa geri eklenmez
});

test('sıradaki maç: bugün olmayan en yakın, saati belli maç', () => {
  const now = new Date(2026, 10, 9, 12).getTime();
  const day = (d, h = 20) => new Date(2026, 10, d, h).getTime();
  const m = (id, at, extra) => ({ id, at, state: 'pre', status: 'STATUS_SCHEDULED', tbd: false, ...extra });
  assert.equal(store.nextMatch([m('b', day(15)), m('a', day(12))], now).id, 'a');
  assert.equal(store.nextMatch([m('bugun', day(9)), m('a', day(12))], now).id, 'a'); // bugünkü kartta zaten var
  assert.equal(store.nextMatch([m('tbd', day(10), { tbd: true }), m('ert', day(11), { status: 'STATUS_POSTPONED' }), m('a', day(12))], now).id, 'a');
  assert.equal(store.nextMatch([m('gecti', day(5), { state: 'post' })], now), null);
  assert.equal(store.nextMatch([], now), null);
});

test('gol: canlı maçta skor artınca atan taraf yazılır', () => {
  const t = (home, away, state = 'in') => ({ state, home: { score: home }, away: { score: away } });
  assert.deepEqual(store.noteGoal(t('0', '0'), t('1', '0'), 5).goal, { sides: ['home'], at: 5 });
  assert.deepEqual(store.noteGoal(t('1', '0'), t('1', '1'), 6).goal, { sides: ['away'], at: 6 });
  assert.deepEqual(store.noteGoal(t('0', '0'), t('1', '1'), 7).goal.sides, ['home', 'away']);
  assert.deepEqual(store.noteGoal(t(null, null, 'pre'), t('1', '0'), 8).goal.sides, ['home']); // ilk ölçümde 1-0
  assert.equal(store.noteGoal(t('1', '0'), t('1', '0')).goal, undefined); // değişmedi
  assert.equal(store.noteGoal(t('1', '0'), t('0', '0')).goal, undefined); // VAR iptali kutlanmaz
  assert.equal(store.noteGoal(t(null, null), t('1', '0')).goal, undefined); // önceki skor bilinmiyor
  assert.equal(store.noteGoal(t('1', '0'), t('2', '0', 'post')).goal, undefined); // maç bitmiş
  const old = { ...t('1', '0'), goal: { sides: ['home'], at: 1 } };
  assert.equal(store.noteGoal(old, t('1', '0')).goal.at, 1); // önceki gol silinmez
});

test('eski veri dosyası taşınır', () => {
  const old = store.migrate({ scheduleTerm: 'guz-2026', schedule: [{ day: 1 }], settings: { city: { name: 'Karasu' } } });
  assert.equal(old.onboarded, true);
  assert.equal(old.academic.preset, 'subu-2026-27');
  assert.equal(old.v, store.DATA_VERSION);
  assert.equal(store.migrate({ settings: {} }).academic.preset, 'none');
  // Yeni dosya dokunulmaz.
  const fresh = store.DEFAULTS();
  assert.equal(store.migrate(fresh).onboarded, false);
});

test('not hesabı: harf, finalden en az, ortalama', () => {
  assert.deepEqual(store.letterOf(50), { letter: 'DD', coef: 1, pass: true });
  assert.deepEqual(store.letterOf(49.99), { letter: 'FD', coef: 0.5, pass: false });
  assert.equal(store.letterOf(100).letter, 'AA');
  assert.equal(store.gradeView({}).state, 'empty');
  assert.deepEqual(store.gradeView({ mid: 60, w: 40 }).needs, [['DD', 44], ['CC', 69], ['BB', 94], ['AA', null]]);
  assert.deepEqual(store.gradeView({ mid: 100, w: 60 }).needs[0], ['DD', 0]);
  assert.equal(store.gradeView({ mid: 60, w: 33 }).w, 40); // geçersiz ağırlık → %40
  assert.equal(store.gradeView({ mid: 60, w: 30 }).w, 30);
  const done = store.gradeView({ mid: 60, fin: 70, w: 40 });
  assert.equal(done.raw, 66);
  assert.equal(done.letter, 'CC');

  const grades = { A: { mid: 60, fin: 70, w: 40, ects: 5 }, B: { mid: 90, fin: 95, w: 40, ects: 3 }, C: { mid: 50 } };
  assert.deepEqual(store.termAverage(grades, ['A', 'B', 'C']), { avg: 2.75, count: 2, total: 3 });
  assert.equal(store.termAverage({ A: { mid: 60, fin: 70 } }, ['A']), null); // AKTS eksik
  assert.equal(store.termAverage({}, ['A']), null);
});

test('maçlar: ESPN ayrıştırma ve gece yarısını geçen maç', () => {
  const ev = (state, homeId = '256') => ({
    id: '9', date: '2026-11-05T20:00Z', league: { slug: 'uefa.europa', name: 'UEFA Europa League' },
    competitions: [{
      competitors: [
        { homeAway: 'home', team: { id: homeId, displayName: 'Celtic' }, score: { displayValue: '2' } },
        { homeAway: 'away', team: { id: '1895', shortDisplayName: 'Besiktas' }, score: '1' },
      ],
      status: { type: { state, shortDetail: "87'", name: 'STATUS_IN_PROGRESS' }, displayClock: "87'" },
    }],
  });
  const m = store.parseMatch(ev('in'));
  assert.equal(m.comp, 'Avrupa Ligi');
  assert.equal(m.away.name, 'Beşiktaş');
  assert.equal(m.away.big, true);
  assert.deepEqual([m.home.score, m.away.score], ['2', '1']);
  assert.deepEqual([store.parseMatch(ev('pre')).home.score, store.parseMatch(ev('x')).state], [null, 'pre']);
  const noBig = ev('in');
  noBig.competitions[0].competitors[1].team.id = '1';
  assert.equal(store.parseMatch(noBig), null);
  assert.equal(store.parseMatch({}), null);
  assert.equal(store.compName('tur.cup', 'Turkish Cup'), 'Türkiye Kupası');

  const start = at(2026, 11, 5, 23).getTime();
  assert.equal(store.matchShown({ at: start, state: 'in' }, at(2026, 11, 6, 0, 30).getTime()), true);
  assert.equal(store.matchShown({ at: start, state: 'in' }, at(2026, 11, 6, 8).getTime()), false);
  const ended = { at: start, state: 'post', endedAt: at(2026, 11, 6, 0, 50).getTime() };
  assert.equal(store.matchShown(ended, at(2026, 11, 6, 1, 30).getTime()), true);
  assert.equal(store.matchShown(ended, at(2026, 11, 6, 2).getTime()), false);
  assert.equal(store.matchShown({ at: start, state: 'post' }, at(2026, 11, 6, 0, 30).getTime()), true); // bitiş bilinmiyor: +2 sa
});

test('oyun fırsatları: Epic bedava, Steam indirim', () => {
  const now = Date.parse('2026-11-06T12:00Z');
  const offer = (start, end, pct = 0) => [{ promotionalOffers: [{ startDate: start, endDate: end, discountSetting: { discountPercentage: pct } }] }];
  const epic = { data: { Catalog: { searchStore: { elements: [
    { id: 'b', title: 'Sıradaki', productSlug: 'next-game', promotions: { upcomingPromotionalOffers: offer('2026-11-12T16:00Z', '2026-11-19T16:00Z') } },
    { id: 'a', title: 'Bedava', productSlug: 'free-game/home', price: { totalPrice: { originalPrice: 49900 } },
      keyImages: [{ type: 'Thumbnail', url: 'https://cdn/t.jpg' }, { type: 'OfferImageWide', url: 'https://cdn/w.jpg' }],
      promotions: { promotionalOffers: offer('2026-11-05T16:00Z', '2026-11-12T16:00Z') } },
    { id: 'c', title: 'Yarı fiyat', promotions: { promotionalOffers: offer('2026-11-05T16:00Z', '2026-11-12T16:00Z', 50) } },
    { id: 'd', title: 'Bitti', promotions: { promotionalOffers: offer('2026-10-29T16:00Z', '2026-11-05T16:00Z') } },
    { id: 'e', title: 'Kötü slug', productSlug: '../x', promotions: { promotionalOffers: offer('2026-11-05T16:00Z', '2026-11-12T16:00Z') } },
  ] } } } };
  const list = store.parseEpic(epic, now);
  assert.deepEqual(list.map((x) => x.id), ['epic:a', 'epic:e', 'epic:b']);
  assert.equal(list[0].url, 'https://store.epicgames.com/tr/p/free-game');
  assert.equal(list[0].imgUrl, 'https://cdn/w.jpg');
  assert.equal(list[0].was, 499);
  assert.equal(list[1].url, 'https://store.epicgames.com/tr/free-games');
  assert.deepEqual(store.parseEpic(null), []);

  const item = (id, pct, type = 0) => ({ id, type, name: `O${id}`, discount_percent: pct, original_price: 2000, final_price: 1000, currency: 'USD' });
  const steam = { specials: { items: [item(1, 20), item(2, 50), item(3, 90), item(3, 90), item(4, 75, 1), item(5, 30), item(6, 40)] } };
  assert.deepEqual(store.parseSteam(steam).map((x) => [x.id, x.pct]), [['steam:3', 90], ['steam:2', 50], ['steam:6', 40]]);
  assert.equal(store.parseSteam(steam)[0].now, 10);
  assert.deepEqual(store.parseSteam({}), []);
});

test('parseClaudeUsage: kullanım yanıtını kart biçimine çevirir', () => {
  const j = {
    five_hour: { utilization: 46.0, resets_at: '2026-11-07T17:19:59.911717+00:00' },
    seven_day: { utilization: 90, resets_at: '2026-11-09T02:59:59+00:00' },
    seven_day_opus: null,
  };
  assert.deepEqual(store.parseClaudeUsage(j, 100), {
    limits: {
      five_hour: { used_percentage: 46, resets_at: Math.floor(Date.parse('2026-11-07T17:19:59.911Z') / 1000) },
      seven_day: { used_percentage: 90, resets_at: Math.floor(Date.parse('2026-11-09T02:59:59Z') / 1000) },
    },
    at: 100,
  });
  assert.deepEqual(Object.keys(store.parseClaudeUsage({ seven_day: j.seven_day }, 1).limits), ['seven_day']);
  assert.equal(store.parseClaudeUsage({ five_hour: { utilization: null, resets_at: null } }), null);
  assert.equal(store.parseClaudeUsage(null), null);
});

test('görünüm: store, flow.js ve pixel.js aynı seçenekleri taşır', () => {
  const root = path.join(__dirname, '..');
  const win = {};
  new Function('window', fs.readFileSync(path.join(root, 'ui', 'flow.js'), 'utf8'))(win);
  new Function('window', fs.readFileSync(path.join(root, 'ui', 'scenes.js'), 'utf8'))(win);
  new Function('window', fs.readFileSync(path.join(root, 'ui', 'scenes2.js'), 'utf8'))(win);
  new Function('window', fs.readFileSync(path.join(root, 'ui', 'scenes3.js'), 'utf8'))(win);
  new Function('window', fs.readFileSync(path.join(root, 'ui', 'scenes4.js'), 'utf8'))(win);
  new Function('window', fs.readFileSync(path.join(root, 'ui', 'games.js'), 'utf8'))(win);
  new Function('window', fs.readFileSync(path.join(root, 'ui', 'arena.js'), 'utf8'))(win);
  new Function('window', fs.readFileSync(path.join(root, 'ui', 'pixel.js'), 'utf8'))(win);
  new Function('window', fs.readFileSync(path.join(root, 'ui', 'faces.js'), 'utf8'))(win);
  assert.deepEqual([...win.Faces.styles].sort(), Object.keys(store.LOOKS.clockStyle[1]).sort());
  const ids = (names) => Object.keys(names).sort();
  assert.deepEqual([...win.Flow.themes].sort(), [...store.THEMES].sort());
  assert.deepEqual([...win.Flow.styles].sort(), ids(store.WALL_STYLE_NAMES));
  assert.deepEqual([...win.PixelRoom.views].sort(), ids(store.ROOM_VIEW_NAMES));
  assert.deepEqual([...win.PixelRoom.colors].sort(), ids(store.ROOM_COLOR_NAMES));
  assert.deepEqual([...win.PixelRoom.coats].sort(), ids(store.CAT_COAT_NAMES));
  assert.deepEqual([...win.PixelRoom.scenes].sort(), ids(store.PIXEL_SCENE_NAMES));
  // Varsayılanlar listede, ayar penceresine giden liste her anahtar için dolu.
  for (const [key, [def, names]] of Object.entries(store.LOOKS)) {
    assert.ok(def in names, key);
    assert.equal(store.DEFAULTS().settings[key], def, key);
    assert.deepEqual(store.looksList()[key], Object.entries(names));
  }
  assert.equal(win.Flow.viewFrom({ settings: { theme: 'ocean', wallStyle: 'ebru' }, dates: [] }).style, 'ebru');
  assert.equal(win.Flow.viewFrom({ settings: { theme: 'yok', wallStyle: 'yok' }, dates: [] }).theme, 'dark');
  assert.equal(win.Flow.viewFrom({ settings: { wallStyle: 'yok' }, dates: [] }).style, 'ipek');
  const a = win.Flow.keyOf(win.Flow.viewFrom({ settings: { wallStyle: 'dalga' }, dates: [] }));
  const b = win.Flow.keyOf(win.Flow.viewFrom({ settings: { wallStyle: 'topo' }, dates: [] }));
  assert.notEqual(a, b, 'tarz değişince duvar kağıdı yeniden çizilir');
});

test('görünüm kodu: üretilen kod aynı ayarlara döner, bozuk kod anlaşılır hata verir', () => {
  const s = { ...store.DEFAULTS().settings, wallStyle: 'ebru', theme: 'mint', roomView: 'istanbul', catCoat: 'alaca', cardStyle: 'pixel', cardRadius: 'keskin', font: 'mono', clockStyle: 'analog', musicStyle: 'kaset', pixelScene: 'koi', cardAlpha: 65 };
  const code = store.encodeLook(s);
  assert.match(code, /^MASA-[0-9A-Z]{4}(-[0-9A-Z]{1,4})+$/);
  const back = store.decodeLook(code);
  for (const key of [...Object.keys(store.LOOKS), 'cardAlpha']) assert.equal(back[key], s[key], key);
  // Küçük harf, boşluk, eksik tire fark etmez.
  assert.deepEqual(store.decodeLook(` ${code.toLowerCase().replace(/-/g, ' ')} `), back);
  // Varsayılan ayarların kodu varsayılanlara döner.
  const def = store.decodeLook(store.encodeLook(store.DEFAULTS().settings));
  for (const [key, [d]] of Object.entries(store.LOOKS)) assert.equal(def[key], d, key);
  // Pixel sahneden önceki (10 anahtarlı) kodlar hâlâ geçerli; sahne varsayılan (oda) kalır.
  const raw = code.replace(/-/g, '').slice(4);
  const LOOKS_V1_LEN = 10; // sürüm + 9 anahtar + saydamlık: ilk biçimden (10 anahtar) kısa
  const old = store.decodeLook('MASA' + raw.slice(0, 11) + raw.slice(-1));
  assert.equal(old.pixelScene, 'oda');
  assert.equal(old.musicStyle, 'kaset');
  assert.equal(old.cardAlpha, 65);
  assert.throws(() => store.decodeLook('merhaba'), /Masa görünüm kodu değil/);
  assert.throws(() => store.decodeLook('MASA-2000'), /başka bir sürüm/);
  assert.throws(() => store.decodeLook('MASA' + raw.slice(0, LOOKS_V1_LEN)), /eksik/);
  assert.throws(() => store.decodeLook(`MASA-1${'Z'.repeat(Object.keys(store.LOOKS).length + 1)}`), /olmayan bir seçenek/);
});

test('parseWeather: open-meteo yanıtı hava kartına', () => {
  const j = {
    current: { temperature_2m: 13.6, weather_code: 61, is_day: 0 },
    daily: { time: ['2026-11-07', '2026-11-08', '2026-11-09', '2026-11-10'], weather_code: [61, 3, 0, 2],
      temperature_2m_max: [15.4, 14, 16, 17], temperature_2m_min: [9.2, 8, 9, 10], sunrise: ['2026-11-07T07:01'], sunset: ['2026-11-07T16:57'] },
  };
  const w = store.parseWeather(j, 'İstanbul');
  assert.deepEqual([w.city, w.temp, w.code, w.isDay, w.max, w.min, w.sunset], ['İstanbul', 14, 61, false, 15, 9, '2026-11-07T16:57']);
  assert.deepEqual(w.days.map((d) => [d.date, d.code]), [['2026-11-08', 3], ['2026-11-09', 0], ['2026-11-10', 2]]);
  assert.throws(() => store.parseWeather({}, 'X'));
});

test('klasör bulucu: Türkçe komuttan doğru klasör', () => {
  const E = (path, name, parent, depth, alias) => ({ path, name, parent, depth, alias });
  const entries = [
    E('D', 'Masaüstü', '', 0, 'desktop'),
    E('D/Okul', 'Okul', 'Masaüstü', 1),
    E('D/Okul/Ders Notları', 'Ders Notları', 'Okul', 2),
    E('D/Okul/Ders Notları Eski Yedek', 'Ders Notları Eski Yedek', 'Okul', 2),
    E('B/DersNotlari2024', 'DersNotlari2024', 'Belgeler', 1),
    E('I', 'İndirilenler', '', 0, 'downloads'),
    E('D/Okul/Vize/Sorular', 'Sorular', 'Vize', 3),
    E('B/Notlar', 'Notlar', 'Belgeler', 1),
  ];
  const top = (q, used) => store.rankFolders(entries, q, used).map((e) => e.path);
  assert.deepEqual(store.finderTerms('Ders notlarım klasörünü aç lütfen'), ['ders', 'notlarim']);
  // Yazılırken: yarım kalıp sözcük sayılmaz; tek sözcükse ya da bitmişse (boşluk) sayılır.
  assert.deepEqual(store.finderTerms('ders notlarım kla'), ['ders', 'notlarim']);
  assert.deepEqual(store.finderTerms('ders notlarım klasörünü a'), ['ders', 'notlarim']);
  assert.deepEqual(store.finderTerms('gos'), ['gos']);
  assert.deepEqual(store.finderTerms('ders gos '), ['ders', 'gos']);
  assert.equal(store.foldText('DersNotları İŞÇİ'), 'ders notlari isci');
  assert.equal(top('ders notlarım klasörünü aç')[0], 'D/Okul/Ders Notları');
  assert.equal(top('ders notlari')[0], 'D/Okul/Ders Notları');
  assert.equal(top('drs notlar')[0], 'D/Okul/Ders Notları', 'yazım hatası');
  assert.equal(top('not')[0], 'B/Notlar', 'yarım yazınca kısa ve tam ad önce');
  assert.equal(top('indirilenler')[0], 'I');
  assert.equal(top('downloads aç')[0], 'I');
  assert.equal(top('vize sorular')[0], 'D/Okul/Vize/Sorular', 'üst klasörün adı da sayılır');
  assert.deepEqual(top('fizik'), []);
  // Adı birebir tutan, sık açılandan önce gelir; ama aynı cümleyle açılan klasör en öne geçer.
  const used = { 'B/DersNotlari2024': { n: 9, at: Date.now() } };
  assert.equal(top('ders notları', used)[0], 'D/Okul/Ders Notları');
  assert.equal(top('ders notları', { 'B/DersNotlari2024': { n: 1, at: Date.now(), q: 'ders notlari' } })[0], 'B/DersNotlari2024');
  assert.deepEqual(top('', used), ['B/DersNotlari2024']);
  const data = {};
  store.useFolder(data, 'X', 5, 'ders notları klasörünü aç'); store.useFolder(data, 'X', 9);
  assert.deepEqual(data.finder.used.X, { n: 2, at: 9, q: 'ders notlari' });
});

test('klasör bulucu: dosyalar, tür sözcüğü ve klasör/dosya önceliği', () => {
  const F = (path, name, parent, depth, file) => ({ path, name, parent, depth, ...(file ? { file: true, kind: store.fileKind(name) } : {}) });
  const entries = [
    F('D/Vize', 'Vize', 'Masaüstü', 1),
    F('D/Vize/vize.pdf', 'vize.pdf', 'Vize', 2, true),
    F('D/Vize/vize cevaplar.docx', 'vize cevaplar.docx', 'Vize', 2, true),
    F('D/Ders Notları', 'Ders Notları', 'Masaüstü', 1),
    F('D/Ders Notları/ders notlari.docx', 'ders notlari.docx', 'Ders Notları', 2, true),
    F('D/Ders Notları/Diferansiyel Hafta 3.pptx', 'Diferansiyel Hafta 3.pptx', 'Ders Notları', 2, true),
    F('D/Tatil Fotoğrafları', 'Tatil Fotoğrafları', 'Masaüstü', 1),
    F('D/Tatil Fotoğrafları/tatil.jpg', 'tatil.jpg', 'Tatil Fotoğrafları', 2, true),
  ];
  const top = (q, used) => store.rankFolders(entries, q, used).map((e) => e.path);
  assert.equal(store.fileKind('Ödev.PDF'), 'pdf');
  assert.equal(store.fileKind('a.txt'), null);
  assert.equal(store.fileKind('kurulum.exe'), null);
  assert.equal(store.finderWant('vize klasörünü aç'), 'folder');
  assert.equal(store.finderWant('vize dosyasını aç'), 'file');
  assert.equal(store.finderWant('vize pdf'), 'kind');
  assert.equal(store.finderWant('vize'), null);
  // İpucu yoksa ya da "klasör" yazılmışsa klasör önde; "dosya" yazılınca dosya.
  assert.equal(top('vize')[0], 'D/Vize');
  assert.equal(top('ders notlarım klasörünü aç')[0], 'D/Ders Notları');
  assert.equal(top('ders notlarım')[0], 'D/Ders Notları');
  assert.equal(top('vize dosyasını aç')[0], 'D/Vize/vize.pdf');
  assert.equal(top('ders notları dosyası')[0], 'D/Ders Notları/ders notlari.docx');
  // Tür sözcüğü: adda yoksa o türdeki dosya tutar; klasör aşağı iner.
  assert.equal(top('vize pdf')[0], 'D/Vize/vize.pdf');
  assert.equal(top("vize pdf'ini aç")[0], 'D/Vize/vize.pdf');
  assert.equal(top('vize word')[0], 'D/Vize/vize cevaplar.docx');
  assert.equal(top('diferansiyel slaytı')[0], 'D/Ders Notları/Diferansiyel Hafta 3.pptx');
  assert.equal(top('diferansiyel')[0], 'D/Ders Notları/Diferansiyel Hafta 3.pptx', 'yalnız dosya tutuyorsa dosya gelir');
  assert.deepEqual(top('pdf'), [], 'tek başına tür: hiç açılmamış dosyalar rastgele gelmez');
  assert.deepEqual(top('pdf', { 'D/Vize/vize.pdf': { n: 2, at: Date.now() } }), ['D/Vize/vize.pdf'], 'daha önce açılan pdf gelir');
  // Tür sözcüğü klasör adında da geçebilir: adı tam tutan klasör önde, dosya hemen arkasında.
  assert.deepEqual(top('tatil fotoğrafları').slice(0, 2), ['D/Tatil Fotoğrafları', 'D/Tatil Fotoğrafları/tatil.jpg']);
  // Yazarken yarım tür sözcüğü liste boşaltmaz.
  assert.deepEqual(store.finderTerms('vize sla'), ['vize']);
  // Aynı cümleyle açılan dosya en öne geçer.
  const pdfUsed = { 'D/Vize/vize.pdf': { n: 3, at: Date.now(), q: 'vize' } };
  assert.equal(top('vize', pdfUsed)[0], 'D/Vize/vize.pdf');
  assert.equal(top('vize klasörü', pdfUsed)[0], 'D/Vize', '"klasör" yazınca dosyanın aynı cümle puanı geçmez');
});

test('günün şiiri: aynı gün aynı şiir, ↻ sıradakine geçer', () => {
  const a = store.poemIndex('2026-11-10', 500);
  assert.equal(a, store.poemIndex('2026-11-10', 500));
  assert.ok(a >= 0 && a < 500);
  assert.notEqual(store.poemIndex('2026-11-10', 500, 1), a);
  assert.notEqual(store.poemIndex('2026-11-11', 500), a);
  assert.equal(store.poemIndex('2026-11-10', 0), -1);
  // Bir hafta boyunca her gün ayrı şiir (çakışma olmasın diye yeterince dağınık).
  const week = new Set(Array.from({ length: 7 }, (_, i) => store.poemIndex(`2026-11-${10 + i}`, 800)));
  assert.equal(week.size, 7);
});

test('kartpostal: günün şarkısı, zamanı, hafta', () => {
  const data = { settings: {} };
  const now = new Date(2026, 10, 10, 21, 40);
  store.addSongTime(data, { title: 'Yol Gözümü Dağlıyor', artist: 'Hayko Cepkin' }, 30, now);
  assert.equal(store.topSong(data, now), null, 'bir dakikadan kısa dinlenen sayılmaz');
  store.addSongTime(data, { title: 'Yol Gözümü Dağlıyor', artist: 'Hayko Cepkin' }, 60, now);
  store.addSongTime(data, { title: 'Başka', artist: '' }, 70, now);
  assert.deepEqual(store.topSong(data, now), { name: 'Yol Gözümü Dağlıyor – Hayko Cepkin', secs: 90 });
  store.addSongTime(data, { title: 'Ertesi gün' }, 90, new Date(2026, 10, 11, 9));
  assert.equal(data.songDay.day, '2026-11-11', 'gün değişince sayaç sıfırlanır');
  assert.equal(store.topSong(data, now), null);

  assert.equal(store.postcardDue(data, new Date(2026, 10, 10, 21, 0)), false, '21:30 öncesi değil');
  assert.equal(store.postcardDue(data, now), true);
  data.postcard = { last: '2026-11-10' };
  assert.equal(store.postcardDue(data, now), false, 'günde bir kez');
  data.postcard = null;
  data.settings.postcards = false;
  assert.equal(store.postcardDue(data, now), false, 'ayardan kapalı');

  assert.equal(store.isoWeek(new Date(2026, 10, 10)), '2026-H46');
  assert.equal(store.isoWeek(new Date(2027, 0, 1)), '2026-H53');
  assert.deepEqual(store.weekDays(new Date(2026, 10, 11)), ['2026-11-09', '2026-11-10', '2026-11-11']);
  assert.equal(store.weekDays(new Date(2026, 10, 15)).length, 7, 'pazar: pazartesiden pazara');
});

test('yaşayan oda: sınav haftası, doğum günü, bayram', () => {
  assert.deepEqual(store.roomEvents({}), { exam: false, birthday: false, feast: false, national: false });
  const exam = store.roomEvents({ academic: { current: [{ kind: 'midterm' }] } });
  assert.equal(exam.exam, true);
  assert.equal(store.roomEvents({ academic: { current: [{ kind: 'apply' }] } }).exam, false, 'başvuru dönemi sınav değil');
  assert.equal(store.roomEvents({ dates: [{ title: 'Annemin doğum günü', left: 0 }] }).birthday, true);
  assert.equal(store.roomEvents({ dates: [{ title: 'Annemin doğum günü', left: 3 }] }).birthday, false, 'yalnız bugün');
  assert.equal(store.roomEvents({ dates: [{ title: 'Vize', left: 0 }] }).birthday, false);
  assert.equal(store.roomEvents({ academic: { holiday: { name: 'Ramazan Bayramı' } } }).feast, true);
  const rep = store.roomEvents({ academic: { holiday: { name: 'Cumhuriyet Bayramı' } } });
  assert.equal(rep.national, true);
  assert.equal(rep.feast, false);
});

test('kilit saati: müzik yokken günün cümlesi', () => {
  assert.equal(store.quietLine(new Date(2026, 10, 10, 22, 5), { code: 61, temp: 12 }), 'Salı gecesi, 12°, yağmur camlara vuruyor.');
  assert.equal(store.quietLine(new Date(2026, 10, 10, 9, 0), { code: 0, temp: 8 }), 'Salı sabahı, 8°, gök açık.');
  assert.match(store.quietLine(new Date(2026, 10, 10, 23, 0), { code: 0, temp: 4 }), /yıldızlar|berrak/, 'açık gece');
  assert.equal(store.quietLine(new Date(2026, 10, 10, 18, 30), null), 'Salı akşamı.');
  assert.equal(store.weatherKind(71), 'snow');
  assert.equal(store.weatherKind(81), 'rain');
});

test('kart düzeni: bilinmeyen ve tekrar eden yuvalar atılır, eksikler varsayılan yerine eklenir', () => {
  const l = store.cleanLayout({ main: [{ id: 'music', size: 'full' }, 'x', { id: 'pix', size: 'dev' }, { id: 'music' }], side: ['poem', 'poem', 'classes', 7] });
  assert.deepEqual(l.main.slice(0, 2), [{ id: 'music', size: 'full' }, { id: 'pix', size: 'half' }]);
  assert.deepEqual(l.side.slice(0, 2), ['poem', 'classes']);
  const all = [...l.main.map((e) => e.id), ...l.side];
  assert.equal(all.length, store.LAYOUT_SLOTS.length);
  assert.equal(new Set(all).size, all.length);
  assert.deepEqual(store.cleanLayout(null), store.cleanLayout(store.DEFAULT_LAYOUT));
  assert.equal(store.cleanLayout(null).main[0].id, 'pix');
});

test('pixel sahneler: her sahne her boyutta, havada ve saatte kartı eksiksiz doldurur, tıklamaya dayanır', () => {
  const root = path.join(__dirname, '..');
  const win = {};
  new Function('window', fs.readFileSync(path.join(root, 'ui', 'scenes.js'), 'utf8'))(win);
  new Function('window', fs.readFileSync(path.join(root, 'ui', 'scenes2.js'), 'utf8'))(win);
  new Function('window', fs.readFileSync(path.join(root, 'ui', 'scenes3.js'), 'utf8'))(win);
  new Function('window', fs.readFileSync(path.join(root, 'ui', 'scenes4.js'), 'utf8'))(win);
  new Function('window', fs.readFileSync(path.join(root, 'ui', 'games.js'), 'utf8'))(win);
  new Function('window', fs.readFileSync(path.join(root, 'ui', 'arena.js'), 'utf8'))(win);
  new Function('window', fs.readFileSync(path.join(root, 'ui', 'pixel.js'), 'utf8'))(win);
  const kit = win.PixelRoom.kit;
  const cases = [
    { c: 12, hour: 12, kind: 'clear', month: 3 }, { c: 18.2, hour: 18.3, kind: 'part', month: 9, playing: true },
    { c: 23, hour: 23, kind: 'clear', month: 6 }, { c: 14, hour: 14, kind: 'rain', month: 10 },
    { c: 10, hour: 10, kind: 'snow', month: 0 }, { c: 4, hour: 4, kind: 'storm', month: 7 }, { c: 7, hour: 7, kind: 'fog', month: 5 },
  ];
  for (const id of win.PixelScenes.ids) {
    // Yüksek çözünürlüklü sahneler kartı ≈100 satırla doldurur; küçük kartlarda da çalışmalı.
    const sizes = win.PixelScenes.hd.has(id) ? [[244, 99], [192, 96], [300, 128], [128, 60]] : [[128, 60], [96, 54], [150, 66], [250, 66], [250, 110], [512, 62]]; // 250×66 yan sütuna uzanan kart, 250×110 yüksek kart, 512×62 tam genişlik
    for (const [W, H] of sizes) {
      for (const v of cases) {
        const sc = win.PixelScenes.create(id, kit);
        let B;
        for (let f = 0; f < 25; f++) {
          B = sc.draw({ W, H, now: 1e12 + f * 100, frame: f, sky: win.PixelRoom.skyAt(v.c), night: v.c < 6.3 || v.c > 19, moon: 0.4,
            beat: !!v.playing && f % 4 === 0, bob: 0, tilt: 0, tail: f % 2, acc: null, phase: 'idle', focusing: false, stage: f % 6,
            fullness: f > 12 ? 0.1 : 1, coat: win.PixelRoom.coatOf('alaca'), calNum: 3, calExam: f % 2 === 0, poster: new Uint8ClampedArray(324).fill(200), state: { focusTotal: { count: f * 3 }, focus: { today: { count: f > 15 ? 1 : 0 }, week: 4, phase: 'work', total: 1500, left: 600 }, claude: { limits: { five_hour: { used_percentage: f * 4 } } }, classes: { current: { short: 'WEB' } } }, matchDay: f % 2 ? { colors: ['#ffd200', '002f6c'] } : null, ...v });
          if (f === 10) sc.click(Math.floor(W / 2), Math.floor(H * 0.7), { now: 1e12 + f * 100 });
          if (f === 12) sc.click(W - 4, 3, { now: 1e12 + f * 100 }); // saat köşesi: tarih
          if (f === 14) sc.move?.(Math.floor(W / 3), Math.floor(H / 2), 1e12 + f * 100);
          if (f === 16) sc.press?.(true);
          if (f === 20) sc.press?.(false);
          for (const k of ['up', 'left', 'right', 'down', 'act']) if (f === 21) { sc.key?.(k, true, 1e12 + f * 100, false); sc.key?.(k, false, 1e12 + f * 100, false); }
        }
        assert.equal(B.w, W); assert.equal(B.h, H);
        let empty = 0;
        for (let i = 3; i < B.d.length; i += 4) if (B.d[i] !== 255) empty++;
        assert.equal(empty, 0, `${id} ${W}x${H} ${v.kind}: boş piksel`);
      }
    }
  }
});

test('pixel kart: gezgin yalnız zemini dipte olan sahnelerde yürür, kedi yalnız kedili sahnelerde', () => {
  const root = path.join(__dirname, '..');
  const win = {};
  for (const f of ['scenes.js', 'scenes2.js', 'scenes3.js', 'scenes4.js', 'pixel.js']) new Function('window', fs.readFileSync(path.join(root, 'ui', f), 'utf8'))(win);
  const kit = win.PixelRoom.kit, coat = win.PixelRoom.coatOf('kara');
  for (const kind of ['kedi', 'kervan']) {
    const wk = win.PixelScenes.walker();
    wk.now();
    const B = win.PixelScenes.lib.Buf(160, 60);
    let box = null;
    for (let f = 0; f < 200; f++) {
      wk.draw(B, { now: 1e12 + f * 100, kind, scene: kind === 'kedi' ? 'tren' : 'kamp', coat, c: 12, kit });
      const changed = B.d.some((v, i) => i % 4 === 3 && v === 255);
      if (changed && !box) box = true;
    }
    assert.ok(box, `${kind}: çizilmedi`);
    // Akvaryumda çıkmaz.
    const A = win.PixelScenes.lib.Buf(160, 60), wa = win.PixelScenes.walker();
    wa.now();
    for (let f = 0; f < 50; f++) wa.draw(A, { now: 1e12 + f * 100, kind, scene: 'akvaryum', coat, c: 12, kit });
    assert.ok(A.d.every((v) => v === 0), `${kind}: akvaryumda yürümemeli`);
    assert.equal(wa.click(10, 58, 1e12), false);
  }
  // Kedi, kedisi olmayan sahnede (kamp) yürümez.
  const K = win.PixelScenes.lib.Buf(160, 60), wkK = win.PixelScenes.walker();
  wkK.now();
  for (let f = 0; f < 50; f++) wkK.draw(K, { now: 1e12 + f * 100, kind: 'kedi', scene: 'kamp', coat, c: 12, kit });
  assert.ok(K.d.every((v) => v === 0), 'kedi: kampta yürümemeli');
});

test('pixel kart ayarları: eski Geniş kart ve Oda boyutu yeni seçeneklere taşınır', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-pix-'));
  const file = path.join(dir, 'veri.json');
  fs.writeFileSync(file, JSON.stringify({ v: 3, onboarded: true, settings: { pixelWide: false, pixelSize: 'l' } }));
  let s = store.load(file).settings;
  assert.equal(s.pixelWidth, 'kart'); assert.equal(s.pixelH, 17);
  assert.ok(!('pixelWide' in s) && !('pixelSize' in s));
  fs.writeFileSync(file, JSON.stringify({ v: 3, onboarded: true, settings: { pixelSize: 's' } }));
  s = store.load(file).settings;
  assert.equal(s.pixelWidth, 'yan'); assert.equal(s.pixelH, 11); assert.equal(s.pixelFrame, 'cam'); assert.equal(s.pixelWalker, 'kedi');
  fs.writeFileSync(file, JSON.stringify({ v: 3, onboarded: true, settings: { pixelWidth: 'tam', pixelH: 20 } }));
  s = store.load(file).settings;
  assert.equal(s.pixelWidth, 'tam'); assert.equal(s.pixelH, 20);
});

test('etkinlikler kartı: biten düşer, sıralanır, yer/kategori/ücret/son başvuru düzgün okunur', () => {
  const now = new Date(2026, 10, 15, 12);
  const rows = [
    { id: 3, title: '  DataCamp   26 ', start_date: '2026-11-20', end_date: '2026-11-22', city: 'İstanbul', cat: 'teknoloji', deadline: '2026-11-18', slug: 'datacamp', ucret: 'ücretsiz', katilim: 'yüzyüze' },
    { id: 1, title: 'Bitti', start_date: '2026-11-01', end_date: '2026-11-14', city: 'Ankara', cat: 'egitim', slug: 'bitti' },
    { id: 2, title: 'Süren bootcamp', start_date: '2026-10-01', end_date: '2026-11-30', city: '', cat: '', katilim: 'online', ucret: 'ücretli', slug: 'boot' },
    { id: 4, title: 'Tek gün', start_date: '2026-11-15', end_date: null, city: 'Zoom', cat: 'yarisman', deadline: 'yok', slug: 'tek' },
    { id: 5, title: 'Hibrit', start_date: '2026-11-25', end_date: '2026-11-24', city: 'Kocaeli', cat: 'bilinmeyen', katilim: 'hibrit', slug: 'h' },
    { id: 6, title: '', start_date: '2026-11-25' }, { id: 7, title: 'Tarihsiz' }, null,
  ];
  const l = store.parseEtkinlikler(rows, now);
  assert.deepEqual(l.map((e) => e.id), ['2', '4', '3', '5']);
  const [boot, tek, dc, hib] = l;
  assert.equal(boot.place, 'Online'); assert.equal(boot.cat, 'diger'); assert.equal(boot.paid, true);
  assert.equal(tek.end, '2026-11-15'); assert.equal(tek.place, 'Online'); assert.equal(tek.deadline, '');
  assert.equal(dc.title, 'DataCamp 26'); assert.equal(dc.place, 'İstanbul'); assert.equal(dc.deadline, '2026-11-18'); assert.equal(dc.paid, false);
  assert.equal(hib.end, '2026-11-25', 'bitiş başlangıçtan önceyse başlangıç'); assert.equal(hib.place, 'Kocaeli · hibrit'); assert.equal(hib.cat, 'diger');
  assert.deepEqual(store.parseEtkinlikler('bozuk', now), []);
  assert.ok(store.LAYOUT_SLOTS.includes('etkinlik') && store.DEFAULT_LAYOUT.side.includes('etkinlik'));
});

test('retryDelay: 30 sn den baslar, ikiye katlanir, 15 dk da durur', () => {
  assert.equal(store.retryDelay(1), 30000);
  assert.equal(store.retryDelay(2), 60000);
  assert.equal(store.retryDelay(5), 8 * 60000);
  assert.equal(store.retryDelay(6), 15 * 60000);
  assert.equal(store.retryDelay(100), 15 * 60000);
  assert.equal(store.retryDelay(0), 30000);
  assert.equal(store.retryDelay(NaN), 30000);
});
test('hafif mod: otomatikte zayıf bilgisayarda açık, elle seçim geçerli', () => {
  const GB = 1024 ** 3;
  const weak = { mem: 4 * GB, cpus: 8 }, strong = { mem: 16 * GB, cpus: 16 }, twoCore = { mem: 16 * GB, cpus: 2 };
  assert.equal(store.weakMachine(weak), true);
  assert.equal(store.weakMachine(twoCore), true);
  assert.equal(store.weakMachine(strong), false);
  assert.equal(store.weakMachine({ mem: 0, cpus: 0 }), false); // bilinmiyorsa zayıf sayılmaz
  assert.equal(store.liteOn({ lite: 'auto' }, weak), true);
  assert.equal(store.liteOn({}, weak), true);
  assert.equal(store.liteOn({ lite: 'auto' }, strong), false);
  assert.equal(store.liteOn({ lite: 'on' }, strong), true);
  assert.equal(store.liteOn({ lite: 'off' }, weak), false);
  assert.equal(store.liteOn({ lite: 'garip' }, weak), true);
  assert.equal(store.liteOn(null, strong), false);
  // Otomatik: pilde de açık; elle kapatılmışsa pilde de kapalı.
  assert.equal(store.liteOn({ lite: 'auto' }, strong, true), true);
  assert.equal(store.liteOn({ lite: 'off' }, strong, true), false);
});

test('özel gün süsü: öncelik ve tarihler', () => {
  const at = (s) => new Date(`${s}T12:00:00`);
  assert.equal(store.decorOf({}, at('2026-11-17')), null);
  assert.equal(store.decorOf({}, at('2026-12-24')), 'yilbasi');
  assert.equal(store.decorOf({}, at('2027-01-02')), 'yilbasi');
  assert.equal(store.decorOf({}, at('2027-01-03')), null);
  assert.equal(store.decorOf({}, at('2027-02-14')), 'ramazan', 'Ramazan 14 Şubat\'tan önce gelir');
  assert.equal(store.decorOf({}, at('2028-02-14')), 'ramazan');
  assert.equal(store.decorOf({}, at('2026-02-14')), 'sevgili');
  assert.equal(store.decorOf({ academic: { holiday: { name: 'Ramazan Bayramı' } } }, at('2027-03-09')), 'bayram');
  assert.equal(store.decorOf({ academic: { holiday: { name: 'Cumhuriyet Bayramı' } } }, at('2026-10-29')), 'milli');
  assert.equal(store.decorOf({ dates: [{ title: 'Doğum günüm', left: 0 }] }, at('2026-12-24')), 'dogum');
  assert.equal(store.decorOf({ settings: { decor: false } }, at('2026-12-24')), null);
});

test('odak serisi, ödüller ve yılın pikselleri', () => {
  const now = new Date('2026-11-17T15:00:00');
  const data = { focusLog: { '2026-11-14': { count: 1, mins: 25 }, '2026-11-15': { count: 2, mins: 50 }, '2026-11-16': { count: 1, mins: 25 }, '2026-11-01': { count: 1, mins: 25 }, '2026-11-02': { count: 1, mins: 25 }, '2026-11-03': { count: 1, mins: 25 }, '2026-11-04': { count: 1, mins: 25 } }, usage: {}, moods: {} };
  let s = store.focusStreak(data, now);
  assert.equal(s.current, 3, 'bugün henüz tur yok: dünden geriye 3 gün');
  assert.equal(s.todayDone, false);
  assert.equal(s.best, 4);
  assert.equal(s.days.length, 14);
  assert.equal(s.days[13].day, '2026-11-17');
  data.focusLog['2026-11-17'] = { count: 1, mins: 25 };
  s = store.focusStreak(data, now);
  assert.equal(s.current, 4);
  assert.equal(store.focusStreak({ focusLog: { '2026-11-10': { count: 1 } } }, now).current, 0, 'kopan seri');

  assert.deepEqual(store.focusRewards(0), { count: 0, fish: 0, plants: 0, koi: 0, next: 5 });
  assert.deepEqual(store.focusRewards(12), { count: 12, fish: 2, plants: 2, koi: 1, next: 3 });
  assert.equal(store.focusRewards(1000).fish, 8);
  assert.equal(store.focusRewards(1000).koi, 4);
  assert.equal(store.focusRewards(1000).next, 0);

  assert.equal(store.setMood(data, '2026-11-17', 4), true);
  assert.equal(store.setMood(data, '2026-11-17', 9), false);
  assert.equal(store.setMood(data, 'bozuk', 3), false);
  const y = store.yearPixels(data, 2026, now);
  assert.equal(y.days.length, 365);
  const d = y.days.find((x) => x.day === '2026-11-17');
  assert.equal(d.mood, 4);
  assert.equal(d.focus, 1);
  assert.equal(y.days.find((x) => x.day === '2026-12-01').future, true);
  assert.equal(y.moods[4], 1);
  assert.equal(store.setMood(data, '2026-11-17', 0), true);
  assert.equal(data.moods['2026-11-17'], undefined);
});

test('etkinlik yıldızı: aç/kapa, yıldızlılar başa', () => {
  const data = {};
  assert.equal(store.toggleEtkStar(data, 'b'), true);
  assert.deepEqual(data.etkStars, ['b']);
  const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.deepEqual(store.starEtkinlikler(list, data.etkStars).map((e) => `${e.id}${e.star ? '*' : ''}`), ['b*', 'a', 'c']);
  assert.equal(store.toggleEtkStar(data, 'b'), false);
  assert.deepEqual(data.etkStars, []);
  assert.equal(store.starEtkinlikler(null, ['a']), null);
  assert.equal(store.toggleEtkStar(data, ''), false);
});

test('maskot ayarı: varsayılan açık, eski canavar seçimi Masa maskotu olur, kapalı kalır', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-maskot-'));
  const file = path.join(dir, 'veri.json');
  fs.writeFileSync(file, JSON.stringify({ v: 3, onboarded: true, settings: { pixelWidth: 'yan' } }));
  assert.equal(store.load(file).settings.mascot, 'masa');
  fs.writeFileSync(file, JSON.stringify({ v: 3, onboarded: true, settings: { mascot: 'hayalet' } }));
  assert.equal(store.load(file).settings.mascot, 'masa');
  fs.writeFileSync(file, JSON.stringify({ v: 3, onboarded: true, settings: { mascot: 'yok' } }));
  assert.equal(store.load(file).settings.mascot, 'yok');
  assert.deepEqual(Object.keys(store.MASCOTS), ['masa', 'yok']);
});

test('yemekhane (kykyemek.com): gün kartları, seçenekler, kalori; Al Götür, su, ekmek atlanır', () => {
  const card = (date, body) => `<div class='card'><p class="text-center fw-bold homePageCardElementColor cardDate" id="date_0" style="x">${date}</p>
    <div class='card-body'><div>${body}<p class="fw-bold food-detail-text">500 ml Su</p><p class="fw-bold food-detail-text">Çeyrek Ekmek</p>
    <p class="food-main-text underline" data-fastmenus='[]' onclick="x">Al Götür Menü</p></div>
    <div><!--Kalori kısmı--><p class="text-end food-main-text"><i class="fa-solid fa-fire-flame-curved"></i> 1100-1500 kcal</p></div></div>
    <div class="cardFooter"><span>3</span></div></div>`;
  const html = card('24 Kas&#x131;m 2026 Sal&#x131;', `<p class="food-main-text">
      <span class='food-main-text'>Domates Çorba</span><span class='slash-separator'>/</span><span class='food-main-text'>Mercimek Çorbası</span></p>
    <p class="food-main-text">Domates&#x2B;Salatal&#x131;k</p><p class="food-main-text">Ayran/Meyve Suyu</p>`)
    + card('25 Kasım 2026 Çarşamba', '') + card('bozuk', '<p class="food-main-text">X</p>');
  const m = store.parseKykMenu(html);
  assert.deepEqual(Object.keys(m), ['2026-11-24']);
  assert.deepEqual(m['2026-11-24'], { items: ['Domates Çorba / Mercimek Çorbası', 'Domates + Salatalık', 'Ayran / Meyve Suyu'], kcal: '1100-1500' });
  assert.deepEqual(store.parseKykMenu(null), {});
  const v = store.kykView('Sakarya', { breakfast: {}, dinner: m }, new Date(2026, 10, 24, 9));
  assert.equal(v.city, 'Sakarya');
  assert.deepEqual(v.days.map((d) => [d.date, !!d.breakfast, !!d.dinner]), [['2026-11-24', false, true], ['2026-11-25', false, false]]);
  assert.equal(v.note, '');
  // Liste hiç yokken de kart kaybolmaz: boş günler + uyarı.
  const e = store.kykView('Sakarya', null, new Date(2026, 10, 24, 9), 'alınamıyor');
  assert.equal(e.note, 'alınamıyor');
  assert.deepEqual(e.days.map((d) => [!!d.breakfast, !!d.dinner]), [[false, false], [false, false]]);
  assert.ok(store.KYK_CITIES.includes('Sakarya') && store.DEFAULTS().settings.kyk === '');
  assert.ok(store.LAYOUT_SLOTS.includes('yemek') && store.DEFAULT_LAYOUT.side.includes('yemek'));
});

test('Claude Code: kayıt satırlarından oturum durumu', () => {
  const T = (s) => `2026-11-30T10:00:${String(s).padStart(2, '0')}.000Z`;
  const at = (s) => Date.parse(T(s));
  const s = store.ccSession('abc', 'masa');
  const lines = [
    { type: 'user', message: { content: 'testleri çalıştır' }, timestamp: T(0) },
    { type: 'assistant', message: { stop_reason: 'tool_use', content: [{ type: 'thinking' }] }, timestamp: T(2) },
    { type: 'assistant', message: { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'npm test -- --secret=x', description: 'Birim testlerini çalıştır' } }] }, timestamp: T(3) },
  ];
  for (const j of lines) store.ccApply(s, j);
  let v = store.ccView([s], at(5));
  assert.equal(v[0].state, 'calisiyor');
  assert.equal(v[0].text, 'Birim testlerini çalıştır', 'komutun kendisi değil, açıklaması görünür');
  assert.equal(v[0].project, 'masa');
  // Onay bildirimi (Notification kancası) bekleyen araçtan sonra geldiyse "onay".
  s.waitAt = at(6);
  assert.equal(store.ccView([s], at(7))[0].state, 'onay');
  store.ccApply(s, { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1' }] }, timestamp: T(9) });
  store.ccApply(s, { type: 'assistant', message: { content: [{ type: 'tool_use', id: 't2', name: 'Edit', input: { file_path: 'C:\\x\\ui\\scene.js' } }] }, timestamp: T(10) });
  v = store.ccView([s], at(11));
  assert.equal(v[0].state, 'calisiyor', 'yeni araç gelince onay biter');
  assert.equal(v[0].text, 'scene.js düzenleniyor');
  store.ccApply(s, { type: 'assistant', message: { content: [{ type: 'tool_use', id: 't3', name: 'AskUserQuestion', input: {} }] }, timestamp: T(12) });
  assert.equal(store.ccView([s], at(13))[0].state, 'soru');
  store.ccApply(s, { type: 'system', subtype: 'turn_duration', durationMs: 20000, timestamp: T(20) });
  v = store.ccView([s], at(25));
  assert.deepEqual([v[0].state, v[0].took, v[0].tools], ['bitti', 20000, 3]);
  assert.equal(store.ccView([s], at(20) + 16 * 60000).length, 0, '15 dk sonra kart temizlenir');
  // Alt ajan satırları (isSidechain) ve eğik çizgi komut çıktıları turu değiştirmez; Esc "durduruldu".
  const k = store.ccSession('k', 'p');
  store.ccApply(k, { type: 'user', message: { content: 'yap' }, timestamp: T(0) });
  store.ccApply(k, { type: 'assistant', isSidechain: true, message: { content: [{ type: 'tool_use', id: 'x', name: 'Read', input: {} }] }, timestamp: T(1) });
  assert.equal(Object.keys(k.pending).length, 0);
  store.ccApply(k, { type: 'user', message: { content: [{ type: 'text', text: '[Request interrupted by user]' }] }, timestamp: T(2) });
  assert.equal(store.ccView([k], at(3))[0].state, 'durdu');
  // Kapanmış oturum: araç sürmüyorsa 15 dk sessizlikten sonra görünmez.
  const z = store.ccSession('z', 'p');
  store.ccApply(z, { type: 'user', message: { content: 'yap' }, timestamp: T(0) });
  assert.equal(store.ccView([z], at(0) + 16 * 60000).length, 0);
  // turn_duration yazmayan sürüm: araçsız end_turn + 20 sn sessizlik = bitti.
  const e = store.ccSession('e', 'p');
  store.ccApply(e, { type: 'user', message: { content: 'selam' }, timestamp: T(0) });
  store.ccApply(e, { type: 'assistant', message: { stop_reason: 'end_turn', content: [{ type: 'text', text: 'merhaba' }] }, timestamp: T(4) });
  assert.equal(store.ccView([e], at(10))[0].state, 'calisiyor');
  assert.equal(store.ccView([e], at(30))[0].state, 'bitti');
  assert.equal(store.ccLabel('mcp__pixellab__create_map', {}), 'pixellab aracı');
});

test('Abonelikler: sonraki ödeme, ay sonu, TL karşılığı, yarın bildirimi', () => {
  const now = new Date(2026, 10, 30, 10); // 30 Kasım 2026
  const sub = (start, cycle = 'ay', extra = {}) => ({ id: start + cycle, name: 'X', price: 100, cur: 'TRY', cycle, start, ...extra });
  const ymd = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  assert.equal(ymd(store.subNext(sub('2026-01-14'), now)), '2026-12-14');
  assert.equal(ymd(store.subNext(sub('2026-03-30'), now)), '2026-11-30', 'bugün ödeme günü');
  assert.equal(ymd(store.subNext(sub('2026-01-31'), now)), '2026-11-30', 'kısa ayda son gün');
  assert.equal(ymd(store.subNext(sub('2026-01-31'), new Date(2027, 0, 31))), '2027-1-31');
  assert.equal(ymd(store.subNext(sub('2027-02-28'), now)), '2027-2-28', 'ilk ödeme ileride');
  assert.equal(ymd(store.subNext(sub('2025-06-01', 'yil'), now)), '2027-6-1');
  const v = store.subsView([sub('2026-01-14'), sub('2026-01-01', 'yil', { price: 1200 }), sub('2026-12-01', 'ay', { cur: 'USD', price: 20 })], { usd: { v: 42.5 } }, now);
  assert.deepEqual(v.list.map((x) => x.days), [1, 14, 32]);
  assert.equal(v.list[0].tl, 850);
  assert.equal(v.month, 100 + 100 + 850);
  assert.equal(v.missing, false);
  assert.equal(store.subsView([sub('2026-01-01', 'ay', { cur: 'EUR' })], { usd: { v: 40 } }, now).missing, true, 'kur yoksa eksik');
  const data = { subs: [sub('2026-01-01', 'ay', { name: 'Spotify' })], notified: {} };
  assert.equal(store.dueSubs(data, null, now).length, 1, 'yarın 1 Aralık');
  assert.equal(store.dueSubs(data, null, now).length, 0, 'bir kez bildirilir');
  assert.throws(() => store.subClean({ name: '', price: 5, start: '2026-01-01' }));
  assert.throws(() => store.subClean({ name: 'a', price: 'abc', start: '2026-01-01' }));
  assert.deepEqual(store.subClean({ name: ' spotify ', price: '59,99', start: '2026-12-14' }), { name: 'spotify', price: 59.99, cur: 'TRY', cycle: 'ay', start: '2026-12-14', color: '#1db954' });
});

test('Pencere yerleştirici: düzen planı', () => {
  const w = [{ h: 1 }, { h: 2 }, { h: 3 }];
  assert.deepEqual(store.arrangePlan('sol', w), [{ h: 1, r: [0, 0, 0.5, 1] }]);
  assert.equal(store.arrangePlan('dort', w).length, 3, 'eldeki kadar pencere');
  assert.deepEqual(store.arrangePlan('iki', w).map((p) => p.h), [1, 2]);
  assert.deepEqual(store.arrangePlan('yok', w), []);
  assert.deepEqual(store.arrangePlan('sol', []), []);
  for (const [, , r] of store.ARRANGE_ONE) assert.ok(r[0] + r[2] <= 1.0001 && r[1] + r[3] <= 1.0001);
});

// ── 3.64: yenilikler, güvenli açılış, görünüm bağlantısı ──
test('cmpVersion: sürümleri sayıyla karşılaştırır', () => {
  assert.ok(store.cmpVersion('3.64.0', '3.63.2') > 0);
  assert.ok(store.cmpVersion('3.10.0', '3.9.9') > 0);
  assert.equal(store.cmpVersion('3.64.0', '3.64.0'), 0);
  assert.ok(store.cmpVersion('3.63.2', '3.64.0') < 0);
});

test('parseChangelog + newsFor: yeni sürümlerin maddeleri, en yeni önce', () => {
  const md = '# Sürüm notları\n\nGiriş.\n\n## 3.64.0\n\n- **Yenilikler:** güncellemeden sonra `bir kez`.\n- Düz madde\n  devamı\n\n## 3.63.2\n\n- **Hata:** düzeldi.\n\n## 3.63.0\n\n- **Ses kartı:** yeni.\n';
  const list = store.parseChangelog(md);
  assert.deepEqual(list.map((v) => v.version), ['3.64.0', '3.63.2', '3.63.0']);
  assert.deepEqual(list[0].items[0], { title: 'Yenilikler', text: 'Güncellemeden sonra bir kez.' });
  assert.deepEqual(list[0].items[1], { title: '', text: 'Düz madde devamı' });
  assert.deepEqual(store.newsFor(list, '3.63.0', '3.64.0').map((v) => v.version), ['3.64.0', '3.63.2']);
  assert.deepEqual(store.newsFor(list, undefined, '3.64.0').map((v) => v.version), ['3.64.0']); // özellikten önceki kurulum
  assert.deepEqual(store.newsFor(list, '3.64.0', '3.64.0'), []);
  assert.deepEqual(store.newsFor(list, '3.65.0', '3.64.0'), []); // geri dönülmüş sürüm
});

test('gerçek CHANGELOG.md ayrıştırılır, şu anki sürümün notu var', () => {
  const list = store.parseChangelog(require('fs').readFileSync(require('path').join(__dirname, '..', 'CHANGELOG.md'), 'utf8'));
  const v = require('../package.json').version;
  // Yenilikler penceresi sürümün notunu gösterir; yama sürümünün (x.y.1) notu yoksa pencere açılmaz, x.y.0'ınki yeter.
  const cur = list.find((x) => x.version === v) || list.find((x) => x.version === v.replace(/\.\d+$/, '.0'));
  assert.ok(cur, `CHANGELOG.md'de ## ${v} yok`);
  assert.ok(cur.items.length > 0);
});

test('safeReset: görünüm ve yerleşim varsayılana döner, kişisel veri kalır', () => {
  const data = store.DEFAULTS();
  data.todos = [{ id: 'a', text: 'ödev' }];
  Object.assign(data.settings, { pixelScene: 'kamp', pixelH: 26, layout: { main: [], side: [] }, city: { name: 'Ankara' }, cardAlpha: 40 });
  const changed = store.safeReset(data);
  assert.deepEqual(changed.sort(), ['cardAlpha', 'layout', 'pixelH', 'pixelScene']);
  assert.equal(data.settings.pixelScene, 'oda');
  assert.equal(data.settings.pixelH, 13);
  assert.equal('layout' in data.settings, false);
  assert.equal(data.settings.city.name, 'Ankara');
  assert.equal(data.todos.length, 1);
  assert.deepEqual(store.safeReset(data), []);
});

test('lookFromArg: masa:// ve site bağlantısından görünüm kodu', () => {
  const code = store.encodeLook({ pixelScene: 'kamp' });
  assert.equal(store.lookFromArg(`masa://gorunum/${code}`), code);
  assert.equal(store.lookFromArg(`masa://gorunum/${code}/`), code); // Windows sona / ekleyebilir
  assert.equal(store.lookFromArg(store.lookLink(code)), code);
  assert.equal(store.lookFromArg('--klasor-ac'), null);
  assert.equal(store.lookFromArg('masa://baska/MASA-1'), null);
  assert.deepEqual(store.decodeLook(store.lookFromArg(store.lookLink(code))), store.decodeLook(code));
});

// ── 3.66: klasör aç geniş liste ──
test('wideHit: sözcük başı 2, içinde 1, tür sözcüğü, tutmayan 0', () => {
  const f = store.foldText;
  assert.equal(store.wideHit(f('Masa-Setup-3.65.0.exe'), 'file', store.finderTerms('masa setup')), 2);
  assert.equal(store.wideHit(f('Claude Beyin.md'), 'file', store.finderTerms('beyin')), 2);
  assert.equal(store.wideHit(f('Sınav Notları'), null, store.finderTerms('sinav notlari')), 2);
  assert.equal(store.wideHit(f('ProjeRaporu'), null, store.finderTerms('rapor')), 2); // büyük harf sözcük ayırır
  assert.equal(store.wideHit(f('ödevraporu'), null, store.finderTerms('rapor')), 1);
  assert.equal(store.wideHit(f('vize.pdf'), 'pdf', store.finderTerms('vize pdf')), 2);
  assert.equal(store.wideHit(f('final.docx'), 'word', store.finderTerms('pdf')), 0);
  assert.equal(store.wideHit(f('tatil'), null, store.finderTerms('vize')), 0);
});

test('rankFolders: bilinmeyen uzantı adın parçası ("package json" → package.json)', () => {
  const entries = [
    { path: 'a/package.json', name: 'package.json', parent: 'a', depth: 1, file: true, kind: 'file' },
    { path: 'a/package-lock.json', name: 'package-lock.json', parent: 'a', depth: 1, file: true, kind: 'file' },
    { path: 'b/package.json.meta', name: 'package.json.meta', parent: 'b', depth: 6, file: true, kind: 'file' },
  ];
  assert.equal(store.rankFolders(entries, 'package json')[0].name, 'package.json');
});

test('lookFromArg: bağlantıdan bayrak ya da yol sızdırılamaz', () => {
  for (const bad of ['masa://gorunum/MASA-1ABC" --inspect=9229', 'masa://gorunum/MASA-1ABC --remote-debugging-port=1', 'masa://gorunum/../../veri.json',
    'masa://gorunum/MASA-1ABC/../x', 'masa://gorunum/', '--inspect', 'MASA-1ABC', 'https://evil.example/masa/#g=MASA-1ABC']) {
    assert.equal(store.lookFromArg(bad), null, bad);
  }
});

test('icoFromPngs: PNG gömülü .ico başlığı ve kayıtları doğru', () => {
  const a = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2]), b = Buffer.from([0x89, 0x50, 0x4e, 0x47, 3, 4, 5]);
  const ico = store.icoFromPngs([{ size: 16, png: a }, { size: 256, png: b }]);
  assert.equal(ico.readUInt16LE(2), 1, 'tür: simge');
  assert.equal(ico.readUInt16LE(4), 2, 'iki görüntü');
  assert.equal(ico.readUInt8(6), 16);
  assert.equal(ico.readUInt8(6 + 16), 0, '256 px 0 yazılır');
  assert.equal(ico.readUInt16LE(6 + 6), 32, '32 bit');
  const off0 = ico.readUInt32LE(6 + 12), off1 = ico.readUInt32LE(6 + 16 + 12);
  assert.equal(off0, 6 + 32);
  assert.deepEqual(ico.subarray(off0, off0 + a.length), a);
  assert.equal(ico.readUInt32LE(6 + 16 + 8), b.length);
  assert.deepEqual(ico.subarray(off1), b);
});

test('icoFromPngs: küçük boy DIB olarak, alttan üste ve maskeli yazılır', () => {
  const size = 2, bgra = Buffer.from([1, 2, 3, 255, 4, 5, 6, 255, 7, 8, 9, 128, 10, 11, 12, 0]); // üst satır: 1,4; alt satır: 7,10
  const ico = store.icoFromPngs([{ size, bgra }]);
  const off = ico.readUInt32LE(6 + 12), len = ico.readUInt32LE(6 + 8);
  assert.equal(len, 40 + 16 + 4 * size, 'başlık + pikseller + AND maskesi');
  assert.equal(ico.readUInt32LE(off), 40);
  assert.equal(ico.readInt32LE(off + 8), size * 2, 'yükseklik iki katı');
  assert.equal(ico.readUInt16LE(off + 14), 32);
  assert.equal(ico[off + 40], 7, 'ilk satır görüntünün alt satırı');
  assert.equal(ico[off + 40 + 8], 1);
});

test('pano kartı: link/yazı ayrımı, en çok 8, aynısı öne gelir, bir haftada kalkar', () => {
  assert.deepEqual(store.pinFromText('  https://www.youtube.com/watch?v=x '), { kind: 'link', url: 'https://www.youtube.com/watch?v=x' });
  assert.equal(store.pinFromText('bak https://a.com').kind, 'text');
  assert.equal(store.pinFromText('javascript:alert(1)').kind, 'text');
  assert.equal(store.pinFromText('   '), null);
  const d = { pins: [] };
  const now = Date.now();
  for (let i = 0; i < 10; i++) store.addPin(d, { kind: 'text', text: `t${i}` }, `id${i}`, now);
  assert.equal(d.pins.length, store.PIN_MAX);
  assert.equal(d.pins[0].text, 't9');
  const { dropped } = store.addPin(d, { kind: 'text', text: 't5' }, 'yeni', now);
  assert.equal(d.pins[0].id, 'yeni');
  assert.equal(d.pins.filter((p) => p.text === 't5').length, 1);
  assert.ok(dropped.some((p) => p.id === 'id5'));
  store.addPin(d, { kind: 'link', url: 'https://www.xn--eki-tza.com/a/b/' }, 'L', now);
  const v = store.pinsView(d, now).find((p) => p.id === 'L');
  assert.deepEqual([v.host, v.path, v.age], ['ekşi.com', '/a/b', 0]);
  d.pins.push({ id: 'eski', kind: 'text', text: 'x', at: now - 8 * 86400000 });
  assert.deepEqual(store.prunePins(d, now).map((p) => p.id), ['eski']);
  assert.ok(store.LAYOUT_SLOTS.includes('pano'));
});

test('yağmur uyarısı: saatlik tahmin, kart satırı ve bildirimler', () => {
  const h = {
    time: ['2026-12-06T09:00', '2026-12-06T10:00', '2026-12-06T16:00', '2026-12-06T17:00', '2026-12-06T18:00', '2026-12-07T02:00'],
    weather_code: [3, 61, 63, 61, 3, 73],
    precipitation_probability: [10, 30, 80, 70, 20, 60],
    precipitation: [0, 0.4, 2.1, 0.8, 0, 0.5],
  };
  const wet = store.parseWet(h);
  // 10:00 olasılık %30 → sayılmaz; 18:00 kod bulut → sayılmaz.
  assert.deepEqual(wet.map((w) => [w.t.slice(11), w.kind]), [['16:00', 'yagmur'], ['17:00', 'yagmur'], ['02:00', 'kar']]);
  const weather = { code: 3, wet };
  const at = (hh, mm = 0) => new Date(2026, 11, 6, hh, mm);
  const next = store.rainNote(weather, at(9, 20));
  assert.deepEqual([next.now, next.at, next.p, next.tomorrow, next.mins], [false, '16:00', 80, false, 400]);
  assert.deepEqual(store.rainNote(weather, at(16, 30)), { now: true, kind: 'yagmur', until: '18:00' });
  // 12 saatten uzak yağış yok sayılır; gece yarısını geçen kar "yarın".
  assert.equal(store.rainNote({ code: 3, wet: wet.slice(2) }, at(9)), null);
  assert.equal(store.rainNote(weather, at(19)).tomorrow, true);
  assert.equal(store.rainNote({ code: 63, wet: [] }, at(9)).now, true); // şu anki hava kodu yağmur
  assert.equal(store.rainNote(null), null);

  const data = { notified: { 'rain:day:2026-12-05': true } };
  const first = store.dueRain(data, weather, at(8));
  assert.equal(first.length, 1);
  assert.equal(first[0].title, 'Bugün yağmur var');
  assert.match(first[0].body, /16:00 civarı bekleniyor \(%80\)\. Şemsiyeni almayı unutma\./);
  assert.equal(data.notified['rain:day:2026-12-05'], undefined, 'dünkü anahtar silinir');
  assert.deepEqual(store.dueRain(data, weather, at(10)), [], 'günde bir kez');
  // Günün bildirimi aynı yağış için verildiyse "yaklaşıyor" tekrar gelmez.
  assert.deepEqual(store.dueRain(data, weather, at(15, 10)), []);
  const d2 = { notified: { 'rain:day:2026-12-06': true } };
  const soon = store.dueRain(d2, weather, at(15, 10));
  assert.deepEqual(soon.map((n) => n.title), ['Yağmur yaklaşıyor']);
  assert.deepEqual(store.dueRain(d2, weather, at(15, 30)), []);
  // Gece bildirimi yok.
  assert.deepEqual(store.dueRain({}, weather, at(4)), []);
});

test('tempTrust: hiç değişmeyen ısı bölgesi güvenilmez, sensör hep güvenilir', () => {
  const min = 60000;
  const z = (v) => ({ value: v, source: 'zone', zone: 'TZ0' });
  // 30 dk boyunca aynı değer → güvenilmez; değer oynayınca yeniden güvenilir.
  let trust = store.tempTrust();
  let ok;
  for (let i = 0; i <= 31; i++) ok = trust(z(27.8), 5, i * min);
  assert.equal(ok, false);
  assert.equal(trust(z(28.3), 5, 32 * min), true);
  // 10 dk aynı kalırken işlemci yükü %5 → %70 oynadıysa daha erken yakalanır.
  trust = store.tempTrust();
  for (let i = 0; i <= 10; i++) ok = trust(z(40), i < 5 ? 5 : 70, i * min);
  assert.equal(ok, false);
  // Gerçek gibi oynayan bölge güvenilir kalır.
  trust = store.tempTrust();
  for (let i = 0; i <= 40; i++) ok = trust(z(50 + (i % 3) * 0.5), i % 2 ? 10 : 80, i * min);
  assert.equal(ok, true);
  // Sensör (LibreHardwareMonitor) ve boş okuma her zaman geçer.
  trust = store.tempTrust();
  for (let i = 0; i <= 40; i++) ok = trust({ value: 45, source: 'sensor' }, 5, i * min);
  assert.equal(ok, true);
  assert.equal(trust(null, 0, 0), true);
});

test('namaz vakitleri: aladhan takvimi, Diyanet imsakı = Fajr, ay sonu, bildirimler, eski kurulum göçü', () => {
  const day = (date, f = '06:37') => ({ date: { gregorian: { date } }, timings: { Imsak: '06:27 (+03)', Fajr: `${f} (+03)`, Sunrise: '08:09 (+03)', Dhuhr: '13:01 (+03)', Asr: '15:22 (+03)', Maghrib: '17:43 (+03)', Isha: '19:09 (+03)' } });
  const bad = { date: { gregorian: { date: '10-12-2026' } }, timings: { Fajr: '06:40' } };
  const days = store.parseNamaz({ data: [day('08-12-2026'), day('09-12-2026', '06:38'), bad, { x: 1 }] });
  assert.deepEqual(Object.keys(days), ['2026-12-08', '2026-12-09']);
  assert.deepEqual(days['2026-12-08'], { imsak: '06:37', gunes: '08:09', ogle: '13:01', ikindi: '15:22', aksam: '17:43', yatsi: '19:09' });
  assert.deepEqual(store.parseNamaz(null), {});
  // Ay sonunda gelecek ay da istenir (yarının imsakı için).
  assert.deepEqual(store.namazMonths(new Date(2026, 11, 8)), [[2026, 12]]);
  assert.deepEqual(store.namazMonths(new Date(2026, 11, 30)), [[2026, 12], [2027, 1]]);
  const v = store.namazView('İstanbul', days, new Date(2026, 11, 8, 20));
  assert.equal(v.date, '2026-12-08');
  assert.equal(v.today.aksam, '17:43');
  assert.equal(v.tomorrow.imsak, '06:38');
  assert.equal(store.namazView('İstanbul', null, new Date(2026, 11, 8), 'yok').today, null);
  // Bildirim: vaktin dakikasından 3 dk sonrasına kadar bir kez; güneş bildirilmez; dünkü anahtarlar silinir.
  const data = { notified: { 'namaz:2026-12-07:aksam': true } };
  assert.deepEqual(store.dueNamaz(data, days, new Date(2026, 11, 8, 17, 42)), []);
  const n = store.dueNamaz(data, days, new Date(2026, 11, 8, 17, 44));
  assert.deepEqual(n.map((x) => [x.title, x.body]), [['Akşam vakti (17:43)', 'Yatsı 19:09.']]);
  assert.equal(data.notified['namaz:2026-12-07:aksam'], undefined);
  assert.deepEqual(store.dueNamaz(data, days, new Date(2026, 11, 8, 17, 45)), []);
  assert.deepEqual(store.dueNamaz(data, days, new Date(2026, 11, 8, 17, 50)), []);
  assert.deepEqual(store.dueNamaz(data, days, new Date(2026, 11, 8, 8, 9)), []);
  assert.equal(store.dueNamaz(data, days, new Date(2026, 11, 8, 6, 37))[0].body, 'Güneş 08:09.');
  assert.equal(store.dueNamaz({}, days, new Date(2026, 11, 8, 19, 9))[0].body, 'Hayırlı geceler.');
  // Yeni kurulumda ve eski kurulumda kart kapalı başlar; yan sütunda yeri var.
  assert.ok(store.DEFAULTS().settings.hidden.includes('namaz'));
  const old = store.migrate({ v: 3, settings: { hidden: ['sys'] } });
  assert.equal(old.v, store.DATA_VERSION);
  assert.deepEqual(old.settings.hidden, ['sys', 'namaz', 'dini']);
  assert.ok(store.LAYOUT_SLOTS.includes('namaz') && store.DEFAULT_LAYOUT.side.includes('namaz'));
});

test('cuma hatırlatması: yalnız cuma, öğleden 45 dk önce (15 dk pencere), günde bir kez', () => {
  const days = { '2026-12-11': { imsak: '06:40', gunes: '08:12', ogle: '12:56', ikindi: '15:17', aksam: '17:38', yatsi: '19:04' }, '2026-12-10': { ogle: '12:56' } };
  const data = { notified: { 'cuma:2026-12-04': true } };
  assert.equal(store.dueCuma(data, days, new Date(2026, 11, 10, 12, 11)), null); // perşembe
  assert.equal(store.dueCuma(data, days, new Date(2026, 11, 11, 12, 10)), null); // 46 dk kala: erken
  const c = store.dueCuma(data, days, new Date(2026, 11, 11, 12, 11));
  assert.deepEqual([c.title, c.body], ['Hayırlı cumalar', 'Bugün cuma. Öğle 12:56, 45 dk kaldı.']);
  assert.equal(data.notified['cuma:2026-12-04'], undefined);
  assert.equal(store.dueCuma(data, days, new Date(2026, 11, 11, 12, 15)), null); // bir kez
  assert.equal(store.dueCuma({}, days, new Date(2026, 11, 11, 12, 25)).left, 31); // geç uyanınca da gelir
  assert.equal(store.dueCuma({}, days, new Date(2026, 11, 11, 12, 27)), null); // pencere bitti
  assert.equal(store.dueCuma({}, null, new Date(2026, 11, 11, 12, 11)), null);
});

test('dini günler: Diyanet 2026–2029 tarihleri, hicri tarih, oruç günleri, bildirimler, kandil süsü', () => {
  const D = store.Dini;
  // Diyanet "Dini Günler" listeleri (vakithesaplama.diyanet.gov.tr): gün → olay.
  const DIYANET = {
    '2026-01-15': 'mirac', '2026-02-02': 'berat', '2026-02-19': 'ramazan', '2026-03-16': 'kadir', '2026-03-19': 'rarefe', '2026-03-20': 'rbayram',
    '2026-05-26': 'karefe', '2026-05-27': 'kbayram', '2026-06-16': 'hicri', '2026-06-25': 'asure', '2026-08-24': 'mevlid', '2026-12-10': 'regaib',
    '2027-01-04': 'mirac', '2027-01-22': 'berat', '2027-02-08': 'ramazan', '2027-03-05': 'kadir', '2027-03-08': 'rarefe', '2027-03-09': 'rbayram',
    '2027-05-15': 'karefe', '2027-05-16': 'kbayram', '2027-06-06': 'hicri', '2027-06-15': 'asure', '2027-08-13': 'mevlid', '2027-11-29': 'ucaylar',
    '2027-12-02': 'regaib', '2027-12-24': 'mirac', '2028-01-11': 'berat', '2028-01-28': 'ramazan', '2028-02-22': 'kadir', '2028-02-25': 'rarefe',
    '2028-02-26': 'rbayram', '2028-05-04': 'karefe', '2028-05-05': 'kbayram', '2028-05-25': 'hicri', '2028-06-03': 'asure', '2028-08-02': 'mevlid',
    '2028-11-18': 'ucaylar', '2028-11-23': 'regaib', '2028-12-13': 'mirac', '2028-12-30': 'berat', '2029-01-16': 'ramazan', '2029-02-10': 'kadir',
    '2029-02-13': 'rarefe', '2029-02-14': 'rbayram', '2029-04-23': 'karefe', '2029-04-24': 'kbayram', '2029-05-14': 'hicri', '2029-05-23': 'asure',
    '2029-07-23': 'mevlid', '2029-11-07': 'ucaylar', '2029-11-08': 'regaib', '2029-12-02': 'mirac', '2029-12-20': 'berat',
  };
  for (const [k, id] of Object.entries(DIYANET)) assert.ok(D.eventsOf(k).some((e) => e.id === id), `${k} ${id}`);
  // Ramazan ayları store.RAMADAN ile aynı (ilk ve son oruç günü).
  for (const [a, b] of store.RAMADAN) {
    assert.equal(D.hijri(a).m, 9); assert.equal(D.hijri(a).d, 1);
    assert.equal(D.hijri(b).m, 9); assert.equal(D.day(D.addDays(b, 1)).fast.kind, 'haram');
  }
  assert.deepEqual(D.hijri('2026-12-09'), { y: 1448, m: 6, d: 29, name: 'Cemaziyelahir', len: 29 });
  assert.equal(D.hijri('2025-12-20'), null);
  assert.equal(D.hijri(D.LAST), null);
  // Oruç: Ramazan farz, bayram haram, arefe/aşure/eyyam-ı biyz sünnet, pazartesi/perşembe.
  assert.equal(D.fastOf('2027-02-20').kind, 'farz');
  assert.equal(D.fastOf('2027-05-17').kind, 'haram'); // Kurban Bayramı 2. gün
  assert.equal(D.fastOf('2027-05-15').id, 'arefe');
  assert.equal(D.fastOf('2027-06-14').id, 'asure'); // 9 Muharrem
  assert.equal(D.fastOf('2026-12-22').id, 'biyz'); // 13 Recep
  assert.equal(D.fastOf('2026-12-14').id, 'haftalik'); // pazartesi
  assert.equal(D.fastOf('2027-05-19').kind, 'haram'); // 13 Zilhicce: eyyam-ı biyz değil, bayramın 4. günü
  assert.equal(D.nightOf('2027-02-07'), 'İlk teravih ve sahur');
  // Kandil günü nafile oruç (perşembeye denk gelse de kandil orucu yazılır); Kadir Ramazan'da farzın içinde.
  assert.deepEqual(D.fastOf('2026-12-10'), { kind: 'nafile', id: 'kandil', name: 'Regaib kandili orucu' });
  assert.equal(D.fastOf('2027-01-22').name, 'Berat kandili orucu');
  assert.equal(D.fastOf('2027-03-05').kind, 'farz');
  assert.equal(store.dueDini({}, new Date(2026, 11, 9, 21))[0].title, 'Yarın Regaib kandili orucu');
  assert.deepEqual(D.upcoming('2026-12-09', 2).map((e) => [e.id, e.left]), [['ucaylar', 1], ['regaib', 1]]);
  // Bildirimler: kandil günü 10'dan sonra bir kez; sünnet oruçtan önceki akşam; pazartesi/perşembe yok.
  const data = {};
  assert.deepEqual(store.dueDini(data, new Date(2026, 11, 10, 9)), []);
  assert.deepEqual(store.dueDini(data, new Date(2026, 11, 10, 11)).map((n) => n.title), ['Üç ayların başlangıcı', 'Bu gece Regaib Kandili']);
  assert.deepEqual(store.dueDini(data, new Date(2026, 11, 10, 12)), []);
  assert.deepEqual(store.dueDini({}, new Date(2026, 11, 13, 21)), []); // yarın pazartesi
  assert.equal(store.dueDini({}, new Date(2026, 11, 21, 21))[0].title, 'Yarın Eyyam-ı biyz orucu');
  assert.equal(store.dueDini({}, new Date(2027, 1, 7, 20, 30))[0].title, 'Yarın Ramazan başlıyor');
  assert.equal(store.dueDini({}, new Date(2027, 2, 9, 9))[0].title, 'Ramazan Bayramı');
  // Süs: kandil günü fener, Ramazan önce gelir; kart kapalı yeni kurulum.
  assert.equal(store.decorOf({}, new Date(2027, 0, 22, 12)), 'kandil');
  assert.equal(store.decorOf({}, new Date(2027, 2, 5, 12)), 'ramazan');
  assert.ok(store.DEFAULTS().settings.hidden.includes('dini'));
  assert.ok(store.LAYOUT_SLOTS.includes('dini') && store.DEFAULT_LAYOUT.side.includes('dini'));
});
