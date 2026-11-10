// Günün şiiri için dörtlükleri Vikikaynak'tan (tr.wikisource.org) toplar → data/siirler.json.
// Yalnız telifi bitmiş şairler: Türkiye'de telif ölümden 70 yıl sonra biter, listede 1956'dan önce ölmüş
// şairler ve anonim türküler var (Nazım Hikmet, Yahya Kemal gibi telifi süren şairler alınmaz).
// Her şiirden en fazla 3 dörtlük (tam 4 dizelik kıta) alınır. Çalıştırma: node tools/siir/topla.js
// Vikikaynak'ın kuralı gereği istekler sırayla, aralıklı ve tanıtıcı User-Agent ile gönderilir.
const fs = require('fs');
const path = require('path');

const UA = 'MasaPoemCollector/1.0 (https://github.com/omertugrulbayram/masa)';
const API = 'https://tr.wikisource.org/w/api.php';
const OUT = path.join(__dirname, '..', '..', 'data', 'siirler.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Şair kategorileri (Kategori:Şairine göre şiirler altından, telifi bitmiş olanlar).
const CATEGORIES = [
  'Orhan Veli şiirleri', 'Mehmet Emin Yurdakul şiirleri', 'Mehmet Âkif Ersoy şiirleri', 'Pir Sultan Abdal eserleri',
  'Ahmet Haşim şiirleri', 'Şah Hatayi gazelleri', 'Mihrî Hatun gazelleri', 'Tevfik Fikret şiirleri', 'Köroğlu',
  'Muhyiddin Abdal eserleri', 'Neyzen Tevfik şiirleri', 'Nedim gazelleri', "Sürûrî'nin şiirleri", 'Ali Ekrem Bolayır şiirleri',
  'Ömer Seyfettin şiirleri', 'Eşrefoğlu Rumî şiirleri', 'Sabahattin Ali şiirleri', 'Ziya Gökalp Şiirleri', 'Şeyhî gazelleri',
  'Nefi gazelleri', 'Celâl Sahir Erozan şiirleri', 'Ruhsati deyişleri', 'Namık Kemal şiirleri', 'Abdülhak Hamit Tarhan şiirleri',
  'Fuzûlî gazelleri', 'Erzurumlu Emrah şiirleri', 'Rüştü Onur şiirleri', 'Kaygusuz Abdal şiirleri', 'Erbabi eserleri',
  'Tevhide Hanım gazelleri', 'Ziya Paşa Şiirleri', 'Şinâsî şiirleri', 'Çeşmi', 'İbrahim Alâeddin Gövsa Şiirleri',
  'Rıza Tevfik Bölükbaşı Şiirleri', 'Niyâzî-i Mısrî şiirleri',
];
// Kategorisi olmayan halk şairleri: aranır, sayfanın yazarı gerçekten bu kişiyse alınır.
const SEARCH = ['Karacaoğlan', 'Yunus Emre', 'Dadaloğlu', 'Kul Himmet', 'Âşık Ömer', 'Gevherî', 'Seyrânî', 'Bayburtlu Zihnî', 'Kul Mehmet'];
// Telifi süren ya da çeviri olan şairler hiçbir yoldan girmez.
const DENY = /naz[ıi]m hikmet|yahya kemal|faruk nafiz|necip faz[ıi]l|cahit s[ıi]tk[ıi]|[âa]ş[ıi]k veysel|ahmet muhip|mevl[âa]na|magcan|[çc]olpan|ahmed yesevi|ahmet yesevi/i;

const fold = (s) => String(s || '').toLocaleLowerCase('tr').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');

async function get(params, tries = 3) {
  const u = new URL(API);
  for (const [k, v] of Object.entries({ format: 'json', formatversion: '2', maxlag: '5', ...params })) u.searchParams.set(k, v);
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(u, { headers: { 'User-Agent': UA } });
      if (r.ok) {
        const j = await r.json();
        if (!j.error) return j;
      }
    } catch { /* tekrar dene */ }
    await sleep(2000 * (i + 1));
  }
  return null;
}

