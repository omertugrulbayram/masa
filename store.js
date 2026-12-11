// Saf veri mantığı: Electron'a bağlı değil, testten doğrudan çağrılır.
const fs = require('fs');
const Dini = require('./ui/dini'); // hicri takvim ve dini günler (sayfalarla ortak)

// Milli takım + 4 büyükler (ESPN takım numaraları): Galatasaray, Fenerbahçe, Beşiktaş, Trabzonspor, Türkiye. Takımlar ayardan değişir.
const NATIONAL_TEAMS = [{ id: '465', name: 'Türkiye' }];
const DEFAULT_TEAMS = ['432', '436', '1895', '997', '465'];
// Görünüm seçenekleri. Çizimler ui/flow.js (duvar kağıdı tarzı + renk teması) ve ui/pixel.js'te (oda); kimlikler aynı olmalı (test denetler).
// Adlar ayar penceresine state.looks ile, tepsi menüsüne doğrudan gider.
const THEME_NAMES = {
  dark: 'Koyu', flow: 'Renkli gün akışı', ocean: 'Okyanus', ember: 'Kor',
  forest: 'Orman', aurora: 'Kuzey ışıkları', rose: 'Gül', mono: 'Grafit',
  dusk: 'Gün batımı', lavender: 'Lavanta', sand: 'Kum', mint: 'Nane',
};
const THEMES = Object.keys(THEME_NAMES);
const WALL_STYLE_NAMES = {
  ipek: 'İpek', dalga: 'Dalgalar', tepe: 'Kâğıt tepeler', kumul: 'Kum tepeleri', topo: 'Topografik',
  halka: 'Halkalar', cokgen: 'Çokgen', isik: 'Işık lekeleri', yildiz: 'Yıldızlı gök', pixel: 'Pixel manzara',
  sehir: 'Pixel şehir', nokta: 'Yarım ton', sade: 'Yumuşak geçiş', retro: 'Retro yaylar', ebru: 'Ebru',
  bogaz: 'Boğaz', foto: 'Kendi fotoğrafın', // yeni tarzlar sona eklenir: görünüm kodu sıra numarasıyla tutar
};
const ROOM_VIEW_NAMES = { sehir: 'Şehir çatıları', deniz: 'Deniz feneri', dag: 'Karlı dağlar', orman: 'Çam ormanı', istanbul: 'İstanbul', kir: 'Kır', col: 'Çöl' };
const ROOM_COLOR_NAMES = { mor: 'Mor akşam', gece: 'Gece mavisi', nane: 'Nane', seftali: 'Şeftali', kulube: 'Dağ evi', krem: 'Krem', beton: 'Beton', pembe: 'Pembe' };
const CAT_COAT_NAMES = { kara: 'Kara', sarman: 'Sarman', tekir: 'Tekir', duman: 'Duman', beyaz: 'Beyaz', siyam: 'Siyam', alaca: 'Alaca' };
// Pixel kartın sahnesi: oda (ui/pixel.js) ya da ui/scenes.js'teki sahneler.
const PIXEL_SCENE_NAMES = { oda: 'Oda', akvaryum: 'Akvaryum', tren: 'Tren penceresi', kamp: 'Kamp ateşi', koi: 'Koi bahçesi', teraryum: 'Teraryum',
  kosu: 'Oyun: Kedi koşusu', tugla: 'Oyun: Tuğla kırma', yilan: 'Oyun: Yılan',
  uzay: 'Uzay istasyonu', karinca: 'Karınca yuvası', iskele: 'Göl iskelesi',
  ucan: 'Oyun: Uçan kedi', balik: 'Oyun: Balık avı', gokta: 'Oyun: Göktaşı', sayi: 'Oyun: 2048',
  dovus: 'Dövüş arenası', boss: 'Boss savaşı',
  pazar: 'Gece pazarı', insa: 'Şehir inşası', bahce: 'Bahçe', dag: 'Dağ tırmanışı', zindan: 'Zindan keşfi', kale: 'Kale savunması',
  ejderha: 'Ejderha yuvası', kutuphane: 'Kütüphane', balkon: 'Gece balkonu', denizalti: 'Denizaltı', panorama: 'İstanbul panoraması', kervan: 'Kervan yolu', // yeni sahneler sona: görünüm kodu sıra numarasıyla tutar
};
// Kart, yazı, saat ve müzik kartı görünümü (ui/scene.css, ui/faces.js).
const CARD_STYLE_NAMES = {
  cam: 'Buzlu cam', koyu: 'Düz koyu', renkli: 'Renkli cam', kontur: 'Çerçeve', pixel: 'Pixel çerçeve',
  gradyan: 'Renk geçişi', retro: 'Retro pencere', blok: 'Gölgeli blok', cift: 'Çift çizgi', bilet: 'Kesik çizgi', terminal: 'Terminal', yumusak: 'Yumuşak', serit: 'Renkli şerit',
};
const CARD_RADIUS_NAMES = { keskin: 'Keskin', az: 'Az', orta: 'Orta', cok: 'Yuvarlak' };
const FONT_NAMES = {
  outfit: 'Modern', lora: 'Klasik', caveat: 'El yazısı', pixelify: 'Pixel', segoe: 'Sistem', mono: 'Daktilo',
  bahnschrift: 'Teknik', georgia: 'Gazete', inkfree: 'Defter', segoeprint: 'Kalem', candara: 'Yumuşak', trebuchet: 'Sade', comic: 'Çizgi roman', sitka: 'Kitap',
};
// Yazı efekti: büyük rakamlar ve kart yazıları (ui/scene.css body.txt-<id>).
const TEXT_STYLE_NAMES = { sade: 'Sade', golge: 'Gölgeli', kontur: 'Konturlu', kalin: 'Kalın', genis: 'Geniş aralık', renkli: 'Renkli rakamlar' };
const CLOCK_STYLE_NAMES = { ince: 'İnce', kalin: 'Kalın', klasik: 'Klasik', flip: 'Flip', analog: 'Analog', pixel: 'Pixel LED' };
const MUSIC_STYLE_NAMES = { plak: 'Plak', kapak: 'Kapak', kaset: 'Kaset', sade: 'Sade' };
// Ayar anahtarı → [varsayılan, adlar]. Sıra görünüm kodunun sırasıdır: yeni anahtar ve seçenek hep SONA eklenir.
const LOOKS = {
  wallStyle: ['ipek', WALL_STYLE_NAMES], theme: ['dark', THEME_NAMES],
  roomView: ['sehir', ROOM_VIEW_NAMES], roomColor: ['mor', ROOM_COLOR_NAMES], catCoat: ['kara', CAT_COAT_NAMES],
  cardStyle: ['cam', CARD_STYLE_NAMES], cardRadius: ['orta', CARD_RADIUS_NAMES], font: ['outfit', FONT_NAMES],
  clockStyle: ['ince', CLOCK_STYLE_NAMES], musicStyle: ['plak', MUSIC_STYLE_NAMES],
  pixelScene: ['oda', PIXEL_SCENE_NAMES], textStyle: ['sade', TEXT_STYLE_NAMES],
};
// Pixel kart: genişlik (kart sütunu, yan sütun kadar, ekranın yarısı, tam genişlik), yükseklik (em), çerçeve, gezgin.
const PIXEL_WIDTHS = { kart: 'Kart sütunu', yan: 'Yan sütun kadar', yari: 'Ekranın yarısı', tam: 'Tam genişlik' };
const PIXEL_H = [10, 26];
const PIXEL_H_OF = { s: 11, m: 13, l: 17 }; // eski Oda boyutu
const PIXEL_FRAMES = { cam: 'Cam kart', yok: 'Çerçevesiz', ahsap: 'Ahşap', tas: 'Taş', altin: 'Altın' };
const PIXEL_WALKERS = { kedi: 'Kedi', kervan: 'Deveyle yolcu', yok: 'Yok' };
// Pixel sahnenin hareketi: döngü = dokunulmadıkça birkaç saniyelik kayıt GIF gibi döner (az işlemci), üstüne gelince
// canlı ve oynanabilir olur; canlı = her zaman her kare hesaplanır.
const PIXEL_MOTIONS = { dongu: 'Döngü, dokununca canlı', canli: 'Hep canlı' };
// Maskot: kartların altında yaşayan Masa maskotu (ui/mascot.js, görseller ui/img/maskot). Eski pixel canavarlar (ejderha,
// hayalet) 3.80'de kaldırıldı; kayıtlı eski değer migrate'te 'masa' olur.
// Uygulama logosu (Ayarlar → Logo): tepsi, pencere ve görev çubuğu simgesi, bildirimler. Dosyalar assets/logo/<id>.png.
const LOGO_NAMES = { masa: 'Masa', turkuaz: 'Turkuaz', lavanta: 'Lavanta camı', gunbatimi: 'Gün batımı', adacayi: 'Mat adaçayı', gece: 'Gece mavisi',
  pixel: 'Pixel', kulaklik: 'Kulaklıklı', akvaryum: 'Akvaryum', samuray: 'Samuray', iskelet: 'Yarım iskelet', hilal: 'Hilal', kece: 'Keçe', tablo: 'Tablo', kedi: 'Kedili', yilbasi: 'Yılbaşı', galata: 'Galata', kaset: 'Kaset', blok: 'Çimen blok', yagmur: 'Yağmur', fes: 'Fes', bilgisayar: 'Eski bilgisayar',
  buz: 'Buz', korsan: 'Korsan', cay: 'Çay', taraftar: 'Taraftar', astronot: 'Astronot', kamp: 'Kamp', karakalem: 'Karakalem', lav: 'Lav', pamuk: 'Pamuk şeker', jole: 'Jöle',
  asciiebru: 'ASCII ebru', kapadokya: 'Kapadokya', tavus: 'Tavus tüyü', laleebru: 'Lale ebrusu', tavla: 'Tavla', terminal: 'Terminal hayaleti', ebru: 'Ebru', geceebru: 'Gece ebrusu', run: 'Rün taşı', buyu: 'Büyü kitabı', gelgit: 'Gelgit ebrusu', tost: 'Tost', gokharita: 'Göksel harita',
  iznik: 'İznik çinisi', vampir: 'Vampir', akik: 'Akik taşı', gamepad: 'Oyun kolu', simya: 'Simya camı', pul: 'Ejderha pulu', murekkep: 'Mürekkep halkaları', uykucu: 'Uykucu', bal: 'Bal kovanı', disko: 'Disko', kuzey: 'Kuzey ışıkları', kumsaati: 'Kum saati', sonbahar: 'Sonbahar' };
const MASCOTS = { masa: 'Masa', yok: 'Yok' };

// Hafif mod: kart sayfası daha seyrek çizer (pixel sahne yarı hızda, şarkı sözü ve fare takibi daha seyrek),
// gizli pencereler daha çabuk kapanır. 'auto': zayıf bilgisayarda (≤4 GB bellek ya da ≤2 çekirdek) kendiliğinden açık.
const LITE_MODES = ['auto', 'on', 'off'];
const weakMachine = ({ mem, cpus }) => (mem > 0 && mem <= 4.5 * 1024 ** 3) || (cpus > 0 && cpus <= 2);
function liteOn(settings, hw, battery = false) {
  const m = LITE_MODES.includes(settings?.lite) ? settings.lite : 'auto';
  return m === 'on' || (m === 'auto' && (weakMachine(hw) || !!battery));
}
// Görünüm kodu ilk sürümde bu kadar anahtar taşıyordu; sonra eklenenler eski kodlarda yoksa varsayılan alır.
const LOOKS_V1 = 10;
const CARD_ALPHA = [20, 100]; // kart saydamlığı: 100 = eskisi gibi, 20 = neredeyse yalnız yazı

// Görünüm kodu: "MASA-1ABC-DEFG-HIJK". 1 = biçim sürümü; sonra her anahtarın seçenek sırası (base36) ve saydamlık/5.
const CODE_VERSION = '1';
function encodeLook(settings = {}) {
  const chars = Object.entries(LOOKS).map(([key, [def, names]]) => {
    const i = Object.keys(names).indexOf(settings[key] ?? def);
    return (i < 0 ? Object.keys(names).indexOf(def) : i).toString(36);
  });
  const alpha = Math.round(Math.min(CARD_ALPHA[1], Math.max(CARD_ALPHA[0], Number(settings.cardAlpha) || 100)) / 5);
  const body = (CODE_VERSION + chars.join('') + alpha.toString(36)).toUpperCase();
  return 'MASA-' + body.match(/.{1,4}/g).join('-');
}
// Geçersiz kodda hata fırlatır; geçerliyse {anahtar: değer} döner (cardAlpha dahil).
function decodeLook(code) {
  const raw = String(code || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  if (!raw.startsWith('MASA')) throw new Error('Bu bir Masa görünüm kodu değil.');
  const body = raw.slice(4).toLowerCase();
  if (body[0] !== CODE_VERSION) throw new Error("Bu kod Masa'nın başka bir sürümünden; Masa'yı güncelle.");
  const keys = Object.keys(LOOKS);
  // Eski (daha az anahtarlı) kod da geçerli: eksik anahtarlar varsayılan kalır. Fazlası yeni bir sürümden gelir.
  const n = body.length - 2;
  if (n > keys.length) throw new Error("Bu kod Masa'nın daha yeni bir sürümünden; Masa'yı güncelle.");
  if (n < LOOKS_V1) throw new Error('Kod eksik ya da fazla; tamamını yapıştır.');
  const out = {};
  keys.forEach((key, k) => {
    if (k >= n) { out[key] = LOOKS[key][0]; return; }
    const ids = Object.keys(LOOKS[key][1]);
    const id = ids[parseInt(body[k + 1], 36)];
    if (!id) throw new Error("Kodda bu sürümde olmayan bir seçenek var; Masa'yı güncelle.");
    out[key] = id;
  });
  const alpha = parseInt(body[n + 1], 36) * 5;
  if (!(alpha >= CARD_ALPHA[0] && alpha <= CARD_ALPHA[1])) throw new Error('Kod bozuk.');
  out.cardAlpha = alpha;
  return out;
}
// Ayar penceresinin seçim kutucukları için: { anahtar: [[kimlik, ad], ...] }
const looksList = () => Object.fromEntries(Object.entries(LOOKS).map(([k, [, names]]) => [k, Object.entries(names)]));
// Masaüstü klasörü ve Geri Dönüşüm Kutusu simgeleri (main/desktop.js, assets/simgeler/<tarz>). "windows": Windows'un kendi.
const DESK_ICON_NAMES = { cam: 'Buzlu cam', pixel: 'Pixel', retro: 'Retro', kagit: 'Kâğıt', gece: 'Gece', renkli: 'Renkli', windows: "Windows'un kendi" };
const MAX_TEAMS = 8;

// Kendi fotoğrafın: duvar kağıdı tarzı "foto" ve odadaki poster (ui/photo.js). id fotoğraf değişince yenilenir.
const PHOTO_BLOCKS = { ince: 'İnce', orta: 'Orta', kaba: 'İri' };
const PHOTO_PALETTES = { kendi: 'Fotoğrafın renkleri', tema: 'Seçili renk teması', gameboy: 'Game Boy', sepya: 'Sepya', pastel: 'Pastel', gece: 'Gece' };
const PHOTO_COLORS = [6, 12, 24];
const PHOTO_DEFAULTS = { id: '', block: 'orta', palette: 'kendi', colors: 12, dither: true, light: true, poster: false };
function cleanPhoto(value = {}, old = PHOTO_DEFAULTS) {
  const v = { ...PHOTO_DEFAULTS, ...old, ...value };
  return {
    id: /^[a-z0-9]{0,16}$/.test(String(v.id)) ? String(v.id) : '',
    block: v.block in PHOTO_BLOCKS ? v.block : PHOTO_DEFAULTS.block,
    palette: v.palette in PHOTO_PALETTES ? v.palette : PHOTO_DEFAULTS.palette,
    colors: PHOTO_COLORS.includes(Number(v.colors)) ? Number(v.colors) : PHOTO_DEFAULTS.colors,
    dither: !!v.dither, light: !!v.light, poster: !!v.poster,
  };
}

const DATA_VERSION = 5;
const DEFAULTS = () => ({
  v: DATA_VERSION,
  onboarded: false,
  tourDone: false, // rehber (3.87) görüldü mü
  usage: {},
  dates: [],
  todos: [],
  finder: { used: {} },
  note: '',
  pins: [], // pano kartı (addPin)
  shortcuts: [],
  schedule: [],
  scheduleTerm: null,
  academic: { preset: 'none', events: [] },
  grades: {},
  cat: { fedAt: 0 },
  focusLog: {},
  moods: {}, // yılın pikselleri: gün → ruh hâli (1–5)
  etkStars: [], // yıldızlanan etkinlikler (etkinliktürkiye.com kimlikleri)
  songLog: {}, // gün → { "şarkı|sanatçı": saniye } (Masa özeti)
  notified: {},
  settings: {
    tempLimit: 90, mode: 'scene', startup: true, city: { name: 'İstanbul', lat: 41.01, lon: 28.98 },
    finderRoots: [], theme: 'dark', wallStyle: 'ipek', roomView: 'sehir', roomColor: 'mor', catCoat: 'kara', pixelScene: 'oda', textStyle: 'sade',
    cardStyle: 'cam', cardRadius: 'orta', cardAlpha: 100, font: 'outfit', clockStyle: 'ince', musicStyle: 'plak', focusMin: 25, breakMin: 5, breakEvery: 50, music: true, pixel: true, wxWall: true, lyrics: true, matches: true, deals: true,
    // Yeni kullanıcı sade başlar: pixel kart, müzik, sayaç, ekran süresi, hava, yapılacaklar, klasör aç (ders ve maç
    // kurulumdaki seçime göre). Diğerleri Düzen modundaki raftan ya da Ayarlar → Kartlar'dan eklenir.
    hidden: ['limits', 'sys', 'fx', 'links', 'note', 'poem', 'etkinlik', 'deals', 'classes', 'abone', 'ses', 'namaz', 'dini'], teams: [...DEFAULT_TEAMS],
    lockClock: true, lockClockMin: 10, lockImage: true,
    focusView: 'ask', postcards: true, poemTheme: 'parsomen', holeStyle: 'cekmece', intro: true, notify: true,
    photo: { ...PHOTO_DEFAULTS }, recaps: true, arenaFighter: 'alp', arenaStage: 'sira',
    pixelWidth: 'yan', pixelH: 13, pixelFrame: 'cam', pixelWalker: 'kedi', pixelMotion: 'dongu', lite: 'auto', mascot: 'masa', mascotPos: null,
    kyk: '', // KYK yemekhanesi: kykyemek.com şehri; boşsa Yemekhane kartı kapalı
    logo: 'masa', // uygulama logosu (LOGO_NAMES)
    screen2: 'yok', // ikinci ekran: 'yok' ya da 'oda' (pixel sahne + saat, main/screen2.js)
  },
  bounds: null,
});

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Eski veri dosyaları: 3.19 ve öncesi tek kişilik sürümdü (SUBÜ takvimi koddaydı, ilk açılış sihirbazı yoktu).
function migrate(raw) {
  if (!raw || typeof raw !== 'object') return raw;
  if (!raw.v) {
    raw.onboarded = true;
    if (!raw.academic) raw.academic = { preset: raw.scheduleTerm || raw.schedule?.length ? 'subu-2026-27' : 'none', events: [] };
    raw.v = 2;
  }
  if (raw.v < 3) {
    // v3: milli takım maçları mevcut kurulumlara da eklenir. Takım seçimi boş bırakılmış ya da liste doluysa dokunulmaz.
    const teams = raw.settings?.teams;
    const id = NATIONAL_TEAMS[0].id;
    if (Array.isArray(teams) && teams.length && teams.length < MAX_TEAMS && !teams.includes(id)) teams.push(id);
    raw.v = 3;
  }
  if (raw.v < 4) {
    // v4: Namaz vakitleri kartı (3.84) mevcut kurulumlarda kapalı başlar; Ayarlar → Kartlar'dan açılır.
    const s = raw.settings;
    if (s && Array.isArray(s.hidden) && !s.hidden.includes('namaz')) s.hidden.push('namaz');
    raw.v = 4;
  }
  if (raw.v < 5) {
    // v5: Dini günler kartı (3.86) mevcut kurulumlarda da kapalı başlar.
    const s = raw.settings;
    if (s && Array.isArray(s.hidden) && !s.hidden.includes('dini')) s.hidden.push('dini');
    raw.v = 5;
  }
  return raw;
}

function load(file) {
  try {
    const raw = migrate(JSON.parse(fs.readFileSync(file, 'utf8')));
    const base = DEFAULTS();
    const settings = { ...base.settings, ...raw.settings };
    delete settings.ambient; // 3.43.0'daki ambiyans ve görselleştirici kaldırıldı
    delete settings.musicViz;
    // 3.51.0: "Geniş pixel kart" aç/kapa → genişlik seçimi; Küçük/Orta/Büyük → serbest yükseklik (em).
    const old = raw.settings || {};
    if (!('pixelWidth' in old)) settings.pixelWidth = old.pixelWide === false ? 'kart' : 'yan';
    if (!('pixelH' in old)) settings.pixelH = PIXEL_H_OF[old.pixelSize] || 13;
    delete settings.pixelWide;
    delete settings.pixelSize;
    if (Array.isArray(settings.hidden)) settings.hidden = settings.hidden.filter((id) => id !== 'ambient');
    if (!(settings.mascot in MASCOTS)) settings.mascot = 'masa'; // 3.80: eski pixel canavarlar → Masa maskotu
    return { ...base, ...raw, settings };
  } catch (e) {
    if (e.code !== 'ENOENT') {
      try { fs.copyFileSync(file, `${file}.bozuk`); } catch {}
    }
    return DEFAULTS();
  }
}

function save(file, data) {
  saveText(file, JSON.stringify(data));
}
function saveText(file, text) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

function addUsage(data, name, secs, now = new Date()) {
  const day = dayKey(now);
  const bucket = (data.usage[day] ||= {});
  bucket[name] = (bucket[name] || 0) + secs;
}

// Ekran süresi, odak ve şarkılar bir yıldan biraz fazla tutulur (Masa özetinin "bu yıl"ı için). İki haftadan eski
// günlerde yalnız en çok kullanılan uygulamalar kalır, veri dosyası büyümesin.
const KEEP_DAYS = 400;
const COMPACT_AFTER = 14, COMPACT_TOP = 15;
function daysAgoKey(now, n) {
  const d = new Date(now);
  d.setDate(d.getDate() - n);
  return dayKey(d);
}
function topOf(bucket, n) {
  return Object.fromEntries(Object.entries(bucket).sort((a, b) => b[1] - a[1]).slice(0, n));
}
function pruneUsage(data, now = new Date(), keepDays = KEEP_DAYS) {
  const limit = daysAgoKey(now, keepDays), compact = daysAgoKey(now, COMPACT_AFTER);
  for (const day of Object.keys(data.usage)) {
    if (day < limit) delete data.usage[day];
    else if (day < compact && Object.keys(data.usage[day]).length > COMPACT_TOP) data.usage[day] = topOf(data.usage[day], COMPACT_TOP);
  }
}

function rank(bucket) {
  return Object.entries(bucket).map(([name, secs]) => ({ name, secs })).sort((a, b) => b.secs - a.secs);
}

function today(data, now = new Date()) {
  return rank(data.usage[dayKey(now)] || {});
}

function week(data, now = new Date()) {
  const sum = {};
  for (let i = 0; i < 7; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    for (const [name, secs] of Object.entries(data.usage[dayKey(d)] || {})) sum[name] = (sum[name] || 0) + secs;
  }
  return rank(sum);
}

function lastDays(data, now = new Date(), count = 7) {
  const out = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const secs = Object.values(data.usage[dayKey(d)] || {}).reduce((a, b) => a + b, 0);
    out.push({ label: d.toLocaleDateString('tr-TR', { weekday: 'short' }), secs, today: i === 0 });
  }
  return out;
}

