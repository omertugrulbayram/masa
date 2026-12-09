// Dini günler (3.86): hicri tarih, kandiller, bayramlar, oruç günleri. Hem ana süreç (store.js require eder) hem
// sayfalar (<script>, window.Dini) aynı dosyayı kullanır; internet gerekmez.
//
// Hicri ay başları Diyanet takvimine göre (vakithesaplama.diyanet.gov.tr "Dini Günler" 2026–2029 listelerindeki
// tarihlerden çıkarıldı). Diyanet'in yayımlamadığı ara aylar Ümmü'l-Kurâ takviminden; Diyanet'in verdiği bütün
// tarihlerle (tek fark 1447 Ramazan'ı: Diyanet 19 Şubat 2026) karşılaştırıldı, test/store.test.js doğrular.
// ⚠️ Yıl yıl uzatılmalı: Diyanet yeni yılın listesini yayımlayınca STARTS'a eklenir (son satır yalnız bitiş sınırı).
(function (root) {
  const MONTHS = ['Muharrem', 'Safer', 'Rebiülevvel', 'Rebiülahir', 'Cemaziyelevvel', 'Cemaziyelahir', 'Recep', 'Şaban', 'Ramazan', 'Şevval', 'Zilkade', 'Zilhicce'];
  // [hicri yıl, ay (1–12), miladi ilk gün]
  const STARTS = [
    [1447, 7, '2025-12-21'], [1447, 8, '2026-01-20'], [1447, 9, '2026-02-19'], [1447, 10, '2026-03-20'], [1447, 11, '2026-04-18'], [1447, 12, '2026-05-18'],
    [1448, 1, '2026-06-16'], [1448, 2, '2026-07-15'], [1448, 3, '2026-08-14'], [1448, 4, '2026-09-12'], [1448, 5, '2026-10-12'], [1448, 6, '2026-11-11'],
    [1448, 7, '2026-12-10'], [1448, 8, '2027-01-09'], [1448, 9, '2027-02-08'], [1448, 10, '2027-03-09'], [1448, 11, '2027-04-08'], [1448, 12, '2027-05-07'],
    [1449, 1, '2027-06-06'], [1449, 2, '2027-07-05'], [1449, 3, '2027-08-03'], [1449, 4, '2027-09-02'], [1449, 5, '2027-10-01'], [1449, 6, '2027-10-31'],
    [1449, 7, '2027-11-29'], [1449, 8, '2027-12-29'], [1449, 9, '2028-01-28'], [1449, 10, '2028-02-26'], [1449, 11, '2028-03-27'], [1449, 12, '2028-04-26'],
    [1450, 1, '2028-05-25'], [1450, 2, '2028-06-24'], [1450, 3, '2028-07-23'], [1450, 4, '2028-08-22'], [1450, 5, '2028-09-20'], [1450, 6, '2028-10-19'],
    [1450, 7, '2028-11-18'], [1450, 8, '2028-12-17'], [1450, 9, '2029-01-16'], [1450, 10, '2029-02-14'], [1450, 11, '2029-03-16'], [1450, 12, '2029-04-15'],
    [1451, 1, '2029-05-14'], [1451, 2, '2029-06-13'], [1451, 3, '2029-07-13'], [1451, 4, '2029-08-12'], [1451, 5, '2029-09-10'], [1451, 6, '2029-10-09'],
    [1451, 7, '2029-11-07'], [1451, 8, '2029-12-07'], [1451, 9, '2030-01-05'],
  ];
  const FIRST = STARTS[0][2];
  const LAST = STARTS[STARTS.length - 1][2]; // bu gün ve sonrası bilinmiyor

  const pad = (n) => String(n).padStart(2, '0');
  const toNum = (key) => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const toKey = (n) => { const d = new Date(n * 864e5); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
  const keyOf = (d) => (typeof d === 'string' ? d : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
  const addDays = (key, n) => toKey(toNum(key) + n);
  const START_NUMS = STARTS.map((s) => toNum(s[2]));

  // { y, m, d, name, len } ya da (aralık dışında) null.
  function hijri(date) {
    const key = keyOf(date);
    if (key < FIRST || key >= LAST) return null;
    const n = toNum(key);
    let i = 0;
    while (i < STARTS.length - 2 && START_NUMS[i + 1] <= n) i++;
    const [y, m] = STARTS[i];
    return { y, m, d: n - START_NUMS[i] + 1, name: MONTHS[m - 1], len: START_NUMS[i + 1] - START_NUMS[i] };
  }
  // Hicri ayın miladi ilk günü ('YYYY-MM-DD') ya da null.
  function monthStart(y, m) {
    const s = STARTS.find((x) => x[0] === y && x[1] === m);
    return s && s[2] !== LAST ? s[2] : null;
  }

  // Bir günün olayları. kind: kandil (gecesi o akşam), bayram, arefe, gun (önemli gün).
  // Regaib: Recep'in ilk cumasına bağlanan gece (ilk cumadan önceki perşembe akşamı), Diyanet de böyle verir.
  function regaibOf(y) {
    const s = monthStart(y, 7);
    if (!s) return null;
    let n = toNum(s);
    while (new Date(n * 864e5).getUTCDay() !== 5) n++;
    return toKey(n - 1);
  }
  const REGAIB = {};
  for (const [y, m] of STARTS) if (m === 7) { const k = regaibOf(y); if (k) REGAIB[k] = true; }

  const EV = {
    ucaylar: { name: 'Üç ayların başlangıcı', short: 'Üç aylar', kind: 'gun' },
    regaib: { name: 'Regaib Kandili', short: 'Regaib', kind: 'kandil' },
    mirac: { name: 'Miraç Kandili', short: 'Miraç', kind: 'kandil' },
    berat: { name: 'Berat Kandili', short: 'Berat', kind: 'kandil' },
    ramazan: { name: 'Ramazan başlangıcı', short: 'Ramazan', kind: 'gun' },
    kadir: { name: 'Kadir Gecesi', short: 'Kadir', kind: 'kandil' },
    rarefe: { name: 'Ramazan Bayramı arefesi', short: 'Arefe', kind: 'arefe' },
    rbayram: { name: 'Ramazan Bayramı', short: 'Bayram', kind: 'bayram' },
    karefe: { name: 'Kurban Bayramı arefesi', short: 'Arefe', kind: 'arefe' },
    kbayram: { name: 'Kurban Bayramı', short: 'Bayram', kind: 'bayram' },
    hicri: { name: 'Hicri yılbaşı', short: 'Hicri yıl', kind: 'gun' },
    asure: { name: 'Aşure günü', short: 'Aşure', kind: 'gun' },
    mevlid: { name: 'Mevlid Kandili', short: 'Mevlid', kind: 'kandil' },
  };
  const ev = (id, extra) => ({ id, ...EV[id], ...extra });

  function eventsOf(key, h = hijri(key)) {
    const out = [];
    if (REGAIB[key]) out.push(ev('regaib'));
    if (!h) return out;
    const { m, d, len } = h;
    if (m === 7 && d === 1) out.unshift(ev('ucaylar'));
    if (m === 7 && d === 26) out.push(ev('mirac'));
    if (m === 8 && d === 14) out.push(ev('berat'));
    if (m === 9 && d === 1) out.push(ev('ramazan'));
    if (m === 9 && d === 26) out.push(ev('kadir'));
    if (m === 9 && d === len) out.push(ev('rarefe'));
    if (m === 10 && d <= 3) out.push(ev('rbayram', { day: d, name: `Ramazan Bayramı ${d}. gün` }));
    if (m === 12 && d === 9) out.push(ev('karefe'));
    if (m === 12 && d >= 10 && d <= 13) out.push(ev('kbayram', { day: d - 9, name: `Kurban Bayramı ${d - 9}. gün` }));
    if (m === 1 && d === 1) out.push(ev('hicri', { name: `Hicri yılbaşı (${h.y})` }));
    if (m === 1 && d === 10) out.push(ev('asure'));
    if (m === 3 && d === 11) out.push(ev('mevlid'));
    return out;
  }

  // Oruç: { kind: farz | sunnet | nafile | haram, name, id } ya da null. Diyanet'in ilmihaline göre: Ramazan farz; bayramın
  // 1. günü (Ramazan) ve Kurban bayramının 4 günü haram; arefe, aşure (9–10 ya da 10–11 Muharrem), eyyam-ı biyz
  // (her ayın 13–14–15'i), Şevval'de 6 gün (bayramdan sonra, 4–9 Şevval işaretlenir), Zilhicce'nin ilk günleri, pazartesi ve perşembe sünnet/müstehap.
  function fastOf(key, h = hijri(key)) {
    if (h) {
      const { m, d } = h;
      if ((m === 10 && d === 1) || (m === 12 && d >= 10 && d <= 13)) return { kind: 'haram', id: 'bayram', name: 'Bayram, oruç tutulmaz' };
      if (m === 9) return { kind: 'farz', id: 'ramazan', name: `Ramazan orucu (${d}. gün)` };
      // Kandil günü orucu: hadiste kandile özel oruç yok, ama Recep/Şaban'da oruç müstehap, Berat gününün orucu
      // rivayette geçer; Türkiye'de kandil günü (gecesinden önceki gündüz) nafile oruç yaygın gelenek.
      const kan = eventsOf(key, h).find((e) => e.kind === 'kandil' && e.id !== 'kadir');
      if (kan) return { kind: 'nafile', id: 'kandil', name: `${kan.short} kandili orucu` };
      if (m === 12 && d === 9) return { kind: 'sunnet', id: 'arefe', name: 'Arefe orucu' };
      if (m === 1 && d >= 9 && d <= 11) return { kind: 'sunnet', id: 'asure', name: 'Aşure orucu' };
      if (d >= 13 && d <= 15) return { kind: 'sunnet', id: 'biyz', name: 'Eyyam-ı biyz orucu' };
      if (m === 10 && d >= 4 && d <= 9) return { kind: 'sunnet', id: 'sevval', name: 'Şevval orucu (6 gün)' };
      if (m === 12 && d <= 8) return { kind: 'sunnet', id: 'zilhicce', name: "Zilhicce'nin ilk günleri" };
    }
    const wd = new Date(toNum(key) * 864e5).getUTCDay();
    if (wd === 1) return { kind: 'sunnet', id: 'haftalik', name: 'Pazartesi orucu' };
    if (wd === 4) return { kind: 'sunnet', id: 'haftalik', name: 'Perşembe orucu' };
    return null;
  }

  // O akşam başlayan mübarek gece (kandiller, bayram geceleri, ilk teravih) ya da null.
  function nightOf(key, h = hijri(key), evs = eventsOf(key, h)) {
    const k = evs.find((e) => e.kind === 'kandil');
    if (k) return k.name;
    if (evs.some((e) => e.kind === 'arefe')) return 'Bayram gecesi';
    const t = hijri(addDays(key, 1));
    if (t && t.m === 9 && t.d === 1) return 'İlk teravih ve sahur';
    return null;
  }

  // Günün tamamı: { key, hijri, events, fast, night, month } (month: o hicri ayın kısa notu).
  const cache = new Map();
  function day(date) {
    const key = keyOf(date);
    if (cache.has(key)) return cache.get(key);
    const h = hijri(key);
    const events = eventsOf(key, h);
    const out = { key, hijri: h, events, fast: fastOf(key, h), night: nightOf(key, h, events), month: monthNote(h) };
    if (cache.size > 800) cache.clear();
    cache.set(key, out);
    return out;
  }
  function monthNote(h) {
    if (!h) return null;
    if (h.m === 7 || h.m === 8) return 'Üç aylar';
    if (h.m === 9) return 'Ramazan ayı';
    if (h.m === 10 && h.d > 7) return "Şevval'de 6 gün oruç sünnettir";
    if (h.m === 1) return 'Muharrem: oruç için en faziletli aylardan';
    return null;
  }

  // Bugünden sonraki önemli günler (bayramın 2.–4. günü ve arefeler atlanır): [{ key, id, name, short, kind, left }].
  function upcoming(date, n = 4, from = 0) {
    const key = keyOf(date);
    const out = [];
    for (let i = from; i < 400 && out.length < n; i++) {
      const k = addDays(key, i);
      if (k >= LAST) break;
      for (const e of eventsOf(k)) {
        if ((e.kind === 'bayram' && e.day > 1) || e.kind === 'arefe') continue;
        out.push({ key: k, ...e, name: e.kind === 'bayram' ? EV[e.id].name : e.name, left: i });
        if (out.length >= n) break;
      }
    }
    return out;
  }

  const api = { MONTHS, STARTS, FIRST, LAST, hijri, monthStart, eventsOf, fastOf, nightOf, day, upcoming, addDays, keyOf, EVENTS: EV };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Dini = api;
})(typeof window !== 'undefined' ? window : globalThis);
