const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
document.documentElement.style.setProperty('--bar', `${Number(params.get('bar')) || 0}px`);

const U = Number(params.get('u')) || 14;
const OX = Number(params.get('x')) || 0, OY = Number(params.get('y')) || 0;
const SW = Number(params.get('sw')) || 1920, SH = Number(params.get('sh')) || 1080;
document.documentElement.style.setProperty('--u', `${U}px`);
// Sütundan bağımsız kartların (maçlar) ölçeği: sütun sığmak için küçülse de değişmez.
document.documentElement.style.setProperty('--u0', `${U}px`);

let state = null;
let debug = null;
// Çekilmiş kartlar: ayarlar açıkken hepsi.
let away = false, swallowed = false; // swallowed: kartlar gizli, masaüstünde yalnız işaret var
// sleeping: ana süreç ekranın kilitli ya da bilgisayarın uykuda olduğunu bildirdi (kartlar başka pencerelerin altında
// kalınca uyumaz). dormant iken görsel iş yok: pixel sahne, ses göstergesi, şarkı sözü, saniyelik sayaçlar durur;
// dönüşte tek seferde.
let sleeping = false;
const dormant = () => sleeping || away || swallowed;
const gone = () => away;
// Müzik kartının vurgu rengi (kapaktan): her karede/ses seviyesinde stil okunmasın diye önbellekte.
let accCache = null;
const accNow = () => (accCache ??= getComputedStyle($('music')).getPropertyValue('--acc').trim());
// Odak turu sürerken oda akşama döner, kedi masada uyur (sayaç ekranın üstünden sarkan ayrı pencerede).
const focusMood = () => state?.focus?.phase === 'work';
let bgKey = '';
const blurred = document.createElement('canvas');

// Camın arkası: duvar kağıdının aynısı çizilip bulanıklaştırılır, her panele kendi yeri kesilir.
// Kart görünümü (Ayarlar → Görünüm): tarz, köşe, saydamlık, yazı tipi, müzik kartı. Değişince yerleşim ve cam yenilenir.
let cardLook = 'cam';
let looksKey = '';
const RADIUS = { keskin: '.35em', az: '.85em', orta: '1.6em', cok: '2.3em' };
function applyLooks() {
  const s = state?.settings || {};
  const key = [s.cardStyle, s.cardRadius, s.cardAlpha, s.font, s.musicStyle, s.textStyle].join('|');
  if (key === looksKey) return false;
  looksKey = key;
  cardLook = s.cardStyle || 'cam';
  const b = document.body;
  for (const c of [...b.classList]) if (c.startsWith('card-') || c.startsWith('font-') || c.startsWith('txt-')) b.classList.remove(c);
  b.classList.add(`card-${cardLook}`, `font-${s.font || 'outfit'}`, `txt-${s.textStyle || 'sade'}`);
  const ga = Math.min(100, Math.max(20, Number(s.cardAlpha) || 100)) / 100;
  b.style.setProperty('--ga', String(ga));
  b.classList.toggle('ga-low', ga < 0.7);
  b.style.setProperty('--gr', RADIUS[s.cardRadius] || RADIUS.orta);
  $('music').dataset.look = s.musicStyle || 'plak';
  accCache = null;
  return true;
}

function paintGlass() {
  if (!blurred.width) return;
  const dpr = devicePixelRatio;
  document.querySelectorAll('.glass').forEach((card) => {
    if (card.id === 'pix' || card.id === 'poem' || gone(card)) return;
    const c = card.querySelector('canvas.bg') || card.insertBefore(Object.assign(document.createElement('canvas'), { className: 'bg' }), card.firstChild);
    const r = card.getBoundingClientRect();
    c.width = Math.ceil(r.width * dpr);
    c.height = Math.ceil(r.height * dpr);
    const x = c.getContext('2d');
    const k = blurred.width / SW;
    x.drawImage(blurred, (r.left + OX) * k, (r.top + OY) * k, r.width * k, r.height * k, 0, 0, c.width, c.height);
    if (card.id === 'music' && coverImg.naturalWidth) { paintCover(x, c.width, c.height); return; }
    // Renkli cam: duvar kağıdı az karartılır, renkleri öne çıkar.
    if (cardLook === 'renkli') {
      const g = x.createLinearGradient(0, 0, 0, c.height);
      g.addColorStop(0, 'rgba(255,255,255,.1)');
      g.addColorStop(1, 'rgba(0,0,0,.26)');
      x.fillStyle = g;
      x.fillRect(0, 0, c.width, c.height);
      return;
    }
    const dark = document.body.classList.contains('dark');
    const t = x.createLinearGradient(0, 0, c.width, c.height);
    t.addColorStop(0, dark ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.2)');
    t.addColorStop(1, dark ? 'rgba(4,5,12,.3)' : 'rgba(14,18,40,.2)');
    x.fillStyle = dark ? 'rgba(6,8,16,.45)' : 'rgba(14,18,42,.22)';
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = t;
    x.fillRect(0, 0, c.width, c.height);
  });
}

// Müzik kartının camı duvar kağıdı yerine albüm kapağının bulanık, koyulaştırılmış hâlidir.
const coverImg = new Image();
let coverId = -1;
function paintCover(x, w, h) {
  const s = Math.max(w, h) * 1.5;
  x.filter = `blur(${Math.round(h * 0.22)}px) saturate(1.5)`;
  x.drawImage(coverImg, (w - s) / 2, (h - s) / 2, s, s);
  x.filter = 'none';
  x.fillStyle = 'rgba(8,9,16,.5)';
  x.fillRect(0, 0, w, h);
  const t = x.createLinearGradient(0, 0, w, 0);
  t.addColorStop(0, 'rgba(8,9,16,0)');
  t.addColorStop(1, 'rgba(8,9,16,.35)');
  x.fillStyle = t;
  x.fillRect(0, 0, w, h);
}
// Kapağın baskın rengi: doygun pikseller ağırlıklı ortalama, sonra okunur bir parlaklığa çekilir.
function accentOf(img) {
  const c = document.createElement('canvas');
  c.width = c.height = 24;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, 24, 24);
  const d = x.getImageData(0, 0, 24, 24).data;
  let r = 0, g = 0, b = 0, wsum = 0;
  for (let i = 0; i < d.length; i += 4) {
    const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
    const w = ((mx - mn) / 255) ** 2 * (mx / 255) + 0.01;
    r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; wsum += w;
  }
  [r, g, b] = [r / wsum, g / wsum, b / wsum].map((v) => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  let h = 0;
  if (mx !== mn) {
    const dd = mx - mn;
    h = mx === r ? ((g - b) / dd) % 6 : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4;
    h *= 60;
  }
  const sat = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(mx + mn - 1));
  const s = Math.max(0.45, Math.min(0.9, sat)), l = 0.68;
  const k = (n) => (n + h / 30) % 12;
  const f = (n) => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255)).join(', ');
}

function swap(...ids) {
  for (const id of ids) {
    const n = $(id);
    n.classList.remove('swap');
    void n.offsetWidth;
    n.classList.add('swap');
  }
}

coverImg.onload = () => {
  $('cover').src = coverImg.src;
  $('discLabel').src = coverImg.src;
  $('cover').hidden = false;
  $('discLabel').hidden = false;
  $('coverPh').hidden = true;
  try { $('music').style.setProperty('--acc', accentOf(coverImg)); } catch {}
  accCache = null;
  swap('coverBox');
  paintGlass();
};
window.masa.onArt((a) => {
  if (a.id === coverId) return;
  coverId = a.id;
  if (a.data) coverImg.src = a.data;
  else {
    coverImg.removeAttribute('src');
    $('cover').hidden = true;
    $('discLabel').hidden = true;
    $('music').style.removeProperty('--acc');
    accCache = null;
    $('coverPh').hidden = false;
    paintGlass();
  }
});

function refreshBackground(force) {
  const on = state?.settings.mode === 'scene';
  document.body.classList.toggle('dark', state?.settings.theme !== 'flow');
  document.body.classList.toggle('solid', !on);
  if (!on) return;
  const view = window.Flow.viewFrom(state, debug);
  const key = window.Flow.keyOf(view);
  if (!force && key === bgKey) return;
  bgKey = key;
  const w = Math.min(960, SW), h = Math.round((w * SH) / SW);
  const src = document.createElement('canvas');
  src.width = w; src.height = h;
  window.Flow.render(src.getContext('2d'), w, h, view);
  blurred.width = w; blurred.height = h;
  const b = blurred.getContext('2d');
  b.filter = 'blur(14px) saturate(1.45)';
  b.drawImage(src, 0, 0);
  b.filter = 'none';
  paintGlass();
}

const SVG = 'http://www.w3.org/2000/svg';
const COLORS = ['#a9c1ff', '#ffc7a6', '#b6e6cf'];
const REST = 'rgba(255,255,255,.28)';

function duration(secs) {
  const m = Math.floor(secs / 60);
  const h = Math.floor(m / 60);
  if (h) return m % 60 ? `${h} sa ${m % 60} dk` : `${h} sa`;
  return `${m} dk`;
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function arc(svg, r, width, color, start, share, cap) {
  const c = document.createElementNS(SVG, 'circle');
  const len = 2 * Math.PI * r;
  c.setAttribute('cx', 60); c.setAttribute('cy', 60); c.setAttribute('r', r);
  c.setAttribute('fill', 'none');
  c.setAttribute('stroke', color);
  c.setAttribute('stroke-width', width);
  c.setAttribute('stroke-linecap', cap);
  c.setAttribute('stroke-dasharray', `${Math.max(0.01, share) * len} ${len}`);
  c.setAttribute('stroke-dashoffset', String(-start * len));
  c.setAttribute('transform', 'rotate(-90 60 60)');
  svg.append(c);
}

function renderHero(upcoming) {
  const next = upcoming[0];
  $('hero').hidden = !next;
  $('heroEmpty').hidden = !!next;
  if (!next) return;
  $('nextDays').textContent = next.left === 0 ? 'Bugün' : next.left;
  $('nextDays').classList.toggle('word', next.left === 0);
  $('nextDays').classList.toggle('long', next.left >= 100);
  $('nextUnit').textContent = next.left === 0 ? '' : 'gün';
  $('nextName').textContent = next.title;
  const [y, m, d] = next.date.split('-').map(Number);
  $('nextDate').textContent = next.left === 0 && next.hours ? `Bugün ${next.hours}` : new Date(y, m - 1, d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) + (next.hours ? ` · ${next.hours}` : '');
  const ring = $('ring');
  ring.replaceChildren();
  arc(ring, 52, 7, 'rgba(255,255,255,.16)', 0, 1, 'butt');
  arc(ring, 52, 7, next.left <= 7 ? '#ff9a7a' : '#ffd9a0', 0, 1 - Math.min(next.left, 365) / 365, 'round');
  $('more').replaceChildren(...upcoming.slice(1, 3).map((u) => {
    const li = el('li');
    li.append(el('span', '', u.title), el('b', '', u.left === 0 ? (u.time ? `bugün ${u.time}` : 'bugün') : `${u.left} gün`));
    return li;
  }));
}

function renderWeek() {
  const days = state.days || [];
  const max = Math.max(...days.map((d) => d.secs), 1);
  $('bars').replaceChildren(...days.map((d) => {
    const c = el('div', d.today ? 'bar today' : 'bar');
    const fill = el('i');
    fill.style.height = `${Math.max(6, (d.secs / max) * 100)}%`;
    c.append(fill, el('small', '', d.label.slice(0, 2)));
    return c;
  }));
  $('weekTotal').textContent = duration(days.reduce((s, d) => s + d.secs, 0));
}

function renderUsage() {
  const rows = state.today;
  const total = rows.reduce((s, r) => s + r.secs, 0);
  $('total').textContent = duration(total);
  const donut = $('donut');
  donut.replaceChildren();
  arc(donut, 50, 13, 'rgba(255,255,255,.12)', 0, 1, 'butt');
  let at = 0;
  const parts = rows.slice(0, 3).map((r, i) => ({ share: r.secs / (total || 1), color: COLORS[i] }));
  const rest = rows.slice(3).reduce((s, r) => s + r.secs, 0);
  if (rest) parts.push({ share: rest / total, color: REST });
  for (const part of parts) {
    arc(donut, 50, 13, part.color, at + 0.004, Math.max(0.002, part.share - 0.008), 'butt');
    at += part.share;
  }
  $('legend').replaceChildren(...rows.slice(0, 3).map((r, i) => {
    const li = el('li');
    const dot = el('i');
    dot.style.background = COLORS[i];
    li.append(dot, el('span', '', r.name), el('b', '', duration(r.secs)));
    return li;
  }));
}

const ICONS = {
  sun: '<circle cx="24" cy="24" r="9" fill="#ffd477"/><g stroke="#ffd477" stroke-width="3" stroke-linecap="round"><path d="M24 5v5M24 38v5M5 24h5M38 24h5M10.6 10.6l3.5 3.5M33.9 33.9l3.5 3.5M10.6 37.4l3.5-3.5M33.9 14.1l3.5-3.5"/></g>',
  moon: '<path d="M33 31A15 15 0 0 1 19 10a15 15 0 1 0 14 21Z" fill="#dfe6ff" transform="translate(3 3)"/>',
  cloud: '<path d="M14 36a8 8 0 0 1-1-15.9A11 11 0 0 1 34 18a8 8 0 0 1 1 18Z" fill="#eef2ff"/>',
  part: '<circle cx="17" cy="17" r="7" fill="#ffd477"/><path d="M17 38a7 7 0 0 1-.9-13.9A10 10 0 0 1 35 22a7.5 7.5 0 0 1 .7 16Z" fill="#eef2ff"/>',
  rain: '<path d="M14 30a8 8 0 0 1-1-15.9A11 11 0 0 1 34 12a8 8 0 0 1 1 18Z" fill="#dfe6ff"/><path d="M17 35l-2 6M25 35l-2 6M33 35l-2 6" stroke="#9ec4ff" stroke-width="3" stroke-linecap="round"/>',
  snow: '<path d="M14 30a8 8 0 0 1-1-15.9A11 11 0 0 1 34 12a8 8 0 0 1 1 18Z" fill="#dfe6ff"/><g fill="#fff"><circle cx="16" cy="37" r="2"/><circle cx="24" cy="41" r="2"/><circle cx="32" cy="37" r="2"/></g>',
  fog: '<path d="M10 18h28M6 25h36M10 32h28" stroke="#eef2ff" stroke-width="3.4" stroke-linecap="round"/>',
  storm: '<path d="M14 28a8 8 0 0 1-1-15.9A11 11 0 0 1 34 10a8 8 0 0 1 1 18Z" fill="#c7cfea"/><path d="M26 25l-6 10h6l-3 9 9-12h-6l4-7Z" fill="#ffd477"/>',
};

function weatherKind(code, isDay) {
  if (code === 0) return [isDay ? 'sun' : 'moon', 'Açık'];
  if (code <= 2) return [isDay ? 'part' : 'cloud', 'Parçalı bulutlu'];
  if (code === 3) return ['cloud', 'Bulutlu'];
  if (code <= 48) return ['fog', 'Sisli'];
  if (code <= 67) return ['rain', 'Yağmurlu'];
  if (code <= 77) return ['snow', 'Karlı'];
  if (code <= 82) return ['rain', 'Sağanak'];
  if (code <= 86) return ['snow', 'Kar yağışlı'];
  return ['storm', 'Fırtınalı'];
}

function renderWeather() {
  const w = state.weather;
  if (!w) {
    $('wxIcon').innerHTML = '';
    $('wxTemp').textContent = '--°';
    $('wxText').textContent = 'Hava durumu';
    $('wxRange').textContent = 'Bağlantı bekleniyor';
    return;
  }
  const [icon, text] = weatherKind(w.code, w.isDay);
  $('wxIcon').innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${ICONS[icon]}</svg>`;
  $('wxTemp').textContent = `${w.temp}°`;
  $('wxText').textContent = text;
  $('wxRange').textContent = `${w.city} · ${w.min}° / ${w.max}°`;
  // Yağmur satırı (state.rain, store.rainNote): yağıyorsa ne zaman diner, değilse 12 saat içinde ne zaman başlar.
  const r = state.rain;
  const rain = $('wxRain');
  rain.hidden = !r;
  if (r) {
    const word = r.kind === 'kar' ? 'Kar' : 'Yağmur';
    rain.classList.toggle('snow', r.kind === 'kar');
    rain.textContent = r.now ? `${word} yağıyor${r.until ? ` · dinmesi ${r.until}` : ''}`
      : r.mins <= 60 ? `${word} yaklaşıyor · ${r.at}`
        : `${word} ${r.tomorrow ? 'yarın ' : ''}${r.at}${r.p != null ? ` · %${r.p}` : ''}`;
  }
  $('wxDays').replaceChildren(...(w.days || []).map((d) => {
    const [y, m, day] = d.date.split('-').map(Number);
    const li = el('li');
    const ic = el('span');
    ic.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${ICONS[weatherKind(d.code, true)[0]]}</svg>`;
    li.append(el('span', 'dim', new Date(y, m - 1, day).toLocaleDateString('tr-TR', { weekday: 'short' })), ic, el('b', '', `${d.min}° / ${d.max}°`));
    return li;
  }));
}

function meter(id, value, text) {
  $(id).style.width = `${Math.max(3, Math.min(100, value))}%`;
  $(`${id}V`).textContent = text;
}