// Yerel takvim günü farkı; yaz saati geçişinden etkilenmesin diye UTC üzerinden sayar.
// etkinliktürkiye.com etkinlik tablosu → kart listesi: bitmemiş olanlar (bitiş bugün ya da sonra), başlangıca göre.
const ETK_CATS = { teknoloji: 'Teknoloji', yarisman: 'Yarışma', egitim: 'Eğitim', kultur: 'Kültür', diger: 'Diğer' };
function parseEtkinlikler(rows, now = new Date()) {
  const today = dayKey(now);
  const date = (s) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '');
  return (Array.isArray(rows) ? rows : [])
    .filter((r) => r && typeof r.title === 'string' && r.title.trim() && date(r.start_date))
    .map((r) => {
      const start = date(r.start_date), end = date(r.end_date);
      const how = String(r.katilim || '').toLocaleLowerCase('tr');
      const city = String(r.city || '').trim();
      const online = how === 'online' || /^(online|zoom)$/i.test(city);
      return {
        id: String(r.id), title: r.title.trim().replace(/\s+/g, ' ').slice(0, 140),
        start, end: end && end >= start ? end : start,
        place: online ? 'Online' : city ? (how === 'hibrit' ? `${city} · hibrit` : city) : '',
        cat: r.cat in ETK_CATS ? r.cat : 'diger', deadline: date(r.deadline),
        paid: String(r.ucret || '').toLocaleLowerCase('tr') === 'ücretli', slug: String(r.slug || '').trim(),
      };
    })
    .filter((e) => e.end >= today)
    .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title, 'tr'))
    .slice(0, 80);
}

function daysUntil(dateStr, now = new Date()) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
}

const MARKS = [30, 7, 3, 1, 0];

function dueReminders(data, now = new Date()) {
  const out = [];
  for (const item of data.dates) {
    const left = daysUntil(item.date, now);
    if (!MARKS.includes(left)) continue;
    const key = `${item.id}:${left}`;
    if (data.notified[key]) continue;
    data.notified[key] = true;
    out.push({ title: item.title, left });
  }
  return out;
}

function validDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const validTime = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
// 3.91: isteğe bağlı saat ya da saat aralığı ("14:00" / "14:00–16:00").
function dateHours(d) {
  if (!d?.time) return '';
  return d.end ? `${d.time}–${d.end}` : d.time;
}

function addDate(data, title, date, id, time = '', end = '') {
  const clean = String(title || '').trim().slice(0, 60);
  if (!clean) throw new Error('Bir ad yaz.');
  if (!validDate(date)) throw new Error('Geçerli bir tarih seç.');
  time = String(time || ''); end = String(end || '');
  if (time && !validTime(time)) throw new Error('Geçerli bir saat seç.');
  if (end && !time) throw new Error('Bitiş saati için başlangıç saati de seç.');
  if (end && (!validTime(end) || end <= time)) throw new Error('Bitiş saati başlangıçtan sonra olmalı.');
  const item = { id, title: clean, date };
  if (time) item.time = time;
  if (end) item.end = end;
  data.dates.push(item);
  return item;
}

function removeDate(data, id) {
  data.dates = data.dates.filter((d) => d.id !== id);
  for (const key of Object.keys(data.notified)) if (key.startsWith(`${id}:`)) delete data.notified[key];
}

function datesView(data, now = new Date()) {
  return data.dates
    .map((d) => ({ ...d, left: daysUntil(d.date, now), hours: dateHours(d) }))
    .sort((a, b) => (a.left < 0) - (b.left < 0) || Math.abs(a.left) - Math.abs(b.left) || String(a.time || '99').localeCompare(String(b.time || '99')));
}

function addTodo(data, text, id) {
  const clean = String(text || '').trim().slice(0, 80);
  if (!clean) throw new Error('Bir iş yaz.');
  data.todos.push({ id, text: clean, done: false });
}

function toggleTodo(data, id) {
  const item = data.todos.find((t) => t.id === id);
  if (item) item.done = !item.done;
}

function removeTodo(data, id) {
  data.todos = data.todos.filter((t) => t.id !== id);
}

// Tamamlanan odak oturumları gün gün tutulur.
function addFocus(data, minutes, now = new Date()) {
  const day = dayKey(now);
  const item = (data.focusLog[day] ||= { count: 0, mins: 0 });
  item.count++;
  item.mins += minutes;
}

function focusToday(data, now = new Date()) {
  return data.focusLog[dayKey(now)] || { count: 0, mins: 0 };
}

// Kayıttaki bütün odak turları (400 gün): dövüş arenasında dövüşçünün seviyesi.
function focusTotal(data) {
  let count = 0, mins = 0;
  for (const f of Object.values(data.focusLog || {})) { count += f.count || 0; mins += f.mins || 0; }
  return { count, mins };
}
// Dövüş arenasında senin dövüşçün (ui/arena.js).
const ARENA_FIGHTERS = { alp: 'Alp (yumruk)', kuzgun: 'Kuzgun (kılıç)', kor: 'Kor (çekiç)', ayaz: 'Ayaz (mızrak)', boz: 'Boz (pençe)', seher: 'Seher (tırpan)' };
const ARENA_STAGES = { sira: 'Sırayla', kervansaray: 'Kervansaray', kapadokya: 'Kapadokya', galata: 'Galata (gece Boğaz)' };

// Son 7 günün (bugün dahil) tamamlanan odak turu: saksıdaki bitkinin boyu.
function focusWeek(data, now = new Date()) {
  let n = 0;
  for (let i = 0; i < 7; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    n += data.focusLog[dayKey(d)]?.count || 0;
  }
  return n;
}

function pruneFocus(data, now = new Date(), keepDays = KEEP_DAYS) {
  const limit = daysAgoKey(now, keepDays);
  for (const day of Object.keys(data.focusLog)) if (day < limit) delete data.focusLog[day];
  for (const day of Object.keys(data.moods || {})) if (day < limit) delete data.moods[day];
}

// ── KYK yemekhanesi (kykyemek.com) ──
// Sitenin ana sayfası seçili şehrin bu ayki listesini sunucuda çizer (şehir ve öğün çerezden). Her gün bir kart:
// "24 Kasım 2026 Salı" başlığı, food-main-text satırları (seçenekler / ile), sonunda kalori aralığı. "Al Götür Menü"
// bağlantısı, su ve ekmek satırları alınmaz.
const KYK_CITIES = ['Ankara', 'Antalya', 'Bolu', 'Burdur', 'Çanakkale', 'Diyarbakır', 'Erzincan', 'Erzurum', 'Eskişehir', 'Gaziantep',
  'Isparta', 'İstanbul', 'İzmir', 'Kahramanmaraş', 'Karabük', 'Kırklareli', 'Konya', 'Kütahya', 'Niğde', 'Sakarya', 'Siirt', 'Sivas',
  'Tokat', 'Trabzon', 'Uşak'];
const HTML_ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function htmlText(s) {
  return String(s)
    .replace(/<span class=['"]slash-separator['"]>\s*\/\s*<\/span>/g, ' / ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] !== '#') return HTML_ENT[e.toLowerCase()] ?? m;
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
    })
    .replace(/\s*\/\s*/g, ' / ')
    .replace(/\s*\+\s*/g, ' + ')
    .replace(/\s+/g, ' ')
    .trim();
}
// Sayfa → { 'YYYY-MM-DD': { items: [...], kcal } } (yemeği yazılmamış günler atlanır).
function parseKykMenu(html) {
  const out = {};
  const parts = String(html || '').split(/<p[^>]*class="[^"]*\bcardDate\b[^"]*"[^>]*>/).slice(1);
  for (const part of parts) {
    const m = /^\s*(\d{1,2})\s+(\S+)\s+(\d{4})/.exec(htmlText(part.slice(0, part.indexOf('</p>'))));
    const month = m ? MONTHS.findIndex((x) => x.toLocaleLowerCase('tr') === m[2].toLocaleLowerCase('tr')) : -1;
    if (month < 0) continue;
    const body = part.split(/<!--\s*Kalori|class=['"]cardFooter/)[0];
    const items = [...body.matchAll(/<p class="food-main-text">([\s\S]*?)<\/p>/g)]
      .map((x) => htmlText(x[1]).slice(0, 120)).filter(Boolean).slice(0, 12);
    if (!items.length) continue;
    const kcal = /fa-fire-flame-curved[^>]*><\/i>\s*([^<]{1,40})</.exec(part);
    out[`${m[3]}-${pad(month + 1)}-${pad(Number(m[1]))}`] = { items, kcal: kcal ? htmlText(kcal[1]).replace(/\s*kcal$/i, '') : '' };
  }
  return out;
}
// Karta giden: bugün ve yarın, iki öğün (yoksa null). note: liste alınamıyorsa karta yazılacak uyarı.
function kykView(city, menus, now = new Date(), note = '') {
  const days = [0, 1].map((n) => { const d = new Date(now); d.setDate(d.getDate() + n); return dayKey(d); });
  return {
    city,
    note: String(note || ''),
    days: days.map((date) => ({ date, breakfast: menus?.breakfast?.[date] || null, dinner: menus?.dinner?.[date] || null })),
  };
}

// ── Namaz vakitleri (aladhan.com, Diyanet hesabı: method 13) ──
// Hava durumundaki şehrin koordinatından aylık takvim alınır. Diyanet'in "İmsak"ı aladhan'da Fajr'dır (aladhan'ın
// kendi "Imsak"ı Fajr − 10 dk, kullanılmaz). İstanbul için Diyanet'in ilçe listesiyle dakikası dakikasına aynı.
const NAMAZ_VAKITLER = [['imsak', 'İmsak', 'Fajr'], ['gunes', 'Güneş', 'Sunrise'], ['ogle', 'Öğle', 'Dhuhr'], ['ikindi', 'İkindi', 'Asr'], ['aksam', 'Akşam', 'Maghrib'], ['yatsi', 'Yatsı', 'Isha']];
const NAMAZ_HM = /^([01]\d|2[0-3]):([0-5]\d)/;
// Aylık takvim → { 'YYYY-MM-DD': { imsak: '06:37', … } } (eksik vakitli günler atlanır).
function parseNamaz(json) {
  const out = {};
  for (const d of Array.isArray(json?.data) ? json.data : []) {
    const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(d?.date?.gregorian?.date || '');
    if (!m || !d.timings) continue;
    const day = {};
    for (const [id, , key] of NAMAZ_VAKITLER) { const t = NAMAZ_HM.exec(String(d.timings[key] || '')); if (t) day[id] = t[0]; }
    if (Object.keys(day).length === NAMAZ_VAKITLER.length) out[`${m[3]}-${m[2]}-${m[1]}`] = day;
  }
  return out;
}
// Hangi ayların takvimi gerekiyor: bu ay; ayın son 2 gününde (yarının imsakı için) gelecek ay da.
function namazMonths(now = new Date()) {
  const list = [[now.getFullYear(), now.getMonth() + 1]];
  const after = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2);
  if (after.getMonth() !== now.getMonth()) list.push([after.getFullYear(), after.getMonth() + 1]);
  return list;
}
// Karta giden: bugünün ve yarının vakitleri (yatsıdan sonra sıradaki vakit yarının imsakı). Kart sıradaki vakti ve
// kalan süreyi kendi saatine göre dakikada bir hesaplar.
function namazView(city, days, now = new Date(), note = '') {
  const t = dayKey(now);
  const n = new Date(now); n.setDate(n.getDate() + 1);
  return { city, note: String(note || ''), date: t, today: days?.[t] || null, tomorrow: days?.[dayKey(n)] || null };
}
// Vakit girdi mi: vaktin dakikası ile 3 dk sonrası arası (bilgisayar uykudan geç uyanırsa eski vakit bildirilmez).
// Güneş namaz vakti değil (doğuş), bildirilmez. [{ key, title, body }], anahtarlar data.notified'a yazılır.
function dueNamaz(data, days, now = new Date()) {
  data.notified = data.notified || {};
  const today = dayKey(now);
  for (const k of Object.keys(data.notified)) if (k.startsWith('namaz:') && !k.startsWith(`namaz:${today}`)) delete data.notified[k];
  const day = days?.[today];
  if (!day) return [];
  const mins = now.getHours() * 60 + now.getMinutes();
  const out = [];
  NAMAZ_VAKITLER.forEach(([id, name], i) => {
    if (id === 'gunes' || !day[id]) return;
    const [h, m] = day[id].split(':').map(Number);
    const late = mins - (h * 60 + m);
    const key = `namaz:${today}:${id}`;
    if (late < 0 || late > 3 || data.notified[key]) return;
    data.notified[key] = true;
    const nx = NAMAZ_VAKITLER[i + 1];
    const body = id === 'imsak' ? `Güneş ${day.gunes}.` : nx ? `${nx[1]} ${day[nx[0]]}.` : 'Hayırlı geceler.';
    out.push({ key, title: `${name} vakti (${day[id]})`, body });
  });
  return out;
}

// Cuma hatırlatması (3.85): cuma günü öğle vaktinden 45 dk önce (15 dk pencere: bilgisayar o dakikada uykudaysa
// biraz geç de olsa gelir), günde bir kez. { key, title, body, ogle, left } ya da null.
const CUMA_ONCE = 45;
function dueCuma(data, days, now = new Date()) {
  data.notified = data.notified || {};
  const today = dayKey(now);
  for (const k of Object.keys(data.notified)) if (k.startsWith('cuma:') && k !== `cuma:${today}`) delete data.notified[k];
  const ogle = days?.[today]?.ogle;
  if (now.getDay() !== 5 || !ogle) return null;
  const [h, m] = ogle.split(':').map(Number);
  const left = h * 60 + m - (now.getHours() * 60 + now.getMinutes());
  const key = `cuma:${today}`;
  if (left > CUMA_ONCE || left < CUMA_ONCE - 15 || data.notified[key]) return null;
  data.notified[key] = true;
  return { key, title: 'Hayırlı cumalar', body: `Bugün cuma. Öğle ${ogle}, ${left} dk kaldı.`, ogle, left };
}

// ── Dini günler (3.86): kandil/bayram günü ve sünnet oruçtan önceki akşam hatırlatma (ui/dini.js) ──
// Kandil ve önemli günler 10:00'dan, bayramın 1. günü 08:00'den sonra ilk bakışta; yarın Ramazan başlıyorsa ya da
// sünnet ya da kandil orucu varsa (pazartesi/perşembe hariç) 20:00–23:59 arası. Her biri günde bir kez (anahtar dini:<gün>:<id>).
function dueDini(data, now = new Date()) {
  data.notified = data.notified || {};
  const today = dayKey(now);
  const tomorrow = Dini.addDays(today, 1);
  for (const k of Object.keys(data.notified)) if (k.startsWith('dini:') && !k.startsWith(`dini:${today}`) && !k.startsWith(`dini:${tomorrow}`)) delete data.notified[k];
  const h = now.getHours();
  const out = [];
  const push = (key, title, body) => { if (data.notified[key]) return; data.notified[key] = true; out.push({ key, title, body }); };
  for (const e of Dini.day(today).events) {
    if (e.kind === 'kandil' && h >= 10) push(`dini:${today}:${e.id}`, `Bu gece ${e.name}`, 'Kandiliniz mübarek olsun.');
    else if (e.kind === 'bayram' && e.day === 1 && h >= 8) push(`dini:${today}:${e.id}`, e.name.replace(/ 1\. gün$/, ''), 'Bayramınız mübarek olsun.');
    else if ((e.id === 'ucaylar' || e.id === 'hicri' || e.id === 'asure') && h >= 10) push(`dini:${today}:${e.id}`, e.name, e.id === 'ucaylar' ? 'Recep, Şaban ve Ramazan; hayırlı olsun.' : 'Hayırlı olsun.');
  }
  if (h >= 20) {
    const t = Dini.day(tomorrow);
    if (t.events.some((e) => e.id === 'ramazan')) push(`dini:${tomorrow}:ramazan`, 'Yarın Ramazan başlıyor', 'İlk teravih bu akşam, ilk sahur bu gece. Hayırlı Ramazanlar.');
    else if ((t.fast?.kind === 'sunnet' || t.fast?.kind === 'nafile') && t.fast.id !== 'haftalik' && Dini.day(today).fast?.id !== t.fast.id) push(`dini:${tomorrow}:oruc`, `Yarın ${t.fast.name}`, 'Tutacaksan sahura kalkmayı unutma.');
  }
  return out;
}

// ── Etkinlik yıldızı: yıldızlanan etkinlik kartta hep başta durur ──
function toggleEtkStar(data, id) {
  const key = String(id || '').slice(0, 80);
  if (!key) return false;
  const stars = (data.etkStars ||= []);
  const i = stars.indexOf(key);
  if (i >= 0) stars.splice(i, 1);
  else { stars.push(key); if (stars.length > 100) stars.splice(0, stars.length - 100); }
  return i < 0;
}
// Listeye yıldızı işler; yıldızlılar önce (kendi aralarında sıra korunur).
function starEtkinlikler(list, stars = []) {
  if (!Array.isArray(list)) return list;
  const set = new Set(stars.map(String));
  const out = list.map((e) => (set.has(String(e.id)) ? { ...e, star: true } : e));
  return [...out.filter((e) => e.star), ...out.filter((e) => !e.star)];
}

// ── Alışkanlık zinciri: en az bir odak turu bitirilen günlerin kesintisiz serisi ──
// Bugün henüz tur yoksa seri kopmuş sayılmaz (gün bitene kadar), dünden geriye sayılır.
const STREAK_DAYS = 14;
function focusStreak(data, now = new Date()) {
  const log = data.focusLog || {};
  const has = (d) => (log[dayKey(d)]?.count || 0) > 0;
  const back = (n) => { const d = new Date(now); d.setDate(d.getDate() - n); return d; };
  const todayDone = has(now);
  let current = 0;
  for (let i = todayDone ? 0 : 1; i < 400 && has(back(i)); i++) current++;
  let best = 0, run = 0, prev = null;
  for (const day of Object.keys(log).filter((k) => (log[k]?.count || 0) > 0).sort()) {
    const d = new Date(`${day}T12:00:00`);
    run = prev && Math.round((d - prev) / 86400000) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  const days = [];
  for (let i = STREAK_DAYS - 1; i >= 0; i--) { const d = back(i); days.push({ day: dayKey(d), n: log[dayKey(d)]?.count || 0 }); }
  return { current, best: Math.max(best, current), todayDone, days };
}

// ── Odak ödülleri: bitirilen turlar pixel sahnelerde birikir (son 400 günün turları) ──
// Her 5 turda akvaryuma bir balık ve teraryuma bir bitki (en çok 8), her 10 turda havuza bir koi (en çok 4).
const REWARD_EVERY = 5;
function focusRewards(count) {
  const n = Math.max(0, Math.floor(count || 0));
  const fish = Math.min(8, Math.floor(n / REWARD_EVERY)), plants = fish, koi = Math.min(4, Math.floor(n / (REWARD_EVERY * 2)));
  const done = fish >= 8 && koi >= 4;
  return { count: n, fish, plants, koi, next: done ? 0 : REWARD_EVERY - (n % REWARD_EVERY) };
}

// ── Yılın pikselleri: yılın her günü bir kare (ruh hâli seçildiyse onun rengi, yoksa odak + ekran süresi) ──
const MOOD_NAMES = { 1: 'Kötü', 2: 'Durgun', 3: 'İdare eder', 4: 'İyi', 5: 'Harika' };
function setMood(data, day, mood) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(day))) return false;
  const m = Number(mood);
  data.moods ||= {};
  if (m === 0) { delete data.moods[day]; return true; }
  if (!MOOD_NAMES[m]) return false;
  data.moods[day] = m;
  return true;
}
function yearPixels(data, year = new Date().getFullYear(), now = new Date()) {
  const days = [];
  const todayKey = dayKey(now);
  for (let d = new Date(year, 0, 1); d.getFullYear() === year; d.setDate(d.getDate() + 1)) {
    const key = dayKey(d);
    const secs = Object.values(data.usage?.[key] || {}).reduce((a, b) => a + b, 0);
    days.push({ day: key, mood: data.moods?.[key] || 0, focus: data.focusLog?.[key]?.count || 0, secs: Math.round(secs), future: key > todayKey });
  }
  const moods = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const x of days) if (x.mood) moods[x.mood]++;
  return { year, today: todayKey, days, moods, names: MOOD_NAMES };
}

