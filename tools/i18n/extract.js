// Çeviri listesi: arayüzdeki Türkçe metinleri (HTML yazıları, title/placeholder/aria-label, JS'teki ekrana giden
// yazılar) çıkarır, ui/i18n-en.js'te karşılığı olmayanları yazar. Kullanım: node tools/i18n/extract.js [--all] [--json]
// Günlük (ctx.log), hata ayıklama ve seçici/kimlik gibi yazılar atlanır. Sayı ya da ${} içeren yazılar
// ui/i18n-en.js'teki kalıplarla (PATTERNS) çevrilir, burada listelenmez.
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const SKIP_JS = new Set(['mascot-data.js', 'i18n.js', 'i18n-en.js']);
const files = [
  ...fs.readdirSync(path.join(ROOT, 'ui')).filter((f) => /\.(html|js)$/.test(f) && !SKIP_JS.has(f)).map((f) => path.join('ui', f)),
  ...fs.readdirSync(path.join(ROOT, 'main')).filter((f) => f.endsWith('.js')).map((f) => path.join('main', f)),
  'store.js',
];
const TR = /[çğıöşüÇĞİÖŞÜ]|\b(ve|ile|bir|bu|için|yok|var|gün|saat|kart|ekle|aç|kapat|seç|göster|Kapalı|Açık)\b/;
const LOGLINE = /ctx\.log|logOnce|\.log\(|report\(|console\.|throw new Error\(`[^`]*\$\{|guard\.report/;

function htmlStrings(text) {
  const out = [];
  const body = text.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  for (const m of body.matchAll(/>([^<>]+)</g)) out.push(m[1]);
  for (const m of body.matchAll(/\s(?:title|placeholder|aria-label|alt)="([^"]+)"/g)) out.push(m[1]);
  return out;
}
function jsStrings(text) {
  const out = [];
  for (const line of text.split('\n')) {
    if (LOGLINE.test(line) || /^\s*\/\//.test(line)) continue;
    const code = line.replace(/\s\/\/\s.*$/, '');
    for (const m of code.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) {
      const s = m[1] ?? m[2] ?? m[3];
      if (m[3] !== undefined) {
        // Şablon: ${} dışındaki sabit parçalar ayrı ayrı (kalıplarla birleşir).
        for (const part of s.split(/\$\{[^}]*\}/)) out.push(part);
      } else out.push(s.replace(/\\'/g, "'").replace(/\\"/g, '"'));
    }
  }
  return out;
}
const clean = (s) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
function wanted(s, html) {
  if (s.length < 2 || !/[A-Za-zÇĞİÖŞÜçğıöşü]{2}/.test(s)) return false;
  if (!html && !TR.test(s)) return false; // HTML'deki her yazı arayüzdür; JS'te yalnız Türkçe görünenler
  if (/^[a-z][A-Za-z0-9]*$/.test(s) && !/[çğıöşü]/.test(s)) return false; // kimlik
  if (/[{};=<>]|=>|\.(js|css|html|png|json|ps1|exe)\b|^[#.][a-z]|https?:|\\\\|^--|^-[A-Z]/.test(s)) return false;
  if (/^[a-z-]+(\s[a-z-]+)*$/.test(s) && !/[çğıöşü]/.test(s) && s.split(' ').length > 2) return false; // sınıf listesi
  return true;
}

const seen = new Map();
for (const f of files) {
  const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
  const list = f.endsWith('.html') ? htmlStrings(text) : jsStrings(text);
  for (const raw of list) {
    const s = clean(raw);
    if (!wanted(s, f.endsWith('.html'))) continue;
    if (!seen.has(s)) seen.set(s, new Set());
    seen.get(s).add(path.basename(f));
  }
}
let have = {};
try { have = require(path.join(ROOT, 'ui', 'i18n-en.js')).DICT; } catch {}
const all = process.argv.includes('--all');
const rows = [...seen].filter(([s]) => all || !(s in have));
if (process.argv.includes('--json')) console.log(JSON.stringify(rows.map(([s]) => s), null, 1));
else {
  rows.forEach(([s, where], i) => console.log(`${i}\t${s}\t(${[...where].join(',')})`));
  console.error(`${rows.length} metin${all ? '' : ' çevrilmemiş'} (toplam ${seen.size})`);
}