function renderSystem() {
  const { sys, live, settings } = state;
  meter('ram', sys?.ram || 0, `%${sys?.ram || 0}`);
  meter('disk', sys?.disk || 0, `%${sys?.disk || 0}`);
  // İşlemci sıcaklığı sabit/sahte çıkarsa (live.tempStuck, store.tempTrust) gösterilmez; ekran kartı ayrı okunur.
  const cpuT = live.temp?.value ?? null;
  const gpuT = live.gpuTemp ?? null;
  const t = Math.max(cpuT ?? -1, gpuT ?? -1);
  const why = [];
  if (cpuT != null) why.push(`İşlemci ${Math.round(cpuT)}°C${live.temp.source === 'zone' ? ' (Windows ısı bölgesi, yaklaşık)' : ''}`);
  else if (live.tempStuck) why.push('İşlemci sıcaklığı gösterilmiyor: Windows bu bilgisayarda hiç değişmeyen, yanlış bir değer veriyor');
  if (gpuT != null) why.push(`Ekran kartı ${Math.round(gpuT)}°C`);
  if (cpuT == null) why.push('Gerçek işlemci sıcaklığı için LibreHardwareMonitor açık olmalı');
  $('heatRow').title = why.join(' · ');
  $('cpuV').textContent = `İşlemci %${Math.round(live.cpuTotal || 0)}`;
  $('topApp').textContent = live.top?.[0] ? `En çok güç: ${live.top[0].name} %${Math.round(live.top[0].cpu)}` : 'Ölçülüyor';
  meter('heat', t > 0 ? (t / settings.tempLimit) * 100 : 0, t > 0 ? `${Math.round(t)}°C` : '--');
  $('heat').classList.toggle('hot', t >= settings.tempLimit - 10);
  const up = sys?.uptime || 0;
  const days = Math.floor(up / 86400);
  const upText = up ? `${days ? `${days} gün ` : ''}${duration(up % 86400)} açık` : '';
  const n = state.net;
  const dot = $('netDot');
  dot.className = !n || n.online ? (n?.ms > 150 ? 'slow' : '') : 'off';
  let netText = 'İnternet';
  if (n && !n.online) netText = `Bağlantı yok · ${duration(Math.max(60, (Date.now() - n.since) / 1000))}`;
  else if (n?.ms != null) netText = `${n.ms} ms`;
  $('netText').textContent = [netText, upText].filter(Boolean).join(' · ');
}

const money = (v, digits) => v.toLocaleString('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: digits });

function renderRates() {
  const r = state.rates;
  if (!r) {
    $('fxAge').textContent = '';
    $('fxRows').replaceChildren(el('li', 'none', 'Kurlar yükleniyor'));
    return;
  }
  const rows = [['Dolar', r.usd, 2], ['Euro', r.eur, 2], ['Gram altın', r.gold, 0]].filter(([, x]) => x);
  $('fxRows').replaceChildren(...rows.map(([name, x, digits]) => {
    const li = el('li');
    const ch = el('small', x.ch > 0 ? 'up' : x.ch < 0 ? 'down' : 'dim', `${x.ch > 0 ? '▲' : x.ch < 0 ? '▼' : '•'} %${money(Math.abs(x.ch), 2)}`);
    li.append(el('span', '', name), el('b', '', `${money(x.v, digits)} ₺`), ch);
    return li;
  }));
  $('fxAge').textContent = new Date(r.at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

// Kısayollar: simgeler ayrı kanaldan gelir (durum saniyede birkaç kez gider, simgeler büyük).
let linksKey = null;
let linkIcons = {};
window.masa.onShortcutIcons?.((map) => { linkIcons = map || {}; linksKey = null; if (state) renderLinks(); });
function renderLinks() {
  if (linkDrag) return; // sürüklerken liste yeniden kurulmaz
  const max = state.shortcutMax || 8;
  const key = JSON.stringify([state.shortcuts.map((s) => [s.id, s.name, (linkIcons[s.id] || '').length]), max]);
  if (key === linksKey) return;
  linksKey = key;
  const tiles = state.shortcuts.map((s) => {
    const b = el('button', 'tile');
    b.type = 'button';
    b.title = `${s.name} · sürükleyerek yerini değiştir`;
    b.dataset.id = s.id;
    const icon = linkIcons[s.id];
    if (icon) {
      const img = document.createElement('img');
      img.src = icon;
      img.alt = '';
      img.draggable = false;
      b.append(img);
    } else b.append(el('span', 'ph', s.kind === 'folder' ? '▤' : s.name.slice(0, 1).toUpperCase()));
    b.append(el('small', '', s.name));
    b.addEventListener('click', () => { if (!linkMoved) window.masa.openShortcut(s.id); });
    b.addEventListener('contextmenu', (e) => { e.preventDefault(); window.masa.shortcutMenu(s.id); });
    b.addEventListener('pointerdown', (e) => linkDown(e, b));
    return b;
  });
  if (tiles.length < max) {
    const add = el('button', 'tile add');
    add.type = 'button';
    add.title = 'Kısayol ekle (ya da masaüstünden buraya sürükle)';
    add.append(el('span', 'ph', '+'), el('small', '', 'Ekle'));
    add.addEventListener('click', () => window.masa.addShortcut());
    tiles.push(add);
  }
  $('tiles').replaceChildren(...tiles);
}

// Sürükleyerek sıralama (iPhone ana ekranı gibi): kutucuk imleci yaylı izler, diğerleri yeni yerine kayar (FLIP),
// bırakınca yerine oturur. 5 px'ten az kıpırdama tıklamadır. Sıra ana sürece kimlik listesi olarak gider.
const EASE = 'cubic-bezier(.32, .72, 0, 1)';
let linkDrag = null;
let linkMoved = false;
const linkTiles = () => [...$('tiles').querySelectorAll('.tile[data-id]')];
function flipTiles(before) {
  for (const [t, r] of before) {
    if (t === linkDrag?.tile) continue;
    const n = t.getBoundingClientRect();
    const dx = r.left - n.left, dy = r.top - n.top;
    if (!dx && !dy) continue;
    t.getAnimations().forEach((a) => { if (a.id === 'flip') a.cancel(); });
    t.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 380, easing: EASE, id: 'flip' });
  }
}
// Kutucuğun dönüşümsüz (yerleşik) konumu: offsetLeft/Top transform'dan etkilenmez.
const homeOf = (t) => ({ x: t.offsetLeft, y: t.offsetTop });
function paintDrag(d) { d.tile.style.transform = `translate(${d.x.toFixed(1)}px, ${d.y.toFixed(1)}px) scale(1.12)`; }
function linkDown(e, tile) {
  if (e.button !== 0) return;
  linkMoved = false;
  const h = homeOf(tile);
  linkDrag = { tile, sx: e.clientX, sy: e.clientY, hx: h.x, hy: h.y, x: 0, y: 0, tx: 0, ty: 0, on: false, raf: 0, lastMove: 0 };
  // Dinleyiciler pencerede: sıralama sırasında kutucuk DOM'da yer değiştirince (insertBefore) imleç yakalaması düşer;
  // kutucuğa bağlı pointerup o zaman imleç kutucuğun dışındayken hiç gelmiyor, yeni sıra kaydedilmiyordu.
  tile.setPointerCapture(e.pointerId);
  window.addEventListener('pointermove', linkMove);
  window.addEventListener('pointerup', linkUp);
  window.addEventListener('pointercancel', linkUp);
}
function linkFollow() {
  const d = linkDrag;
  if (!d?.on) return;
  d.x += (d.tx - d.x) * 0.38;
  d.y += (d.ty - d.y) * 0.38;
  paintDrag(d);
  d.raf = requestAnimationFrame(linkFollow);
}
function linkMove(e) {
  const d = linkDrag;
  if (!d) return;
  if (!d.on) {
    if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5) return;
    d.on = true;
    linkMoved = true;
    d.tile.classList.add('lifting');
    $('tiles').classList.add('sorting');
    d.raf = requestAnimationFrame(linkFollow);
  }
  // İmlecin başlangıçtan kayması, kutucuğun o anki yerleşik yerine göre.
  const h = homeOf(d.tile);
  d.tx = e.clientX - d.sx - (h.x - d.hx);
  d.ty = e.clientY - d.sy - (h.y - d.hy);
  // Hedef: imlecin altındaki kutucuk (Ekle hariç). Karar en çok 140 ms'de bir değişir, kayan kutucuklar sekmesin.
  const now = performance.now();
  if (now - d.lastMove < 140) return;
  const tiles = linkTiles();
  const over = tiles.find((t) => {
    if (t === d.tile) return false;
    const r = t.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  });
  if (!over) return;
  const before = new Map(tiles.map((t) => [t, t.getBoundingClientRect()]));
  const from = tiles.indexOf(d.tile), to = tiles.indexOf(over);
  const h0 = homeOf(d.tile);
  over.parentNode.insertBefore(d.tile, from < to ? over.nextSibling : over);
  // Taşınan kutucuk ekranda yerinde kalsın: yerleşik yerindeki fark kaymaya eklenir.
  const h1 = homeOf(d.tile);
  d.x -= h1.x - h0.x; d.y -= h1.y - h0.y;
  d.tx -= h1.x - h0.x; d.ty -= h1.y - h0.y;
  paintDrag(d);
  flipTiles(before);
  d.lastMove = now;
}
function linkUp() {
  const d = linkDrag;
  if (!d) return;
  window.removeEventListener('pointermove', linkMove);
  window.removeEventListener('pointerup', linkUp);
  window.removeEventListener('pointercancel', linkUp);
  cancelAnimationFrame(d.raf);
  linkDrag = null;
  if (!d.on) return;
  const from = d.tile.style.transform;
  d.tile.style.transform = '';
  d.tile.classList.remove('lifting');
  d.tile.animate([{ transform: from }, { transform: 'none' }], { duration: 420, easing: EASE });
  $('tiles').classList.remove('sorting');
  const ids = linkTiles().map((t) => t.dataset.id);
  if (ids.join() !== state.shortcuts.map((s) => s.id).join()) window.masa.orderShortcuts(ids);
  setTimeout(() => { linkMoved = false; }, 0); // bırakmanın ardından gelen tıklama kısayolu açmasın
}

// Masaüstünden / Gezgin'den karta sürüklenen dosya ve kısayollar eklenir.
{
  const card = document.querySelector('.links');
  const over = (e) => {
    if (![...(e.dataTransfer?.types || [])].includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'link';
    card.classList.add('dropping');
  };
  card.addEventListener('dragenter', over);
  card.addEventListener('dragover', over);
  card.addEventListener('dragleave', (e) => { if (!card.contains(e.relatedTarget)) card.classList.remove('dropping'); });
  card.addEventListener('drop', (e) => {
    e.preventDefault();
    card.classList.remove('dropping');
    if (e.dataTransfer?.files?.length) window.masa.dropShortcuts(e.dataTransfer.files);
  });
  // Pencerenin başka yerine bırakılan dosya sayfayı açmaya çalışmasın.
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', (e) => e.preventDefault());
}

const clock = (secs) => `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;

function renderFocus() {
  const f = state?.focus;
  const card = $('focusCard');
  const show = !!f && f.phase !== 'idle' && !f.view; // sarkan saat ya da tam ekran varken gizli
  if (card.hidden === show) { card.hidden = !show; fit(); publishRects(); }
  if (!show) return;
  const done = f.phase === 'done';
  const left = done ? 0 : f.running ? Math.max(0, Math.ceil((f.endsAt - Date.now()) / 1000)) : f.left;
  $('focusPhase').textContent = done ? 'Süre doldu' : f.phase === 'work' ? 'Odak' : 'Mola';
  $('focusLeft').textContent = clock(left);
  $('focusBar').style.width = `${Math.max(1, (1 - left / (f.total || 1)) * 100)}%`;
  card.classList.toggle('rest', f.phase === 'break');
  card.classList.toggle('paused', !f.running);
  const t = f.today;
  $('focusNote').textContent = `${done ? 'Yeni tur için tıkla' : f.running ? 'Duraklatmak için tıkla' : 'Duraklatıldı · devam için tıkla'}${t.count ? ` · bugün ${t.count} tur` : ''}`;
}

const mmss = (s) => {
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};
const PLAY = 'M8 5.5v13l10.5-6.5Z';
const PAUSE = 'M7 5h3.6v14H7Zm6.4 0H17v14h-3.6Z';

// Şarkı geçişinde bilgi birkaç saniye boş gelebilir: kart gizlenmez (diğer kartlar zıplamasın).
const GRACE_MS = 6000;
let lastMedia = null, lostAt = 0;
window.masaShownMedia = null;
function shownMedia() {
  const m = state?.media;
  if (m && m.title) { lastMedia = m; lostAt = 0; return m; }
  if (!lastMedia || state?.settings.music === false) return null;
  if (!lostAt) lostAt = Date.now();
  if (Date.now() - lostAt < GRACE_MS) return { ...lastMedia, status: 'Changing' };
  lastMedia = null;
  return null;
}

function renderMusic() {
  const m = shownMedia();
  window.masaShownMedia = m;
  const card = $('music');
  const show = !!(m && m.title);
  if (card.hidden === show) { card.hidden = !show; fit(); publishRects(); }
  if (!show) { renderLyrics(); return; }
  const playing = m.status === 'Playing';
  card.classList.toggle('paused', !playing);
  if (!playing && level) { level = 0; setGlow(0); drawEq(); }
  $('mState').textContent = m.status === 'Changing' ? 'Sıradaki şarkı…' : playing ? 'Şimdi çalıyor' : 'Duraklatıldı';
  if ($('mTitle').textContent !== m.title) { if ($('mTitle').textContent) swap('mText'); drawEq(); }
  $('mTitle').textContent = m.title;
  $('mArtist').textContent = m.artist || m.album || '';
  $('mPlayIcon').setAttribute('d', playing ? PAUSE : PLAY);
  const pos = Math.min(m.dur || Infinity, m.pos + (playing ? (Date.now() - m.at) / 1000 : 0));
  const timed = m.dur > 0;
  $('mBarBox').hidden = !timed;
  $('mPos').textContent = timed ? mmss(pos) : '';
  $('mDur').textContent = timed ? mmss(m.dur) : '';
  if (timed) $('mFill').style.width = `${Math.min(100, (pos / m.dur) * 100)}%`;
}

// Ses göstergesi: Windows'un gerçek çıkış seviyesi saniyede 20 kez gelir.
// Tek bir seviye var; çubuklar ona kendi küçük rastgele yürüyüşleriyle eşlik eder.
let level = 0;
const walk = Array.from({ length: 7 }, () => Math.random());
// Göstergenin boyu her seviyede ölçülmez: kart boyu değişince (ResizeObserver) yeniden.
let eqBox = null;
new ResizeObserver(() => { eqBox = null; }).observe($('eq'));
function drawEq() {
  const c = $('eq');
  if (!eqBox) { const b = c.getBoundingClientRect(); eqBox = { width: b.width, height: b.height }; }
  const r = eqBox;
  if (!r.width) return;
  const dpr = devicePixelRatio;
  if (c.width !== Math.round(r.width * dpr)) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); }
  const x = c.getContext('2d');
  x.clearRect(0, 0, c.width, c.height);
  const acc = accNow() || '200, 210, 255';
  const n = walk.length, gap = c.width * 0.07, w = (c.width - gap * (n - 1)) / n;
  for (let i = 0; i < n; i++) {
    const h = Math.max(w, c.height * Math.min(1, level * (0.3 + 0.7 * walk[i])));
    x.fillStyle = `rgba(${acc}, ${0.55 + 0.45 * walk[i] * level})`;
    x.beginPath();
    x.roundRect(i * (w + gap), (c.height - h) / 2, w, h, w / 2);
    x.fill();
  }
}
// Kapağın ritimle parlayan gölgesi (scene.css .cover --lv): değişken yalnız kapak kutusuna yazılır (bütün müzik
// kartının stili yeniden hesaplanmasın) ve gözle görülmeyecek kadar küçük değişimlerde yazılmaz.
let glowLv = -1;
function setGlow(v) {
  const q = Math.round(v * 50) / 50;
  if (q === glowLv) return;
  glowLv = q;
  $('coverBox').style.setProperty('--lv', String(q));
}
window.masa.onLevel((v) => {
  if (state?.media?.status !== 'Playing' || dormant() || $('music').hidden) return;
  const target = Math.min(1, Math.sqrt(Math.max(0, v)) * 1.08);
  level = target > level ? level + (target - level) * 0.6 : level * 0.84 + target * 0.16;
  for (let i = 0; i < walk.length; i++) walk[i] = Math.min(1, Math.max(0.05, walk[i] + (Math.random() - 0.5) * 0.55));
  setGlow(level);
  window.masaLevel = level;
  drawEq();
});

function mediaDo(what) {
  window.masa.media(what);
  // İleri/geri: yeni şarkı gelene kadar kart yerinde kalır.
  if ((what === 'next' || what === 'prev') && state?.media) {
    lastMedia = { ...state.media };
    state.media = { ...state.media, status: 'Changing' };
    renderMusic();
    return;
  }
  // Anında tepki: oynat/duraklat simgesini yardımcı onaylamadan çevir.
  if (what === 'toggle' && state?.media) {
    const m = state.media;
    const playing = m.status === 'Playing';
    m.pos = Math.min(m.dur || Infinity, m.pos + (playing ? (Date.now() - m.at) / 1000 : 0));
    m.at = Date.now();
    m.status = playing ? 'Paused' : 'Playing';
    renderMusic();
  }
}
// Şarkı sözleri: ana süreç şarkı başına bir kez { key, lines } gönderir. O anki satır konumdan bulunur;
// söylenen kısım CSS geçişiyle dolar, her karede JS çalışmaz.
const LEAD = 0.3; // Windows'un bildirdiği konum biraz geride kalır: satır bir tık erken gelsin.
const PENDING_MS = 8000;
let lyrics = null, lyShown = '', lyArm = '', lyPendingAt = 0;
window.masaLyric = '';
window.masa.onLyrics((l) => { lyrics = l; renderLyrics(); });
const songKey = (m) => `${m.title}|${m.artist || ''}`;

function lineAt(lines, pos) {
  let lo = 0, hi = lines.length - 1, at = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].t <= pos) { at = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return at;
}

function setLyricBox(show) {
  if ($('lyric').hidden !== show) return;
  $('lyric').hidden = !show;
  if (!show) { lyShown = ''; lyArm = ''; }
  fit();
  publishRects();
}

function setLines(id, now, next) {
  if (id === lyShown) return;
  lyShown = id;
  lyArm = '';
  const a = $('lyNow'), b = $('lyNext');
  a.textContent = now || '♪';
  a.classList.toggle('gap', !now);
  b.textContent = next || '';
  a.style.transition = 'none';
  a.style.setProperty('--p', '0%');
  // Uzun satır kart genişliğine sığana kadar küçülür (en fazla %30).
  a.style.fontSize = '';
  const room = $('lyric').clientWidth;
  if (room && a.scrollWidth > room) a.style.fontSize = `${Math.max(0.73, (1.04 * room) / a.scrollWidth).toFixed(3)}em`;
  for (const n of [a, b]) { n.classList.remove('in'); void n.offsetWidth; n.classList.add('in'); }
}

function renderLyrics() {
  const m = window.masaShownMedia;
  const on = state?.settings.lyrics !== false && state?.settings.music !== false;
  if (!m || !m.title || !on || !(m.dur > 0)) { lyPendingAt = 0; setLyricBox(false); return; }
  const key = songKey(m);
  if (!lyrics || lyrics.key !== key) {
    // Yeni şarkının sözleri yolda: satır hemen kapanmaz, kart zıplamasın.
    if (!$('lyric').hidden) {
      if (!lyPendingAt) lyPendingAt = Date.now();
      if (Date.now() - lyPendingAt < PENDING_MS) { setLines(`${key}#wait`, '', ''); return; }
    }
    lyPendingAt = 0;
    setLyricBox(false);
    return;
  }
  lyPendingAt = 0;
  const lines = lyrics.lines;
  if (!lines || !lines.length) { setLyricBox(false); return; }
  setLyricBox(true);
  const playing = m.status === 'Playing';
  const pos = Math.min(m.dur, m.pos + (playing ? (Date.now() - m.at) / 1000 : 0)) + LEAD;
  const i = lineAt(lines, pos);
  const cur = i >= 0 ? lines[i] : null;
  const next = lines.slice(i + 1).find((l) => l.text);
  const id = `${key}#${i}`;
  setLines(id, cur?.text || '', next?.text || '');
  if (cur?.text) window.masaLyric = id;
  if (!cur?.text) return;
  // Dolum süresi: satırın söylenme süresi tahmini (uzunluğa göre), sonraki satıra kadar olan süreyi aşmaz.
  const end = lines[i + 1]?.t ?? m.dur;
  const span = Math.max(0.6, Math.min((end - cur.t) * 0.95, 0.5 + cur.text.length * 0.085));
  const p = Math.min(1, Math.max(0, (pos - cur.t) / span));
  const arm = `${id}|${playing}|${m.at}`;
  if (arm === lyArm) return;
  lyArm = arm;
  const a = $('lyNow');
  a.style.transition = 'none';
  a.style.setProperty('--p', `${(p * 100).toFixed(1)}%`);
  if (playing && p < 1) {
    void a.offsetWidth;
    a.style.transition = `--p ${((1 - p) * span).toFixed(2)}s linear`;
    a.style.setProperty('--p', '100%');
  }
}
// Şarkı sözü akışı: bir sonraki satırın başladığı ana göre kurulur (satır içi dolum CSS geçişiyle). Çalmıyorken ya
// da söz yokken saniyede bir bakılır; kartlar görünmezken hiç. Şarkı değişimi, ileri sarma, duraklatma (durum
// güncellemesi) ve görünür olunca kickLyrics yeniden eşitler.
let lyricTimer = null;
function lyricDelay() {
  const m = window.masaShownMedia;
  const lines = lyrics?.lines;
  if (!lines?.length || !m || m.status !== 'Playing' || $('lyric').hidden || lyrics.key !== songKey(m)) return 1000;
  const pos = Math.min(m.dur, m.pos + (Date.now() - m.at) / 1000) + LEAD;
  const next = lines[lineAt(lines, pos) + 1];
  if (!next) return 1000;
  return Math.max(40, Math.min(1000, (next.t - pos) * 1000 + 25));
}
function lyricTick() {
  clearTimeout(lyricTimer);
  lyricTimer = null;
  if (dormant()) return;
  if (!$('music').hidden) renderLyrics();
  lyricTimer = setTimeout(lyricTick, lyricDelay());
}
const kickLyrics = () => lyricTick();
lyricTick();