// Şarkı geçmişi: bugün dışındaki günlerde 1 dakikadan az dinlenenler düşer, en çok dinlenen 25 şarkı kalır.
const SONG_DAY_TOP = 25;
function pruneSongs(data, now = new Date(), keepDays = KEEP_DAYS) {
  const log = (data.songLog ||= {});
  const limit = daysAgoKey(now, keepDays), today = dayKey(now);
  for (const day of Object.keys(log)) {
    if (day < limit) { delete log[day]; continue; }
    if (day === today) continue;
    log[day] = topOf(Object.fromEntries(Object.entries(log[day]).filter(([, s]) => s >= 60)), SONG_DAY_TOP);
    if (!Object.keys(log[day]).length) delete log[day];
  }
}

const MAX_SHORTCUTS = 24;

function addShortcut(data, target, kind, id) {
  const clean = String(target || '').trim();
  if (!clean) throw new Error('Bir dosya ya da klasör seç.');
  if (data.shortcuts.some((s) => s.target.toLowerCase() === clean.toLowerCase())) throw new Error('Bu kısayol zaten var.');
  if (data.shortcuts.length >= MAX_SHORTCUTS) throw new Error(`En fazla ${MAX_SHORTCUTS} kısayol olur.`);
  const base = clean.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || clean;
  const name = (kind === 'folder' ? base : base.replace(/\.(lnk|exe|url|bat|cmd|appref-ms)$/i, '')).slice(0, 40);
  const item = { id, name, target: clean, kind: kind === 'folder' ? 'folder' : 'file' };
  data.shortcuts.push(item);
  return item;
}

function removeShortcut(data, id) {
  data.shortcuts = data.shortcuts.filter((s) => s.id !== id);
}

// Sürükleyerek yeni sıra: listede olmayan ya da bilinmeyen kimlikler yok sayılır, unutulanlar sona eklenir.
function orderShortcuts(data, ids) {
  const byId = new Map(data.shortcuts.map((s) => [s.id, s]));
  const next = [];
  for (const id of ids) { const s = byId.get(id); if (s) { next.push(s); byId.delete(id); } }
  data.shortcuts = [...next, ...byId.values()];
}

// ping çıktısı Windows diline göre değişir: "time=12ms", "süre=12ms", "time<1ms".
function parsePing(text) {
  const m = /(?:=|<)\s*(\d+)\s*ms/i.exec(String(text));
  return m ? Number(m[1]) : null;
}

function parseRates(j) {
  const pick = (k) => (j?.[k] && Number.isFinite(j[k].Selling) ? { v: j[k].Selling, ch: Number(j[k].Change) || 0 } : null);
  const out = { usd: pick('USD'), eur: pick('EUR'), gold: pick('GRA') };
  if (!out.usd && !out.eur && !out.gold) throw new Error('Kur verisi boş geldi.');
  return out;
}

// truncgil'in dosyası dakikada bir yeniden yazılıyor ve sunucu eski uzunluğu bildiriyor: yanıtın sonu sık sık
// eksik ya da fazla geliyor. Tam JSON değilse gereken üç kayıt metinden tek tek çıkarılır.
function parseRatesText(text) {
  const s = String(text || '');
  let j;
  try { j = JSON.parse(s); } catch {
    j = {};
    for (const k of ['USD', 'EUR', 'GRA']) {
      const m = new RegExp(`"${k}"\\s*:\\s*(\\{[^{}]*\\})`).exec(s);
      if (m) try { j[k] = JSON.parse(m[1]); } catch {}
    }
  }
  return parseRates(j);
}

function setNote(data, text) {
  data.note = String(text ?? '').slice(0, 2000);
}

// Pano kartı (3.81, main/pano.js): Ctrl+Alt+V ile panodaki link, yazı ya da resim masaüstüne iğnelenir.
// En çok PIN_MAX kâğıt (yenisi gelince en eskisi düşer), her biri PIN_DAYS gün sonra kendiliğinden kalkar.
const PIN_MAX = 8;
const PIN_DAYS = 7;
const PIN_MS = PIN_DAYS * 86400000;
// Yazı → { kind: 'link', url } (tek parça http/https adresi) ya da { kind: 'text', text }; boşsa null.
function pinFromText(raw) {
  const text = String(raw ?? '').replace(/\r\n?/g, '\n').trim();
  if (!text) return null;
  if (/^https?:\/\/\S+$/i.test(text) && text.length <= 2000) {
    try { const u = new URL(text); if (u.protocol === 'http:' || u.protocol === 'https:') return { kind: 'link', url: u.href }; } catch { /* yazı */ }
  }
  return { kind: 'text', text: text.slice(0, 400) };
}
// Eklenen iğne listenin başına; aynı link/yazı zaten varsa öne alınır. Düşen iğneler döner (resim dosyaları silinsin).
function addPin(data, pin, id, now = Date.now()) {
  if (!Array.isArray(data.pins)) data.pins = [];
  const same = (p) => p.kind === pin.kind && ((pin.kind === 'link' && p.url === pin.url) || (pin.kind === 'text' && p.text === pin.text));
  const dropped = data.pins.filter(same);
  const item = { ...pin, id, at: now };
  data.pins = [item, ...data.pins.filter((p) => !same(p))];
  dropped.push(...data.pins.splice(PIN_MAX));
  return { item, dropped };
}
function removePin(data, id) {
  const gone = (data.pins || []).filter((p) => p.id === id);
  data.pins = (data.pins || []).filter((p) => p.id !== id);
  return gone;
}
// Süresi dolanlar atılır, kalanlar döner (bozuk kayıtlar da atılır).
function prunePins(data, now = Date.now()) {
  const ok = (p) => p && typeof p.id === 'string' && ['link', 'text', 'image'].includes(p.kind) && now - Number(p.at) < PIN_MS;
  const all = Array.isArray(data.pins) ? data.pins : [];
  data.pins = all.filter(ok);
  return all.filter((p) => !ok(p));
}
// Kart için: yaş (0 yeni → 1 kalkmak üzere), link adresinin kısa hâli.
function pinsView(data, now = Date.now()) {
  return (data.pins || []).filter((p) => now - p.at < PIN_MS).map((p) => {
    const v = { id: p.id, kind: p.kind, age: Math.round(Math.min(1, Math.max(0, (now - p.at) / PIN_MS)) * 20) / 20 }; // 20 basamak: durum her an değişmesin
    if (p.kind === 'text') v.text = p.text;
    if (p.kind === 'link') {
      try { const u = new URL(p.url); v.host = require('url').domainToUnicode(u.hostname).replace(/^www\./, ''); v.path = decodeURIComponent(u.pathname + u.search).replace(/\/$/, '').slice(0, 80); } catch { v.host = p.url.slice(0, 40); v.path = ''; }
    }
    return v;
  });
}

// Sürekli ekran başında geçen süre: 5 dk boşta kalınca mola sayılır, sıfırlanır.
function breakWatcher({ restSecs = 300 } = {}) {
  let active = 0;
  return (idleSecs, dtSecs, everyMin) => {
    if (idleSecs >= restSecs) { active = 0; return false; }
    if (idleSecs < 60) active += dtSecs;
    if (!(everyMin > 0) || active < everyMin * 60) return false;
    active = 0;
    return true;
  };
}

// Peş peşe `need` ölçüm sınırı aşarsa ve bekleme süresi dolduysa uyarır.
function heatWatcher({ need = 3, cooldownMs = 600000 } = {}) {
  let streak = 0;
  let lastAlert = -Infinity;
  return (temp, limit, nowMs) => {
    if (temp == null || temp < limit) { streak = 0; return false; }
    streak++;
    if (streak < need || nowMs - lastAlert < cooldownMs) return false;
    lastAlert = nowMs;
    return true;
  };
}

// Windows ısı bölgesi (ACPI) birçok bilgisayarda hiç değişmeyen sabit bir sayı verir (27,8° gibi). Gerçek sensör
// 0,1° çözünürlükte sürekli oynar. Aynı değer 30 dk sürerse ya da 10 dk sürerken işlemci yükü ≥ 20 puan oynadıysa
// okuma güvenilmez sayılır (kartta gösterilmez, ısı uyarısına girmez); değer değişince yeniden güvenilir.
function tempTrust({ stuckMs = 30 * 60000, loadMs = 10 * 60000 } = {}) {
  let hist = [];
  let zone = null;
  return (temp, cpu, nowMs) => {
    if (temp?.value == null || temp.source !== 'zone') { hist = []; return true; }
    if ((temp.zone || '') !== zone) { zone = temp.zone || ''; hist = []; }
    const last = hist[hist.length - 1];
    if (last && Math.abs(last.v - temp.value) >= 0.1) hist = [];
    hist.push({ v: temp.value, cpu: cpu || 0, at: nowMs });
    if (hist.length > 300) hist.splice(1, 1); // ilk kayıt kalır: süre ondan ölçülür
    if (hist.length < 4) return true;
    const span = nowMs - hist[0].at;
    if (span >= stuckMs) return false;
    const cpus = hist.map((h) => h.cpu);
    return !(span >= loadMs && Math.max(...cpus) - Math.min(...cpus) >= 20);
  };
}

// LRC metni → [{ t: saniye, text }], zamana göre sıralı. Boş satırlar ara (enstrümantal) olarak kalır.
function parseLrc(text) {
  const out = [];
  let offset = 0;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const off = /^\[offset:\s*([+-]?\d+)\]/i.exec(raw);
    if (off) { offset = Number(off[1]) / 1000; continue; }
    const stamps = [];
    let rest = raw;
    let m;
    while ((m = /^\s*\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/.exec(rest))) {
      stamps.push(Number(m[1]) * 60 + Number(m[2].replace(':', '.')));
      rest = rest.slice(m[0].length);
    }
    if (!stamps.length) continue;
    const line = rest.replace(/<\d{1,3}:\d{1,2}(?:\.\d{1,3})?>/g, '').trim();
    for (const t of stamps) out.push({ t: Math.max(0, Math.round((t - offset) * 100) / 100), text: line });
  }
  return out.sort((a, b) => a.t - b.t);
}

// O ana denk gelen satırın sırası; ilk satırdan önce -1.
function lineAt(lines, pos) {
  let lo = 0, hi = lines.length - 1, at = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].t <= pos) { at = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return at;
}

// Medya başlığından arama adayları. YouTube Music temiz bilgi verir; düz YouTube'da
// başlık "Sanatçı - Şarkı (Official Video)", sanatçı da kanal adı ("…VEVO", "… - Topic") olur.
const NOISE = /\s*[([【](?:[^)\]】]*?\b(?:official|video|audio|lyrics?|lyric video|klip|clip|mv|m\/v|hd|hq|4k|visuali[sz]er|remaster(?:ed)?|sözleri?|şarkı sözleri|resmi)\b[^)\]】]*)[)\]】]/gi;
function songQuery(media) {
  const clean = (s) => String(s || '').replace(NOISE, '').replace(/\s*[|｜].*$/, '').replace(/\s+/g, ' ').trim();
  const bare = (s) => s.replace(/\s*[([](?:feat|ft)\.?[^)\]]*[)\]]/gi, '').replace(/\s+(?:feat|ft)\.?\s.*$/i, '').trim();
  let artist = String(media?.artist || '').replace(/\s*-\s*Topic$/i, '').replace(/\s*VEVO$/i, '').replace(/\s*Official$/i, '').trim();
  let track = clean(media?.title);
  const dash = /^(.+?)\s+[-–—]\s+(.+)$/.exec(track);
  let alt = null;
  if (dash) {
    const low = (s) => s.toLocaleLowerCase('tr').replace(/\s+/g, '');
    // Sanatçı kanal adı başlığın solunda geçiyorsa ya da sanatçı yoksa, "Sol - Sağ" = "Sanatçı - Şarkı".
    if (!artist || low(dash[1]).includes(low(artist)) || low(artist).includes(low(dash[1]))) {
      artist = dash[1].trim();
      track = dash[2].trim();
    } else if (low(dash[2]).includes(low(artist))) {
      track = dash[1].trim();
    } else alt = { track: clean(dash[2]), artist: dash[1].trim() };
  }
  track = clean(track);
  const out = [];
  const add = (t, a) => { if (t && !out.some((q) => q.track === t && q.artist === a)) out.push({ track: t, artist: a }); };
  // Kanal adı sanatçı değilse (sözler/derleme kanalı) önce başlıktaki "Sanatçı - Şarkı" denenir.
  if (alt) add(alt.track, alt.artist);
  add(track, artist);
  add(bare(track), artist);
  return out.slice(0, 3);
}