async function members(cat) {
  const out = [];
  let cont = {};
  for (;;) {
    const j = await get({ action: 'query', list: 'categorymembers', cmtitle: `Kategori:${cat}`, cmnamespace: '0', cmlimit: '500', ...cont });
    if (!j) break;
    out.push(...j.query.categorymembers.map((m) => m.title));
    if (!j.continue) break;
    cont = { cmcontinue: j.continue.cmcontinue };
    await sleep(300);
  }
  return out;
}

async function searchTitles(name) {
  const j = await get({ action: 'query', list: 'search', srsearch: `"${name}"`, srnamespace: '0', srlimit: '200' });
  return j ? j.query.search.map((s) => s.title) : [];
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
  if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
  return ENT[e.toLowerCase()] ?? m;
});

// "PİRSULTAN ABDAL'ım" gibi büyük harfli mahlaslar okunur hâle gelir.
const titleCaps = (line) => line.replace(/\b[A-ZÇĞİÖŞÜÂÎÛ]{3,}(?:'[a-zçğıöşüâîû]+)?/g, (w) => {
  const [stem, suf = ''] = w.split("'");
  const t = stem.toLocaleLowerCase('tr');
  return t[0].toLocaleUpperCase('tr') + t.slice(1) + (suf ? `'${suf}` : '');
});

// Sayfadaki şiir bloklarından kıtalar (boş satırla ayrılan dize grupları).
function stanzas(html) {
  const blocks = [];
  const re = /<div class="poem">([\s\S]*?)<\/div>\s*(?:&#32;|<span><span class="pagenum|<\/div>|<p>|<div|$)/g;
  const clean = html.replace(/<div class="tiInherit"[^>]*>[\s\S]*?<\/div>/g, '').replace(/<center>[\s\S]*?<\/center>/g, '').replace(/<sup[\s\S]*?<\/sup>/g, '');
  let m;
  while ((m = re.exec(clean))) blocks.push(m[1]);
  // Bazı sayfalar <poem> kullanmaz: ":" ile girintili satırlar (dl/dd).
  if (!blocks.length) for (const d of clean.match(/<dl>[\s\S]*?<\/dl>/g) || []) blocks.push(d.replace(/<\/dd>/g, '<br />'));
  // HTML'deki ham satır sonları anlamsız (her <br />'den sonra bir tane var); satırı <br />, kıtayı boş satır belirler.
  const text = blocks.map((b) => b.replace(/\s*\n\s*/g, ' ')).join('<br /><br />')
    .replace(/<br\s*\/?>/g, '\n').replace(/<\/p>|<\/dl>/g, '\n\n').replace(/<[^>]+>/g, '');
  return decode(text).split(/\n\s*\n/).map((s) => s.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean));
}