$('mPlay').addEventListener('click', () => mediaDo('toggle'));
$('mPrev').addEventListener('click', () => mediaDo('prev'));
$('mNext').addEventListener('click', () => mediaDo('next'));

// Oda kapalıysa yerine eski saat ve "Bu hafta" kartları döner; ayar düğmesi saate geri taşınır.
// Yükseklik em cinsinden (Kartlar → Pixel oda → Yükseklik); 13em'den uzun kartta pikseller büyümez, sahne uzar.
function renderPixel() {
  const on = state.settings.pixel !== false;
  const h = `${Math.min(26, Math.max(10, Number(state.settings.pixelH) || 13))}em`;
  let moved = false;
  if ($('pix').style.getPropertyValue('--room-h') !== h) { $('pix').style.setProperty('--room-h', h); moved = true; }
  const wide = state.settings.pixelWidth || 'yan';
  if ($('pix').dataset.wide !== wide) { $('pix').dataset.wide = wide; moved = true; }
  const frame = state.settings.pixelFrame || 'cam';
  if ($('pix').dataset.frame !== frame) { $('pix').dataset.frame = frame; moved = true; }
  if ($('pix').hidden === on) {
    $('pix').hidden = !on;
    document.querySelector('.glass.date').hidden = on;
    document.querySelector('.glass.week').hidden = on;
    (on ? $('pix') : document.querySelector('.glass.date')).append($('open'), $('hole'));
    moved = true;
  }
  if (moved) { fit(); paintGlass(); publishRects(); }
  if (on) room?.wake();
}

const room = window.PixelRoom.start($('pixCanvas'), () => {
  const acc = accNow();
  const media = window.masaShownMedia;
  const cover = media && coverImg.naturalWidth ? coverImg : null;
  return { state: state && { ...state, media }, level: window.masaLevel || 0, acc: acc ? acc.split(',').map(Number) : null, cover, lyric: window.masaLyric, matchDay: matchDay(), cheer, focusScene: focusMood(), room: state?.room || null };
}, { feed: () => window.masa.feedCat(), party: () => window.masa.weekParty(), calendar: () => { if (!(state?.settings?.hidden || []).includes('dini')) openCal(); } }, { sleeping: () => dormant() || $('pix').hidden, motion: () => state?.settings?.pixelMotion || 'dongu' });

// Seçili takımların bugünkü maçları: ana süreç listeyi (logolarla) yalnızca değişince gönderir.
let matchList = [];
let upcomingMatch = null;
let matchKey = null;
// Son gol: odadaki kedi kutlar. Yalnız seçili takımın golü, sayfa yeniden yüklenince eski gol yeniden kutlanmaz.
let cheer = null;
const seenGoals = new Set();
const GOAL_FRESH_MS = 90000;
const GOAL_SHOW_MS = 12000;

function noticeGoals() {
  for (const m of matchList) {
    if (!m.goal) continue;
    const key = `${m.id}:${m.goal.at}`;
    if (seenGoals.has(key)) continue;
    seenGoals.add(key);
    if (Date.now() - m.goal.at > GOAL_FRESH_MS) continue;
    const team = m.goal.sides.map((s) => m[s]).find((t) => t.big);
    if (team) { cheer = { key, at: m.goal.at, colors: team.colors || null }; window.Mascot?.goal(); }
  }
}

// Maç günü: seçili takımın maçı bitip bir saat geçene kadar odada flama; milli maçta bayrak da çıkar.
function matchDay() {
  if (state?.settings.matches === false) return null;
  const now = Date.now();
  const on = matchList.filter((m) => (m.home.big || m.away.big) && !['STATUS_POSTPONED', 'STATUS_CANCELED'].includes(m.status)
    && (m.state !== 'post' || now - (m.endedAt || m.at + 2 * 3600000) < 3600000));
  if (!on.length) return null;
  const milli = on.find((m) => m.home.id === '465' || m.away.id === '465');
  const m = milli || on[0];
  const team = milli ? (m.home.id === '465' ? m.home : m.away) : (m.home.big ? m.home : m.away);
  return { colors: team.colors || null, flag: !!milli };
}

window.masa.onMatches((list) => { matchList = Array.isArray(list) ? list : []; window.Mascot?.matches(matchList); noticeGoals(); renderMatches(); });
window.masa.onNextMatch((m) => { upcomingMatch = m || null; renderMatches(); });

function crest(t) {
  const c = el('span', 'crest');
  if (t.logo) {
    const img = document.createElement('img');
    img.src = t.logo;
    img.alt = '';
    c.append(img);
  } else c.append(el('span', '', t.name.slice(0, 3).toUpperCase()));
  return c;
}

// Maçın sağ üstteki durumu: başlamadıysa boş (saat sağda büyük), canlıysa dakika, bitince "Maç sonu".
function matchState(m) {
  if (m.status === 'STATUS_POSTPONED') return ['', 'Ertelendi'];
  if (m.status === 'STATUS_CANCELED') return ['', 'İptal'];
  if (m.state === 'in') {
    const ht = m.status === 'STATUS_HALFTIME' || /^HT$/i.test(m.detail);
    return ['live', ht ? 'Devre arası' : m.clock && m.clock !== "0'" ? m.clock : 'Canlı'];
  }
  if (m.state === 'post') return ['', /pen/i.test(m.detail) ? 'Penaltılarla bitti' : /aet/i.test(m.detail) ? 'Uzatmalarda bitti' : 'Maç sonu'];
  return ['', ''];
}

// Maçın günü: "Bugün", "Yarın", hafta içindeyse gün adı, daha uzaksa "21 Kasım".
function matchDayText(ms) {
  const d = new Date(ms), now = new Date();
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(d) - day(now)) / 86400000);
  if (diff === 0) return 'Bugün';
  if (diff === 1) return 'Yarın';
  if (diff === -1) return 'Dün';
  return d.toLocaleDateString('tr-TR', diff > 1 && diff < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long' });
}

function matchRow(m) {
  const li = el('li');
  const [cls, text] = matchState(m);
  const head = el('p', 'mx-head');
  head.append(el('span', '', m.comp || 'Maç'));
  if (text) head.append(el('span', cls, text));
  li.append(head);
  const scored = m.state !== 'pre' && m.home.score != null && m.away.score != null;
  if (m.state === 'in') li.classList.add('mx-live-row');
  const h = Number(m.home.score), a = Number(m.away.score);
  const goal = m.goal && Date.now() - m.goal.at < GOAL_SHOW_MS ? m.goal.sides : [];
  [[m.home, h > a, 'home'], [m.away, a > h, 'away']].forEach(([t, win, side], i) => {
    const n = el('span', t.big ? 'mx-name big' : 'mx-name', t.name);
    const c = crest(t);
    c.style.gridRow = n.style.gridRow = String(i + 2);
    const hit = goal.includes(side);
    if (hit) n.append(el('span', 'mx-goal', 'GOL'));
    li.append(c, n);
    if (scored) {
      const s = el('b', `${win && m.state === 'post' ? 'mx-score win' : 'mx-score'}${hit ? ' hit' : ''}`, t.score);
      s.style.gridRow = String(i + 2);
      li.append(s);
    }
  });
  if (!scored) {
    // Saatin altında maçın günü: kartta bugünün maçları da sıradaki maç da hangi gün oynandığını söyler.
    const t = el('b', 'mx-time', new Date(m.at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }));
    t.append(el('small', 'mx-day', matchDayText(m.at)));
    li.append(t);
  }
  li.title = `${m.home.name} - ${m.away.name}${m.comp ? ` · ${m.comp}` : ''}`;
  return li;
}

function renderMatches() {
  const on = state?.settings.matches !== false;
  const list = on ? matchList : [];
  // Bugün oynanacak ya da süren maç yoksa sıradaki maç gösterilir.
  const next = on && !list.some((m) => m.state !== 'post') ? upcomingMatch : null;
  const card = $('matches');
  const empty = !list.length && !next;
  const toggled = card.hidden !== empty;
  if (toggled) card.hidden = empty;
  const key = JSON.stringify([list.map((m) => [m.id, m.state, m.home.score, m.away.score, m.clock, m.status, !!m.home.logo, !!m.away.logo, m.goal?.at, matchDayText(m.at)]),
    next && [next.id, matchDayText(next.at), !!next.home.logo, !!next.away.logo]]);
  if (key === matchKey && !toggled) return;
  matchKey = key;
  $('mxTitle').textContent = list.length ? 'Bugünün maçları' : 'Sıradaki maç';
  $('mxCount').textContent = list.length > 1 ? `${list.length} maç` : '';
  const rows = list.map((m) => matchRow(m));
  if (next) {
    const row = matchRow(next);
    if (list.length) row.classList.add('mx-next');
    rows.push(row);
  }
  const ul = $('mxList');
  const top = ul.scrollTop;
  ul.replaceChildren(...rows);
  fitMatchList();
  ul.scrollTop = top;
  markMatchEnd(ul);
  paintGlass();
  publishRects();
}

// Çok takım seçilince maç kartı uzamasın: ilk MX_SHOW maç görünür, gerisi kartın içinde tekerlekle kaydırılır.
// Sınır em cinsinden (yan sütun ölçeği --as değişse de doğru kalır); üçüncü maçın başı az görünür ki aşağıda devamı
// olduğu anlaşılsın, alt kenar solar.
function fitMatchList() {
  const MX_SHOW = 2;
  const ul = $('mxList');
  const items = ul.children;
  ul.classList.remove('mx-scroll');
  ul.style.removeProperty('--mx-h');
  if (items.length <= MX_SHOW || $('matches').hidden) return;
  const fs = parseFloat(getComputedStyle(ul).fontSize) || 16;
  const cut = items[MX_SHOW].getBoundingClientRect().top - ul.getBoundingClientRect().top;
  if (!(cut > 0)) return; // kart henüz çizilmemiş (gizli sütun): bir sonraki çizimde ölçülür
  ul.style.setProperty('--mx-h', `${(cut / fs + 1.7).toFixed(2)}em`);
  ul.classList.add('mx-scroll');
}
// Masaüstü kartı odak almadan da tekerleği alsın; en sona gelince alttaki solma kalkar.
$('mxList').addEventListener('wheel', (e) => {
  const ul = e.currentTarget;
  if (!ul.classList.contains('mx-scroll')) return;
  e.preventDefault();
  ul.scrollTop += e.deltaY;
}, { passive: false });
$('mxList').addEventListener('scroll', (e) => markMatchEnd(e.currentTarget));
function markMatchEnd(ul) { ul.classList.toggle('mx-end', ul.scrollTop + ul.clientHeight >= ul.scrollHeight - 2); }

// Oyun fırsatları: Epic'in bedava oyunları (şimdi / sıradaki saate göre burada ayrılır) + Steam indirimleri.
let dealData = null;
let dealKey = null;
window.masa.onDeals((d) => { dealData = d; renderDeals(); });

// ── Etkinlikler (etkinliktürkiye.com) ──
// 14 günlük şerit: etkinlik başlayan günlerde kategori renginde nokta; güne tıklayınca liste o gün başlayan ya da son
// başvurusu o gün olanlara süzülür, yine tıklayınca hepsi. Liste: önce başlamamışlar (yakından uzağa), yer kalırsa
// sürenler. Son başvuru 7 günden yakınsa uyarı. Satıra tıklayınca sitenin etkinlik sayfası açılır.
const ETK_COLORS = { teknoloji: '#7dd3fc', yarisman: '#fbbf24', egitim: '#c4b5fd', kultur: '#f9a8d4', diger: '#cbd5e1' };
const ETK_NAMES = { teknoloji: 'Teknoloji', yarisman: 'Yarışma', egitim: 'Eğitim', kultur: 'Kültür', diger: 'Diğer' };
const ETK_MAX = 4;
let etkData = null, etkKey = '', etkPick = '';
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const ymdDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dayDiff = (a, b) => Math.round((ymdDate(a) - ymdDate(b)) / 86400000);
const shortMonth = (s) => ymdDate(s).toLocaleDateString('tr-TR', { month: 'short' }).replace('.', '');
function etkDue(e, today) {
  if (!e.deadline || e.deadline < today) return null;
  const n = dayDiff(e.deadline, today);
  if (n > 7) return null;
  return el('span', n === 0 ? 'etk-due now' : 'etk-due', n === 0 ? 'son başvuru bugün' : n === 1 ? 'son başvuru yarın' : `başvuru ${n} gün`);
}
function etkRow(e, today) {
  const li = el('li');
  li.style.setProperty('--c', ETK_COLORS[e.cat]);
  const day = el('div', 'etk-day');
  const live = e.start < today;
  day.append(el('b', '', live ? '•' : String(ymdDate(e.start).getDate())), el('small', '', live ? 'devam' : e.start === today ? 'bugün' : shortMonth(e.start)));
  const txt = el('div', 'etk-txt');
  const sub = [];
  if (e.end !== e.start) sub.push(live ? `bitiş ${ymdDate(e.end).getDate()} ${shortMonth(e.end)}` : `${ymdDate(e.start).getDate()}–${ymdDate(e.end).getDate()} ${shortMonth(e.end)}`);
  if (e.place) sub.push(e.place);
  const small = el('small');
  small.append(el('span', 'etk-cat', ETK_NAMES[e.cat]), ...sub.map((s) => el('span', '', `· ${s}`)));
  if (e.paid) small.append(el('span', '', '· ücretli'));
  const due = etkDue(e, today);
  if (due) small.append(due);
  txt.append(el('b', '', e.title), small);
  // Yıldız: tıklayınca etkinlik kartta hep başta durur (yıldızsızlarda yalnız üstüne gelince görünür).
  const star = el('button', `etk-star${e.star ? ' on' : ''}`, e.star ? '★' : '☆');
  star.type = 'button';
  star.title = e.star ? 'Yıldızı kaldır' : 'Yıldızla: hep başta dursun';
  star.addEventListener('click', (ev) => { ev.stopPropagation(); window.masa.starEtkinlik?.(e.id); });
  li.append(day, txt, star);
  if (e.star) li.classList.add('starred');
  li.title = `${e.title} · sitede aç`;
  li.addEventListener('click', () => window.masa.openEtkinlik(e.id));
  return li;
}
function renderEtkinlik() {
  const card = $('etkinlik');
  const off = (state?.settings.hidden || []).includes('etkinlik');
  const list = off ? null : etkData;
  const today = ymd(new Date());
  const key = JSON.stringify([list, today, etkPick]);
  if (key === etkKey) return;
  etkKey = key;
  const wasHidden = card.hidden;
  card.hidden = !list;
  if (wasHidden !== card.hidden) requestAnimationFrame(() => { fitAside(); publishRects(); });
  if (!list) return;
  // 14 günlük şerit.
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return ymd(d); });
  $('etkCal').replaceChildren(...days.map((k, i) => {
    const d = ymdDate(k), starts = list.filter((e) => e.start === k), dues = list.filter((e) => e.deadline === k);
    const b = el('button');
    b.type = 'button';
    b.className = [k === today && 'today', k === etkPick && 'on', dues.length && 'end', i >= 7 && 'w2'].filter(Boolean).join(' ');
    const dots = el('i');
    dots.append(...starts.slice(0, 3).map((e) => { const s = el('span'); s.style.setProperty('--c', ETK_COLORS[e.cat]); return s; }));
    b.append(el('small', '', ['Pz', 'Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct'][d.getDay()]), el('b', '', String(d.getDate())), dots);
    const parts = [starts.length && `${starts.length} etkinlik başlıyor`, dues.length && `${dues.length} son başvuru`].filter(Boolean);
    b.title = `${d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' })}${parts.length ? ` · ${parts.join(', ')}` : ''}`;
    b.addEventListener('click', () => { etkPick = etkPick === k ? '' : k; renderEtkinlik(); });
    return b;
  }));
  // Liste: seçili gün ya da yaklaşanlar.
  let rows;
  if (etkPick) rows = list.filter((e) => e.start === etkPick || e.deadline === etkPick);
  else {
    const starred = list.filter((e) => e.star);
    const soon = list.filter((e) => !e.star && e.start >= today);
    const running = list.filter((e) => !e.star && e.start < today).sort((a, b) => a.end.localeCompare(b.end));
    rows = [...starred, ...soon, ...running].slice(0, Math.max(ETK_MAX, starred.length));
  }
  const week = days[6];
  const thisWeek = list.filter((e) => e.start >= today && e.start <= week).length;
  $('etkHead').textContent = etkPick ? ymdDate(etkPick).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' }) : 'Etkinlikler';
  $('etkSum').textContent = etkPick ? (rows.length ? `${rows.length}` : '') : thisWeek ? `bu hafta ${thisWeek}` : '';
  $('etkList').replaceChildren(...(rows.length ? rows.slice(0, 6).map((e) => etkRow(e, today)) : [el('li', 'etk-empty', etkPick ? 'O gün başlayan etkinlik yok.' : 'Yaklaşan etkinlik yok.')]));
  requestAnimationFrame(() => { fitAside(); publishRects(); });
}
window.masa.onEtkinlik?.((d) => { etkData = d; renderEtkinlik(); });
$('etkMore').addEventListener('click', () => window.masa.openEtkinlik('site'));