// Arama sonuçlarından zamanlı sözü olan, süresi şarkıya en yakın kayıt. Süre bilinmiyorsa ilki.
function pickLyrics(list, dur) {
  const synced = (Array.isArray(list) ? list : []).filter((r) => r && !r.instrumental && typeof r.syncedLyrics === 'string' && r.syncedLyrics.trim());
  if (!synced.length) return null;
  if (!(dur > 0)) return synced[0];
  const best = synced.map((r) => ({ r, d: Math.abs((Number(r.duration) || 0) - dur) })).sort((a, b) => a.d - b.d)[0];
  return best.d <= 5 ? best.r : null;
}

// Takım seçimi: ESPN numaraları, rakam dizisi, tekrarsız, en fazla MAX_TEAMS.
// ── Kart düzeni (Düzen modu) ──
// Masaüstü iki bölge: ana ızgara (main, 2 sütun; her kart yarım ya da tam) ve yanındaki dar sütun (side).
// Yuvalar: birlikte taşınan kart grupları (ör. pix: oda + yerine geçen saat/hafta kartları). Yuva adları scene.html
// data-slot ile aynı. Kayıtta bilinmeyen yuvalar atılır, eksikler varsayılan yerlerine eklenir.
const LAYOUT_SLOTS = ['pix', 'music', 'dates', 'usage', 'focus', 'weather', 'sys', 'fx', 'links', 'limits', 'note', 'pano', 'tasks', 'finder', 'poem', 'matches', 'deals', 'classes', 'etkinlik', 'yemek', 'abone', 'ses', 'namaz', 'dini'];
const DEFAULT_LAYOUT = {
  main: [['pix', 'full'], ['music', 'full'], ['dates', 'half'], ['usage', 'half'], ['focus', 'full'], ['weather', 'half'], ['sys', 'half'],
    ['fx', 'half'], ['links', 'half'], ['limits', 'full'], ['note', 'half'], ['tasks', 'half'], ['pano', 'full'], ['abone', 'half'], ['ses', 'half']].map(([id, size]) => ({ id, size })),
  side: ['finder', 'poem', 'matches', 'deals', 'etkinlik', 'classes', 'yemek', 'namaz', 'dini'],
};
function cleanLayout(value) {
  const seen = new Set();
  const ok = (id) => LAYOUT_SLOTS.includes(id) && !seen.has(id) && seen.add(id);
  const main = (Array.isArray(value?.main) ? value.main : [])
    .map((e) => (typeof e === 'string' ? { id: e, size: 'half' } : e))
    .filter((e) => e && ok(String(e.id)))
    .map((e) => ({ id: String(e.id), size: e.size === 'full' ? 'full' : 'half' }));
  const side = (Array.isArray(value?.side) ? value.side : []).map(String).filter(ok);
  // Kayıtta olmayan yuvalar (yeni sürümde eklenen kartlar) varsayılan bölgelerine, sona.
  for (const e of DEFAULT_LAYOUT.main) if (!seen.has(e.id)) { seen.add(e.id); main.push({ ...e }); }
  for (const id of DEFAULT_LAYOUT.side) if (!seen.has(id)) { seen.add(id); side.push(id); }
  return { main, side };
}

function cleanTeams(list) {
  if (!Array.isArray(list)) throw new Error('Takım listesi geçersiz.');
  const out = [...new Set(list.map(String).filter((id) => /^\d{1,7}$/.test(id)))];
  if (out.length > MAX_TEAMS) throw new Error(`En fazla ${MAX_TEAMS} takım seçebilirsin.`);
  return out;
}

// ESPN lig takımları (soccer/tur.1/teams) → [{ id, name }], Türkçe adla, ada göre sıralı.
function parseTeams(j) {
  const list = j?.sports?.[0]?.leagues?.[0]?.teams || [];
  return list.map((x) => x?.team).filter((t) => t && /^\d+$/.test(String(t.id)))
    .map((t) => ({ id: String(t.id), name: trTeam(t.shortDisplayName || t.displayName || t.name || '') }))
    .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

// ESPN Türkçe karakter kullanmıyor: sık geçen takım adları düzeltilir.
const TR_NAMES = {
  Besiktas: 'Beşiktaş', Fenerbahce: 'Fenerbahçe', Genclerbirligi: 'Gençlerbirliği', Goztepe: 'Göztepe',
  Basaksehir: 'Başakşehir', 'Istanbul Basaksehir': 'Başakşehir', Kasimpasa: 'Kasımpaşa', Eyupspor: 'Eyüpspor',
  'Caykur Rizespor': 'Çaykur Rizespor', 'Fatih Karagumruk': 'Karagümrük', Karagumruk: 'Karagümrük',
  Umraniyespor: 'Ümraniyespor', Istanbulspor: 'İstanbulspor', 'Gaziantep FK': 'Gaziantep FK', Corum: 'Çorum FK',
  Erzurumspor: 'Erzurumspor', Bandirmaspor: 'Bandırmaspor', Manisa: 'Manisa FK', Igdir: 'Iğdır FK', Keciorengucu: 'Keçiörengücü',
  Genclerbirli: 'Gençlerbirliği', 'Istanbul BB': 'Başakşehir', Erzurum: 'Erzurumspor', Gaziantep: 'Gaziantep FK', 'Amed SFK': 'Amedspor',
  Galatasaray: 'Galatasaray', Kocaelispor: 'Kocaelispor', Konyaspor: 'Konyaspor', Samsunspor: 'Samsunspor', Alanyaspor: 'Alanyaspor',
};
const COMPS = {
  'tur.1': 'Süper Lig', 'uefa.champions': 'Şampiyonlar Ligi', 'uefa.europa': 'Avrupa Ligi',
  'uefa.europa.conf': 'Konferans Ligi', 'club.friendly': 'Hazırlık maçı',
  'uefa.nations': 'UEFA Uluslar Ligi', 'fifa.friendly': 'Hazırlık maçı', 'fifa.world': 'Dünya Kupası', 'fifa.worldq.uefa': 'Dünya Kupası Elemeleri',
  'uefa.euro': 'Avrupa Şampiyonası', 'uefa.euroq': 'Avrupa Şampiyonası Elemeleri',
};
// ESPN milli takım adları (kısa adlarıyla) → Türkçe. Türkçesi aynı olanlar yazılmaz.
const COUNTRY_NAMES = {
  Afghanistan: 'Afganistan', Albania: 'Arnavutluk', Algeria: 'Cezayir', 'American Samoa': 'Amerikan Samoası', Argentina: 'Arjantin', Armenia: 'Ermenistan',
  Australia: 'Avustralya', Austria: 'Avusturya', Azerbaijan: 'Azerbaycan', Bahamas: 'Bahamalar', Bahrain: 'Bahreyn', Bangladesh: 'Bangladeş',
  Belgium: 'Belçika', Bhutan: 'Butan', Bolivia: 'Bolivya', 'Bosnia-Herz': 'Bosna Hersek', Botswana: 'Botsvana', 'Br Virgin Isl': 'Britanya Virjin Adaları',
  Brazil: 'Brezilya', Bulgaria: 'Bulgaristan', Cambodia: 'Kamboçya', Cameroon: 'Kamerun', Canada: 'Kanada', 'Cape Verde': 'Yeşil Burun Adaları',
  'Cayman Isl': 'Cayman Adaları', 'Cent Afr Rep': 'Orta Afrika Cumhuriyeti', Chile: 'Şili', China: 'Çin', Colombia: 'Kolombiya', Comoros: 'Komorlar',
  'Congo DR': 'Kongo DC', 'Cook Isl': 'Cook Adaları', 'Costa Rica': 'Kosta Rika', Croatia: 'Hırvatistan', Cuba: 'Küba', Cyprus: 'Güney Kıbrıs',
  Czechia: 'Çekya', Denmark: 'Danimarka', Djibouti: 'Cibuti', Dominica: 'Dominika', 'Dominican Rep': 'Dominik Cumhuriyeti', Ecuador: 'Ekvador',
  Egypt: 'Mısır', England: 'İngiltere', 'Eq. Guinea': 'Ekvator Ginesi', Estonia: 'Estonya', Eswatini: 'Esvatini', Ethiopia: 'Etiyopya',
  'Faroe Islands': 'Faroe Adaları', Finland: 'Finlandiya', France: 'Fransa', Gambia: 'Gambiya', Georgia: 'Gürcistan', Germany: 'Almanya', Ghana: 'Gana',
  Gibraltar: 'Cebelitarık', Greece: 'Yunanistan', Guinea: 'Gine', Hungary: 'Macaristan', Iceland: 'İzlanda', India: 'Hindistan', Indonesia: 'Endonezya',
  Iran: 'İran', Iraq: 'Irak', Israel: 'İsrail', Italy: 'İtalya', 'Ivory Coast': 'Fildişi Sahili', Jamaica: 'Jamaika', Japan: 'Japonya', Jordan: 'Ürdün',
  Kazakhstan: 'Kazakistan', Kuwait: 'Kuveyt', 'Kyrgyz Rep.': 'Kırgızistan', Lebanon: 'Lübnan', Liberia: 'Liberya', Liechtenstein: 'Lihtenştayn',
  Lithuania: 'Litvanya', Luxembourg: 'Lüksemburg', Macau: 'Makao', Madagascar: 'Madagaskar', Malawi: 'Malavi', Malaysia: 'Malezya', Maldives: 'Maldivler',
  Martinique: 'Martinik', Mauritania: 'Moritanya', Mexico: 'Meksika', Mongolia: 'Moğolistan', Montenegro: 'Karadağ', Morocco: 'Fas', Mozambique: 'Mozambik',
  'N Ireland': 'Kuzey İrlanda', Namibia: 'Namibya', Netherlands: 'Hollanda', 'New Caledonia': 'Yeni Kaledonya', 'New Zealand': 'Yeni Zelanda',
  Nicaragua: 'Nikaragua', Niger: 'Nijer', Nigeria: 'Nijerya', 'North Macedonia': 'Kuzey Makedonya', Norway: 'Norveç', Oman: 'Umman', Palestine: 'Filistin',
  'Papua New Guinea': 'Papua Yeni Gine', Philippines: 'Filipinler', Poland: 'Polonya', Portugal: 'Portekiz', 'Puerto Rico': 'Porto Riko', Qatar: 'Katar',
  'Rep Ireland': 'İrlanda', Romania: 'Romanya', Russia: 'Rusya', Rwanda: 'Ruanda', 'Sao Tome & P': 'Sao Tome ve Principe', 'Saudi Arabia': 'Suudi Arabistan',
  Scotland: 'İskoçya', Serbia: 'Sırbistan', Seychelles: 'Seyşeller', Singapore: 'Singapur', Slovakia: 'Slovakya', Slovenia: 'Slovenya',
  'Solomon Islands': 'Solomon Adaları', 'South Africa': 'Güney Afrika', 'South Korea': 'Güney Kore', Spain: 'İspanya', 'St Kitts & Nevis': 'Saint Kitts ve Nevis',
  'St Lucia': 'Saint Lucia', 'St. Martin': 'Saint Martin', 'St. Vincent ': 'Saint Vincent', Suriname: 'Surinam', Sweden: 'İsveç', Switzerland: 'İsviçre',
  Syria: 'Suriye', Taipei: 'Çin Taipei', Tajikistan: 'Tacikistan', Tanzania: 'Tanzanya', Thailand: 'Tayland', 'Trin & Tob': 'Trinidad ve Tobago',
  Tunisia: 'Tunus', Turkmenistan: 'Türkmenistan', UAE: 'BAE', 'US Virgin Isl': 'ABD Virjin Adaları', USA: 'ABD', Ukraine: 'Ukrayna', Uzbekistan: 'Özbekistan',
  Wales: 'Galler', Zambia: 'Zambiya',
};
const trTeam = (n) => TR_NAMES[n] || COUNTRY_NAMES[n] || n;
// Maç günü flamaları ve gol konfetisi. Listede olmayan takımda oda karışık renk kullanır.
const TEAM_COLORS = {
  465: ['#e30a17', '#ffffff'], 432: ['#fdb912', '#a90432'], 436: ['#ffed00', '#163a7d'], 1895: ['#1c1d24', '#f2f2f2'], 997: ['#7a1f3d', '#6cb4e4'],
};
function compName(slug, name) {
  if (COMPS[slug]) return COMPS[slug];
  if (/super cup/i.test(name) && /turk/i.test(name)) return 'Süper Kupa';
  if (/cup/i.test(name) && /turk/i.test(name)) return 'Türkiye Kupası';
  return name || '';
}

// Akademik takvim. Okul takvimi hazır bir takvimden (ACADEMIC_PRESETS) ya da kullanıcının kendi olaylarından gelir;
// resmi tatiller (2429 sayılı kanun + dini bayramlar) herkese eklenir. Takvimsiz de çalışır: yalnız tatillerde ders yok.
const EVENT_KINDS = { term: 'Dönem', midterm: 'Vize', final: 'Final', makeup: 'Bütünleme', apply: 'Başvuru', single: 'Tek ders', holiday: 'Tatil', other: 'Diğer' };
// Not: liste yıl yıl uzatılmalı (dini bayramlar Diyanet takvimine göre).
const TR_HOLIDAYS = [
  { kind: 'holiday', from: '2026-10-29', to: '2026-10-29', name: 'Cumhuriyet Bayramı' },
  { kind: 'holiday', from: '2027-01-01', to: '2027-01-01', name: 'Yılbaşı' },
  { kind: 'holiday', from: '2027-03-09', to: '2027-03-11', name: 'Ramazan Bayramı' },
  { kind: 'holiday', from: '2027-04-23', to: '2027-04-23', name: 'Ulusal Egemenlik ve Çocuk Bayramı' },
  { kind: 'holiday', from: '2027-05-01', to: '2027-05-01', name: 'Emek ve Dayanışma Günü' },
  { kind: 'holiday', from: '2027-05-16', to: '2027-05-19', name: 'Kurban Bayramı' },
  { kind: 'holiday', from: '2027-07-15', to: '2027-07-15', name: 'Demokrasi ve Millî Birlik Günü' },
  { kind: 'holiday', from: '2027-08-30', to: '2027-08-30', name: 'Zafer Bayramı' },
  { kind: 'holiday', from: '2027-10-29', to: '2027-10-29', name: 'Cumhuriyet Bayramı' },
];
const ACADEMIC_PRESETS = {
  'subu-2026-27': {
    name: 'SUBÜ 2026–2027',
    source: 'Sakarya Uygulamalı Bilimler Üniversitesi 2026-2027 akademik takvimi',
    events: [
      { id: 'guz-2026', kind: 'term', from: '2026-09-14', to: '2026-12-27', name: 'Güz yarıyılı' },
      { kind: 'midterm', from: '2026-11-07', to: '2026-11-15', name: 'Vize haftası' },
      { kind: 'final', from: '2026-12-28', to: '2027-01-07', name: 'Final sınavları' },
      { kind: 'apply', from: '2026-12-29', to: '2027-01-14', name: 'Bütünleme başvurusu (DD, DC, CC için)' },
      { kind: 'makeup', from: '2027-01-18', to: '2027-01-24', name: 'Bütünleme sınavları' },
      { kind: 'single', from: '2027-02-05', to: '2027-02-05', name: 'Tek ders sınavı' },
      { id: 'bahar-2027', kind: 'term', from: '2027-02-15', to: '2027-06-13', name: 'Bahar yarıyılı' },
      { kind: 'midterm', from: '2027-04-17', to: '2027-04-25', name: 'Vize haftası' },
      { kind: 'final', from: '2027-06-14', to: '2027-06-24', name: 'Final sınavları' },
      { kind: 'apply', from: '2027-06-15', to: '2027-07-01', name: 'Bütünleme başvurusu (DD, DC, CC için)' },
      { kind: 'makeup', from: '2027-07-05', to: '2027-07-11', name: 'Bütünleme sınavları' },
      { kind: 'single', from: '2027-07-22', to: '2027-07-22', name: 'Tek ders sınavı' },
    ],
  },
};
const sortEvents = (list) => list.sort((a, b) => a.from.localeCompare(b.from) || (a.kind === 'term' ? -1 : 0));

// Kullanıcının takvimi + resmi tatiller.
function academicEvents(data) {
  const a = data?.academic || {};
  const own = a.preset === 'custom' ? (a.events || []) : (ACADEMIC_PRESETS[a.preset]?.events || []);
  return sortEvents([...own.map((e) => ({ ...e })), ...TR_HOLIDAYS.map((e) => ({ ...e }))]);
}

function setAcademicPreset(data, preset) {
  if (preset !== 'none' && preset !== 'custom' && !ACADEMIC_PRESETS[preset]) throw new Error('Bilinmeyen takvim.');
  // Kendi takvimine geçerken o an görünen okul takvimi kopyalanır, oradan düzenlenir.
  const current = (data.academic?.preset === 'custom' ? data.academic.events : ACADEMIC_PRESETS[data.academic?.preset]?.events) || [];
  data.academic = { preset, events: preset === 'custom' ? current.map((e) => ({ ...e })) : [] };
}

// Olay ekleme/silme: hazır takvimde değişiklik yapılırsa takvim "kendi takvimim"e döner.
function addEvent(data, ev, id) {
  const name = String(ev?.name || '').trim().slice(0, 60);
  const kind = Object.hasOwn(EVENT_KINDS, ev?.kind) ? ev.kind : 'other';
  const from = String(ev?.from || '');
  const to = String(ev?.to || from);
  if (!name) throw new Error('Olaya bir ad yaz.');
  if (!validDate(from) || !validDate(to)) throw new Error('Geçerli bir tarih seç.');
  if (to < from) throw new Error('Bitiş, başlangıçtan önce olamaz.');
  if (data.academic?.preset !== 'custom') setAcademicPreset(data, 'custom');
  if (data.academic.events.length >= 80) throw new Error('Takvimde en fazla 80 olay olur.');
  const item = { uid: id, kind, from, to, name, ...(kind === 'term' ? { id: `term-${from}` } : {}) };
  data.academic.events.push(item);
  sortEvents(data.academic.events);
  return item;
}

// Olay kimliği: kendi takviminde uid, hazır takvimden gelende tarih + ad.
const eventKey = (e) => e.uid || `${e.kind}|${e.from}|${e.name}`;
function removeEvent(data, key) {
  if (data.academic?.preset !== 'custom') setAcademicPreset(data, 'custom');
  data.academic.events = data.academic.events.filter((e) => eventKey(e) !== key);
}

const termOf = (events, id) => (id && events.find((e) => e.kind === 'term' && e.id === id)) || null;
const holidayOn = (events, key) => events.find((e) => e.kind === 'holiday' && e.from <= key && key <= e.to) || null;
const dayDiff = (a, b) => Math.round((Date.parse(`${b}T12:00:00`) - Date.parse(`${a}T12:00:00`)) / 86400000);

// Program hangi döneme bağlansın: süren dönem, yoksa ilk gelecek dönem.
function termFor(events, now = new Date()) {
  const today = dayKey(now);
  const terms = events.filter((e) => e.kind === 'term');
  return (terms.find((e) => e.from <= today && today <= e.to) || terms.find((e) => e.from > today) || null)?.id || null;
}

// Bugün hangi dönemdeyiz: yarıyıl ve haftası, süren olaylar (vize/final/tatil…), sıradaki olaylar (kaç gün kaldı).
function academicView(list = TR_HOLIDAYS, now = new Date()) {
  const today = dayKey(now);
  const term = list.find((e) => e.kind === 'term' && e.from <= today && today <= e.to) || null;
  const events = list.map((e) => ({
    key: eventKey(e),
    ...e, now: e.from <= today && today <= e.to, past: e.to < today, inDays: dayDiff(today, e.from), leftDays: dayDiff(today, e.to),
  }));
  return {
    today,
    term: term && { id: term.id, name: term.name, from: term.from, to: term.to, week: Math.floor(dayDiff(term.from, today) / 7) + 1, leftDays: dayDiff(today, term.to) },
    current: events.filter((e) => e.now && e.kind !== 'term'),
    next: events.filter((e) => e.from > today).slice(0, 4),
    holiday: holidayOn(list, today),
    events,
  };
}

// Ders programı: { day: 1 (Pzt) … 6 (Cmt), start: 'HH:MM', end: 'HH:MM', name, short, room, online }.
// Program bir yarıyıla bağlıdır (takvimde o dönem varsa): yarıyıl dışında ve tatil günlerinde ders yoktur.
// events: academicEvents(data) (okul takvimi + resmi tatiller).
const classMins = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + m; };
const weekday = (d) => ((d.getDay() + 6) % 7) + 1; // Pzt = 1 … Paz = 7
function classDay(events, termId, d) {
  const key = dayKey(d);
  const term = termOf(events, termId);
  if (term && (key < term.from || key > term.to)) return false;
  return !holidayOn(events, key);
}
function classesOn(schedule, d, termId, events = TR_HOLIDAYS) {
  if (!classDay(events, termId, d)) return [];
  return (schedule || []).filter((c) => c.day === weekday(d)).sort((a, b) => classMins(a.start) - classMins(b.start));
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_CLASSES = 60;
// Ders bloğu ekleme: gün 1-7, saatler HH:MM, başlangıç bitişten önce, aynı gün çakışmasın.
function addClass(data, c, id) {
  const day = Number(c?.day);
  const start = String(c?.start || '');
  const end = String(c?.end || '');
  const name = String(c?.name || '').trim().slice(0, 60);
  const short = String(c?.short || '').trim().slice(0, 24);
  const room = String(c?.room || '').trim().slice(0, 30);
  if (!name) throw new Error('Dersin adını yaz.');
  if (!(Number.isInteger(day) && day >= 1 && day <= 7)) throw new Error('Bir gün seç.');
  if (!HHMM.test(start) || !HHMM.test(end)) throw new Error('Saatleri SS:DD olarak gir.');
  if (classMins(end) <= classMins(start)) throw new Error('Bitiş saati başlangıçtan sonra olmalı.');
  const list = data.schedule || [];
  if (list.length >= MAX_CLASSES) throw new Error(`En fazla ${MAX_CLASSES} ders bloğu olur.`);
  const clash = list.find((x) => x.day === day && classMins(x.start) < classMins(end) && classMins(start) < classMins(x.end));
  if (clash) throw new Error(`Bu saatte zaten ${clash.short || clash.name} var.`);
  const item = { id, day, start, end, name, ...(short && short !== name ? { short } : {}), room, online: !!c?.online };
  data.schedule = [...list, item].sort((a, b) => a.day - b.day || classMins(a.start) - classMins(b.start));
  return item;
}
function removeClass(data, id) {
  data.schedule = (data.schedule || []).filter((c) => c.id !== id);
}

// Şu anki ders, bugün sıradaki ders; bugün ders kalmadıysa sonraki günlerin ilk dersi (inDays: kaç gün sonra).
function classNow(schedule, now = new Date(), termId = null, events = TR_HOLIDAYS) {
  const today = classesOn(schedule, now, termId, events);
  const t = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const current = today.find((c) => classMins(c.start) <= t && t < classMins(c.end)) || null;
  const next = today.find((c) => classMins(c.start) > t) || null;
  let later = null;
  if (!next) {
    for (let i = 1; i <= 21 && !later; i++) {
      const d = new Date(now);
      d.setDate(d.getDate() + i);
      const first = classesOn(schedule, d, termId, events)[0];
      if (first) later = { ...first, inDays: i };
    }
  }
  const holiday = holidayOn(events, dayKey(now));
  const term = termOf(events, termId);
  const outOfTerm = !!term && (dayKey(now) < term.from || dayKey(now) > term.to);
  return { today, current, next, later, t, holiday: holiday && holiday.name, outOfTerm, weekEnd: weekEnd(schedule, now, termId, events) };
}

// Hafta bitti: bu haftanın son dersi bittiyse pazar gecesine kadar. key = haftanın pazartesisi (kutlama haftada bir kez).
function weekEnd(schedule, now = new Date(), termId = null, events = TR_HOLIDAYS) {
  const monday = new Date(now);
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() - (weekday(now) - 1));
  let last = null;
  for (let day = 1; day <= 7; day++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + day - 1);
    const list = classesOn(schedule, d, termId, events);
    if (list.length) last = { date: d, end: list[list.length - 1].end };
  }
  if (!last) return null;
  const endAt = new Date(last.date);
  const [h, m] = last.end.split(':').map(Number);
  endAt.setHours(h, m, 0, 0);
  return now >= endAt ? { key: dayKey(monday), since: endAt.getTime() } : null;
}

