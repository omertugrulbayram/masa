// 81 ilin adı ve il merkezinin koordinatı (3.79): open-meteo coğrafi aramasından bir kez çekilir →
// data/iller.json (ana süreç: şehir seçimi internetsiz) + ui/iller.js (kurulumdaki/ayarlardaki şehir listesi).
// Kullanım: node tools/iller/olustur.js
const fs = require('fs');
const path = require('path');

const ILLER = ['Adana', 'Adıyaman', 'Afyonkarahisar', 'Ağrı', 'Amasya', 'Ankara', 'Antalya', 'Artvin', 'Aydın', 'Balıkesir', 'Bilecik',
  'Bingöl', 'Bitlis', 'Bolu', 'Burdur', 'Bursa', 'Çanakkale', 'Çankırı', 'Çorum', 'Denizli', 'Diyarbakır', 'Edirne', 'Elazığ', 'Erzincan',
  'Erzurum', 'Eskişehir', 'Gaziantep', 'Giresun', 'Gümüşhane', 'Hakkari', 'Hatay', 'Isparta', 'Mersin', 'İstanbul', 'İzmir', 'Kars',
  'Kastamonu', 'Kayseri', 'Kırklareli', 'Kırşehir', 'Kocaeli', 'Konya', 'Kütahya', 'Malatya', 'Manisa', 'Kahramanmaraş', 'Mardin', 'Muğla',
  'Muş', 'Nevşehir', 'Niğde', 'Ordu', 'Rize', 'Sakarya', 'Samsun', 'Siirt', 'Sinop', 'Sivas', 'Tekirdağ', 'Tokat', 'Trabzon', 'Tunceli',
  'Şanlıurfa', 'Uşak', 'Van', 'Yozgat', 'Zonguldak', 'Aksaray', 'Bayburt', 'Karaman', 'Kırıkkale', 'Batman', 'Şırnak', 'Bartın', 'Ardahan',
  'Iğdır', 'Yalova', 'Karabük', 'Kilis', 'Osmaniye', 'Düzce'];
// Arama adı il merkezinden farklı olanlar (il merkezi ilçesi).
const QUERY = { Kocaeli: 'İzmit', Sakarya: 'Adapazarı', Hatay: 'Antakya', Hakkari: 'Hakkari', Tunceli: 'Tunceli', Afyonkarahisar: 'Afyonkarahisar', Şanlıurfa: 'Şanlıurfa', Kahramanmaraş: 'Kahramanmaraş' };

(async () => {
  const out = [];
  for (const [i, name] of ILLER.entries()) {
    const q = QUERY[name] || name;
    const j = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=20&language=tr&format=json`)).json();
    const tr = (j.results || []).filter((r) => r.country_code === 'TR');
    const hit = tr.find((r) => r.feature_code === 'PPLA') || tr.find((r) => /^PPL/.test(r.feature_code)) || tr[0];
    if (!hit) throw new Error(`bulunamadı: ${name}`);
    out.push({ plaka: i + 1, name, lat: Math.round(hit.latitude * 1e4) / 1e4, lon: Math.round(hit.longitude * 1e4) / 1e4, admin: hit.admin1 || '' });
  }
  const bad = out.filter((c) => c.admin && c.admin.toLocaleLowerCase('tr') !== c.name.toLocaleLowerCase('tr'));
  for (const b of bad) console.log(`kontrol et: ${b.name} → ${b.admin} (${b.lat}, ${b.lon})`);
  const root = path.join(__dirname, '..', '..');
  fs.writeFileSync(path.join(root, 'data', 'iller.json'), `${JSON.stringify(out.map(({ admin, ...c }) => c))}\n`);
  fs.writeFileSync(path.join(root, 'ui', 'iller.js'), `// tools/iller/olustur.js üretir: 81 il (kurulum ve ayarlardaki şehir listesi).\nwindow.MASA_ILLER = ${JSON.stringify(out.map((c) => c.name))};\n`);
  console.log(`${out.length} il yazıldı`);
})();