// ── Yemekhane (KYK, kykyemek.com) ──
// Bugün ve yarın; iki öğün alt alta. Sıradaki öğün vurgulanır (11:00'den önce kahvaltı, sonra akşam yemeği), geçen
// öğün soluk. 22:00'den sonra kart kendiliğinden yarını gösterir; Bugün/Yarın düğmesiyle değişir.
const KYK_MEALS = [['breakfast', 'Kahvaltı'], ['dinner', 'Akşam yemeği']];
let kykData = null, kykKey = '', kykPick = null;
function kykItem(text) {
  const li = el('li');
  text.split(' / ').forEach((part, i) => { if (i) li.append(el('span', 'kyk-or', ' / ')); li.append(document.createTextNode(part)); });
  return li;
}
function renderKyk() {
  const card = $('yemek');
  const s = state?.settings;
  const off = !s?.kyk || (s.hidden || []).includes('yemek');
  const data = off ? null : kykData;
  const hour = new Date().getHours();
  const auto = hour >= 22 ? 1 : 0;
  const pick = kykPick ?? auto;
  const key = JSON.stringify([data, pick, auto, hour >= 11]);
  if (key === kykKey) return;
  kykKey = key;
  const wasHidden = card.hidden;
  card.hidden = !data;
  if (wasHidden !== card.hidden) requestAnimationFrame(() => { fitAside(); publishRects(); });
  if (!data) return;
  const day = data.days[pick] || data.days[0];
  $('kykDays').replaceChildren(...['Bugün', 'Yarın'].map((name, i) => {
    const b = el('button', i === pick ? 'on' : '', name);
    b.type = 'button';
    b.title = ymdDate(data.days[i].date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
    b.addEventListener('click', () => { kykPick = i === auto ? null : i; renderKyk(); });
    return b;
  }));
  const next = pick > 0 || hour < 11 ? 'breakfast' : 'dinner';
  $('kykMeals').replaceChildren(...KYK_MEALS.map(([id, name]) => {
    const meal = day[id];
    const box = el('div', ['kyk-meal', id === next && 'next', pick === 0 && id === 'breakfast' && hour >= 11 && 'past'].filter(Boolean).join(' '));
    const head = el('p', 'kyk-name');
    head.append(el('b', '', name));
    if (meal?.kcal) head.append(el('small', '', `${meal.kcal} kcal`));
    let body;
    if (meal) { body = el('ul'); body.append(...meal.items.map(kykItem)); } else body = el('p', 'etk-empty', 'Liste henüz yok.');
    box.append(head, body);
    return box;
  }));
  $('kykSum').textContent = data.city;
  // Liste alınamıyorsa: elde liste varsa küçük bir not, hiç yoksa öğünlerin yerine uyarı + siteyi açma ipucu.
  const empty = !data.days.some((d) => d.breakfast || d.dinner);
  const note = $('kykNote');
  // Hiç liste yokken gün düğmeleri ve boş öğünler kalkar, kart tek satırlık uyarıya iner.
  $('kykDays').hidden = $('kykMeals').hidden = empty && !!data.note;
  note.hidden = !data.note;
  note.textContent = data.note ? (empty ? `${data.note} Siteyi açmak için tıkla.` : `${data.note} Son alınan liste gösteriliyor.`) : '';
  requestAnimationFrame(() => { fitAside(); publishRects(); });
}
window.masa.onKyk?.((d) => { kykData = d; renderKyk(); });
$('kykMore').addEventListener('click', () => window.masa.openKyk?.());
$('kykNote').addEventListener('click', () => window.masa.openKyk?.());

// ── Namaz vakitleri (main/namaz.js) ──
// Ana süreç bugünün ve yarının vakitlerini yollar; sıradaki vakit ve kalan süre burada, dakikada bir hesaplanır.
// İçinde bulunulan vakit vurgulu, geçenler soluk; yatsıdan sonra sıradaki vakit yarının imsakı.
const NMZ = [['imsak', 'İmsak'], ['gunes', 'Güneş'], ['ogle', 'Öğle'], ['ikindi', 'İkindi'], ['aksam', 'Akşam'], ['yatsi', 'Yatsı']];
let nmzData = null, nmzKey = '';
const hmMins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
function leftText(mins) {
  if (mins < 1) return 'şimdi';
  const h = Math.floor(mins / 60), m = mins % 60;
  return `${h ? `${h} sa ` : ''}${h && !m ? '' : `${m} dk`}`.trim() + ' kaldı';
}
function renderNamaz() {
  const card = $('namaz');
  const s = state?.settings;
  const data = !s || (s.hidden || []).includes('namaz') ? null : nmzData;
  const d = new Date();
  const now = d.getHours() * 60 + d.getMinutes();
  const key = JSON.stringify([data, now]);
  if (key === nmzKey) return;
  nmzKey = key;
  const wasHidden = card.hidden;
  card.hidden = !data;
  if (wasHidden !== card.hidden) requestAnimationFrame(() => { fitAside(); publishRects(); });
  if (!data) return;
  // Gün döndüyse ve ana süreç henüz yeni günü yollamadıysa eldeki "yarın" bugündür.
  const today = data.date === dayKeyOf(d) ? data.today : data.tomorrow;
  const tomorrow = data.date === dayKeyOf(d) ? data.tomorrow : null;
  $('nmzNote').hidden = !!today || !data.note;
  $('nmzNote').textContent = data.note;
  $('nmzNext').hidden = $('nmzList').hidden = !today;
  $('nmzSrc').textContent = data.city ? `${data.city} · Diyanet hesabı` : 'Diyanet hesabı';
  if (!today) {
    $('nmzSum').textContent = '';
    if (!data.note) { $('nmzNote').hidden = false; $('nmzNote').textContent = 'Vakitler alınıyor…'; }
    requestAnimationFrame(() => { fitAside(); publishRects(); });
    return;
  }
  const times = NMZ.map(([id]) => hmMins(today[id]));
  let cur = -1;
  times.forEach((t, i) => { if (t <= now) cur = i; });
  const ni = times.findIndex((t) => t > now);
  let next;
  if (ni >= 0) next = { name: NMZ[ni][1], time: today[NMZ[ni][0]], left: times[ni] - now };
  else if (tomorrow) next = { name: 'İmsak', time: tomorrow.imsak, left: 24 * 60 - now + hmMins(tomorrow.imsak), tomorrow: true };
  const nx = $('nmzNext');
  if (next) {
    nx.replaceChildren(el('b', '', next.tomorrow ? `${next.name} (yarın)` : next.name), el('span', '', next.time), el('small', '', leftText(next.left)));
    $('nmzSum').textContent = `${next.name} ${next.time}`;
  } else {
    nx.replaceChildren(el('small', '', 'Bugünün vakitleri bitti'));
    $('nmzSum').textContent = '';
  }
  $('nmzList').replaceChildren(...NMZ.map(([id, name], i) => {
    const row = el('div', ['nmz-row', i === cur && 'now', i < cur && 'past'].filter(Boolean).join(' '));
    row.append(el('b', '', name), el('span', '', today[id]));
    return row;
  }));
  requestAnimationFrame(() => { fitAside(); publishRects(); });
}
const dayKeyOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
window.masa.onNamaz?.((d) => { nmzData = d; window.Mascot?.namaz(d); renderNamaz(); renderDini(); });

// ── Dini günler (3.86, ui/dini.js): hicri tarih, bugün/bu gece, sıradaki kandil ve bayramlar ──
// Hesap internetsiz (Diyanet tarihleri dini.js'te). Ramazan'da namaz kartının verisinden iftar ve sahur saati.
// Pixel karttaki takvim düğmesi ve "Takvimi aç" pixel takvimi (ui/takvim.js) açar.
let dnKey = '';
const dnLeft = (n) => (n === 0 ? 'bugün' : n === 1 ? 'yarın' : `${n} gün`);
const dnLoc = () => (window.MasaLang?.get?.() === 'en' ? 'en-GB' : 'tr-TR');
const dnDate = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(dnLoc(), { day: 'numeric', month: 'long' }); };
function renderDini() {
  const card = $('dini');
  const s = state?.settings;
  const on = !!s && !(s.hidden || []).includes('dini') && !!window.Dini;
  $('calBtn').hidden = !on || !window.PixelCal;
  if (!on && window.PixelCal?.isOpen()) window.PixelCal.close();
  const d = new Date();
  const k = dayKeyOf(d);
  const nm = nmzData && nmzData.date === k ? nmzData.today : null;
  const key = JSON.stringify([on, k, d.getHours() >= 15, nm?.aksam, nm?.imsak, nmzData?.tomorrow?.imsak, window.MasaLang?.get?.()]);
  if (key === dnKey) return;
  dnKey = key;
  const wasHidden = card.hidden;
  card.hidden = !on;
  if (wasHidden !== card.hidden) requestAnimationFrame(() => { fitAside(); publishRects(); });
  if (!on) return;
  const D = window.Dini;
  const t = D.day(k), tm = D.day(D.addDays(k, 1));
  const wd = d.toLocaleDateString(dnLoc(), { weekday: 'long' });
  $('dnHijri').replaceChildren(...(t.hijri ? [el('b', '', `${t.hijri.d} ${t.hijri.name} ${t.hijri.y}`), el('small', '', t.month || wd)] : [el('small', '', 'Hicri tarih bu yıl için yok')]));
  const lines = [];
  const line = (cls, txt, small) => { const p = el('p', `dn-line ${cls}`, txt); if (small) p.append(' ', el('small', '', small)); lines.push(p); };
  for (const e of t.events) {
    if (e.kind === 'kandil') line('kandil', `Bu gece ${e.name}`, 'kandiliniz mübarek olsun');
    else if (e.kind === 'bayram') line('bayram', e.name, e.day === 1 ? 'bayramınız mübarek olsun' : '');
    else line('', e.name);
  }
  if (t.night && !t.events.some((e) => e.kind === 'kandil')) line('kandil', `Bu akşam: ${t.night}`);
  if (t.fast) {
    if (t.fast.kind === 'haram') line('haram', 'Bugün oruç tutulmaz (bayram)');
    else if (t.fast.kind === 'farz') line('', t.fast.name, nm ? `iftar ${nm.aksam}` : '');
    else if (t.fast.id !== 'haftalik') line('', `Bugün ${t.fast.name}`, t.fast.kind === 'nafile' ? 'nafile' : 'sünnet');
  }
  // Yarının orucu (öğleden sonra): sahura kalkmak için. Pazartesi/perşembe her hafta, yazılmaz.
  if (d.getHours() >= 15 && tm.fast && tm.fast.id !== 'haftalik' && tm.fast.kind !== 'haram' && tm.fast.id !== t.fast?.id) {
    const sahur = nmzData?.tomorrow?.imsak;
    line('', `Yarın ${tm.fast.name}`, sahur ? `imsak ${sahur}` : '');
  } else if (t.fast?.kind === 'farz' && d.getHours() >= 15 && tm.fast?.kind === 'farz' && nmzData?.tomorrow?.imsak) {
    line('', 'Sahur', `imsak ${nmzData.tomorrow.imsak}`);
  }
  $('dnToday').replaceChildren(...lines);
  const next = D.upcoming(k, 4, 1);
  $('dnList').replaceChildren(...next.map((e) => {
    const row = el('div', `dn-row ${e.kind}${e.left <= 7 ? ' soon' : ''}`);
    row.title = `${dnDate(e.key)}`;
    row.append(el('i', ''), el('span', '', e.name), el('small', '', e.left <= 7 ? dnLeft(e.left) : dnDate(e.key)));
    return row;
  }));
  const first = t.events.find((e) => e.kind === 'kandil' || e.kind === 'bayram') || next[0];
  $('dnSum').textContent = first ? `${first.short}${first.left ? ` · ${dnLeft(first.left)}` : ''}` : '';
  $('dnCal').hidden = !window.PixelCal || $('pix').hidden;
  requestAnimationFrame(() => { fitAside(); publishRects(); });
}
// ── Güncelleme şeridi (3.87): indirilmiş sürüm kurulana kadar masaüstünün üstünde. "Sonra" 3 saat susturur.
const UPD_LATER = 'masa.guncelleme.sonra', UPD_LATER_MS = 3 * 3600000;
function renderUpdate() {
  const v = state?.update;
  let later = 0;
  try { later = Number(localStorage.getItem(UPD_LATER)) || 0; } catch { /* depolama kapalı */ }
  const show = !!v && Date.now() - later > UPD_LATER_MS;
  if (show) $('updText').textContent = `Masa ${String(v).replace(/\.0$/, '')} hazır`;
  if ($('updPill').hidden === !show) return;
  $('updPill').hidden = !show;
  requestAnimationFrame(publishRects);
}
$('updGo').addEventListener('click', () => { $('updGo').disabled = true; $('updText').textContent = 'Kuruluyor…'; window.masa.appDo('update'); });
$('updLater').addEventListener('click', () => {
  try { localStorage.setItem(UPD_LATER, String(Date.now())); } catch { /* depolama kapalı */ }
  renderUpdate();
});
setInterval(() => { if (state?.update) renderUpdate(); }, 10 * 60000);
const openCal = () => { if (window.PixelCal?.open()) requestAnimationFrame(publishRects); };
$('calBtn').addEventListener('click', openCal);
$('dnCal').addEventListener('click', openCal);

function whenText(ms) {
  const d = new Date(ms), now = new Date();
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(d) - day(now)) / 86400000);
  const time = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const label = diff === 0 ? 'bugün' : diff === 1 ? 'yarın' : d.toLocaleDateString('tr-TR', { weekday: 'short' });
  return `${label} ${time}`;
}

function dealRow(g, cls, ...sub) {
  const li = el('li', cls);
  const pic = el('span', 'dl-img');
  if (g.img) { const img = document.createElement('img'); img.src = g.img; img.alt = ''; pic.append(img); }
  const txt = el('span', 'dl-txt');
  const small = el('small');
  // Düz metinler de ayrı span olur: yan yana iki metin flex'te tek parça sayılıp aradaki boşluk kayboluyordu.
  small.append(...sub.map((x) => (typeof x === 'string' ? el('span', '', x) : x)));
  txt.append(el('b', '', g.title), small);
  li.append(pic, txt);
  li.title = `${g.title} · mağazada aç`;
  li.addEventListener('click', () => window.masa.openDeal(g.id));
  return li;
}