// Not hesabı: mutlak not tablosu (SUBÜ Lisans ve Ön Lisans Yönetmeliği md. 23; çoğu üniversitenin tablosuna yakın).
// Harf notu çoğu üniversitede bağıl verilir, sonuç tahmindir. Vize ağırlığı derse göre %30–%70.
const LETTERS = [[90, 'AA', 4], [85, 'BA', 3.5], [80, 'BB', 3], [75, 'CB', 2.5], [65, 'CC', 2], [58, 'DC', 1.5], [50, 'DD', 1], [40, 'FD', 0.5], [0, 'FF', 0]];
const VIZE_W = [30, 40, 50, 60, 70];
function letterOf(score) {
  const [, letter, coef] = LETTERS.find(([min]) => score >= min) || LETTERS[LETTERS.length - 1];
  return { letter, coef, pass: coef >= 1 };
}
function gradeView(g = {}) {
  const w = VIZE_W.includes(g.w) ? g.w : 40;
  const mid = Number.isFinite(g.mid) ? g.mid : null;
  const fin = Number.isFinite(g.fin) ? g.fin : null;
  if (mid == null) return { w, state: 'empty' };
  if (fin == null) {
    // Hedef harf için finalden en az kaç: (hedef − vize·w) / (1 − w), yukarı yuvarlanır; 100'ü aşarsa null (yetişmez).
    const need = (target) => {
      const v = Math.ceil(((target - (mid * w) / 100) / (1 - w / 100)) - 1e-9);
      return v > 100 ? null : Math.max(0, v);
    };
    return { w, state: 'need', mid, needs: [['DD', need(50)], ['CC', need(65)], ['BB', need(80)], ['AA', need(90)]] };
  }
  const raw = Math.round(((mid * w) / 100 + (fin * (100 - w)) / 100) * 100) / 100;
  return { w, state: 'done', mid, fin, raw, ...letterOf(raw) };
}
// Dönem ortalaması (AKTS ağırlıklı): final girilmiş tüm derslerin AKTS'si varsa hesaplanır.
function termAverage(grades = {}, names = []) {
  const done = names.map((n) => ({ n, g: grades[n] || {}, v: gradeView(grades[n]) })).filter((x) => x.v.state === 'done');
  if (!done.length || done.some((x) => !(x.g.ects > 0))) return null;
  const ects = done.reduce((a, x) => a + x.g.ects, 0);
  return { avg: Math.round((done.reduce((a, x) => a + x.v.coef * x.g.ects, 0) / ects) * 100) / 100, count: done.length, total: names.length };
}

// Kartta görünecek maç: bugün başlayanlar + önceki günden sarkanlar (gece 23:00 maçı gece yarısını geçer).
// Sarkan maç bitene kadar görünür, bitince 1 saat daha (bitiş anı bilinmiyorsa başlama + 2 saat sayılır).
const HOUR = 3600000;
function matchShown(m, now = Date.now()) {
  if (dayKey(new Date(m.at)) === dayKey(new Date(now))) return true;
  if (m.at > now || now - m.at > 8 * HOUR) return false;
  if (m.state !== 'post') return true;
  return now - (m.endedAt || m.at + 2 * HOUR) < HOUR;
}

// ESPN olayı (takım takvimi ya da lig skor tablosu) → sade maç; seçili takımlardan biri oynamıyorsa null.
function parseMatch(e, slug, teams = DEFAULT_TEAMS) {
  const c = e?.competitions?.[0];
  if (!c || !Array.isArray(c.competitors)) return null;
  const home = c.competitors.find((x) => x.homeAway === 'home');
  const away = c.competitors.find((x) => x.homeAway === 'away');
  if (!home?.team || !away?.team) return null;
  if (![home, away].some((x) => teams.includes(String(x.team.id)))) return null;
  const at = Date.parse(e.date);
  if (!Number.isFinite(at)) return null;
  const st = c.status?.type || e.status?.type || {};
  const state = ['pre', 'in', 'post'].includes(st.state) ? st.state : 'pre';
  const score = (x) => {
    const v = x.score && typeof x.score === 'object' ? x.score.displayValue : x.score;
    return state === 'pre' || v == null || v === '' ? null : String(v);
  };
  const team = (x) => ({
    id: String(x.team.id), name: trTeam(x.team.shortDisplayName || x.team.displayName || ''),
    big: teams.includes(String(x.team.id)), score: score(x), colors: TEAM_COLORS[x.team.id],
  });
  const league = slug || e.league?.slug || '';
  return {
    id: String(e.id), at, league, comp: compName(league, e.league?.name || ''), state,
    detail: String(st.shortDetail || ''), clock: String(c.status?.displayClock || ''), status: String(st.name || ''),
    home: team(home), away: team(away), tbd: e.timeValid === false,
  };
}

// Bugün kartta görünmeyen, saati belli en yakın maç (bugün maç yokken "Sıradaki maç" olarak gösterilir).
function nextMatch(list, now = Date.now()) {
  const off = ['STATUS_POSTPONED', 'STATUS_CANCELED'];
  return list.filter((m) => m.state === 'pre' && m.at > now && !m.tbd && !off.includes(m.status) && !matchShown(m, now))
    .sort((a, b) => a.at - b.at)[0] || null;
}

// Canlı maçta skor arttıysa hangi takımın attığını yazar. Bilgisi eksik önceki skordan gol çıkarılmaz; yeniden açılışta eski kayıt olmadığı için kutlama olmaz.
function noteGoal(old, m, now = Date.now()) {
  const out = old.goal ? { ...m, goal: old.goal } : { ...m };
  if (m.state !== 'in' || old.state === 'post') return out;
  const before = (s) => (old.state === 'pre' ? 0 : old[s].score == null ? Infinity : Number(old[s].score));
  const sides = ['home', 'away'].filter((s) => m[s].score != null && Number(m[s].score) > before(s));
  if (sides.length) out.goal = { sides, at: now };
  return out;
}

// Epic'in bedava oyunları: indirim yüzdesi 0 olan (fiyatı sıfırlanan) şu anki ve sıradaki teklifler.
// Durum (şimdi mi, sıradaki mi) panelde saate bakılarak hesaplanır, Perşembe 19:00 geçişi için yeniden istek gerekmez.
function parseEpic(j, now = Date.now()) {
  const els = j?.data?.Catalog?.searchStore?.elements || [];
  const out = [];
  for (const e of els) {
    const p = e?.promotions || {};
    const free = (list) => (list || []).flatMap((g) => g?.promotionalOffers || [])
      .filter((o) => o?.discountSetting?.discountPercentage === 0)
      .map((o) => ({ start: Date.parse(o.startDate), end: Date.parse(o.endDate) }))
      .filter((o) => Number.isFinite(o.start) && Number.isFinite(o.end) && o.end > now);
    const offer = [...free(p.promotionalOffers), ...free(p.upcomingPromotionalOffers)].sort((a, b) => a.start - b.start)[0];
    if (!offer || !e.title) continue;
    const slug = String(e.productSlug || '').replace(/\/home$/, '') || e.catalogNs?.mappings?.[0]?.pageSlug || e.offerMappings?.[0]?.pageSlug || '';
    const imgs = e.keyImages || [];
    const img = imgs.find((k) => k.type === 'OfferImageWide') || imgs.find((k) => k.type === 'DieselStoreFrontWide') || imgs.find((k) => k.type === 'Thumbnail');
    const was = Number(e.price?.totalPrice?.originalPrice) || 0;
    out.push({
      id: `epic:${e.id}`, title: String(e.title).slice(0, 80),
      url: /^[a-z0-9-]+$/i.test(slug) ? `https://store.epicgames.com/tr/p/${slug}` : 'https://store.epicgames.com/tr/free-games',
      imgUrl: /^https:\/\//.test(img?.url || '') ? img.url : '', start: offer.start, end: offer.end, was: was / 100,
    });
  }
  return out.sort((a, b) => a.start - b.start);
}

// Steam'in öne çıkan indirimleri: en az %30, en yüksek indirim önce, ilk 3. Türkiye fiyatları dolar.
function parseSteam(j, min = 30, count = 3) {
  const seen = new Set();
  return (j?.specials?.items || [])
    .filter((x) => x && x.type === 0 && x.discount_percent >= min && !seen.has(x.id) && seen.add(x.id))
    .sort((a, b) => b.discount_percent - a.discount_percent)
    .slice(0, count)
    .map((x) => ({
      id: `steam:${x.id}`, title: String(x.name || '').slice(0, 80), url: `https://store.steampowered.com/app/${Number(x.id)}`,
      imgUrl: x.small_capsule_image || x.header_image || '', pct: x.discount_percent,
      was: x.original_price / 100, now: x.final_price / 100, cur: x.currency || 'USD', until: (x.discount_expiration || 0) * 1000,
    }));
}

// open-meteo tahmini → hava kartı: şimdiki durum + bugünün en yüksek/düşüğü + sonraki 3 gün.
function parseWeather(j, city) {
  if (!j?.current || !Array.isArray(j.daily?.time)) throw new Error('Hava verisi eksik geldi.');
  const d = j.daily;
  return {
    city,
    temp: Math.round(j.current.temperature_2m),
    code: j.current.weather_code,
    isDay: !!j.current.is_day,
    max: Math.round(d.temperature_2m_max[0]),
    min: Math.round(d.temperature_2m_min[0]),
    sunrise: d.sunrise?.[0] || '',
    sunset: d.sunset?.[0] || '',
    days: d.time.slice(1, 4).map((t, i) => ({
      date: t,
      code: d.weather_code[i + 1],
      max: Math.round(d.temperature_2m_max[i + 1]),
      min: Math.round(d.temperature_2m_min[i + 1]),
    })),
    wet: parseWet(j.hourly),
  };
}

// ── Yağmur uyarısı (3.83) ──
// open-meteo saatlik tahmininden yağışlı saatler: kod yağmur/kar ve olasılık ≥ %40, miktar ≥ 0,1 mm.
// Saatler şehrin yerel saatiyle ("2026-12-06T16:00"); bilgisayarın saatiyle karşılaştırılır.
function wetKind(code) {
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'kar';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) return 'yagmur';
  return null;
}
function parseWet(h) {
  if (!Array.isArray(h?.time)) return [];
  const out = [];
  h.time.forEach((t, i) => {
    const kind = wetKind(h.weather_code?.[i]);
    const p = h.precipitation_probability?.[i];
    if (!kind || (p != null && p < 40) || (h.precipitation?.[i] ?? 0) < 0.1) return;
    out.push({ t: String(t).slice(0, 16), kind, p: p ?? null });
  });
  return out;
}
const hourKey = (d) => `${dayKey(d)}T${String(d.getHours()).padStart(2, '0')}:00`;
// Kartın satırı ve bildirimler için: şu an yağıyor mu (ne zaman diner), değilse önümüzdeki 12 saatte ne zaman başlar.
// { now: true, kind, until: '18:00' | null } ya da { now: false, kind, at: '16:00', t, p, mins, tomorrow } ya da null.
function rainNote(weather, now = new Date()) {
  const wet = weather?.wet;
  if (!Array.isArray(wet)) return null;
  const set = new Map(wet.map((w) => [w.t, w]));
  const cur = hourKey(now);
  const hhmm = (t) => t.slice(11, 16);
  const step = (i) => hourKey(new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + i));
  const nowKind = set.get(cur)?.kind || (weather.code != null && wetKind(weather.code));
  if (nowKind) {
    for (let i = 1; i <= 12; i++) if (!set.has(step(i))) return { now: true, kind: nowKind, until: hhmm(step(i)) };
    return { now: true, kind: nowKind, until: null };
  }
  for (let i = 1; i <= 12; i++) {
    const w = set.get(step(i));
    if (!w) continue;
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + i);
    return { now: false, kind: w.kind, at: hhmm(w.t), t: w.t, p: w.p, mins: Math.round((at - now) / 60000), tomorrow: dayKey(at) !== dayKey(now) };
  }
  return null;
}
// Bildirimler: günün ilk bakışında (06–21) bugün yağış varsa bir kez; yağış 1 saat içinde başlayacaksa o yağış için bir kez.
// [{ key, title, body }] döner, anahtarlar data.notified'a yazılır; dünkü anahtarlar silinir.
function dueRain(data, weather, now = new Date()) {
  data.notified = data.notified || {};
  const today = dayKey(now);
  for (const k of Object.keys(data.notified)) if (k.startsWith('rain:') && !k.includes(today)) delete data.notified[k];
  const note = rainNote(weather, now);
  if (!note) return [];
  const word = note.kind === 'kar' ? 'Kar' : 'Yağmur';
  const out = [];
  const dayMark = `rain:day:${today}`;
  const h = now.getHours();
  if (!data.notified[dayMark] && h >= 6 && h < 21 && (note.now || !note.tomorrow)) {
    data.notified[dayMark] = true;
    if (!note.now) data.notified[`rain:soon:${note.t}:${today}`] = true;
    const tip = note.kind === 'kar' ? 'Sıkı giyin.' : 'Şemsiyeni almayı unutma.';
    out.push({ title: `Bugün ${word.toLocaleLowerCase('tr')} var`, body: note.now
      ? `Şu an yağıyor${note.until ? `, ${note.until} gibi dinmesi bekleniyor` : ''}. ${tip}`
      : `${word} ${note.at} civarı bekleniyor${note.p != null ? ` (%${note.p})` : ''}. ${tip}` });
  } else if (!note.now && note.mins <= 60) {
    const mark = `rain:soon:${note.t}:${today}`;
    if (!data.notified[mark]) {
      data.notified[mark] = true;
      out.push({ title: `${word} yaklaşıyor`, body: `${note.at} civarı başlıyor${note.p != null ? ` (%${note.p})` : ''}. Dışarı çıkacaksan şemsiye al.` });
    }
  }
  return out;
}

