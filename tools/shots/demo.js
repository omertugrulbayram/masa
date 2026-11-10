// README görselleri için örnek veri: uygulamanın pencerelere gönderdiği durum nesnesiyle aynı biçim (main/state.js).
// Kişisel veri yok; dersler ve tarihler uydurmadır. Buradaki şarkı, armalar ve kapaklar yalnız canlı veri alınamazsa kullanılır
// (gerçekleri: tools/shots/live.js ve tools/shots/sarki/).
const store = require('../../store');

const svg = (body, w, h) => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`).toString('base64')}`;

// Takım arması: iki renkli kalkan + baş harfler (gerçek logolar kullanılmaz).
function crest(a, b, letters) {
  return svg(`<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
    <path d="M48 6 L86 18 V48 C86 70 68 84 48 92 C28 84 10 70 10 48 V18 Z" fill="url(#g)" stroke="#fff" stroke-width="4"/>
    <text x="48" y="60" text-anchor="middle" font-family="Segoe UI, Arial" font-weight="700" font-size="28" fill="#fff">${letters}</text>`, 96, 96);
}

// Oyun kapağı: degrade + şekiller + ad.
function cover(c1, c2, title, shape) {
  return svg(`<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
    <rect width="320" height="180" fill="url(#g)"/>${shape}
    <text x="20" y="160" font-family="Segoe UI, Arial" font-weight="800" font-size="30" fill="#fff" opacity=".92">${title}</text>`, 320, 180);
}

// Albüm kapağı: gün batımı, dağlar.
const ALBUM = svg(`<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b1b5a"/><stop offset=".55" stop-color="#e8657a"/><stop offset="1" stop-color="#ffc07a"/></linearGradient></defs>
  <rect width="300" height="300" fill="url(#s)"/><circle cx="150" cy="170" r="58" fill="#ffe3a3"/>
  <path d="M0 230 L70 170 L120 205 L190 140 L300 225 V300 H0Z" fill="#3a1f4d"/><path d="M0 260 L90 215 L160 250 L230 205 L300 245 V300 H0Z" fill="#1d1233"/>`, 300, 300);

const ICON = (bg, glyph) => svg(`<rect x="4" y="4" width="56" height="56" rx="14" fill="${bg}"/><text x="32" y="43" text-anchor="middle" font-family="Segoe UI, Arial" font-weight="700" font-size="28" fill="#fff">${glyph}</text>`, 64, 64);

const pad = (n) => String(n).padStart(2, '0');
const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const plusDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return key(d); };

// Uydurma şarkı ve sözleri (satır başına ~3 sn).
const SONG = { title: 'Gece Yarısı Treni', artist: 'Kuzey Işıkları', album: 'Pencere', dur: 214 };
const LYRICS = [
  'Şehir uyurken yollara düştük',
  'Camlarda yağmur, aklımda sen',
  'Bir bilet aldım yarına doğru',
  'Işıklar kayar pencereden',
  'Gece yarısı treni geçer',
  'Biz hep bir durak öteden',
  'Sabah olur, biz yine buradayız',
  'Kalbimde aynı eski şarkı',
].map((text, i) => ({ t: 60 + i * 3.2, text }));

function demoData(T) {
  const data = store.DEFAULTS();
  data.onboarded = true;
  data.settings = { ...data.settings, city: { name: 'İstanbul', lat: 41.01, lon: 28.98 }, hidden: ['limits'] };
  data.dates = [
    { id: 'd1', title: 'Proje teslimi', date: plusDays(T, 3) },
    { id: 'd2', title: 'Final sınavları', date: plusDays(T, 46) },
    { id: 'd3', title: 'Ehliyet sınavı', date: plusDays(T, 19) },
  ];
  data.todos = [
    { id: 't1', text: 'Rapor taslağını bitir', done: false },
    { id: 't2', text: 'Spor salonu 18:30', done: false },
    { id: 't3', text: 'Kitap: 30 sayfa', done: true },
  ];
  const day = ((T.getDay() + 6) % 7) + 1;
  data.schedule = [
    { id: 'c1', day, start: '09:00', end: '10:50', name: 'Veri Yapıları', room: 'B-204', online: false },
    { id: 'c2', day, start: '11:00', end: '12:50', name: 'Ağ Güvenliği', room: 'Lab 2', online: false },
    { id: 'c3', day, start: '14:00', end: '15:50', name: 'Yapay Zekâya Giriş', short: 'Yapay Zekâ', room: 'A-108', online: false },
    { id: 'c5', day: day >= 5 ? 1 : day + 1, start: '10:00', end: '11:50', name: 'Veritabanı Yönetimi', short: 'Veritabanı', room: 'B-101', online: false },
  ];
  data.academic = { preset: 'custom', events: [
    { uid: 'e1', id: 'term-demo', kind: 'term', from: plusDays(T, -59), to: plusDays(T, 45), name: 'Güz yarıyılı' },
    { uid: 'e2', kind: 'midterm', from: plusDays(T, 2), to: plusDays(T, 10), name: 'Vize haftası' },
    { uid: 'e3', kind: 'final', from: plusDays(T, 46), to: plusDays(T, 56), name: 'Final sınavları' },
  ] };
  data.scheduleTerm = 'term-demo';
  data.grades = {
    'Ağ Güvenliği': { mid: 85, w: 40, ects: 5 },
    'Veri Yapıları': { mid: 72, fin: 81, w: 40, ects: 6 },
    'Yapay Zekâ': { mid: 64, w: 50, ects: 5 },
  };
  // Son 7 gün ekran süresi.
  const apps = [['Visual Studio Code', 7800], ['Google Chrome', 5100], ['Spotify', 2400], ['Discord', 1320], ['Figma', 900]];
  for (let i = 0; i < 7; i++) {
    const d = new Date(T); d.setDate(d.getDate() - i);
    data.usage[key(d)] = Object.fromEntries(apps.map(([n, s], j) => [n, Math.round(s * (i ? 0.6 + ((i * 7 + j * 3) % 9) / 10 : 1))]));
  }
  for (let i = 0; i < 7; i++) { const d = new Date(T); d.setDate(d.getDate() - i); data.focusLog[key(d)] = { count: (i * 5 + 2) % 4 + 1, mins: 50 }; }
  data.cat = { fedAt: T.getTime() - 2 * 3600000 };
  return data;
}