function renderDeals() {
  const d = state?.settings.deals === false ? null : dealData;
  const now = Date.now();
  const epic = (d?.epic || []).filter((g) => g.end > now);
  const live = epic.filter((g) => g.start <= now);
  // Sıradakiler yalnızca şu anki bedavanın hemen arkasından gelenler (en yakın başlangıç).
  const firstNext = Math.min(...epic.filter((g) => g.start > now).map((g) => g.start));
  const next = epic.filter((g) => g.start === firstNext);
  const steam = d?.steam || [];
  const usd = state?.rates?.usd?.v;
  const key = JSON.stringify([live.map((g) => g.id), next.map((g) => g.id), steam.map((g) => g.id), Math.round(usd || 0), d ? 1 : 0,
    epic.map((g) => whenText(g.start > now ? g.start : g.end)), [...epic, ...steam].map((g) => !!g.img)]);
  if (key === dealKey) return;
  dealKey = key;
  const card = $('deals');
  const wasHidden = card.hidden;
  card.hidden = !(live.length || next.length || steam.length);
  if (wasHidden !== card.hidden) requestAnimationFrame(() => { fitAside(); publishRects(); });
  $('epicHead').hidden = !(live.length || next.length);
  $('steamHead').hidden = !steam.length;
  // Kapalıyken başlıkta özet: "2 bedava · 3 indirim".
  $('dealsSum').textContent = [live.length && `${live.length} bedava`, steam.length && `${steam.length} indirim`].filter(Boolean).join(' · ')
    || (next.length ? 'yakında bedava' : '');
  $('epicList').replaceChildren(
    ...live.map((g) => dealRow(g, '', el('span', 'dl-free', 'Bedava'), `· son ${whenText(g.end)}`)),
    ...next.map((g) => dealRow(g, 'next', 'Sıradaki', `· ${whenText(g.start)}`)),
  );
  $('steamList').replaceChildren(...steam.map((g) => {
    const price = g.now > 0 ? `${money(g.now, 2)} $` : 'Bedava';
    const parts = [el('span', 'dl-pct', `%${g.pct}`), price];
    if (g.now > 0 && usd) parts.push(`≈ ${money(Math.round(g.now * usd), 0)} ₺`);
    else parts.push(el('span', 'dl-was', `${money(g.was, 2)} $`));
    return dealRow(g, '', ...parts);
  }));
  paintGlass();
  publishRects();
}

function renderNote() {
  const text = (state.note || '').trim();
  $('noteCard').hidden = !text;
  document.querySelector('.stack').classList.toggle('has-note', !!text && !offCards().has('note'));
  $('noteText').textContent = text;
}

// Pano kartı (main/pano.js): iğnelenen link, yazı ve resimler kâğıt gibi; eskidikçe solar. Tıkla: aç / kopyala, ×: kaldır.
let panoImages = {}, panoKey = null;
$('panoClear').addEventListener('click', () => { if (!document.body.classList.contains('editing')) window.masa.panoClear(); });
window.masa.onPanoImages?.((map) => { panoImages = map || {}; panoKey = null; if (state) renderPano(); });
function renderPano() {
  const pins = state.pins || [];
  $('panoCard').hidden = !pins.length;
  $('panoCount').textContent = pins.length > 1 ? String(pins.length) : '';
  const key = JSON.stringify([pins, Object.keys(panoImages).map((k) => [k, (panoImages[k] || '').length])]);
  if (key === panoKey) return;
  panoKey = key;
  $('panoList').replaceChildren(...pins.map((p) => {
    const li = el('li', `pin ${p.kind}`);
    li.style.setProperty('--age', String(p.age));
    li.tabIndex = 0;
    li.setAttribute('role', 'button');
    if (p.kind === 'link') {
      li.append(el('b', '', p.host), el('span', 'dim', p.path || ''));
      li.title = 'Tıkla: tarayıcıda aç';
    } else if (p.kind === 'text') {
      li.append(el('p', '', p.text));
      li.title = 'Tıkla: panoya kopyala';
    } else {
      const src = panoImages[p.id];
      if (src) { const img = document.createElement('img'); img.src = src; img.alt = ''; li.append(img); } else li.append(el('span', 'dim', 'Resim'));
      li.title = 'Tıkla: büyük aç';
    }
    const x = el('button', 'pin-x', '×');
    x.type = 'button';
    x.setAttribute('aria-label', 'Kaldır');
    x.addEventListener('click', (e) => { e.stopPropagation(); window.masa.panoRemove(p.id); });
    li.append(x);
    const go = () => { if (!document.body.classList.contains('editing')) window.masa.panoOpen(p.id); };
    li.addEventListener('click', go);
    li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    return li;
  }));
}

function renderTasks() {
  const open = state.todos.filter((t) => !t.done);
  const done = state.todos.length - open.length;
  $('taskCount').textContent = state.todos.length ? `${done}/${state.todos.length}` : '';
  const shown = state.todos.slice().sort((a, b) => a.done - b.done).slice(0, 3);
  $('taskList').replaceChildren(...shown.map((t) => {
    const li = el('li', t.done ? 'done' : '');
    li.append(el('i'), el('span', '', t.text));
    li.addEventListener('click', () => window.masa.toggleTodo(t.id));
    return li;
  }));
  if (!shown.length) {
    const li = el('li', 'none go', 'İlk işini eklemek için tıkla.');
    li.dataset.go = 'todos#todoText';
    $('taskList').replaceChildren(li);
  }
}

// Bugünün dersleri: şu anki / sıradaki dersi ana süreç hesaplar (state.classes). Her dersin rengi sabittir.
const CLASS_COLORS = ['255, 196, 140', '140, 195, 255', '160, 225, 170', '255, 165, 195', '190, 170, 255', '250, 225, 120', '255, 140, 120'];
const DAY_NAMES = ['', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const clsMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const clsRoom = (c) => (c.online ? 'Online' : c.room || '');
let classKey = null;
const HOUR_EM = 2.1;

function classColor(name) {
  const names = [...new Set((state.schedule || []).map((c) => c.short || c.name))].sort((a, b) => a.localeCompare(b, 'tr'));
  return CLASS_COLORS[Math.max(0, names.indexOf(name)) % CLASS_COLORS.length];
}

function untilText(min) {
  const m = Math.max(1, Math.round(min));
  if (m < 60) return `${m} dk`;
  return `${Math.floor(m / 60)} sa${m % 60 ? ` ${m % 60} dk` : ''}`;
}

// Sol sütun ekrandan taşacaksa çizelge kısalır (saat başına en az 1,2em); yer açılınca eski boyuna döner.
function fitClasses() {
  const box = $('clsTime');
  if (box.hidden || $('classes').hidden || $('classes').classList.contains('off') || !$('classes').classList.contains('open')) return;
  const hours = Number(box.dataset.hours) || 1;
  box.style.height = `${hours * HOUR_EM}em`;
  const over = $('classes').getBoundingClientRect().bottom - (innerHeight - 8);
  if (over <= 0) return;
  const fs = parseFloat(getComputedStyle(box).fontSize) || 16;
  box.style.height = `${Math.max(hours * 1.2, hours * HOUR_EM - over / fs)}em`;
}

function renderClasses() {
  const schedule = state.schedule || [];
  $('classes').hidden = !schedule.length;
  if (!schedule.length) return;
  const { today = [], current = null, next = null, later = null, holiday = null, outOfTerm = false, weekEnd = null } = state.classes || {};
  const acad = state.academic || {};
  const d = new Date();
  const t = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
  const key = JSON.stringify([today.map((c) => c.start), current?.start, next?.start, later?.day, later?.inDays, Math.floor(t), schedule.length, holiday, outOfTerm, weekEnd?.key, acad.today]);
  if (key === classKey) return;
  classKey = key;
  const done = !!weekEnd && !current && !next;

  // Başlık: normalde "Bugünün dersleri · 8. hafta"; hafta bitince, tatilde ve dönem dışında durumun kendisi.
  const head = $('clsHead');
  if (done) head.textContent = 'Hafta bitti';
  else if (holiday) head.textContent = 'Bugün tatil';
  else if (outOfTerm) head.textContent = (acad.current || []).find((e) => e.kind !== 'holiday' && e.kind !== 'apply')?.name || (acad.term ? acad.term.name : 'Dönem dışı');
  else {
    head.replaceChildren(today.length ? 'Bugünün dersleri' : 'Dersler');
    if (acad.term) head.append(el('span', 'cls-head-week', ` · ${acad.term.week}. hafta`));
  }
  let st = '';
  if (current) st = `${untilText(clsMin(current.end) - t)} kaldı`;
  else if (next) st = clsMin(next.start) - t <= 180 ? `${untilText(clsMin(next.start) - t)} sonra` : `${today.length} ders`;
  else if (today.length && !done) st = 'bitti';
  $('clsState').textContent = st;

  // Dikey çizelge: ilk dersin saatinden son dersin bitişine kadar, saat başına HOUR_EM yükseklik.
  const box = $('clsTime');
  box.hidden = !today.length || done;
  if (today.length && !done) {
    const from = Math.floor(Math.min(...today.map((c) => clsMin(c.start))) / 60) * 60;
    const to = Math.ceil(Math.max(...today.map((c) => clsMin(c.end))) / 60) * 60;
    const span = Math.max(to - from, 60);
    box.dataset.hours = String(span / 60);
    const y = (m) => `${((m - from) / span) * 100}%`;
    const kids = [el('i', 'rail')];
    for (let h = from; h <= to; h += 60) {
      const hr = el('span', 'hr', String(h / 60).padStart(2, '0'));
      hr.style.top = y(h);
      kids.push(hr);
    }
    today.forEach((c, i) => {
      const s0 = clsMin(c.start), s1 = clsMin(c.end);
      const cls = current && current.start === c.start ? 'blk cur' : s1 <= t ? 'blk past' : 'blk';
      const b = el('div', cls);
      b.style.top = y(s0);
      b.style.height = `calc(${((s1 - s0) / span) * 100}% - 2px)`;
      b.style.setProperty('--c', classColor(c.short || c.name));
      b.append(el('b', '', c.short || c.name), el('small', '', `${c.start}–${c.end} · ${clsRoom(c)}`));
      b.title = `${c.name}${c.room ? ` · ${c.room}` : ''}`;
      kids.push(b);
      // Ardışık iki ders arasında en az 1 saat boşluk varsa ortasına yazılır.
      const n = today[i + 1];
      if (n && clsMin(n.start) - s1 >= 60) {
        const g = el('span', 'gap', `boş · ${untilText(clsMin(n.start) - s1)}`);
        g.style.top = y((s1 + clsMin(n.start)) / 2);
        kids.push(g);
      }
    });
    if (t >= from && t <= to) {
      const now = el('i', 'now');
      now.style.top = y(t);
      kids.push(now);
    }
    box.replaceChildren(...kids);
  }

  // Bugün ders yoksa ya da hepsi bittiyse sıradaki günün ilk dersi.
  const showLater = !!later && !current && !next;
  $('clsNext').hidden = !showLater && !holiday;
  if (showLater) {
    const when = later.inDays === 1 ? 'Yarın' : later.inDays < 7 ? DAY_NAMES[later.day] : `${later.inDays} gün sonra ${DAY_NAMES[later.day]}`;
    const lead = done ? 'İyi hafta sonları · ' : holiday ? `${holiday} · ` : today.length ? 'Sıradaki: ' : 'Bugün ders yok · ';
    $('clsNext').replaceChildren(lead, el('b', '', `${when} ${later.start}`), ` ${later.short || later.name} · ${clsRoom(later)}`);
  } else if (holiday) $('clsNext').replaceChildren(holiday);
  renderAcademic(acad, outOfTerm);
}

// Kartın en altı: süren sınav dönemi ("Vize haftası · son gün 15 Kasım") ya da sıradaki takvim olayı.
const dayText = (key) => new Date(`${key}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
function renderAcademic(acad, outOfTerm) {
  const box = $('clsAcad');
  const busy = (acad.current || []).filter((e) => e.kind !== 'holiday');
  const nextEv = (acad.next || []).find((e) => e.kind !== 'holiday' && e.kind !== 'apply');
  box.classList.toggle('now', !!busy.length);
  if (busy.length) {
    const e = busy[0];
    box.replaceChildren(el('b', '', e.name), e.from === e.to ? ' · bugün' : ` · ${e.leftDays === 0 ? 'bugün bitiyor' : `son gün ${dayText(e.to)}`}`);
  } else if (outOfTerm && acad.term && state.scheduleTerm && acad.term.id !== state.scheduleTerm) {
    box.replaceChildren(el('b', '', `${acad.term.name} başladı`), ' · yeni ders programını ver');
  } else if (nextEv) {
    box.replaceChildren(el('b', '', nextEv.name), ` · ${dayText(nextEv.from)} · ${nextEv.inDays === 1 ? 'yarın' : `${nextEv.inDays} gün`}`);
  } else { box.hidden = true; return; }
  box.hidden = false;
}

function limitWindow(id, win) {
  const now = Date.now() / 1000;
  const live = win && win.resets_at > now;
  const pct = live ? Math.round(win.used_percentage) : 0;
  $(`${id}V`).textContent = win ? `%${pct}` : '--';
  $(id).style.width = `${Math.max(2, Math.min(100, pct))}%`;
  $(id).classList.toggle('hot', pct >= 80);
  if (!win) { $(`${id}At`).textContent = 'Veri yok'; return; }
  if (!live) { $(`${id}At`).textContent = 'Sıfırlandı'; return; }
  const when = new Date(win.resets_at * 1000);
  const sameDay = when.toDateString() === new Date().toDateString();
  const clock = when.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  $(`${id}At`).textContent = `${sameDay ? 'Bugün' : when.toLocaleDateString('tr-TR', { weekday: 'short' })} ${clock} sıfırlanır`;
}

// Claude limiti alınamıyorsa sebebi kartta görünür (tıklayınca ayarlardaki açıklamaya gider); eski ölçüm varsa
// değerler kalır, başlıkta uyarı çıkar.
function renderLimits() {
  const c = state.claude;
  const prob = state.claudeLinked ? state.claudeProblem : null;
  const show = !!c && state.claudeLinked;
  document.querySelectorAll('.limit').forEach((n) => { n.hidden = !show; });
  const none = $('limitNone');
  none.hidden = show && !prob;
  none.classList.toggle('warn', !!prob && !prob.soft);
  none.textContent = !state.claudeLinked ? 'Claude limitini açmak için tıkla.'
    : prob ? (prob.soft ? prob.text : `${prob.text} · ne yapmalı? tıkla`) : 'Claude Code kullanınca burada görünür.';
  $('limitAge').textContent = '';
  if (!show) return;
  limitWindow('five', c.limits.five_hour);
  limitWindow('week', c.limits.seven_day);
  const mins = Math.round((Date.now() / 1000 - c.at) / 60);
  $('limitAge').textContent = mins < 2 ? 'şimdi' : mins < 60 ? `${mins} dk önce` : `${Math.round(mins / 60)} sa önce`;
}

// ── Ses: ana süreç (main/mixer.js) kart açıkken 2 sn'de bir gönderir. Kaydırırken en çok 15 kez/sn komut gider;
// kullanıcı kaydırırken gelen eski değer kaydırıcıyı geri itmesin diye son dokunulan satır 1 sn güncellenmez.
let audio = null, audioIcons = {}, mxTouched = { key: '', at: 0 };
window.masa.onAudioIcons?.((m) => { audioIcons = m || {}; renderMixer(); });
window.masa.onAudio?.((a) => { audio = a; renderMixer(); });
const mxSend = (() => {
  let last = 0, pend = null, t = null;
  return (what) => {
    pend = what;
    const go = () => { last = Date.now(); window.masa.audioSet(pend); t = null; };
    if (Date.now() - last > 66) go(); else if (!t) t = setTimeout(go, 66 - (Date.now() - last));
  };
})();
function mxRow(key, name, icon, v, muted, onVol, onMute) {
  const li = el('li', `mx-row app${muted ? ' off' : ''}`);
  const b = el('button', `mx-ic${muted ? ' off' : ''}`);
  b.type = 'button';
  b.setAttribute('aria-label', `${name} ${muted ? 'sesini aç' : 'sustur'}`);
  if (icon) { const img = el('img'); img.src = icon; img.alt = ''; b.append(img); } else b.textContent = name.slice(0, 1);
  b.addEventListener('click', onMute);
  const r = el('input');
  r.type = 'range'; r.min = '0'; r.max = '100'; r.value = String(Math.round(v * 100));
  r.setAttribute('aria-label', `${name} sesi`);
  const val = el('b', '', `${Math.round(v * 100)}`);
  r.addEventListener('input', () => { mxTouched = { key, at: Date.now() }; val.textContent = r.value; onVol(Number(r.value) / 100); });
  li.dataset.key = key;
  li.append(b, el('span', '', name), r, val);
  return li;
}
function renderMixer() {
  const card = $('mixer');
  if (!audio) return;
  const h0 = card.offsetHeight;
  const fresh = (key) => !(mxTouched.key === key && Date.now() - mxTouched.at < 1000);
  if (fresh('master') && document.activeElement !== $('mxMaster')) $('mxMaster').value = String(Math.round((audio.master || 0) * 100));
  $('mxMasterV').textContent = `${Math.round((audio.master || 0) * 100)}`;
  $('mxMasterMute').classList.toggle('off', !!audio.mute);
  const devs = audio.devs || [];
  $('mxDev').hidden = devs.length < 2;
  const devKey = devs.map((d) => d.id).join('|');
  if ($('mxDev').dataset.key !== devKey) {
    $('mxDev').dataset.key = devKey;
    $('mxDev').replaceChildren(...devs.map((d) => Object.assign(el('option', '', d.name || 'Aygıt'), { value: d.id })));
  }
  if ($('mxDev').value !== audio.dev) $('mxDev').value = audio.dev || '';
  const apps = (audio.apps || []).slice(0, 5);
  // Kaydırılan satır yeniden kurulmaz (sürükleme kopmasın): yalnız değeri, o da 1 sn sonra güncellenir.
  const keyOf = (a) => `app:${a.pid}`;
  const listKey = apps.map((a) => `${keyOf(a)}:${a.m}:${!!audioIcons[a.path]}`).join('|');
  const ul = $('mxApps');
  if (ul.dataset.key !== listKey) {
    ul.dataset.key = listKey;
    ul.replaceChildren(...apps.map((a) => mxRow(keyOf(a), a.name, audioIcons[a.path], a.v, a.m,
      (v) => mxSend({ kind: 'app', pid: a.pid, v }), () => window.masa.audioSet({ kind: 'app', pid: a.pid, m: !a.m }))));
  } else {
    for (const a of apps) {
      const li = ul.querySelector(`[data-key="${keyOf(a)}"]`);
      if (!li || !fresh(keyOf(a))) continue;
      const r = li.querySelector('input');
      if (document.activeElement !== r) { r.value = String(Math.round(a.v * 100)); li.querySelector('b').textContent = r.value; }
    }
  }
  $('mxNone').hidden = apps.length > 0;
  // Uygulama satırı eklenip çıkınca (ya da aygıt seçimi görünüp kaybolunca) kartın boyu değişir: kartlar yeniden sığdırılır.
  if (card.offsetHeight !== h0 && !card.classList.contains('off')) { fit(); publishRects(); }
}
$('mxMaster').addEventListener('input', () => { mxTouched = { key: 'master', at: Date.now() }; $('mxMasterV').textContent = $('mxMaster').value; mxSend({ kind: 'master', v: Number($('mxMaster').value) / 100 }); });
$('mxMasterMute').addEventListener('click', () => window.masa.audioSet({ kind: 'master', m: !audio?.mute }));
$('mxDev').addEventListener('change', () => window.masa.audioSet({ kind: 'dev', id: $('mxDev').value }));

// ── Abonelikler: sıradaki 4 ödeme (2 gün ve daha yakını turuncu), başlıkta aylık toplam (dolar/euro kurla TL).
const tl = (v) => `${Math.round(v).toLocaleString('tr-TR')} ₺`;
const subPrice = (s) => `${s.price.toLocaleString('tr-TR', { minimumFractionDigits: s.price % 1 ? 2 : 0, maximumFractionDigits: 2 })} ${{ TRY: '₺', USD: '$', EUR: '€' }[s.cur] || ''}`;
function renderSubs() {
  const v = state?.subs || { list: [] };
  const list = v.list || [];
  $('subsNone').hidden = list.length > 0;
  $('subsTotal').textContent = list.length ? `ayda ${v.missing ? '' : '≈ '}${tl(v.month)}` : '';
  $('subsList').replaceChildren(...list.slice(0, 4).map((s) => {
    const li = el('li', s.days <= 2 ? 'soon' : '');
    const dot = el('i');
    dot.style.background = s.color;
    const when = s.days === 0 ? 'Bugün' : s.days === 1 ? 'Yarın' : s.days < 7 ? `${s.days} gün sonra` : new Date(`${s.next}T12:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
    const name = el('span', '', s.name);
    name.append(el('small', '', `${when}${s.cycle === 'yil' ? ' · yıllık' : ''}`));
    li.append(dot, name, el('b', '', subPrice(s)));
    return li;
  }));
}