// ── Klasör bulucu ("ders notlarım klasörünü aç") ──
// Türkçe harfler sadeleşir, büyük/küçük ve noktalama yok sayılır; "DersNotları" gibi bitişik adlar ayrılır.
const FOLD_MAP = { ı: 'i', İ: 'i', I: 'i', ş: 's', Ş: 's', ğ: 'g', Ğ: 'g', ü: 'u', Ü: 'u', ö: 'o', Ö: 'o', ç: 'c', Ç: 'c' };
function foldText(s) {
  return String(s || '')
    .replace(/([a-zçğıöşü0-9])([A-ZÇĞİÖŞÜ])/g, '$1 $2')
    .replace(/[ıİIşŞğĞüÜöÖçÇ]/g, (c) => FOLD_MAP[c])
    .toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2').trim();
}

// Komutun kalıp sözcükleri: "… klasörünü aç", "… göster", "şu … dosyasını açar mısın".
const FINDER_STOP = new Set([
  'klasor', 'klasoru', 'klasorunu', 'klasorum', 'klasorumu', 'klasore', 'klasorde', 'dosya', 'dosyasi', 'dosyasini',
  'dosyami', 'dosyayi', 'dosyalar', 'dosyalari', 'dosyalarini', 'file',
  'dizin', 'dizini', 'dizinini', 'ac', 'acar', 'acarmisin', 'acsana', 'acin', 'misin', 'goster', 'gosterir', 'git', 'bul',
  'lutfen', 'su', 'bu', 'bir', 'benim', 'bana', 'icin', 've', 'open', 'folder', 'the', 'my',
  // "pdf'ini", "slayt'ı" gibi kesme işaretinden sonra kalan ekler
  'i', 'u', 'yi', 'yu', 'ni', 'nu', 'ini', 'unu', 'sini',
]);

// Listeye giren dosya türleri: belge, slayt, tablo, resim, video, ses, arşiv. Kod, yazı tipi, .txt, program
// (.exe/.lnk) girmez; yoksa "vize" yazınca istenen PDF yerine binlerce rastgele dosya çıkar.
const FILE_KINDS = {
  pdf: ['pdf'], word: ['doc', 'docx', 'odt', 'rtf'], slide: ['ppt', 'pptx', 'odp', 'key'], sheet: ['xls', 'xlsx', 'csv', 'ods'],
  image: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'bmp', 'tif', 'tiff'], video: ['mp4', 'mov', 'mkv', 'avi', 'webm', 'wmv'],
  audio: ['mp3', 'wav', 'm4a', 'flac', 'ogg', 'aac'], archive: ['zip', 'rar', '7z'], book: ['epub'],
  // Uygulama ve oyun kısayolları (Başlat menüsü, masaüstü): Steam/Epic oyunları .url, diğerleri .lnk.
  app: ['lnk', 'url', 'appref-ms'],
};
const EXT_KIND = new Map(Object.entries(FILE_KINDS).flatMap(([k, exts]) => exts.map((x) => [x, k])));
const fileKind = (name) => EXT_KIND.get(String(name || '').split('.').pop().toLowerCase()) || null;

// Tür sözcükleri: "vize pdf", "diferansiyel slaytı" → o türdeki dosyalar öne gelir. Adda da geçebilir
// ("Tatil Fotoğrafları" klasörü), o yüzden atılmaz: adda tutmazsa o türdeki dosya için tutmuş sayılır.
const TYPE_WORDS = new Map(Object.entries({
  pdf: 'pdf pdfi pdfini pdfyi',
  word: 'word wordu wordunu docx',
  slide: 'slayt slayti slaytini slaytlar slaytlari slaytlarini slayd slaydi slaydini sunum sunumu sunumunu powerpoint ppt pptx',
  sheet: 'excel exceli excelini xlsx tablo tabloyu tablosu tablosunu',
  image: 'resim resmi resmini resimler resimleri foto fotoyu fotograf fotografi fotografini fotograflar fotograflari gorsel gorseli',
  video: 'video videoyu videosu videosunu videolar videolari',
  audio: 'sarki sarkiyi sarkisi muzik mp3',
  archive: 'zip zipi rar arsiv arsivi',
  app: 'uygulama uygulamasi uygulamasini uygulamayi oyun oyunu oyununu oyunlar program programi programini app',
}).flatMap(([k, words]) => words.split(' ').map((w) => [w, k])));

// Yazılmakta olan son sözcük bir kalıp ya da tür sözcüğünün başıysa ("ders notlarım kla…", "vize sla…") o da
// sayılmaz: yazarken liste bir an "bulunamadı"ya düşmesin. Sonda boşluk varsa sözcük bitmiştir, kalır.
function finderTerms(text) {
  const words = foldText(text).split(' ').filter((w) => w && !FINDER_STOP.has(w));
  const last = words[words.length - 1];
  const typing = !/\s$/.test(String(text || ''));
  const half = (list) => list.some((s) => s.length > last.length && s.startsWith(last));
  if (typing && words.length > 1 && (half([...FINDER_STOP]) || (!TYPE_WORDS.has(last) && half([...TYPE_WORDS.keys()])))) words.pop();
  return words;
}

// Cümle klasör mü dosya mı istiyor: "klasör"/"dizin" → 'folder', "dosya" → 'file', yalnız tür sözcüğü
// ("pdf", "fotoğrafları") → 'kind': dosyalar geri itilmez ama klasör de itilmez ("Tatil Fotoğrafları" klasörü olabilir).
function finderWant(text) {
  const words = foldText(text).split(' ');
  if (words.some((w) => /^(klasor|dizin|folder)/.test(w))) return 'folder';
  if (words.some((w) => /^(dosya|file)/.test(w))) return 'file';
  if (words.some((w) => TYPE_WORDS.has(w))) return 'kind';
  return null;
}

function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      low = Math.min(low, cur[j]);
    }
    if (low > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

// Sorgu sözcüğü ile ad sözcüğü ne kadar tutuyor (0–1). Türkçe ekler ("notlarım", "notlarımı") ve yarım yazım
// ("not") ön ek olarak, küçük yazım hataları düzeltme uzaklığıyla tutar.
function termMatch(q, t) {
  if (q === t) return 1;
  if (q.length >= 2 && t.startsWith(q)) return 0.85;
  if (t.length >= 3 && q.startsWith(t)) return 0.8;
  let cp = 0;
  while (cp < q.length && cp < t.length && q[cp] === t[cp]) cp++;
  if (cp >= 4 && cp >= 0.7 * Math.min(q.length, t.length)) return 0.65;
  if (q.length >= 4 && t.includes(q)) return 0.55;
  if (q.length >= 3 && editDistance(q, t, 1) <= 1) return q.length >= 4 ? 0.6 : 0.5;
  if (q.length >= 7 && editDistance(q, t, 2) <= 2) return 0.45;
  return 0;
}

// Adın sözcükleri bir kez çıkarılır, girdinin üstünde saklanır (liste 10 dakikada bir baştan kurulur):
// her tuşta binlerce adı yeniden sadeleştirmeye gerek yok. Dosyada uzantı ada sayılmaz.
function finderTokens(e) {
  if (!e.tok) {
    // Tanınan türlerde uzantı ada sayılmaz ("vize.pdf" → vize; tür sözcüğü ayrıca tutar); diğerlerinde ("package.json",
    // "notlar.md") uzantı da adın parçasıdır.
    const base = e.file && fileKind(e.name) ? String(e.name).replace(/\.[^.]+$/, '') : e.name;
    e.tok = foldText(base).split(' ').filter(Boolean);
    if (e.alias) e.tok.push(...foldText(e.alias).split(' '));
    e.ptok = foldText(e.parent).split(' ').filter(Boolean);
  }
  return e;
}

// entries: [{ path, name, parent, depth, alias?, file?, kind? }]; used: { [path]: { n, at, q } } (q: son açılıştaki sorgu).
// Her sorgu sözcüğü adda (yoksa yarım puanla üst klasörün adında) tutmalı. Fazla sözcük, derinlik eksi;
// tam ad eşleşmesi ve sık/son açılan artı; aynı cümleyle daha önce açılan klasör/dosya en öne. Boş sorgu: en çok açılanlar.
// Klasör ve dosya bir arada: cümlede "klasör" geçerse ya da hiçbir ipucu yoksa klasörler, "dosya"/"pdf"/"slayt"
// geçerse dosyalar önde. Tür sözcüğü adda tutmayan klasör de aşağı iner ("vize pdf" → Vize klasörü değil vize.pdf).
function rankFolders(entries, text, used = {}, now = Date.now(), limit = 7) {
  const terms = finderTerms(text);
  const asked = terms.join(' ');
  const want = finderWant(text);
  // "vize dosyası" ile açılan pdf, "vize klasörü" yazınca klasörün önüne geçmesin: açık istek aynı cümle puanını keser.
  const sameAsk = (e) => asked && !(want === 'folder' && e.file) && !(want === 'file' && !e.file);
  // Adla birlikte başka sözcük de varsa tür sözcüğü şart değil; tek başına "pdf" ise o türdeki dosyalar listelenir.
  const typeOptional = terms.some((q) => !TYPE_WORDS.has(q));
  const bonus = (e) => {
    const u = used[e.path];
    if (!u) return 0;
    return Math.min(18, 6 * Math.log2(1 + (u.n || 0))) + (now - (u.at || 0) < 7 * 24 * HOUR ? 4 : 0) + (sameAsk(e) && u.q === asked ? 40 : 0);
  };
  if (!terms.length) {
    return entries.filter((e) => used[e.path]).map((e) => ({ e, s: bonus(e) })).sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.e);
  }
  const joined = terms.join('');
  const out = [];
  for (const e of entries) {
    const { tok: tokens, ptok: ptokens } = finderTokens(e);
    if (!tokens.length) continue; // ".jpg", yalnız Arapça harfli ad: adla bulunamaz
    let sum = 0, exact = 0, counted = 0, skipped = 0, byKind = 0;
    const hit = new Set();
    let ok = true;
    for (const q of terms) {
      let best = 0, at = -1;
      tokens.forEach((t, i) => { const m = termMatch(q, t); if (m > best) { best = m; at = i; } });
      const type = TYPE_WORDS.get(q);
      if (best < 1 && type && e.file && e.kind === type) { best = 1; at = -1; byKind++; }
      if (!best) best = Math.max(0, ...ptokens.map((t) => termMatch(q, t))) * 0.5;
      if (!best && type && typeOptional) { skipped++; continue; }
      if (!best) { ok = false; break; }
      if (at >= 0) hit.add(at);
      if (best === 1) exact++;
      sum += best;
      counted++;
    }
    if (!ok || !counted) continue;
    // Yalnız türüyle tutan dosya (tek başına "pdf"): binlerce resim arasından rastgele gelmesin, daha önce açtıkların.
    if (byKind === counted && !used[e.path]) continue;
    let s = (sum / counted) * 100;
    if (exact === counted && hit.size === tokens.length) s += 25;
    else if (tokens.join('') === joined) s += 20;
    if (!byKind && !skipped) s += 3; // her sözcük adda tuttu: aynı puandaki türle tutan dosyanın önünde
    s -= 40 * skipped;
    s -= 6 * Math.max(0, tokens.length - (e.alias ? foldText(e.alias).split(' ').length : 0) - hit.size);
    s -= 1.5 * (e.depth || 0);
    // Uygulama/oyun kısayolu ipucusuz aramada öne geçer ("valorant" yazınca oyun açılsın).
    if (e.file) s -= want === 'folder' ? 35 : want ? 0 : e.kind === 'app' ? -8 : 10;
    else if (want === 'file') s -= 35;
    s += bonus(e);
    out.push({ e, s });
  }
  return out.sort((a, b) => b.s - a.s || a.e.name.length - b.e.name.length).slice(0, limit).map((x) => x.e);
}

// Geniş liste (3.66, main/finder.js): bütün kullanıcı klasörü ve diğer diskler, her dosya türü. Burada bulanık eşleşme
// yok: adın sadeleşmiş hâli (foldText) her sözcüğü içermeli; tür sözcüğü ("pdf") başka sözcük varken şart değil,
// yalnızsa dosyanın türü tutmalı. 2: her sözcük bir sözcüğün başında, 1: yalnız içinde geçiyor, 0: tutmuyor.
function wideHit(fold, kind, terms) {
  const named = terms.filter((q) => !TYPE_WORDS.has(q));
  const need = named.length ? named : terms;
  if (!need.length) return 0;
  let level = 2;
  const padded = ` ${fold}`;
  for (const q of need) {
    if (padded.includes(` ${q}`)) continue;
    if (fold.includes(q) && q.length >= 3) { level = 1; continue; }
    if (TYPE_WORDS.get(q) === kind) continue;
    return 0;
  }
  return level;
}

// Açılan klasörü say ve hangi cümleyle açıldığını hatırla; en eski kayıtlar 300'ü geçince düşer.
function useFolder(data, p, now = Date.now(), query = '') {
  data.finder ||= { used: {} };
  const u = data.finder.used;
  const q = finderTerms(query).join(' ');
  u[p] = { n: (u[p]?.n || 0) + 1, at: now, ...(q ? { q } : u[p]?.q ? { q: u[p].q } : {}) };
  const keys = Object.keys(u);
  if (keys.length > 300) keys.sort((a, b) => u[a].at - u[b].at).slice(0, keys.length - 300).forEach((k) => delete u[k]);
}

// ── Günün şiiri ──
// Gün anahtarından sabit bir sıra numarası: aynı gün hep aynı şiir, ertesi gün başka. offset: "başka bir şiir" tıklaması.
function poemIndex(day, n, offset = 0) {
  if (!n) return -1;
  let h = 2166136261;
  for (const ch of String(day)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (((h >>> 0) + offset * 7919) % n + n) % n;
}

// ── Günün şarkısı (kartpostal için) ──
// data.songDay = { day, secs: { anahtar: saniye }, names: { anahtar: "Şarkı – Sanatçı" } }; gün değişince sıfırlanır.
function addSongTime(data, media, secs, now = new Date()) {
  if (!media?.title || !(secs > 0)) return;
  const day = dayKey(now);
  if (data.songDay?.day !== day) data.songDay = { day, secs: {}, names: {} };
  const key = `${media.title}|${media.artist || ''}`.slice(0, 300);
  const sd = data.songDay;
  sd.secs[key] = (sd.secs[key] || 0) + secs;
  sd.names[key] = media.artist ? `${media.title} – ${media.artist}` : media.title;
  const log = ((data.songLog ||= {})[day] ||= {});
  log[key] = (log[key] || 0) + secs;
  if (Object.keys(log).length > 300) data.songLog[day] = topOf(log, 200);
  const keys = Object.keys(sd.secs);
  if (keys.length > 200) keys.sort((a, b) => sd.secs[a] - sd.secs[b]).slice(0, keys.length - 200).forEach((k) => { delete sd.secs[k]; delete sd.names[k]; });
}

function topSong(data, now = new Date()) {
  const sd = data.songDay;
  if (!sd || sd.day !== dayKey(now)) return null;
  const best = Object.entries(sd.secs).sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= 60 ? { name: sd.names[best[0]], secs: best[1] } : null;
}

// ── Masa özeti: hafta, ay ya da yıl ──
// Ekran süresi (usage), odak (focusLog) ve şarkı geçmişinden (songLog) çıkarılır; ayar ekranında kart olarak çizilir.
const RECAP_PERIODS = { week: 'Bu hafta', lastweek: 'Geçen hafta', month: 'Bu ay', lastmonth: 'Geçen ay', year: 'Bu yıl' };
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const WEEKDAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const dayFromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
function recapRange(period, now = new Date()) {
  if (!(period in RECAP_PERIODS)) period = 'week';
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  let from, to;
  if (period === 'week' || period === 'lastweek') {
    from = new Date(day);
    from.setDate(from.getDate() - ((from.getDay() + 6) % 7) - (period === 'lastweek' ? 7 : 0));
    to = period === 'week' ? day : new Date(from.getFullYear(), from.getMonth(), from.getDate() + 6, 12);
  } else if (period === 'month') {
    from = new Date(day.getFullYear(), day.getMonth(), 1, 12);
    to = day;
  } else if (period === 'lastmonth') {
    from = new Date(day.getFullYear(), day.getMonth() - 1, 1, 12);
    to = new Date(day.getFullYear(), day.getMonth(), 0, 12);
  } else {
    from = new Date(day.getFullYear(), 0, 1, 12);
    to = day;
  }
  const days = [];
  for (const d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) days.push(dayKey(d));
  let label;
  if (period === 'year') label = String(from.getFullYear());
  else if (period === 'month' || period === 'lastmonth') label = `${MONTHS[from.getMonth()]} ${from.getFullYear()}`;
  else {
    const end = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 6, 12);
    label = from.getMonth() === end.getMonth()
      ? `${from.getDate()}–${end.getDate()} ${MONTHS[end.getMonth()]}`
      : `${from.getDate()} ${MONTHS[from.getMonth()]} – ${end.getDate()} ${MONTHS[end.getMonth()]}`;
  }
  const key = period === 'year' ? label : period.endsWith('month') ? dayKey(from).slice(0, 7) : isoWeek(from);
  return { period, from: dayKey(from), to: dayKey(to), days, label, key };
}

function songParts(key) {
  const i = key.lastIndexOf('|');
  return i < 0 ? { title: key, artist: '' } : { title: key.slice(0, i), artist: key.slice(i + 1) };
}

// Kartın başlığı: dönemin en belirgin özelliği.
function recapPersona(r) {
  const perDay = (x) => x / Math.max(1, r.activeDays);
  const top = r.apps[0];
  if (r.focus.mins && perDay(r.focus.mins) >= 50) return ['Odak ustası', `Günde ortalama ${Math.round(perDay(r.focus.mins))} dakika odak`];
  if (r.music.secs && r.music.secs >= r.screen * 0.4) return ['Müzik kurdu', 'Ekran başındayken çoğu zaman müzik çaldı'];
  if (r.focus.streak >= 5) return ['İstikrar abidesi', `${r.focus.streak} gün üst üste odak turu`];
  if (top && top.secs >= r.screen * 0.45) return [`${top.name} tutkunu`, `Ekran süresinin yüzde ${Math.round((top.secs / r.screen) * 100)}'i tek uygulamada`];
  if (r.appCount >= 25) return ['Gezgin', `${r.appCount} farklı uygulama açıldı`];
  if (perDay(r.screen) < 2 * 3600) return ['Ekrandan uzak', 'Günde iki saatten az ekran başında'];
  return ['Masa başında', `${r.activeDays} gün Masa açıktı`];
}