// Gerçek şarkı (tools/shots/sarki) verilirse kartta o çalar.
const songMedia = (s) => (s ? { app: s.app, title: s.title, artist: s.artist, album: s.album, pos: s.pos, dur: s.dur } : {});

// opts: { song, wx: open-meteo hava kodu, isDay, playing, focus, theme, weather, rates (canlı veri varsa onlar) }
function demoState(T, opts = {}) {
  const data = demoData(T);
  if (opts.theme) data.settings.theme = opts.theme;
  if (opts.settings) Object.assign(data.settings, opts.settings);
  const events = store.academicEvents(data);
  const sun = (h, m) => `${key(T)}T${pad(h)}:${pad(m)}`;
  const playing = opts.playing !== false;
  return {
    today: store.today(data, T),
    week: store.week(data, T),
    days: store.lastDays(data, T),
    dates: store.datesView(data, T),
    todos: data.todos,
    note: '',
    schedule: data.schedule,
    classes: store.classNow(data.schedule, T, data.scheduleTerm, events),
    academic: store.academicView(events, T),
    calendar: { preset: 'custom', presets: Object.entries(store.ACADEMIC_PRESETS).map(([id, p]) => ({ id, name: p.name, source: p.source })), kinds: store.EVENT_KINDS },
    onboarded: opts.onboarded !== false,
    version: '3.21.0',
    scheduleTerm: data.scheduleTerm,
    grades: {
      courses: [...new Set(data.schedule.map((c) => c.short || c.name))].sort((a, b) => a.localeCompare(b, 'tr'))
        .map((n) => ({ name: n, ...(data.grades[n] || {}), view: store.gradeView(data.grades[n]) })),
      average: null,
    },
    shortcuts: [
      { id: 's1', name: 'VS Code', kind: 'file', icon: ICON('#2f7fd8', '{}') },
      { id: 's2', name: 'Dersler', kind: 'folder', icon: ICON('#d9a441', '▤') },
      { id: 's3', name: 'Spotify', kind: 'file', icon: ICON('#1db954', '♪') },
      { id: 's4', name: 'Notlar', kind: 'file', icon: ICON('#a473e0', '✎') },
    ],
    net: { online: true, ms: 18, since: T.getTime() - 5 * 3600000 },
    media: playing ? { app: 'Spotify.exe', title: SONG.title, artist: SONG.artist, album: SONG.album, status: 'Playing', pos: 58, dur: SONG.dur, at: T.getTime(), artId: 1, ...songMedia(opts.song) } : null,
    rates: opts.rates || { usd: { v: 50.16, ch: 0.22 }, eur: { v: 56.1, ch: -0.29 }, gold: { v: 6563, ch: 0.84 }, at: T.getTime() },
    focus: { phase: opts.focus ? 'work' : 'idle', running: !!opts.focus, endsAt: T.getTime() + 14 * 60000, left: 840, total: 1500, today: { count: 3, mins: 75 }, week: 12 },
    cat: data.cat,
    weather: opts.weather || {
      city: 'İstanbul', temp: opts.temp ?? 14, code: opts.wx ?? 2, isDay: opts.isDay ?? true, max: 16, min: 9,
      sunrise: sun(7, 2), sunset: sun(16, 56),
      days: [1, 2, 3].map((i) => ({ date: plusDays(T, i), code: [61, 3, 0][i - 1], max: [13, 15, 17][i - 1], min: [8, 9, 10][i - 1] })),
    },
    sys: { ram: 41, disk: 63, uptime: 5 * 3600 + 22 * 60 },
    claude: null,
    claudeLinked: false,
    live: { top: [{ name: 'Visual Studio Code', cpu: 3.1, mem: 9e8 }, { name: 'Google Chrome', cpu: 1.8, mem: 2e9 }], cpuTotal: 9, temp: { value: 58, source: 'sensor' }, gpuTemp: 46, status: 'ok' },
    settings: data.settings,
    poem: opts.poem || null,
  };
}