// ── Claude Code: o an ne yaptığı (main/claudecode.js → state.cc). İlk oturum robotla, diğerleri altında tek satır.
// Kart başka şey göstermese de (limit bağlı değil) Claude Code çalışınca bu bölüm çıkar.
const CC_TITLE = { calisiyor: 'Çalışıyor', onay: 'Onayını bekliyor', soru: 'Cevabını bekliyor', bitti: 'Bitti', durdu: 'Durduruldu' };
const ccDur = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? `${s} sn` : s < 3600 ? `${Math.floor(s / 60)} dk` : `${Math.floor(s / 3600)} sa ${Math.floor((s % 3600) / 60)} dk`; };
const ccWhen = (v) => (v.state === 'bitti' || v.state === 'durdu'
  ? (Date.now() - v.since < 60000 ? 'şimdi' : `${ccDur(Date.now() - v.since)} önce`)
  : (Date.now() - v.since < 60000 ? '<1 dk' : ccDur(Date.now() - v.since)));
function renderCC() {
  const list = state?.cc || [];
  const box = $('cc');
  const show = list.length > 0;
  if (box.hidden === show) { box.hidden = !show; fit(); publishRects(); }
  const v = list[0];
  box.closest('.limits').classList.toggle('cc-wait', !!v && (v.state === 'onay' || v.state === 'soru'));
  ccBot.set(v ? v.state : null);
  if (!v) return;
  box.dataset.state = v.state;
  $('ccTitle').textContent = `${CC_TITLE[v.state] || ''} · ${v.project}`;
  $('ccText').textContent = v.state === 'bitti' ? `${ccDur(v.took || 0)} sürdü · ${v.tools} araç` : v.state === 'durdu' ? 'Sen durdurdun' : v.text;
  $('ccTime').textContent = ccWhen(v);
  $('ccMore').replaceChildren(...list.slice(1).map((o) => {
    const li = el('li', o.state);
    li.append(el('i'), el('span', '', `${o.project} · ${o.state === 'calisiyor' ? o.text : CC_TITLE[o.state]} · ${ccWhen(o)}`));
    return li;
  }));
}
// 13×13 pixel robot. Çalışırken gözleri sağa sola bakar, anten yanıp söner; seni beklerken anten "!" (onay) ya da
// "?" (soru) olur ve turuncu yanar; bitince gözleri gülümser. Yalnız çalışırken/beklerken 4 kare/sn çizilir.
const ccBot = (() => {
  const c = $('ccBot');
  const x = c.getContext('2d');
  let st = null, f = 0, timer = null;
  const EYE = { calisiyor: '#7fe3ff', onay: '#ffb36b', soru: '#d0a8ff', bitti: '#9fe3a8', durdu: '#8a8fa3' };
  const px = (col, ...pts) => { x.fillStyle = col; for (let i = 0; i < pts.length; i += 2) x.fillRect(pts[i], pts[i + 1], 1, 1); };
  const box = (col, x0, y0, w, h) => { x.fillStyle = col; x.fillRect(x0, y0, w, h); };
  function draw() {
    x.clearRect(0, 0, 13, 13);
    if (!st) return;
    const eye = EYE[st] || EYE.calisiyor, blink = f % 2 === 0;
    // anten
    if (st === 'onay') { if (blink) { box(eye, 6, 0, 1, 2); } }
    else if (st === 'soru') { if (blink) px(eye, 5, 0, 6, 0, 7, 0, 7, 1); }
    else { px('#c9cfe6', 6, 1); px(st === 'calisiyor' && blink ? eye : '#c9cfe6', 6, 0); }
    // kafa
    box('#5b6178', 1, 2, 11, 8); box('#c9cfe6', 2, 3, 9, 6); box('#1d2030', 3, 4, 7, 4);
    px('#5b6178', 0, 5, 0, 6, 12, 5, 12, 6);
    // gözler
    const look = st === 'calisiyor' ? [0, 1, 0, -1][Math.floor(f / 2) % 4] : 0;
    if (st === 'bitti') { px(eye, 4, 5, 5, 4, 6, 5, 7, 5, 8, 4, 9, 5); }
    else if (st === 'durdu') { box(eye, 4, 5, 2, 1); box(eye, 7, 5, 2, 1); }
    else { const h = st === 'calisiyor' && f % 9 === 0 ? 1 : 2; box(eye, 4 + look, 5, 2, h); box(eye, 7 + look, 5, 2, h); }
    // gövde
    box('#5b6178', 3, 10, 7, 3); box('#c9cfe6', 4, 11, 5, 2);
    if (st === 'calisiyor') px(blink ? eye : '#8a8fa3', 6, 11);
  }
  function tick() {
    timer = null;
    if (!st || dormant()) return;
    f++;
    draw();
    if (st === 'calisiyor' || st === 'onay' || st === 'soru') timer = setTimeout(tick, 250);
  }
  return {
    set(s) { if (s === st) return; st = s; f = 0; draw(); clearTimeout(timer); timer = null; tick(); },
    wake() { if (!timer) tick(); },
  };
})();

function renderClock() {
  const now = new Date();
  $('dayNo').textContent = now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  $('month').textContent = now.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
  $('weekday').textContent = now.toLocaleDateString('tr-TR', { weekday: 'long' });
}

// Ayarlardan kapatılan kartlar: renderer'ların kullandığı `hidden`dan ayrı bir sınıf (.off), birbirini ezmesin.
const offCards = () => new Set(state?.settings.hidden || []);
// Gizlenen kartlar (Ayarlar ya da Düzen modu): yuvanın bütün kartları. Oda gizlenmez (ayar düğmesi orada).
function applyCards() {
  const off = offCards();
  document.querySelectorAll('[data-slot]').forEach((c) => c.classList.toggle('off', off.has(c.dataset.slot) && c.dataset.slot !== 'pix'));
}

// Yarım kartlar ikişer ikişer yan yana dizilir. Bir kart kapanınca eşi tek kalırsa (tam genişlik kartlar arasında
// tek sayıda yarım kart), boşluk kalmasın diye o kart satırı tek başına doldurur.
// Varsayılanı yarım olan kartlar Düzen modunda tam boyuta getirilince satırı dolduran (lone) görünümlerini alır.
const HALF_SLOTS = new Set(['dates', 'usage', 'weather', 'sys', 'fx', 'links', 'note']);
function relayout() {
  const cards = [...document.querySelectorAll('.stack > .glass')];
  cards.forEach((c) => c.classList.toggle('lone', c.dataset.size === 'full' && HALF_SLOTS.has(c.dataset.slot)));
  let run = [];
  const flush = () => { if (run.length % 2) run[run.length - 1].classList.add('lone'); run = []; };
  for (const c of cards) {
    if (c.hidden || c.classList.contains('off')) continue;
    if (getComputedStyle(c).gridColumnEnd === 'auto') run.push(c); else flush();
  }
  flush();
}

function renderWords() {
  if (!state) return;
  window.Layout.apply();
  applyCards();
  renderHero(state.dates.filter((d) => d.left >= 0));
  renderWeek();
  renderUsage();
  renderWeather();
  renderSystem();
  renderTasks();
  renderClasses();
  renderLimits();
  renderCC();
  renderDini();
  renderUpdate();
  renderSubs();
  renderFocus();
  renderNote();
  renderPano();
  renderRates();
  renderLinks();
  renderHoleStyle();
  renderMusic();
  renderMatches();
  renderDeals();
  renderPoem();
  renderPixel();
  fitClasses();
}

// Kartlar ekrana sığmazsa ölçek en fazla %22 küçülür.
function fit() {
  relayout();
  const root = document.documentElement.style;
  const stack = document.querySelector('.stack');
  root.setProperty('--u', `${U}px`);
  let u = U;
  // Düzen modunda üstte araç çubuğu yer kaplar, boş kartların yer tutucuları da görünür: kartlar sığana kadar daha
  // çok küçülebilir (yoksa en alttaki kartlar, ör. Ses ve Abonelikler, ekranın dışına düşüyordu).
  // Normalde en çok %40 (kalın kenarlı Gölgeli blok tarzı da sığsın): bütün kartlar açık + en yüksek pixel kart ya da ses çalan bir uygulama varken %28 yetmiyor,
  // Ses kartı ekrandan taşıyordu.
  const min = U * (document.body.classList.contains('editing') ? 0.5 : 0.6);
  for (let i = 0; i < 6; i++) {
    const r = stack.getBoundingClientRect();
    // Canavar açıksa kartların altında onun yeri de ayrılır (kartlar en çok %22 küçülür; sığmazsa canavar gizlenir).
    const room = innerHeight - r.top - 8 - (window.Mascot?.reserve(u) || 0);
    const used = r.bottom - r.top;
    if (used <= room || u <= min) break;
    u = Math.max(min, u * (room / used) - 0.05);
    root.setProperty('--u', `${u.toFixed(2)}px`);
  }
  widePix();
  fitAside();
}

// 3.50: Geniş pixel kart. Ayarı açıksa ve pixel kart ana sütunun en üstünde tam boy duruyorsa sola, yan sütunun
// (klasör aç, maçlar, oyun fırsatları, dersler) üstüne uzanır; yan sütun kartın altından başlar. Piksel boyu aynı
// kalır, sahne yana doğru genişler. Düzen modunda kart normal boyuna döner.
const shownCard = (c) => !c.hidden && !c.classList.contains('off') && c.getClientRects().length > 0;
// Genişlik: kart (sütunda kalır), yan (yan sütunun soluna kadar), yari / tam (kartlar penceresi ana süreçte o kadar
// genişler, kart pencerenin solundan 14 px içeride başlar). Yan sütun kartın altından başlar.
const PIX_EDGE = 14;
function widePix() {
  const pix = $('pix'), aside = $('aside');
  if (!pix || !aside) return;
  pix.style.marginLeft = '';
  aside.style.top = '';
  aside.style.setProperty('--as', '1');
  const mode = state?.settings.pixelWidth || 'yan';
  if (!state || mode === 'kart' || document.body.classList.contains('editing') || !shownCard(pix)) return;
  const first = [...document.querySelectorAll('.stack > .glass')].find(shownCard);
  if (first !== pix || pix.dataset.size === 'half') return;
  const asideOn = [...aside.children].some((c) => c.classList.contains('glass') && shownCard(c));
  // Kartın yerleşimdeki yeri (getBoundingClientRect değil): Düzen modundan çıkarken kartlar kayma animasyonundayken
  // ölçülen yer yanlış çıkıyor, Oda kartı bir an pencerenin soluna fırlıyordu.
  const sr = pix.offsetParent?.getBoundingClientRect() || { left: 0, top: 0 };
  const pr = { left: sr.left + pix.offsetLeft, bottom: sr.top + pix.offsetTop + pix.offsetHeight };
  let left;
  if (mode === 'yan') {
    if (!asideOn) return;
    left = aside.getBoundingClientRect().left;
  } else left = Math.min(PIX_EDGE, asideOn ? aside.getBoundingClientRect().left : PIX_EDGE);
  if (left >= pr.left) return;
  pix.style.marginLeft = `${Math.round(left - pr.left)}px`;
  if (asideOn) aside.style.top = `${Math.round(sr.top + pix.offsetTop + pix.offsetHeight + 14)}px`;
}

// Sol sütun (şiir, klasör aç, maçlar, oyun fırsatları, dersler) ekrana sığmazsa en alttaki kart ekranın dışına
// taşıyordu (büyük yazı tipi/kart tarzı seçilince oyun fırsatları "kayboluyordu"): sütun en çok %30 küçülür.
function fitAside() {
  const a = $('aside');
  if (!a) return;
  fitMatchList();
  const room = innerHeight - 8;
  // Düzen modunda bütün yan kartlar açıkken (yemekhane, etkinlikler, dersler…) küçük ekranda %50, sonra %40 yetmiyordu.
  const min = document.body.classList.contains('editing') ? 0.34 : 0.7;
  let s = 1;
  a.style.setProperty('--as', '1');
  for (let i = 0; i < 6; i++) {
    const r = a.getBoundingClientRect();
    if (r.bottom <= room || s <= min) break;
    s = Math.max(min, s * ((room - r.top) / (r.bottom - r.top)) - 0.01);
    a.style.setProperty('--as', s.toFixed(3));
  }
}

let lastRects = '';
function publishRects() {
  const rects = swallowed ? [] : [...document.querySelectorAll('.glass')].filter((c) => !gone(c)).map((c) => {
    const r = c.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  });
  // Canavar kartların altında durur: yeri kartlarla birlikte güncellenir, tıklanabilsin diye alanı da gider.
  // 3.85: balon açıksa (soru kutusu, düğme) onun alanı da; sürüklerken bütün pencere.
  window.Mascot?.place(document.querySelector('.stack'));
  if (!swallowed && !away) rects.push(...(window.Mascot?.rects() || []));
  // Logo belirirken ölçeği 0'dan başlar; tıklama alanı ölçeksiz boyuttan (left/top logonun merkezi).
  const up = $('updPill');
  if (!up.hidden && !swallowed && !away) { const r = up.getBoundingClientRect(); rects.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom }); }
  const st = $('star');
  if (!st.hidden) { const x = parseFloat(st.style.left), y = parseFloat(st.style.top), w = st.offsetWidth / 2 + 4; rects.push({ left: x - w, top: y - w, right: x + w, bottom: y + w }); }
  const text = JSON.stringify(rects);
  if (text !== lastRects) { lastRects = text; window.masa.sendRects(rects); }
}
$('open').addEventListener('click', () => window.masa.toggleControl());
// "buradan ekle" yazıları: ayar penceresi doğrudan ilgili bölümde, ilgili kutu vurgulu açılır (data-go="bölüm#öğe").
document.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]');
  if (go && !document.body.classList.contains('editing')) window.masa.goSettings(go.dataset.go);
});
window.Layout.attach({ fit, fitClasses, paintGlass, publishRects, relayout, state: () => state });
window.Mascot?.attach({ publish: () => publishRects() });
$('focusCard').addEventListener('click', () => window.masa.focus('toggle'));
// Oyun fırsatları, etkinlikler ve dersler başlığa tıklayınca açılır/kapanır (fırsatlar kapalı, diğerleri açık başlar;
// son durum hatırlanır). Açılış sırasında aside'ın ResizeObserver'ı camı ve tıklama alanlarını izler;
// bitince ders çizelgesi kalan yere göre yeniden ölçülür.
for (const [card, btn, body] of [['deals', 'dealsToggle', 'dealsBody'], ['etkinlik', 'etkToggle', 'etkBody'], ['yemek', 'kykToggle', 'kykBody'], ['namaz', 'nmzToggle', 'nmzBody'], ['dini', 'dnToggle', 'dnBody'], ['classes', 'clsToggle', 'clsBody']]) {
  const key = `masa.acik.${card}`;
  const set = (open) => { $(card).classList.toggle('open', open); $(btn).setAttribute('aria-expanded', String(open)); };
  try { const v = localStorage.getItem(key); if (v != null) set(v === '1'); } catch { /* depolama kapalı */ }
  $(btn).addEventListener('click', () => {
    const open = !$(card).classList.contains('open');
    set(open);
    try { localStorage.setItem(key, open ? '1' : '0'); } catch { /* depolama kapalı */ }
    if (open && card === 'classes') fitClasses();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { fitClasses(); fitAside(); paintGlass(); publishRects(); }
  });
  $(body).addEventListener('transitionend', (e) => {
    if (e.target !== e.currentTarget || e.propertyName !== 'grid-template-rows') return;
    fitClasses(); fitAside(); paintGlass(); publishRects();
  });
}