function recap(data, period = 'week', now = new Date()) {
  const range = recapRange(period, now);
  const apps = {}, songs = {}, artists = {};
  let screen = 0, activeDays = 0, best = null, focusCount = 0, focusMins = 0, focusDays = 0, streak = 0, run = 0, musicSecs = 0;
  const weekday = Array(7).fill(0);
  for (const day of range.days) {
    const u = data.usage?.[day] || {};
    const secs = Object.values(u).reduce((a, b) => a + b, 0);
    if (secs > 0) activeDays++;
    screen += secs;
    weekday[dayFromKey(day).getDay()] += secs;
    if (secs > 0 && (!best || secs > best.secs)) best = { day, secs };
    for (const [name, s] of Object.entries(u)) apps[name] = (apps[name] || 0) + s;
    const f = data.focusLog?.[day];
    if (f?.count) { focusCount += f.count; focusMins += f.mins; focusDays++; run++; streak = Math.max(streak, run); } else run = 0;
    for (const [key, s] of Object.entries(data.songLog?.[day] || {})) {
      musicSecs += s;
      songs[key] = (songs[key] || 0) + s;
      const { artist } = songParts(key);
      if (artist) artists[artist] = (artists[artist] || 0) + s;
    }
  }
  const ranked = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);
  const busiest = weekday.some(Boolean) ? weekday.indexOf(Math.max(...weekday)) : -1;
  const bestDay = best && dayFromKey(best.day);
  const out = {
    period: range.period, title: RECAP_PERIODS[range.period], label: range.label, key: range.key, from: range.from, to: range.to,
    dayCount: range.days.length, activeDays, screen,
    best: best ? { day: best.day, secs: best.secs, label: `${bestDay.getDate()} ${MONTHS[bestDay.getMonth()]} ${WEEKDAYS[bestDay.getDay()]}` } : null,
    busiest: busiest >= 0 && activeDays >= 7 ? WEEKDAYS[busiest] : '',
    apps: ranked(apps, 5).map(([name, secs]) => ({ name, secs })), appCount: Object.keys(apps).length,
    focus: { count: focusCount, mins: focusMins, days: focusDays, streak },
    music: {
      secs: musicSecs, songCount: Object.values(songs).filter((s) => s >= 60).length,
      songs: ranked(songs, 5).filter(([, s]) => s >= 60).map(([key, secs]) => ({ ...songParts(key), secs })),
      artists: ranked(artists, 3).filter(([, s]) => s >= 60).map(([name, secs]) => ({ name, secs })),
    },
  };
  out.empty = !screen && !focusCount && !musicSecs;
  [out.persona, out.line] = out.empty ? ['Henüz veri yok', 'Masa açık kaldıkça burası dolar'] : recapPersona(out);
  return out;
}

// Geçen hafta / geçen ay bittiyse bir kez bildirilir: yeni haftada ya da ayın ilk haftasında Masa ilk açıldığında.
function recapDue(data, now = new Date()) {
  if (data.settings?.recaps === false || now.getHours() < 9) return [];
  const out = [];
  for (const [period, inTime] of [['lastweek', true], ['lastmonth', now.getDate() <= 7]]) {
    if (!inTime) continue;
    const r = recapRange(period, now);
    const mark = `recap:${r.key}`;
    if (data.notified?.[mark]) continue;
    (data.notified ||= {})[mark] = true;
    if (r.days.some((d) => Object.keys(data.usage?.[d] || {}).length)) out.push({ period, label: r.label });
  }
  return out;
}

// ── Gün sonu kartpostalı ──
const POSTCARD_AT = 21.5; // 21:30
function postcardDue(data, now = new Date()) {
  if (data.settings?.postcards === false) return false;
  const h = now.getHours() + now.getMinutes() / 60;
  return h >= POSTCARD_AT && data.postcard?.last !== dayKey(now);
}

// ISO hafta: "2026-H46". Pazartesi başlar; haftalık kolaj pazar günü o haftanın kartlarıyla yapılır.
function isoWeek(now = new Date()) {
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const dow = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dow);
  const y0 = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return `${d.getUTCFullYear()}-H${pad(Math.ceil(((d - y0) / 86400000 + 1) / 7))}`;
}

// Haftanın (pazartesi → verilen gün) gün anahtarları.
function weekDays(now = new Date()) {
  const dow = now.getDay() || 7;
  return Array.from({ length: dow }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (dow - 1) + i);
    return dayKey(d);
  });
}

// ── Yaşayan oda: bugünün özel durumları ──
// Sınav haftası (kitap yığını), doğum günü (pasta), bayram (fener) ya da milli bayram (bayrak).
const BIRTHDAY = /do[gğ]um\s*g[uü]n|ya[sş]\s*g[uü]n|birthday|\bdg\b/i;
function roomEvents(state = {}) {
  const acad = state.academic || {};
  const exam = (acad.current || []).some((e) => ['midterm', 'final', 'makeup', 'single'].includes(e.kind));
  const birthday = (state.dates || []).some((d) => d.left === 0 && BIRTHDAY.test(d.title || ''));
  const h = String(acad.holiday?.name || acad.holiday || '');
  const feast = /ramazan|kurban/i.test(h);
  const national = !feast && /cumhuriyet|zafer|egemenlik|gençlik|genclik|19 may/i.test(h);
  return { exam, birthday, feast, national };
}

// ── Süsler: pixel sahnelerin ve odanın üst kenarında özel gün süsü (ui/decor.js çizer) ──
// Ramazan ayı (oruçların ilk ve son günü, Diyanet takvimi; bayram TR_HOLIDAYS'te). Yıl yıl uzatılmalı.
const RAMADAN = [['2027-02-08', '2027-03-08'], ['2028-01-28', '2028-02-25'], ['2029-01-16', '2029-02-13']];
const DECOR_NAMES = { dogum: 'Doğum günü', bayram: 'Bayram', milli: 'Milli bayram', ramazan: 'Ramazan', kandil: 'Kandil', yilbasi: 'Yılbaşı', sevgili: 'Sevgililer Günü' };
// Öncelik: doğum günü > bayram > milli bayram > Ramazan > kandil günü > yılbaşı (20 Aralık – 2 Ocak) > 14 Şubat.
function decorOf(state = {}, now = new Date()) {
  if (state.settings?.decor === false) return null;
  const ev = roomEvents(state);
  if (ev.birthday) return 'dogum';
  if (ev.feast) return 'bayram';
  if (ev.national) return 'milli';
  const key = dayKey(now);
  if (RAMADAN.some(([a, b]) => key >= a && key <= b)) return 'ramazan';
  if (Dini.day(key).events.some((e) => e.kind === 'kandil')) return 'kandil';
  const m = now.getMonth(), d = now.getDate();
  if ((m === 11 && d >= 20) || (m === 0 && d <= 2)) return 'yilbasi';
  if (m === 1 && d === 14) return 'sevgili';
  return null;
}

// ── Kilit ekranı: müzik yokken günün tek cümlesi ──
const DAY_PART = [[5, 'sabahı'], [11, 'öğlesi'], [15, 'ikindisi'], [18, 'akşamı'], [22, 'gecesi']];
const SKY_LINE = {
  clear: ['gök açık', 'gökyüzü bulutsuz'], part: ['bulutlar ağır ağır geçiyor', 'güneş bulutlarla saklambaç oynuyor'],
  cloud: ['gök kapalı', 'bulutlar alçakta'], fog: ['şehir sisin içinde', 'sis her şeyi yumuşatmış'],
  rain: ['yağmur camlara vuruyor', 'sokaklar yağmurla ıslak'], snow: ['kar sessizce yağıyor', 'her yer bembeyaz'],
  storm: ['dışarıda fırtına var', 'rüzgâr camları sınıyor'],
};
const NIGHT_LINE = { clear: ['yıldızlar görünüyor', 'gece berrak'] };
function weatherKind(code) {
  if (code == null) return null;
  if (code === 0) return 'clear';
  if (code <= 2) return 'part';
  if (code === 3) return 'cloud';
  if (code <= 48) return 'fog';
  if (code <= 67 || (code >= 80 && code <= 82)) return 'rain';
  if (code <= 77 || (code >= 85 && code <= 86)) return 'snow';
  return 'storm';
}
function quietLine(now = new Date(), weather = null) {
  const h = now.getHours();
  const part = h < 5 ? 'gecesi' : [...DAY_PART].reverse().find(([from]) => h >= from)[1];
  const day = now.toLocaleDateString('tr-TR', { weekday: 'long' });
  const head = `${day[0].toLocaleUpperCase('tr')}${day.slice(1)} ${part}`;
  const kind = weatherKind(weather?.code);
  if (!kind) return `${head}.`;
  const night = h >= 20 || h < 6;
  const pool = (night && NIGHT_LINE[kind]) || SKY_LINE[kind];
  const sky = pool[now.getDate() % pool.length];
  return `${head}, ${weather.temp}°, ${sky}.`;
}

// Anthropic kullanım yanıtı (/api/oauth/usage) → durum çubuğu betiğinin yazdığı biçim:
// { limits: { five_hour: { used_percentage, resets_at (sn) }, seven_day: {…} }, at (sn) }. Pencere yoksa null.
function parseClaudeUsage(j, at = Math.floor(Date.now() / 1000)) {
  const win = (w) => {
    const pct = Number(w?.utilization);
    const reset = Date.parse(w?.resets_at);
    return Number.isFinite(pct) && Number.isFinite(reset) ? { used_percentage: pct, resets_at: Math.floor(reset / 1000) } : null;
  };
  const limits = {};
  for (const k of ['five_hour', 'seven_day']) { const w = win(j?.[k]); if (w) limits[k] = w; }
  return Object.keys(limits).length ? { limits, at } : null;
}

// Claude limiti alınamadıysa sebebi: kısa metin (kartta) + ne yapılacağı (ayarlarda). code ya da HTTP status gelir.
// retryMs: sunucu "şu kadar bekle" dediyse (Retry-After saniye ya da tarih).
const CLAUDE_PROBLEMS = {
  nocreds: ['Claude Code girişi yok', 'Bu bilgisayarda Claude Code\'a giriş yapılmamış. Terminalde claude yazıp hesabınla giriş yap; limit kendiliğinden gelir.'],
  credsread: ['Claude Code oturumu okunamadı', 'Claude Code\'un oturum dosyası okunamadı. Claude Code\'u bir kez açıp kapat; düzelmezse /login ile yeniden giriş yap.'],
  apikey: ['Abonelik girişi yok', 'Claude Code API anahtarıyla kullanılıyor. 5 saatlik ve haftalık limit yalnız Pro/Max aboneliğiyle giriş yapınca vardır (/login).'],
  expired: ['Claude Code açılınca güncellenir', 'Hesabında sorun yok. Claude Code\'un oturum anahtarı birkaç saatte bir yenilenir ve bunu yalnız Claude Code açıkken kendisi yapar; bir süredir kullanılmadığı için anahtar eskidi. Claude Code\'u açınca Masa bunu fark edip hemen yeniden sorar, o zamana kadar son ölçüm görünür.'],
  auth: ['Oturum geçersiz', 'Claude Code oturumu geçersiz (401). Claude Code\'da /login ile yeniden giriş yap.'],
  scope: ['İzin yok', 'Bu oturumun limit okuma izni yok (403). Claude Code\'u güncelleyip /login ile yeniden giriş yap.'],
  busy: ['Çok sık soruldu', 'Anthropic kısa süreliğine sorguyu durdurdu (429). Masa bekleyip kendisi yeniden dener.'],
  server: ['Anthropic yanıt vermiyor', 'Anthropic tarafında geçici bir sorun var. Masa birkaç dakika sonra kendisi yeniden dener.'],
  offline: ['Anthropic\'e ulaşılamıyor', 'Birkaç denemedir Anthropic\'e ulaşılamadı. İnternet bağlantını, VPN ya da güvenlik duvarını kontrol et; Masa kendisi yeniden denemeye devam eder.'],
  timeout: ['Yanıt gecikti', 'Anthropic 15 saniyede yanıt vermedi. Bağlantı yavaş olabilir; Masa yeniden dener.'],
  format: ['Yanıt anlaşılamadı', 'Limit yanıtı beklenen biçimde değil; Claude tarafı değişmiş olabilir. Masa\'yı güncelle.'],
  http: ['Limit alınamadı', 'Beklenmeyen bir hata oldu. Ayarlar → Genel → Günlük dosyasını hata bildirimine ekle.'],
};
// Kullanıcının bir şey yapması gerekmeyen durumlar: kartta uyarı rengi olmadan, bilgi olarak.
const CLAUDE_SOFT = new Set(['expired']);
function claudeProblem({ code, status, retryAfter, detail } = {}, now = Date.now()) {
  if (!code) {
    code = status === 401 ? 'auth' : status === 403 ? 'scope' : status === 429 ? 'busy' : status >= 500 ? 'server' : 'http';
  }
  const [text, fix] = CLAUDE_PROBLEMS[code] || CLAUDE_PROBLEMS.http;
  let retryMs = 0;
  if (retryAfter != null && retryAfter !== '') {
    const n = Number(retryAfter);
    retryMs = Number.isFinite(n) ? n * 1000 : Math.max(0, Date.parse(retryAfter) - now) || 0;
    retryMs = Math.min(retryMs, 6 * 3600000);
  }
  const out = { code, text, fix, retryMs };
  if (CLAUDE_SOFT.has(code)) out.soft = true;
  if (status) out.status = status;
  if (detail) out.detail = String(detail).slice(0, 200);
  return out;
}

// İnternetten alınamayan veri için yeniden deneme aralığı: 30 sn, 1, 2, 4, 8 dk, sonra hep 15 dk.
function retryDelay(fails) {
  const n = Math.max(1, Math.floor(fails) || 1);
  return Math.min(15 * 60000, 30000 * 2 ** Math.min(n - 1, 10));
}

// ── Claude Code canlı durumu ──
// Claude Code her oturumu ~/.claude/projects/<proje>/<oturum>.jsonl dosyasına satır satır, anında yazar: kullanıcının
// isteği (user, metin), modelin araç çağrıları (assistant, tool_use), araç sonuçları (user, tool_result) ve tur sonu
// (system, turn_duration). Bu satırlardan oturumun o anki durumu çıkarılır. Mesaj metni hiçbir yerde gösterilmez;
// kartta yalnız proje klasörünün adı ve araç özeti (Bash'te modelin yazdığı kısa açıklama, dosyada dosya adı) görünür.
const CC_ASK = new Set(['AskUserQuestion', 'ExitPlanMode']); // sürerken senden cevap bekler
const ccClip = (t, n = 38) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
const ccBase = (p) => ccClip(String(p || '').split(/[\\/]/).pop(), 28);
function ccLabel(name, input) {
  const i = input && typeof input === 'object' ? input : {};
  if (name === 'Bash' || name === 'PowerShell') return i.description ? ccClip(i.description) : 'Komut çalıştırıyor';
  if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(name)) return `${ccBase(i.file_path || i.notebook_path) || 'Dosya'} düzenleniyor`;
  if (name === 'Read') return `${ccBase(i.file_path) || 'Dosya'} okunuyor`;
  if (name === 'Grep' || name === 'Glob') return 'Kodda arıyor';
  if (name === 'WebSearch') return 'Webde arıyor';
  if (name === 'WebFetch') return 'Web sayfası okuyor';
  if (name === 'Agent' || name === 'Task') return i.description ? `Alt ajan: ${ccClip(i.description, 30)}` : 'Alt ajan çalışıyor';
  if (name === 'AskUserQuestion') return 'Sana soru soruyor';
  if (name === 'ExitPlanMode') return 'Planı onaylamanı bekliyor';
  if (/^Todo|^Task(Create|Update)/.test(name)) return 'Plan yapıyor';
  if (String(name).startsWith('mcp__')) return `${ccClip(String(name).split('__')[1], 20)} aracı`;
  return `${ccClip(name, 20)} aracı`;
}
const ccSession = (id, project) => ({ id, project, state: 'bos', pending: {}, tools: 0, turnAt: 0, lastAt: 0, doneAt: 0, took: 0, waitAt: 0 });
// Bir satırı oturuma uygular (yerinde değiştirir). now: satırda zaman yoksa.
function ccApply(s, j, now = Date.now()) {
  if (!j || typeof j !== 'object' || j.isSidechain) return s;
  const at = Date.parse(j.timestamp) || now;
  if (j.type === 'user') {
    const c = j.message?.content;
    const blocks = Array.isArray(c) ? c : [{ type: 'text', text: String(c ?? '') }];
    const results = blocks.filter((b) => b?.type === 'tool_result');
    if (results.length) {
      for (const r of results) delete s.pending[r.tool_use_id];
      s.lastAt = at;
      return s;
    }
    if (j.isMeta) return s;
    const text = blocks.filter((b) => b?.type === 'text').map((b) => b.text).join(' ').trim();
    if (!text || /^<(command-|local-command)/.test(text)) return s; // eğik çizgi komutlarının çıktısı
    if (/^\[Request interrupted/.test(text)) { Object.assign(s, { state: 'durdu', doneAt: at, lastAt: at, pending: {}, waitAt: 0 }); return s; }
    Object.assign(s, { state: 'calisiyor', turnAt: at, lastAt: at, tools: 0, pending: {}, waitAt: 0, endTurn: false });
    return s;
  }
  if (j.type === 'assistant') {
    const c = j.message?.content;
    if (s.state !== 'calisiyor') { s.state = 'calisiyor'; if (!s.turnAt || s.doneAt >= s.turnAt) s.turnAt = at; }
    s.lastAt = at;
    if (Array.isArray(c)) {
      for (const b of c) {
        if (b?.type !== 'tool_use' || !b.id) continue;
        s.pending[b.id] = { name: String(b.name || ''), label: ccLabel(b.name, b.input), at, ask: CC_ASK.has(b.name) };
        s.tools++;
      }
    }
    // Tur sonu satırını (turn_duration) yazmayan sürümler için: araçsız "end_turn" cevabı da sonu gösterir (ccView).
    s.endTurn = j.message?.stop_reason === 'end_turn' && !Object.keys(s.pending).length;
    return s;
  }
  if (j.type === 'system' && j.subtype === 'turn_duration') {
    Object.assign(s, { state: 'bitti', doneAt: at, lastAt: at, took: Number(j.durationMs) || Math.max(0, at - s.turnAt), pending: {}, waitAt: 0 });
  }
  return s;
}
// Kartın göreceği liste: sürenler ve son 15 dakikada bitenler, önce seni bekleyenler. Uzun süredir ses çıkmayan
// "çalışıyor" oturum (Claude Code kapatıldı) gösterilmez: araç sürüyorsa 90 dk, sürmüyorsa 15 dk.
const CC_SHOW_DONE_MS = 15 * 60000;
function ccView(list, now = Date.now()) {
  const out = [];
  for (const s of list) {
    const pend = Object.values(s.pending || {}).sort((a, b) => a.at - b.at);
    const last = pend[pend.length - 1];
    if (s.state === 'calisiyor' && s.endTurn && !pend.length && now - s.lastAt > 20000) {
      if (now - s.lastAt < CC_SHOW_DONE_MS) out.push({ id: s.id, project: s.project, state: 'bitti', text: 'Bitti', since: s.lastAt, took: s.lastAt - s.turnAt, tools: s.tools });
    } else if (s.state === 'calisiyor') {
      if (now - s.lastAt > (pend.length ? 90 : 15) * 60000) continue;
      const ask = pend.find((p) => p.ask);
      const waiting = !ask && last && s.waitAt && s.waitAt >= last.at;
      out.push({
        id: s.id, project: s.project, state: ask ? 'soru' : waiting ? 'onay' : 'calisiyor',
        text: ask ? ask.label : waiting ? `${last.name} için onayını bekliyor` : last ? last.label : 'Düşünüyor',
        since: s.turnAt || s.lastAt, tools: s.tools,
      });
    } else if ((s.state === 'bitti' || s.state === 'durdu') && now - s.doneAt < CC_SHOW_DONE_MS) {
      out.push({ id: s.id, project: s.project, state: s.state, text: s.state === 'bitti' ? 'Bitti' : 'Durduruldu', since: s.doneAt, took: s.took, tools: s.tools });
    }
  }
  const rank = { soru: 0, onay: 0, calisiyor: 1, bitti: 2, durdu: 3 };
  return out.sort((a, b) => rank[a.state] - rank[b.state] || b.since - a.since).slice(0, 3);
}

// ── Pencere yerleştirici (Ctrl+Alt+Y): kesirli dikdörtgenler [x, y, genişlik, yükseklik], çalışma alanına göre. ──
const T3 = 1 / 3;
const ARRANGE_ONE = [
  ['sol', 'Sol yarı', [0, 0, 0.5, 1]], ['sag', 'Sağ yarı', [0.5, 0, 0.5, 1]], ['tam', 'Tam ekran', [0, 0, 1, 1]], ['orta', 'Ortada', [0.15, 0.08, 0.7, 0.84]],
  ['sol3', 'Sol üçte bir', [0, 0, T3, 1]], ['orta3', 'Orta üçte bir', [T3, 0, T3, 1]], ['sag3', 'Sağ üçte bir', [2 * T3, 0, T3, 1]],
  ['sol23', 'Sol üçte iki', [0, 0, 2 * T3, 1]], ['sag23', 'Sağ üçte iki', [T3, 0, 2 * T3, 1]],
  ['su', 'Sol üst', [0, 0, 0.5, 0.5]], ['sau', 'Sağ üst', [0.5, 0, 0.5, 0.5]], ['sa', 'Sol alt', [0, 0.5, 0.5, 0.5]], ['saa', 'Sağ alt', [0.5, 0.5, 0.5, 0.5]],
];
const ARRANGE_MANY = [
  ['iki', 'Yan yana (2)', [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]]],
  ['ana2', 'Büyük + 2', [[0, 0, 0.6, 1], [0.6, 0, 0.4, 0.5], [0.6, 0.5, 0.4, 0.5]]],
  ['uc', 'Üç sütun (3)', [[0, 0, T3, 1], [T3, 0, T3, 1], [2 * T3, 0, T3, 1]]],
  ['dort', 'Dörtlü (4)', [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]]],
];
// Seçilen düzen için yerleştirme listesi: { h (pencere), r (kesir) }. Tek pencerede öndeki pencere; çoklu düzende
// öndeki pencereden başlayıp sıradakiler (yetmezse eldekiler kadar).
function arrangePlan(id, windows) {
  const list = Array.isArray(windows) ? windows : [];
  const one = ARRANGE_ONE.find((x) => x[0] === id);
  if (one) return list[0] ? [{ h: list[0].h, r: one[2] }] : [];
  const many = ARRANGE_MANY.find((x) => x[0] === id);
  if (!many) return [];
  return many[2].slice(0, list.length).map((r, i) => ({ h: list[i].h, r }));
}