function demoMatches(T) {
  const at = T.getTime() - 67 * 60000;
  return [
    { id: 'm1', at, league: 'tur.1', comp: 'Süper Lig', state: 'in', detail: "67'", clock: "67'", status: 'STATUS_SECOND_HALF',
      home: { id: '1', name: 'Galatasaray', big: true, score: '2', logo: crest('#a90432', '#fdb913', 'GS') },
      away: { id: '2', name: 'Fenerbahçe', big: true, score: '1', logo: crest('#0b1d63', '#f6d215', 'FB') } },
    { id: 'm2', at: T.getTime() + 5 * 3600000 + 20 * 60000, league: 'uefa.europa', comp: 'Avrupa Ligi', state: 'pre', detail: '', clock: '', status: '',
      home: { id: '3', name: 'Beşiktaş', big: true, score: null, logo: crest('#111111', '#9a9a9a', 'BJK') },
      away: { id: '4', name: 'Lyon', big: false, score: null, logo: crest('#1b3d8f', '#d6262f', 'OL') } },
  ];
}

function demoDeals(T) {
  const h = 3600000;
  const thu = T.getTime() + 2 * 24 * h;
  return {
    epic: [
      { id: 'epic:a', title: 'Kayıp Fener', start: T.getTime() - 5 * 24 * h, end: thu, was: 399, img: cover('#16324f', '#4fb3bf', 'Kayıp Fener', '<circle cx="250" cy="60" r="30" fill="#ffe08a"/><path d="M0 120 Q160 80 320 125 V180 H0Z" fill="#0d2135"/>') },
      { id: 'epic:b', title: 'Pixel Ralli', start: T.getTime() - 5 * 24 * h, end: thu, was: 249, img: cover('#5a1d6b', '#ff7a59', 'Pixel Ralli', '<rect x="40" y="40" width="40" height="40" fill="#ffd166"/><rect x="90" y="60" width="30" height="30" fill="#06d6a0"/>') },
      { id: 'epic:c', title: 'Sessiz Orman', start: thu, end: thu + 7 * 24 * h, was: 189, img: cover('#1e4d2b', '#a3c76d', 'Sessiz Orman', '<path d="M60 130 L90 50 L120 130Z M150 130 L185 40 L220 130Z" fill="#173d22"/>') },
    ],
    steam: [
      { id: 'steam:1', title: 'Yıldız Haritası', pct: 75, was: 19.99, now: 4.99, cur: 'USD', until: thu, img: cover('#0b1026', '#3a4fb8', 'Yıldız Haritası', '<circle cx="60" cy="50" r="3" fill="#fff"/><circle cx="150" cy="30" r="2" fill="#fff"/><circle cx="260" cy="70" r="4" fill="#fff"/>') },
      { id: 'steam:2', title: 'Demirci', pct: 60, was: 14.99, now: 5.99, cur: 'USD', until: thu, img: cover('#3b1f0e', '#e07a2e', 'Demirci', '<rect x="210" y="40" width="70" height="40" rx="6" fill="#2a160a"/>') },
      { id: 'steam:3', title: 'Kuzey Hattı', pct: 50, was: 24.99, now: 12.49, cur: 'USD', until: thu, img: cover('#2d3142', '#8d99ae', 'Kuzey Hattı', '<path d="M0 110 H320" stroke="#edf2f4" stroke-width="6"/>') },
    ],
  };
}

const TEAMS = [
  ['9078', 'Alanyaspor'], ['1895', 'Beşiktaş'], ['7914', 'Başakşehir'], ['7656', 'Çaykur Rizespor'], ['20729', 'Eyüpspor'],
  ['436', 'Fenerbahçe'], ['432', 'Galatasaray'], ['20070', 'Gaziantep FK'], ['789', 'Göztepe'], ['6870', 'Kasımpaşa'],
  ['7648', 'Konyaspor'], ['11429', 'Samsunspor'], ['997', 'Trabzonspor'],
].map(([id, name]) => ({ id, name }));

module.exports = { demoState, demoMatches, demoDeals, SONG, LYRICS, ALBUM, TEAMS };