// Bir kart sonradan büyüyünce (şarkı sözü belirdi, ses kartına uygulama eklendi, hava yüklendi) sütun ekranın altından
// taşabiliyordu: taşma görülünce kartlar yeniden sığdırılır (fit aynı ölçeği verirse boy değişmez, döngü olmaz).
let refitRaf = 0;
const overflowing = () => document.querySelector('.stack').getBoundingClientRect().bottom > innerHeight - 4;
const glassWatch = new ResizeObserver(() => {
  paintGlass(); publishRects();
  if (!refitRaf && overflowing()) refitRaf = requestAnimationFrame(() => { refitRaf = 0; if (overflowing()) { fit(); paintGlass(); publishRects(); } });
});
glassWatch.observe(document.querySelector('.stack'));
glassWatch.observe($('aside'));
// Saat (saat:dakika) ve gün/saat gösteren kartlar (oyun fırsatları, etkinlikler, yemekhane) dakika sınırında.
// Müzik kartı yalnız açıkken: çalarken saniyede bir (ilerleme), duraklatılmışken 5 sn'de bir.
// Odak sayacı yalnız tur sürerken, saniye sınırının hemen arkasında (setInterval kayınca saniye atlıyordu).
// Kartlar görünmezken (dormant) hiçbiri çalışmaz; görünür olunca wakeAll hepsini tek seferde yeniler.
let minuteTimer = null, musicTimer = null, focusTimer = null;
function minuteTick() {
  clearTimeout(minuteTimer);
  minuteTimer = null;
  if (dormant()) return;
  renderClock();
  if (state) { renderDeals(); renderEtkinlik(); renderKyk(); renderNamaz(); renderDini(); renderCC(); }
  minuteTimer = setTimeout(minuteTick, 60000 - (Date.now() % 60000) + 40);
}
function musicTick() {
  clearTimeout(musicTimer);
  musicTimer = null;
  if (dormant() || !state) return;
  renderMusic();
  const m = window.masaShownMedia;
  if (!m) return; // kart kapandı; yeni şarkı durum güncellemesiyle gelir
  musicTimer = setTimeout(musicTick, m.status === 'Paused' || m.status === 'Stopped' ? 5000 : 1000 - (Date.now() % 1000) + 20);
}
function focusTick() {
  clearTimeout(focusTimer);
  focusTimer = null;
  renderFocus();
  const f = state?.focus;
  if (dormant() || !f?.running || $('focusCard').hidden) return;
  focusTimer = setTimeout(focusTick, ((((f.endsAt - Date.now()) % 1000) + 1000) % 1000) + 15);
}
function ensureTicks() {
  if (dormant()) return;
  if (!minuteTimer) minuteTick();
  if (!musicTimer && window.masaShownMedia) musicTick();
  if (!focusTimer && state?.focus?.running) focusTick();
}
function wakeAll() {
  if (dormant()) return;
  renderClock();
  if (state) { renderMusic(); renderFocus(); }
  room?.wake();
  ccBot.wake();
  ensureTicks();
  kickLyrics();
}
window.masa.onVisible?.((v) => {
  if (sleeping === !v) return;
  sleeping = !v;
  wakeAll();
});
minuteTick();
setInterval(() => { if (state && !dormant()) refreshBackground(false); }, 60000);
window.sceneDebug = (v) => { debug = v; refreshBackground(true); };
window.masa.onRedraw(() => refreshBackground(true));
// Sık değişen bölümler (ölçümler, ekran süresi, müzik, odak): yalnız ilgili kart yenilenir; yerleşim, cam ve tıklama
// alanları yeniden hesaplanmaz (kart gizlenip açılırsa ilgili çizici kendisi yerleştirir). Diğer her şey değişince
// (ayarlar, dersler, yapılacaklar…) bütün kartlar ve yerleşim baştan.
const LIGHT = ['sys', 'live', 'net', 'today', 'week', 'days', 'media', 'focus', 'cc'];
const minsOf = (rows) => Math.floor((rows || []).reduce((a, r) => a + r.secs, 0) / 60);
const lightSig = (s, k) => {
  if (k === 'today' || k === 'week') return JSON.stringify([minsOf(s[k]), (s[k] || []).slice(0, 3).map((r) => [r.name, Math.floor(r.secs / 60)])]);
  if (k === 'days') return JSON.stringify((s.days || []).map((d) => Math.floor(d.secs / 60)));
  return JSON.stringify(s[k] ?? null);
};
let restKey = null;
const lightKeys = {};
window.masa.onState((s) => {
  const rest = { ...s };
  for (const k of LIGHT) delete rest[k];
  const restNow = JSON.stringify(rest);
  const changed = LIGHT.filter((k) => { const v = lightSig(s, k); if (lightKeys[k] === v) return false; lightKeys[k] = v; return true; });
  state = s;
  if (restNow === restKey) {
    const has = (...ks) => ks.some((k) => changed.includes(k));
    if (has('sys', 'live', 'net')) renderSystem();
    if (has('today', 'week', 'days')) { renderUsage(); renderWeek(); }
    if (has('media')) { renderMusic(); kickLyrics(); }
    if (has('focus')) focusTick();
    if (has('cc')) renderCC();
    window.Mascot?.sync(s); // maskot müzik/odak/internet değişince de pozunu alır
    ensureTicks();
    return;
  }
  restKey = restNow;
  window.MasaPhoto.sync(s);
  window.Mascot?.sync(s);
  const looked = applyLooks();
  renderWords();
  fit();
  // Yazı tipi değişince kartların boyu değişir: yazı yüklenince yerleşim, cam ve tıklama alanları yenilenir.
  if (looked) document.fonts.ready.then(() => { fit(); paintGlass(); publishRects(); });
  window.Layout.onState();
  refreshBackground(false);
  publishRects();
  ensureTicks();
  kickLyrics();
});
window.MasaPhoto.onChange(() => refreshBackground(false));
renderClock();
publishRects();
// Klasör aç kartı: klasör açılınca ya da Esc'le odak bırakılır; kutudan çıkınca liste kapanır.
{
  const box = document.getElementById('finder');
  const input = box.querySelector('.fd-in');
  const fd = window.Finder.mount(box, { limit: 5, onEsc: () => input.blur(), onOpened: () => input.blur() });
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) fd.reset(); }, 150));
}

// ── Kartların çekilmesi: ayarlar açıkken (away) hepsi ──
// Sağdaki sütun önce, sonra soldaki; her kart bir öncekinden biraz sonra, dönüşte ters sırayla.
// Çekilen kart tıklama almaz; geri gelince camı yeniden boyanır, tıklama alanları yeniden gönderilir.
function stagger(on, keep) {
  const cards = [...document.querySelectorAll('.stack > .glass, .aside > *')].filter((c) => !c.hidden && !c.classList.contains('off') && !keep.has(c.id));
  cards.forEach((c, i) => c.style.setProperty('--d', `${(on ? i : cards.length - 1 - i) * 0.022}s`));
}
let settleTimer = null;
function settle() {
  clearTimeout(settleTimer);
  settleTimer = setTimeout(() => { paintGlass(); publishRects(); }, 950);
}
function setAway(on) {
  if (away === on) return;
  away = on;
  stagger(on, new Set());
  document.body.classList.toggle('away', on);
  publishRects();
  settle();
  if (!on) wakeAll();
}
if (window.masa.onAway) window.masa.onAway(setAway);

// ── Gizle düğmesi: basınca kartlar seçili tarzla (çekmece, dither, kâğıt uçak) kapanır, geriye sağ üst köşede Masa logosu
// (Ayarlar → Logo'da seçili olan) kalır. Logoya basınca kartlar aynı tarzla geri gelir. Gizliyken tıklama alanı yalnız logo.
let holeBusy = false;
// Pixel boyu: düğmenin dokuzda biri kadar, cihaz pikseline tam oturur (bulanık kenar olmasın).
const pixSize = () => { const d = devicePixelRatio || 1; return Math.max(2, Math.round(($('hole').offsetWidth || 28) / 9 * d)) / d; };
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const holeStyle = () => window.MasaHoles.pick(state?.settings.holeStyle);
// Gizliyken kalan logo: pencerenin sağ üst köşesinde, kartlar her tarzda oraya kapanır ve oradan açılır.
const LOGO_SIZE = 46, LOGO_GAP = 18;
const logoSpot = () => ({ x: innerWidth - LOGO_GAP - LOGO_SIZE / 2, y: LOGO_GAP + LOGO_SIZE / 2 });
const STAR = (() => {
  const img = $('starLogo');
  img.addEventListener('error', () => { if (!img.src.endsWith('/masa.png')) img.src = 'img/logo/masa.png'; });
  return {
    show(p) {
      const btn = $('star'), S = LOGO_SIZE;
      const src = `img/logo/${state?.settings.logo || 'masa'}.png`;
      if (img.getAttribute('src') !== src) img.src = src;
      btn.style.width = `${S}px`; btn.style.height = `${S}px`;
      btn.style.marginLeft = `${-S / 2}px`; btn.style.marginTop = `${-S / 2}px`;
      for (const a of btn.getAnimations()) a.cancel(); // önceki çıkışın scale 0'da kalan izi (fill: forwards) silinsin
      place(btn, p); btn.hidden = false;
    },
    hide() { const btn = $('star'); btn.hidden = true; for (const a of btn.getAnimations()) a.cancel(); },
  };
})();
// Düğmenin simgesi ve ipucu seçili tarza göre.
let holeIconKey = '';
function renderHoleStyle() {
  const style = holeStyle();
  if (style === holeIconKey) return;
  holeIconKey = style;
  const b = $('hole');
  b.querySelector('svg').innerHTML = window.MasaHoles.ICONS[style];
  b.title = window.MasaHoles.TITLES[style];
  b.setAttribute('aria-label', b.title);
}
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const holeCards = () => [...document.querySelectorAll('.stack > .glass, .aside > *')].filter((c) => !c.hidden && !c.classList.contains('off') && c.getClientRects().length);
const mid = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r }; };
const place = (el, p) => { el.style.left = `${p.x}px`; el.style.top = `${p.y}px`; };
// Logo kartlar dönerken hafifçe büyüyüp söner.
const tokenOut = (star, dur) => star.animate([{ scale: 1 }, { scale: 1.25, offset: 0.3 }, { scale: 0 }], { duration: dur, easing: 'ease-in', fill: 'forwards' });
const px = (v) => `${v.toFixed(1)}px`;

// Her tarz: out(kartlar, düğme) gizler, in(kartlar, işaret, işaret düğmesi) geri getirir; ikisi de toplam süreyi (ms) döner.
// Kartlar yakından uzağa sıralı gelir. Gizleyen animasyonlar fill: forwards (bitince done() iptal eder, kartlar zaten gizli),
// getirenler fill: backwards (sırası gelene kadar görünmez).
// Dither maskeleri: 4×4 Bayer deseninin 17 eşiği, kenarı 4 pixel olan küçük karo (mask-repeat ile kartı kaplar).
const DITHER = (() => {
  let size = 0, list = [];
  return () => {
    const P = pixSize();
    if (P === size) return list;
    size = P;
    const cv = document.createElement('canvas'), d = Math.round(P * devicePixelRatio) || 2;
    cv.width = cv.height = 4 * d;
    const g = cv.getContext('2d');
    list = [];
    for (let lv = 0; lv <= 16; lv++) {
      g.clearRect(0, 0, 4 * d, 4 * d);
      g.fillStyle = '#000';
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (BAYER[y][x] >= lv) g.fillRect(x * d, y * d, d, d);
      list.push(`url(${cv.toDataURL()})`);
    }
    return list;
  };
})();
const ditherFrames = (from, to) => {
  const m = DITHER(), sz = `${4 * pixSize()}px ${4 * pixSize()}px`, out = [];
  const n = Math.abs(to - from), dir = Math.sign(to - from);
  for (let k = 0; k <= n; k++) out.push({ maskImage: m[from + k * dir], webkitMaskImage: m[from + k * dir], maskSize: sz, webkitMaskSize: sz, maskRepeat: 'repeat', webkitMaskRepeat: 'repeat' });
  return out;
};
// Kâğıt uçak: dikdörtgen önce sivri uçlu uçak biçimine katlanır, sonra kavisle hedefe süzülür.
const PLANE_R = 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)', PLANE_P = 'polygon(0% 0%, 100% 50%, 0% 100%, 28% 50%)';
function planeFrames(m, t) {
  const dx = t.x - m.x, dy = t.y - m.y, sc = Math.min(0.5, 70 / m.r.width), side = dx < 0 ? 1 : -1;
  const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
  return [
    { clipPath: PLANE_R, transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)', opacity: 1 },
    { clipPath: PLANE_P, transform: `translate(0px, 0px) rotate(0deg) scale(${sc.toFixed(3)}, ${(sc * 0.8).toFixed(3)})`, opacity: 1, offset: 0.3 },
    { clipPath: PLANE_P, transform: `translate(${px(dx * 0.3 + side * 40)}, ${px(dy * 0.3 + 30)}) rotate(${(ang * 0.4).toFixed(1)}deg) scale(${(sc * 0.75).toFixed(3)}, ${(sc * 0.6).toFixed(3)})`, opacity: 1, offset: 0.62 },
    { clipPath: PLANE_P, transform: `translate(${px(dx)}, ${px(dy)}) rotate(${ang.toFixed(1)}deg) scale(${(sc * 0.2).toFixed(3)}, ${(sc * 0.16).toFixed(3)})`, opacity: 0 },
  ];
}
const HOLE_FX = {
  // Çekmece: kartlar sırayla logoya kayıp çekilir (önce hafif geri esner); dönüşte logodan yaylanarak çıkar.
  cekmece: {
    out(cards, h) {
      const STEP = 55, D = 420;
      [...cards].reverse().forEach(({ c, m }, i) => {
        c.animate([
          { transform: 'translate(0px, 0px) scale(1)', opacity: 1 },
          { transform: `translate(${px(h.x - m.x)}, ${px(h.y - m.y)}) scale(.12)`, opacity: 0 },
        ], { duration: D, delay: i * STEP, easing: 'cubic-bezier(.55,-0.35,.8,.45)', fill: 'forwards' });
      });
      return (cards.length - 1) * STEP + D + 40;
    },
    in(cards, s, star) {
      const STEP = 55, D = 480, BEGIN = 120;
      tokenOut(star, 260);
      cards.forEach(({ c, m }, i) => {
        c.animate([
          { transform: `translate(${px(s.x - m.x)}, ${px(s.y - m.y)}) scale(.12)`, opacity: 0 },
          { transform: 'translate(0px, 0px) scale(1)', opacity: 1 },
        ], { duration: D, delay: BEGIN + i * STEP, easing: 'cubic-bezier(.2,.75,.3,1.4)', fill: 'backwards' });
      });
      return BEGIN + (cards.length - 1) * STEP + D + 60;
    },
  },

  // Dither: kart eski oyunlardaki gibi damalı pixel desenle olduğu yerde erir; dönüşte aynı desenle belirir.
  dither: {
    out(cards) {
      const STEP = 70, D = 560;
      cards.forEach(({ c }, i) => c.animate(ditherFrames(0, 16), { duration: D, delay: i * STEP, easing: 'linear', fill: 'forwards' }));
      return (cards.length - 1) * STEP + D + 40;
    },
    in(cards, s, star) {
      const STEP = 70, D = 560, BEGIN = 120;
      tokenOut(star, 260);
      cards.forEach(({ c }, i) => c.animate(ditherFrames(16, 0), { duration: D, delay: BEGIN + i * STEP, easing: 'linear', fill: 'backwards' }));
      return BEGIN + (cards.length - 1) * STEP + D + 60;
    },
  },

  // Kâğıt uçak: her kart katlanıp uçak olur, kavis çizerek logoya süzülür; dönüşte logodan uçup yerine inip açılır.
  ucak: {
    out(cards, h) {
      const STEP = 110, D = 900;
      cards.forEach(({ c, m }, i) => c.animate(planeFrames(m, h), { duration: D, delay: i * STEP, easing: 'ease-in-out', fill: 'forwards' }));
      return (cards.length - 1) * STEP + D + 40;
    },
    in(cards, s, star) {
      const STEP = 110, D = 900, BEGIN = 120;
      tokenOut(star, 260);
      cards.forEach(({ c, m }, i) => {
        const f = planeFrames(m, s).reverse().map((k, j, a) => ({ ...k, offset: j === 0 ? 0 : j === a.length - 1 ? 1 : 1 - k.offset }));
        c.animate(f, { duration: D, delay: BEGIN + i * STEP, easing: 'ease-in-out', fill: 'backwards' });
      });
      return BEGIN + (cards.length - 1) * STEP + D + 60;
    },
  },
};