// ── Abonelikler ──
// Her abonelik: ad, fiyat, para birimi, dönem (aylık/yıllık) ve bir ödeme günü (start). Sonraki ödeme start'tan
// dönem dönem ileri sayılır; ayın 31'i kısa ayda ayın son günü olur. Dolar/euro fiyatlar kur kartının satış
// kuruyla TL'ye çevrilir (kur yoksa toplam "yaklaşık" değil, eksik sayılır). Yenilemeden bir gün önce bildirim.
const SUB_CURS = { TRY: '₺', USD: '$', EUR: '€' };
const SUB_CYCLES = { ay: 'Aylık', yil: 'Yıllık' };
// Hazır seçimler: ad, renk (karttaki nokta), para birimi. Fiyatı kullanıcı girer (fiyatlar sık değişiyor).
const SUB_PRESETS = [
  ['Spotify', '#1db954', 'TRY'], ['YouTube Premium', '#ff3b3b', 'TRY'], ['Netflix', '#e50914', 'TRY'], ['Disney+', '#3d6bff', 'TRY'],
  ['Amazon Prime', '#00a8e1', 'TRY'], ['Exxen', '#ffcc00', 'TRY'], ['Max', '#5b7cff', 'TRY'], ['Apple Music', '#fa2d48', 'TRY'],
  ['iCloud+', '#3693f3', 'TRY'], ['Google One', '#4c8bf5', 'TRY'], ['Xbox Game Pass', '#2fb32f', 'TRY'], ['PlayStation Plus', '#2f7fe0', 'TRY'],
  ['Discord Nitro', '#7a85ff', 'USD'], ['Claude Pro', '#d97757', 'USD'], ['ChatGPT Plus', '#19b38a', 'USD'],
];
const SUB_PALETTE = ['#8fa3ff', '#ffb36b', '#9fe3a8', '#ff8fb1', '#7fe3ff', '#d0a8ff'];
const ymdOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function addMonthsClamped(y, m, d, k) {
  const t = new Date(y, m - 1 + k, 1);
  const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  return new Date(t.getFullYear(), t.getMonth(), Math.min(d, last));
}
function subClean(v) {
  const name = String(v?.name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!name) throw new Error('Aboneliğin adını yaz.');
  const price = Math.round(Number(String(v?.price ?? '').replace(',', '.')) * 100) / 100;
  if (!(price >= 0 && price <= 100000)) throw new Error('Fiyatı rakamla yaz (örn. 59,99).');
  const cur = v?.cur in SUB_CURS ? v.cur : 'TRY';
  const cycle = v?.cycle in SUB_CYCLES ? v.cycle : 'ay';
  if (!validDate(v?.start)) throw new Error('Ödeme gününü seç.');
  const preset = SUB_PRESETS.find((p) => p[0].toLowerCase() === name.toLowerCase());
  const color = /^#[0-9a-f]{6}$/i.test(v?.color || '') ? v.color : preset?.[1] || '';
  return { name, price, cur, cycle, start: v.start, color };
}
// Sonraki ödeme günü (bugün dahil).
function subNext(sub, now = new Date()) {
  const [y, m, d] = sub.start.split('-').map(Number);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const step = sub.cycle === 'yil' ? 12 : 1;
  let k = Math.max(0, Math.floor(((today.getFullYear() - y) * 12 + (today.getMonth() + 1 - m)) / step) - 1);
  let next = addMonthsClamped(y, m, d, k * step);
  for (let i = 0; i < 30 && next < today; i++) next = addMonthsClamped(y, m, d, ++k * step);
  return next;
}
function subsView(subs, rates, now = new Date()) {
  const rate = { TRY: 1, USD: rates?.usd?.v, EUR: rates?.eur?.v };
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let month = 0, missing = false;
  const list = (Array.isArray(subs) ? subs : []).map((s, i) => {
    const next = subNext(s, now);
    const days = Math.round((next - today) / 86400000);
    const r = rate[s.cur];
    const tl = Number.isFinite(r) ? Math.round(s.price * r * 100) / 100 : null;
    if (tl == null) missing = true; else month += s.cycle === 'yil' ? tl / 12 : tl;
    return { id: s.id, name: s.name, price: s.price, cur: s.cur, cycle: s.cycle, color: s.color || SUB_PALETTE[i % SUB_PALETTE.length], tl, next: ymdOf(next), days, day: Number(s.start.slice(8)) };
  }).sort((a, b) => a.days - b.days || a.name.localeCompare(b.name, 'tr'));
  return { list, month: Math.round(month), year: Math.round(month * 12), missing };
}
function addSub(data, input, id) {
  const s = subClean(input);
  data.subs = Array.isArray(data.subs) ? data.subs : [];
  if (data.subs.length >= 40) throw new Error('En fazla 40 abonelik.');
  data.subs.push({ id, ...s });
  return { id };
}
function removeSub(data, id) {
  data.subs = (Array.isArray(data.subs) ? data.subs : []).filter((s) => s.id !== id);
}
// Yarın yenilenecekler (her ödeme için bir kez bildirilir; anahtar data.notified'a yazılır).
function dueSubs(data, rates, now = new Date()) {
  data.notified = data.notified || {};
  const out = [];
  for (const v of subsView(data.subs, rates, now).list) {
    if (v.days !== 1) continue;
    const key = `abone:${v.id}:${v.next}`;
    if (data.notified[key]) continue;
    data.notified[key] = true;
    out.push(v);
  }
  return out;
}


// ── Yenilikler (3.64): güncellemeden sonra ayar penceresinde CHANGELOG.md'nin yeni sürüm(ler)i gösterilir. ──
// "1.2.3" karşılaştırması: a > b ise pozitif.
function cmpVersion(a, b) {
  const pa = String(a || '').split('.').map((n) => parseInt(n, 10) || 0), pb = String(b || '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}
// "## 3.63.0" başlıkları ve altındaki "- **Başlık:** metin" maddeleri → [{ version, items: [{ title, text }] }].
function parseChangelog(text) {
  const out = [];
  let cur = null;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const h = raw.match(/^##\s+(\d+\.\d+\.\d+)\s*$/);
    if (h) { cur = { version: h[1], items: [] }; out.push(cur); continue; }
    if (!cur) continue;
    const m = raw.match(/^-\s+(.*)$/);
    if (m) {
      const b = m[1].match(/^\*\*(.+?)\*\*\s*(.*)$/);
      cur.items.push(b ? { title: b[1].replace(/:$/, ''), text: b[2] } : { title: '', text: m[1] });
    } else if (/^\s{2,}\S/.test(raw) && cur.items.length) {
      cur.items[cur.items.length - 1].text += ` ${raw.trim()}`; // alt satıra taşan madde
    }
  }
  for (const v of out) for (const it of v.items) it.text = it.text.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').trim();
  // Başlıklı maddenin metni büyük harfle başlar (Türkçe i → İ; İngilizce notlarda i → I).
  const upper = (t) => (t[0] === 'i' && !/[çğıöşüÇĞİÖŞÜ]/.test(t) ? 'I' : t[0].toLocaleUpperCase('tr-TR')) + t.slice(1);
  for (const v of out) for (const it of v.items) if (it.title && it.text) it.text = upper(it.text);
  return out.filter((v) => v.items.length);
}
// Görülmemiş sürümler (en yeni önce, en çok 3): seen yoksa yalnız şu anki sürüm. Aynıysa ya da ilk kurulumsa boş.
function newsFor(list, seen, current) {
  if (!current || (seen && cmpVersion(current, seen) <= 0)) return [];
  const want = (v) => cmpVersion(v, current) <= 0 && (seen ? cmpVersion(v, seen) > 0 : cmpVersion(v, current) === 0);
  return (list || []).filter((v) => want(v.version)).sort((a, b) => cmpVersion(b.version, a.version)).slice(0, 3);
}

// ── Güvenli açılış (3.64): Masa açılışın hemen ardından üst üste iki kez kapanırsa görünüm ve kart yerleşimi
// varsayılana döner (kişisel veriler: tarihler, işler, notlar, ekran süresi kalır). Dönüş: değişen ayar adları.
const SAFE_KEYS = ['layout', 'pixelWidth', 'pixelH', 'pixelFrame', 'pixelWalker', 'pixelMotion', 'cardAlpha', 'mascot', 'mascotPos', 'screen2', ...Object.keys(LOOKS)];
function safeReset(data) {
  const base = DEFAULTS().settings;
  const s = data.settings || (data.settings = {});
  const changed = [];
  for (const k of SAFE_KEYS) {
    if (JSON.stringify(s[k]) === JSON.stringify(base[k])) continue;
    changed.push(k);
    if (base[k] === undefined) delete s[k]; else s[k] = JSON.parse(JSON.stringify(base[k]));
  }
  return changed;
}

// ── Görünüm paylaşma bağlantısı (3.64): "masa://gorunum/MASA-…" ya da tanıtım sitesindeki "…#g=MASA-…".
const LOOK_SITE = 'https://omertugrulbayram.github.io/masa/';
const lookLink = (code) => `${LOOK_SITE}#g=${code}`;
// Bir komut satırı argümanından ya da bağlantıdan görünüm kodu; yoksa null (kodun geçerliliğine decodeLook bakar).
function lookFromArg(arg) {
  const m = String(arg || '').match(/^(?:masa:\/\/gorunum\/|https:\/\/omertugrulbayram\.github\.io\/masa\/?#g=)(MASA[-0-9A-Za-z]{4,40})\/?$/i);
  return m ? m[1].toUpperCase() : null;
}

// .ico yazar: [{ size, png: Buffer } | { size, bgra: Buffer }] → Buffer. Kısayol simgesi için (main/logoicon.js).
// 256 px PNG gömülü kalabilir; küçük boylar klasik 32 bit DIB olmalı (Gezgin/görev çubuğu küçük PNG'yi her yerde okumuyor).
// bgra: üstten alta satırlar, önceden çarpılmamış alfa.
function icoDib(size, bgra) {
  const head = Buffer.alloc(40);
  head.writeUInt32LE(40, 0); head.writeInt32LE(size, 4); head.writeInt32LE(size * 2, 8);
  head.writeUInt16LE(1, 12); head.writeUInt16LE(32, 14);
  const row = size * 4, px = Buffer.alloc(row * size);
  for (let y = 0; y < size; y++) bgra.copy(px, (size - 1 - y) * row, y * row, (y + 1) * row); // DIB alttan üste
  const mask = Buffer.alloc(Math.ceil(size / 32) * 4 * size); // AND maskesi boş: saydamlık alfadan
  head.writeUInt32LE(px.length + mask.length, 20);
  return Buffer.concat([head, px, mask]);
}
function icoFromPngs(images) {
  const data = images.map((x) => (x.bgra ? icoDib(x.size, x.bgra) : x.png));
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size }, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(size >= 256 ? 0 : size, e); head.writeUInt8(size >= 256 ? 0 : size, e + 1);
    head.writeUInt8(0, e + 2); head.writeUInt8(0, e + 3);
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(data[i].length, e + 8); head.writeUInt32LE(offset, e + 12);
    offset += data[i].length;
  });
  return Buffer.concat([head, ...data]);
}

module.exports = {
  LOGO_NAMES, icoFromPngs, cmpVersion, parseChangelog, newsFor, SAFE_KEYS, safeReset, LOOK_SITE, lookLink, lookFromArg,
  ARRANGE_ONE, ARRANGE_MANY, arrangePlan,
  SUB_CURS, SUB_CYCLES, SUB_PRESETS, subClean, subNext, subsView, addSub, removeSub, dueSubs,
  ccLabel, ccSession, ccApply, ccView,
  toggleEtkStar, starEtkinlikler,
  focusStreak, focusRewards, REWARD_EVERY, setMood, yearPixels, MOOD_NAMES,
  PIXEL_WIDTHS, PIXEL_H, PIXEL_FRAMES, PIXEL_WALKERS, PIXEL_MOTIONS, MASCOTS, LITE_MODES, weakMachine, liteOn,
  claudeProblem, retryDelay,
  LAYOUT_SLOTS, DEFAULT_LAYOUT, cleanLayout,
  DEFAULTS, DATA_VERSION, THEMES, THEME_NAMES, WALL_STYLE_NAMES, ROOM_VIEW_NAMES, ROOM_COLOR_NAMES, CAT_COAT_NAMES, PIXEL_SCENE_NAMES, TEXT_STYLE_NAMES, DESK_ICON_NAMES, LOOKS, CARD_ALPHA, looksList, encodeLook, decodeLook, migrate, load, save, saveText, dayKey, validDate,
  addUsage, pruneUsage, pruneSongs, KEEP_DAYS, today, week, lastDays,
  PHOTO_BLOCKS, PHOTO_PALETTES, PHOTO_COLORS, PHOTO_DEFAULTS, cleanPhoto,
  RECAP_PERIODS, recapRange, recap, recapDue,
  daysUntil, dueReminders, addDate, removeDate, datesView,
  addTodo, toggleTodo, removeTodo, setNote, PIN_MAX, PIN_DAYS, pinFromText, addPin, removePin, prunePins, pinsView,
  addFocus, focusToday, focusWeek, focusTotal, ARENA_FIGHTERS, ARENA_STAGES, pruneFocus, breakWatcher, heatWatcher, tempTrust,
  addShortcut, removeShortcut, orderShortcuts, MAX_SHORTCUTS,
  parsePing, parseRates, parseRatesText, rainNote, dueRain, parseWet,
  parseLrc, lineAt, songQuery, pickLyrics,
  DEFAULT_TEAMS, NATIONAL_TEAMS, MAX_TEAMS, cleanTeams, parseTeams, parseMatch, matchShown, nextMatch, noteGoal, trTeam, compName,
  parseEpic, parseSteam, parseClaudeUsage, parseWeather, ETK_CATS, parseEtkinlikler,
  KYK_CITIES, parseKykMenu, kykView,
  NAMAZ_VAKITLER, parseNamaz, namazMonths, namazView, dueNamaz, dueCuma, CUMA_ONCE, dueDini, Dini,
  foldText, finderTerms, finderWant, fileKind, FILE_KINDS, rankFolders, useFolder, wideHit,
  poemIndex, addSongTime, topSong, postcardDue, POSTCARD_AT, isoWeek, weekDays, roomEvents, quietLine, weatherKind, decorOf, DECOR_NAMES, RAMADAN,
  EVENT_KINDS, TR_HOLIDAYS, ACADEMIC_PRESETS, academicEvents, setAcademicPreset, addEvent, removeEvent, eventKey,
  academicView, termOf, termFor, holidayOn,
  classMins, classesOn, classNow, weekEnd, addClass, removeClass, MAX_CLASSES,
  LETTERS, VIZE_W, letterOf, gradeView, termAverage,
};