const GOOD_LINE = /^[A-Za-zÇĞİÖŞÜÂÎÛçğıöşüâîû"'“”‘’(]/;
function okStanza(lines, author) {
  if (lines.length !== 4) return false;
  const a = fold(author).split(' ').filter((w) => w.length > 3);
  for (const l of lines) {
    if (l.length < 8 || l.length > 58 || !GOOD_LINE.test(l) || /\d|[{}[\]|=]|—\s*\d|^-|vikikaynak|kaynak:/i.test(l)) return false;
    const f = fold(l);
    if (a.length && l.split(' ').length <= 3 && a.some((w) => f.includes(w))) return false; // altta imza
  }
  return true;
}

function authorOf(html, title) {
  const m = /<span id="ws-author">([^<]*)<\/span>/.exec(html);
  if (m && m[1].trim()) return decode(m[1].trim());
  const sub = /\/([^/]+)$/.exec(title);
  return sub ? sub[1] : '';
}

// Aynı şairin farklı yazılışları tek ada iner.
const NAMES = [[/^Mehmet [AÂ]kif( Ersoy)?$/, 'Mehmet Âkif Ersoy'], [/^Orhan Veli( Kanık)?$/, 'Orhan Veli'], [/^Eser sahibi bilinmiyor$/, 'Anonim'], [/^A[sş][ıi]k /, 'Âşık ']];
const shortName = (a) => NAMES.reduce((n, [re, to]) => n.replace(re, to), a.trim());
// Bazı sayfalarda her sözcük büyük harfle başlar ("Karşıdan Uzanır Yapraklı Dağlar"): dize başı dışında küçültülür,
// şairin adı (mahlas) büyük kalır.
function sentenceCase(lines, author) {
  const words = lines.join(' ').split(/\s+/).filter((w) => /^[A-Za-zÇĞİÖŞÜÂÎÛçğıöşüâîû]/.test(w));
  const caps = words.filter((w) => /^[A-ZÇĞİÖŞÜÂÎÛ]/.test(w)).length;
  if (words.length < 8 || caps / words.length < 0.85) return lines;
  const keep = new Set(fold(author).split(' ').filter((w) => w.length > 2));
  return lines.map((l) => l.split(' ').map((w, i) => {
    if (i === 0 || keep.has(fold(w).replace(/['’].*$/, '').replace(/[^a-z]/g, ''))) return w;
    return w.toLocaleLowerCase('tr');
  }).join(' '));
}

// Tek bir şair listeyi doldurmasın: şair başına en çok bu kadar dörtlük. Adı yalnız "Âşık" olan (kim olduğu belirsiz) alınmaz.
const PER_AUTHOR = 60;
const balance = (list) => {
  const n = {};
  return list.filter((p) => p.a !== 'Âşık' && (n[p.a] = (n[p.a] || 0) + 1) <= PER_AUTHOR);
};

async function main() {
  const pages = new Map(); // başlık → beklenen yazar (arama ile gelenlerde)
  for (const c of CATEGORIES) {
    const list = await members(c);
    for (const t of list) pages.set(t, null);
    console.log(`${c}: ${list.length}`);
    await sleep(300);
  }
  for (const name of SEARCH) {
    const list = await searchTitles(name);
    for (const t of list) if (!pages.has(t)) pages.set(t, name);
    console.log(`ara ${name}: ${list.length}`);
    await sleep(300);
  }
  // Halk Edebiyatı Antolojisi: her alt sayfa bir halk şairi.
  const pre = await get({ action: 'query', list: 'allpages', apprefix: 'Halk Edebiyatı Antolojisi/', aplimit: '500' });
  for (const p of pre?.query.allpages || []) if (!pages.has(p.title)) pages.set(p.title, '');
  console.log(`toplam sayfa: ${pages.size}`);

  const out = [];
  const seen = new Set();
  let n = 0;
  for (const [title, expect] of pages) {
    n++;
    const j = await get({ action: 'parse', page: title, prop: 'text', disablelimitreport: '1', disableeditsection: '1', redirects: '1' });
    await sleep(220);
    if (!j?.parse) continue;
    const html = j.parse.text;
    if (/licensetpl_short">(?!Public domain)/.test(html.replace(/&#95;/g, '_'))) continue; // kamu malı olmayan
    const author = authorOf(html, title);
    if (!author || DENY.test(author) || /yay[ıi]mlayan|derleyen|[çc]eviren|haz[ıi]rlayan/i.test(author)) continue;
    if (expect && !fold(author).includes(fold(expect).split(' ')[0])) continue;
    const name = shortName(author);
    const poemTitle = title.includes('/') ? '' : title.replace(/\s*\([^)]*\)\s*$/, '');
    let taken = 0;
    for (const s of stanzas(html)) {
      if (taken >= 3) break;
      if (!okStanza(s, author)) continue;
      const lines = sentenceCase(s.map(titleCaps), author);
      const k = fold(lines.join(' '));
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ a: name, t: poemTitle, l: lines });
      taken++;
    }
    if (n % 50 === 0) console.log(`${n}/${pages.size} sayfa, ${out.length} dörtlük`);
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const poems = balance(out);
  const byAuthor = {};
  for (const p of poems) byAuthor[p.a] = (byAuthor[p.a] || 0) + 1;
  fs.writeFileSync(OUT, `${JSON.stringify({ source: 'tr.wikisource.org (kamu malı)', at: new Date().toISOString().slice(0, 10), poems })}\n`);
  console.log(`${poems.length} dörtlük (${out.length} toplandı) → ${OUT}`);
  console.log(Object.entries(byAuthor).sort((a, b) => b[1] - a[1]).map(([a, c]) => `${a} ${c}`).join(', '));
}

if (require.main === module) main();
module.exports = { stanzas, okStanza, authorOf, titleCaps, get, shortName, balance, sentenceCase };