function swallow() {
  if (swallowed || holeBusy || away) return;
  holeBusy = true;
  const style = holeStyle();
  const h = logoSpot(), star = $('star');
  const cards = holeCards().map((c) => ({ c, m: mid(c) })).sort((a, b) => Math.hypot(a.m.x - h.x, a.m.y - h.y) - Math.hypot(b.m.x - h.x, b.m.y - h.y));
  const done = () => {
    swallowed = true;
    document.body.classList.add('swallowed');
    for (const { c } of cards) for (const a of c.getAnimations()) a.cancel();
    STAR.show(h);
    if (!calm()) star.animate([{ scale: 0 }, { scale: 1.25, offset: 0.55 }, { scale: 1 }], { duration: 520, easing: 'cubic-bezier(.2,.75,.3,1.3)' });
    holeBusy = false;
    publishRects();
  };
  if (calm() || !cards.length) { done(); return; }
  setTimeout(done, HOLE_FX[style].out(cards, h));
}
function emerge() {
  if (!swallowed || holeBusy || away) return;
  holeBusy = true;
  const star = $('star'), s = mid(star);
  swallowed = false;
  document.body.classList.remove('swallowed');
  const cards = holeCards().map((c) => ({ c, m: mid(c) })).sort((a, b) => Math.hypot(a.m.x - s.x, a.m.y - s.y) - Math.hypot(b.m.x - s.x, b.m.y - s.y));
  const done = () => { STAR.hide(); holeBusy = false; paintGlass(); publishRects(); wakeAll(); };
  if (calm() || !cards.length) { done(); return; }
  setTimeout(done, HOLE_FX[holeStyle()].in(cards, s, star));
}
$('hole').addEventListener('click', swallow);
// ── Açılış: main/intro.js logo penceresini oynatırken kartlar gizli bekler (?intro=1); logo sütunun tepesine varınca
// kartlar o noktadan yukarıdan aşağı sırayla yaylanarak yerine gelir. Haber gelmezse 6 sn sonra kendiliğinden görünür.
let introDone = new URLSearchParams(location.search).get('intro') !== '1';
if (!introDone) { document.body.classList.add('intro-wait'); setTimeout(playIntro, 6000); }
function playIntro() {
  if (introDone) return;
  introDone = true;
  const cards = holeCards().map((c) => ({ c, m: mid(c) })).sort((a, b) => a.m.r.top - b.m.r.top || a.m.x - b.m.x);
  document.body.classList.remove('intro-wait');
  if (calm() || !cards.length) return;
  const st = document.querySelector('.stack').getBoundingClientRect(), o = { x: st.left + st.width / 2, y: cards[0].m.r.top + 20 };
  cards.forEach(({ c, m }, i) => c.animate([
    { transform: `translate(${px(o.x - m.x)}, ${px(o.y - m.y)}) scale(.1)`, opacity: 0 },
    { transform: 'translate(0px, 0px) scale(1)', opacity: 1 },
  ], { id: 'intro', duration: 540, delay: i * 60, easing: 'cubic-bezier(.2,.75,.3,1.35)', fill: 'backwards' }));
}
window.masa.onIntro?.(playIntro);
$('star').addEventListener('click', emerge);
// Güvenlik ağı: kartlar logodayken ayarlar açılırsa (tepsi, Ctrl+Alt+M) kartlar geri gelir; yutma sürerken açılırsa bitince gelir.
window.masa.onRestore?.(() => { if (swallowed) emerge(); else if (holeBusy) setTimeout(() => { if (swallowed) emerge(); }, 3200); });

// ── Günün şiiri: Masa camı (varsayılan), pixel parşömen, ebru, defter, gece ──
let poemKey = '';
const parchment = window.PoemScroll.start($('poemScroll'), $('poem'), { lite: () => !!state?.lite, sleeping: () => dormant() || $('poem').hidden || $('poem').classList.contains('off') });
function renderPoem() {
  const p = state?.poem;
  const card = $('poem');
  const show = !!(p && Array.isArray(p.l));
  if (card.hidden === show) { card.hidden = !show; fit(); publishRects(); }
  if (!show) return;
  const theme = POEM_THEMES.includes(state.settings.poemTheme) ? state.settings.poemTheme : 'parsomen';
  if (card.dataset.theme !== theme) { const open = card.classList.contains('open'); card.dataset.theme = theme; setupRoll(open); parchment.redraw(); fit(); publishRects(); }
  const key = p.l.join('|');
  if (key === poemKey) return;
  poemKey = key;
  // Her harf ayrı: dizeler sırayla, harf harf yazılır gibi belirir; şair en son.
  const box = $('poemLines');
  let n = 0;
  box.replaceChildren(...p.l.map((t) => {
    const line = document.createElement('p');
    for (const ch of t) {
      const c = document.createElement('i');
      c.textContent = ch;
      c.style.setProperty('--i', String(n++));
      line.append(c);
    }
    n += 8; // satır sonu: kalem bir an durur
    return line;
  }));
  $('poemShutBy').textContent = p.a;
  const by = $('poemBy');
  by.replaceChildren(`— `, Object.assign(document.createElement('b'), { textContent: p.a }));
  if (p.t) by.append(Object.assign(document.createElement('span'), { textContent: ` · ${p.t}` }));
  by.style.setProperty('--after', `${n * 34}ms`);
  for (const el of [box, by]) { el.classList.remove('ink'); void el.offsetWidth; el.classList.add('ink'); }
  parchment.setText(key);
  publishRects();
}
$('poemNext').addEventListener('click', (e) => { e.stopPropagation(); window.masa.poemNext?.(); });

// Parşömen kapalı bir rulo olarak durur; tıklayınca aşağı doğru açılır, yine tıklayınca sarılıp kapanır.
// Yükseklik JS ile canlandırılır (kapalı → içeriğin doğal boyu); tuval (scroll.js) her karede bu boydan açılma
// oranını hesaplar: alttaki rulo iner ve incelir. Açılınca dizeler yeniden harf harf yazılır.
const ROLL_EM = 3.3;
let rollEnd = null;
const isRoll = () => POEM_THEMES.includes($('poem').dataset.theme);
const rollH0 = () => (parseFloat(getComputedStyle($('poem')).fontSize) || 14) * ROLL_EM;
// keepOpen: ◐ ile tema açık rulonun içinden değişti; rulo açık kalır, yalnız görünüm değişir.
function setupRoll(keepOpen = false) {
  const card = $('poem');
  clearTimeout(rollEnd);
  card.classList.remove('open', 'rolling');
  if (!isRoll() || keepOpen) {
    card.style.height = '';
    delete card.dataset.roll;
    if (keepOpen) card.classList.add('open');
    return;
  }
  card.style.height = `${ROLL_EM}em`;
  card.dataset.roll = '1';
  card.dataset.h0 = String(rollH0());
}
function naturalHeight(card) {
  const was = card.style.height;
  card.style.height = 'auto';
  const h = card.getBoundingClientRect().height;
  card.style.height = was;
  return h;
}
function rollPoem(open) {
  const card = $('poem');
  if (!isRoll() || card.hidden || card.classList.contains('open') === open) return;
  clearTimeout(rollEnd);
  const from = card.getBoundingClientRect().height;
  card.classList.add('open'); // ölçü açık düzenle alınır
  const full = naturalHeight(card);
  card.classList.toggle('open', open);
  card.dataset.roll = '1';
  card.dataset.h0 = String(rollH0());
  card.dataset.h1 = String(full);
  card.style.height = `${from}px`;
  void card.offsetHeight;
  card.classList.add('rolling');
  card.style.height = open ? `${full}px` : `${ROLL_EM}em`;
  parchment.redraw();
  if (open) for (const el of [$('poemLines'), $('poemBy')]) { el.classList.remove('ink'); void el.offsetWidth; el.classList.add('ink'); }
  const ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : open ? 950 : 650;
  rollEnd = setTimeout(() => {
    card.classList.remove('rolling');
    // Tam açıkken boy içeriğe bırakılır (↻ ile şiir değişince kart kendiliğinden uyar).
    if (open) { card.style.height = ''; delete card.dataset.roll; }
    parchment.redraw();
    fitClasses();
    publishRects();
  }, ms + 30);
}
$('poem').addEventListener('click', (e) => {
  if (!isRoll() || e.target.closest('button')) return;
  rollPoem(!$('poem').classList.contains('open'));
});
// ◐: temalar sırayla (ayar olarak kaydedilir, Ayarlar'daki seçimle aynı).
// Sıra ◐ düğmesinin sırası; adlar scroll.js'te (PoemScroll.THEMES), ayarlarla aynı liste (main/settings.js).
const POEM_THEMES = ['parsomen', 'masa', 'gece', 'ebru', 'ferman', 'papirus', 'washi', 'defter', 'hazine', 'ayaz', 'sakura', 'orman', 'kadife', 'tebesir'];
$('poemTheme').addEventListener('click', (e) => {
  e.stopPropagation();
  const now = $('poem').dataset.theme || 'parsomen';
  window.masa.setSetting('poemTheme', POEM_THEMES[(POEM_THEMES.indexOf(now) + 1) % POEM_THEMES.length]);
});

// ── Cam dokunuşu ──
// İmleç kartın üstündeyken yüzeyde hafif ışık (::after, --mx/--my) gezer, kart imlece doğru en çok 2 px kayar.
// Pencere boş yerde tıklamayı masaüstüne geçirdiği için çıkışı ana süreç bildirir (scene:hover).
{
  let lit = null, raf = 0, last = null;
  const off = () => { if (lit) { lit.classList.remove('lit'); lit = null; } };
  const shift = (v, size) => `${(Math.round(((v / size) - 0.5) * 8) / 2).toFixed(1)}px`;
  const apply = () => {
    raf = 0;
    const card = last?.target?.closest?.('.glass');
    if (card !== lit) off();
    if (!card || card.id === 'pix' || card.id === 'poem' || gone(card)) return;
    const r = card.getBoundingClientRect();
    const x = last.clientX - r.left, y = last.clientY - r.top;
    card.style.setProperty('--mx', `${Math.round(x)}px`);
    card.style.setProperty('--my', `${Math.round(y)}px`);
    card.style.setProperty('--tx', shift(x, r.width));
    card.style.setProperty('--ty', shift(y, r.height));
    if (lit !== card) { lit = card; card.classList.add('lit'); }
  };
  document.addEventListener('pointermove', (e) => { last = e; if (!raf) raf = requestAnimationFrame(apply); }, { passive: true });
  document.documentElement.addEventListener('pointerleave', off);
  window.masa.onHover?.((inside) => { if (!inside) off(); });
}

// Kart görünür olunca yerine süzülür; kısa bir değer (derece, kur, gün sayısı) değişince yumuşakça yenilenir.
{
  const enter = (card) => {
    card.classList.remove('enter');
    void card.offsetWidth;
    card.classList.add('enter');
  };
  document.addEventListener('animationend', (e) => {
    if (e.animationName === 'cardIn') e.target.classList.remove('enter');
    if (e.animationName === 'tick') e.target.classList.remove('tick');
  });
  const cardWatch = new MutationObserver((list) => {
    for (const m of list) {
      const card = m.target;
      if (m.attributeName === 'hidden' && m.oldValue !== null && !card.hidden) enter(card);
      else if (m.attributeName === 'class' && /\boff\b/.test(m.oldValue || '') && !card.classList.contains('off')) enter(card);
    }
  });
  for (const c of document.querySelectorAll('.stack > .glass, .aside > .glass')) {
    cardWatch.observe(c, { attributes: true, attributeFilter: ['hidden', 'class'], attributeOldValue: true });
  }
  // Sık değişen yerler (saniyede bir: odak, müzik, sözler; 5 sn'de bir: sistem) nefes almaz, göz yorulmasın.
  const CALM = '#pix, #music, #lyric, #focusCard, .sys, .finder, #clsTime, #poem';
  const tickedAt = new WeakMap();
  const textWatch = new MutationObserver((list) => {
    const now = Date.now();
    for (const m of list) {
      if (m.type !== 'childList') continue;
      const el = m.target;
      if (!(el instanceof HTMLElement) || el.closest(CALM)) continue;
      const before = [...m.removedNodes].map((n) => n.textContent).join('');
      const after = el.textContent;
      if (!before || before === after || after.length > 24 || el.children.length) continue;
      if (now - (tickedAt.get(el) || 0) < 2000) continue;
      tickedAt.set(el, now);
      el.classList.remove('tick');
      void el.offsetWidth;
      el.classList.add('tick');
    }
  });
  textWatch.observe(document.querySelector('.stack'), { childList: true, subtree: true });
  textWatch.observe($('aside'), { childList: true, subtree: true });
}

// ── Gün sonu kartpostalı ──
// Ana süreç akşam (21:30) ister; sayfa odanın o anki görüntüsü ve günün özetiyle 1600×1000 PNG çizer.
const POST_W = 1600, POST_H = 1000;
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function paperBack(g, w, h) {
  if (blurred.width) {
    const k = Math.max(w / blurred.width, h / blurred.height);
    g.drawImage(blurred, (w - blurred.width * k) / 2, (h - blurred.height * k) / 2, blurred.width * k, blurred.height * k);
  } else {
    const t = g.createLinearGradient(0, 0, w, h);
    t.addColorStop(0, '#1d2552');
    t.addColorStop(1, '#0b0d18');
    g.fillStyle = t;
    g.fillRect(0, 0, w, h);
  }
  g.fillStyle = 'rgba(6,8,16,.38)';
  g.fillRect(0, 0, w, h);
}
const toBytes = (canvas) => new Promise((res) => canvas.toBlob(async (b) => res(b ? new Uint8Array(await b.arrayBuffer()) : null), 'image/png'));
const hm = (secs) => {
  const m = Math.round(secs / 60);
  return m >= 60 ? `${Math.floor(m / 60)} sa ${m % 60} dk` : `${m} dk`;
};

async function drawPostcard(info) {
  await Promise.all(['200 72px Outfit', '300 30px Outfit', '400 30px Outfit'].map((f) => document.fonts.load(f).catch(() => {})));
  const c = Object.assign(document.createElement('canvas'), { width: POST_W, height: POST_H });
  const g = c.getContext('2d');
  paperBack(g, POST_W, POST_H);
  const M = 64;
  roundRect(g, M, M, POST_W - M * 2, POST_H - M * 2, 46);
  g.fillStyle = 'rgba(10,12,22,.74)';
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,.16)';
  g.lineWidth = 2;
  g.stroke();
  // Oda: kartın o anki karesi, keskin piksellerle.
  const pix = $('pixCanvas');
  const roomOn = !$('pix').hidden && !$('pix').classList.contains('off') && pix.width > 0 && pix.height > 0;
  let y = M + 40;
  if (roomOn) {
    const bw = POST_W - M * 2 - 80, bh = 470;
    const k = Math.min(bw / pix.width, bh / pix.height);
    const w = pix.width * k, h = pix.height * k, x = (POST_W - w) / 2;
    g.save();
    roundRect(g, x, y, w, h, 26);
    g.clip();
    g.imageSmoothingEnabled = false;
    g.drawImage(pix, x, y, w, h);
    g.restore();
    y += h + 56;
  } else y += 40;
  const X = M + 72;
  g.fillStyle = '#fdfbf7';
  g.font = '200 72px Outfit, "Segoe UI", sans-serif';
  g.textBaseline = 'alphabetic';
  g.fillText(info.date, X, y + 50);
  y += 104;
  const rows = [];
  if (info.weather) rows.push(['Hava', `${info.city ? `${info.city} · ` : ''}${info.weather.temp}° ${weatherKind(info.weather.code, true)[1].toLocaleLowerCase('tr')}`]);
  if (info.song) rows.push(['Günün şarkısı', info.song]);
  rows.push(['Odak', info.focus.count ? `${info.focus.count} tur · ${info.focus.mins} dk` : 'bugün odak turu yok']);
  if (info.screen >= 60) rows.push(['Ekranda', hm(info.screen)]);
  for (const [k, v] of rows) {
    g.font = '300 26px Outfit, "Segoe UI", sans-serif';
    g.fillStyle = 'rgba(253,251,247,.62)';
    g.fillText(k, X, y);
    g.font = '400 30px Outfit, "Segoe UI", sans-serif';
    g.fillStyle = '#fdfbf7';
    let text = v;
    while (g.measureText(text).width > (info.poem ? 520 : POST_W - X - 300 - M) && text.length > 4) text = `${text.slice(0, -2)}…`;
    g.fillText(text, X + 230, y);
    y += 50;
  }
  // Sağda günün şiiri: dört dize, altında şair.
  if (info.poem?.l?.length === 4) {
    const PX = POST_W / 2 + 110;
    let py = (roomOn ? M + 40 + 470 + 56 : M + 80) + 40;
    g.font = '300 22px Outfit, "Segoe UI", sans-serif';
    g.fillStyle = 'rgba(253,251,247,.5)';
    g.fillText('Günün şiiri', PX, py);
    py += 50;
    g.font = '300 29px Outfit, "Segoe UI", sans-serif';
    g.fillStyle = 'rgba(253,251,247,.92)';
    info.poem.l.forEach((line, i) => {
      let t = line;
      while (g.measureText(t).width > POST_W - PX - M - 60 && t.length > 4) t = `${t.slice(0, -2)}…`;
      g.fillText(t, PX + (i % 2 ? 26 : 0), py);
      py += 44;
    });
    g.font = '400 22px Outfit, "Segoe UI", sans-serif';
    g.fillStyle = 'rgba(253,251,247,.55)';
    g.fillText(`— ${info.poem.a}`, PX, py + 14);
  }
  g.font = '300 22px Outfit, "Segoe UI", sans-serif';
  g.fillStyle = 'rgba(253,251,247,.45)';
  g.textAlign = 'right';
  g.fillText('Masa · günün kartpostalı', POST_W - M - 48, POST_H - M - 36);
  return c;
}

async function drawCollage({ week, cards }) {
  const imgs = await Promise.all(cards.map((src) => new Promise((res) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = src;
  })));
  const list = imgs.filter(Boolean);
  if (list.length < 2) return null;
  const cols = list.length <= 4 ? 2 : list.length <= 6 ? 3 : 4;
  const rows = Math.ceil(list.length / cols);
  const CW = 800, CH = 500, GAP = 36, M = 72, HEAD = 120;
  const c = Object.assign(document.createElement('canvas'), { width: M * 2 + cols * CW + (cols - 1) * GAP, height: M * 2 + HEAD + rows * CH + (rows - 1) * GAP });
  const g = c.getContext('2d');
  paperBack(g, c.width, c.height);
  await document.fonts.load('200 64px Outfit').catch(() => {});
  g.fillStyle = '#fdfbf7';
  g.font = '200 64px Outfit, "Segoe UI", sans-serif';
  g.fillText(`Hafta ${Number(week.split('-H')[1])}`, M, M + 64);
  list.forEach((im, i) => {
    const x = M + (i % cols) * (CW + GAP), yy = M + HEAD + Math.floor(i / cols) * (CH + GAP);
    g.save();
    roundRect(g, x, yy, CW, CH, 22);
    g.clip();
    g.drawImage(im, x, yy, CW, CH);
    g.restore();
  });
  return c;
}

window.masa.onPostcardMake?.(async (info) => {
  try {
    const bytes = await toBytes(await drawPostcard(info));
    if (bytes) await window.masa.postcardSave('day', info.day, bytes);
  } catch (e) { console.error(`kartpostal çizilemedi: ${e.message}`); }
});
window.masa.onPostcardCollage?.(async (info) => {
  try {
    const c = await drawCollage(info);
    const bytes = c && await toBytes(c);
    if (bytes) await window.masa.postcardSave('week', info.week, bytes);
  } catch (e) { console.error(`kolaj çizilemedi: ${e.message}`); }
});

window.masa.ready();
