// README başlığı: docs/img/banner.svg (hareketli SVG; GitHub <img> içinde CSS animasyonlarını oynatır).
// Masa'nın duvar kağıdındaki dalga çizgileri salınır, üstünde küçük cam kartlar süzülür; klasör aç kartına komut yazılır.
const fs = require('fs');
const path = require('path');

const W = 1280, H = 380;
const N = 26;
const lines = [];
for (let i = 0; i < N; i++) {
  const k = i / (N - 1);
  const y0 = 350 - k * 150, y1 = 120 + k * 110, y2 = 330 - k * 90, y3 = 30 + k * 150;
  const d = `M-40 ${y0.toFixed(1)} C 260 ${(y0 + 30).toFixed(1)}, 380 ${y1.toFixed(1)}, 640 ${(y1 + 40).toFixed(1)} S 980 ${y2.toFixed(1)}, ${W + 40} ${y3.toFixed(1)}`;
  const a = (0.16 + 0.5 * Math.sin(Math.PI * k)).toFixed(2);
  lines.push(`<path class="w" style="animation-delay:-${(k * 6).toFixed(2)}s" d="${d}" stroke="url(#lg)" stroke-opacity="${a}"/>`);
}

// Ekolayzır çubukları (müzik kartı).
const bars = [0, 1, 2, 3, 4, 5, 6].map((i) => `<rect class="eq" style="animation-delay:-${(i * 0.37).toFixed(2)}s;animation-duration:${(0.9 + (i % 3) * 0.23).toFixed(2)}s" x="${i * 7}" y="0" width="4" height="22" rx="2"/>`).join('');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Masa">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#141627"/><stop offset=".6" stop-color="#0d0f19"/><stop offset="1" stop-color="#07080d"/></linearGradient>
  <radialGradient id="halo" cx=".27" cy=".2" r=".5"><stop offset="0" stop-color="#6c6fb8" stop-opacity=".35"/><stop offset="1" stop-color="#6c6fb8" stop-opacity="0"/></radialGradient>
  <linearGradient id="lg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4b4f9e"/><stop offset=".45" stop-color="#b9b6ff"/><stop offset="1" stop-color="#6d62c9"/></linearGradient>
  <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".13"/><stop offset="1" stop-color="#ffffff" stop-opacity=".04"/></linearGradient>
  <linearGradient id="cover" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b1b5a"/><stop offset=".6" stop-color="#e8657a"/><stop offset="1" stop-color="#ffc07a"/></linearGradient>
  <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd9a0"/><stop offset="1" stop-color="#ff9f7f"/></linearGradient>
  <clipPath id="clip"><rect width="${W}" height="${H}" rx="26"/></clipPath>
</defs>
<style>
  .w { fill: none; stroke-width: 1.3; transform-box: fill-box; transform-origin: center; animation: drift 9s ease-in-out infinite alternate; }
  @keyframes drift { from { transform: translateY(-9px) scaleY(.97); } to { transform: translateY(9px) scaleY(1.03); } }
  .card { animation: bob 7s ease-in-out infinite alternate; }
  .c2 { animation-duration: 8.5s; animation-delay: -3s; }
  .c3 { animation-duration: 6.4s; animation-delay: -5s; }
  @keyframes bob { from { transform: translateY(-5px); } to { transform: translateY(6px); } }
  .eq { fill: #ffb3a7; transform-box: fill-box; transform-origin: bottom; animation: eq 1s ease-in-out infinite alternate; }
  @keyframes eq { 0% { transform: scaleY(.25); } 50% { transform: scaleY(1); } 100% { transform: scaleY(.45); } }
  .colon { animation: blink 2s steps(1) infinite; }
  @keyframes blink { 50% { opacity: .15; } }
  .bar { animation: prog 14s linear infinite; }
  @keyframes prog { from { width: 40px; } to { width: 150px; } }
  .t { font-family: Outfit, "Segoe UI", system-ui, -apple-system, sans-serif; fill: #f3f4fa; }
  /* Klasör aç kartı: komut harf harf yazılır (kırpma genişliği ve imleç aynı adımlarla), sonra sonuç belirir. */
  .typed { animation: type 9s infinite; animation-timing-function: steps(13, end); }
  @keyframes type { 0%, 10% { width: 0; } 42%, 88% { width: 98px; } 96%, 100% { width: 0; } }
  .caret { animation: caret 9s infinite, blink 1s steps(1) infinite; animation-timing-function: steps(13, end), steps(1); }
  @keyframes caret { 0%, 10% { transform: translateX(0); } 42%, 88% { transform: translateX(98px); } 96%, 100% { transform: translateX(0); } }
  .hit { opacity: 0; animation: hit 9s ease-out infinite; }
  @keyframes hit { 0%, 46% { opacity: 0; transform: translateY(4px); } 52%, 86% { opacity: 1; transform: none; } 92%, 100% { opacity: 0; } }
  .mono { font-family: "Cascadia Mono", Consolas, "SFMono-Regular", Menlo, monospace; fill: #f3f4fa; }
  @media (prefers-reduced-motion: reduce) { * { animation: none !important; } .typed { width: 98px; } .hit { opacity: 1; } }
</style>
<g clip-path="url(#clip)">
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <rect width="${W}" height="${H}" fill="url(#halo)"/>
  <g>${lines.join('')}</g>

  <text class="t" x="72" y="170" font-size="96" font-weight="600" letter-spacing="-2">Masa</text>
  <text class="t" x="76" y="218" font-size="25" font-weight="300" fill-opacity=".78">Masaüstün için cam kartlar ve yaşayan duvar kağıtları</text>
  <text class="t" x="76" y="256" font-size="17" font-weight="400" fill-opacity=".5">pixel oda · müzik + sözler · ders programı · maçlar · klasör aç · 8 tema</text>

  <g transform="translate(800 52)"><g class="card">
    <rect width="190" height="96" rx="18" fill="url(#glass)" stroke="#fff" stroke-opacity=".16"/>
    <text class="t" x="22" y="34" font-size="13" fill-opacity=".6">Perşembe · 12 Kasım</text>
    <text class="t" x="20" y="80" font-size="44" font-weight="200">14<tspan class="colon">:</tspan>40</text>
  </g></g>
  <g transform="translate(1004 62)"><g class="card c2">
    <rect width="236" height="96" rx="18" fill="url(#glass)" stroke="#fff" stroke-opacity=".16"/>
    <rect x="16" y="16" width="64" height="64" rx="12" fill="url(#cover)"/>
    <circle cx="48" cy="54" r="13" fill="#ffe3a3" fill-opacity=".9"/>
    <path d="M16 72 L40 54 L56 64 L80 48 V80 H16Z" fill="#2a1840"/>
    <text class="t" x="94" y="38" font-size="13.5" font-weight="600">Yol Gözümü Dağlıyor</text>
    <text class="t" x="94" y="57" font-size="12" fill-opacity=".6">Hayko Cepkin</text>
    <g transform="translate(94 64) scale(1 .6)">${bars}</g>
    <rect x="94" y="84" width="110" height="3" rx="1.5" fill="#fff" fill-opacity=".15"/>
    <rect class="bar" x="94" y="84" width="60" height="3" rx="1.5" fill="#ffb3a7"/>
  </g></g>
  <g transform="translate(860 208)"><g class="card c3">
    <rect width="150" height="120" rx="18" fill="url(#glass)" stroke="#fff" stroke-opacity=".16"/>
    <circle cx="75" cy="52" r="30" fill="none" stroke="#fff" stroke-opacity=".1" stroke-width="5"/>
    <circle cx="75" cy="52" r="30" fill="none" stroke="url(#ring)" stroke-width="5" stroke-linecap="round" stroke-dasharray="160 189" transform="rotate(-90 75 52)"/>
    <text class="t" x="75" y="62" font-size="28" font-weight="300" text-anchor="middle">3</text>
    <text class="t" x="75" y="104" font-size="13" font-weight="600" text-anchor="middle" fill-opacity=".85">Proje teslimi</text>
  </g></g>
  <g transform="translate(1030 186)"><g class="card c2">
    <rect width="210" height="132" rx="18" fill="url(#glass)" stroke="#fff" stroke-opacity=".16"/>
    <text class="t" x="18" y="28" font-size="12" fill-opacity=".6">Klasör aç</text>
    <rect x="14" y="38" width="182" height="30" rx="10" fill="#000" fill-opacity=".28" stroke="#9fe0c4" stroke-opacity=".45"/>
    <text class="mono" x="24" y="58" font-size="13" fill="#9fe0c4" font-weight="700">›</text>
    <clipPath id="typed"><rect class="typed" x="38" y="40" width="98" height="26"/></clipPath>
    <text class="mono" x="38" y="58" font-size="12.5" textLength="96" lengthAdjust="spacingAndGlyphs" clip-path="url(#typed)">ders notlarım</text>
    <rect class="caret" x="39" y="46" width="1.6" height="15" fill="#f3f4fa"/>
    <g class="hit"><rect x="14" y="76" width="182" height="44" rx="10" fill="#fff" fill-opacity=".1"/>
      <text class="t" x="26" y="95" font-size="13" font-weight="600">Ders Notları</text>
      <text class="t" x="26" y="111" font-size="10.5" fill-opacity=".6">Masaüstü › Okul</text></g>
  </g></g>
</g>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="26" fill="none" stroke="#fff" stroke-opacity=".08"/>
</svg>
`;

const out = path.join(__dirname, '..', '..', 'docs', 'img', 'banner.svg');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, svg);
console.log(`banner.svg ${Math.round(svg.length / 1024)} KB`);

// "İndir" düğmesi (README'de en son sürüme bağlanır).
const btn = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="64" viewBox="0 0 300 64" role="img" aria-label="Windows için indir">
<defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b9c8ff"/><stop offset="1" stop-color="#8b87ff"/></linearGradient>
<linearGradient id="s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<clipPath id="c"><rect width="300" height="64" rx="32"/></clipPath></defs>
<style>.sh{animation:sh 3.6s ease-in-out infinite}@keyframes sh{0%{transform:translateX(-140px)}60%,100%{transform:translateX(320px)}}
.t{font-family:Outfit,"Segoe UI",system-ui,sans-serif;fill:#14173a}@media (prefers-reduced-motion:reduce){.sh{animation:none;opacity:0}}</style>
<g clip-path="url(#c)"><rect width="300" height="64" fill="url(#b)"/><rect class="sh" x="0" y="0" width="90" height="64" fill="url(#s)" transform="skewX(-20)"/></g>
<g transform="translate(34 18)" fill="none" stroke="#14173a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2v18M7 13l7 7 7-7M3 26h22"/></g>
<text class="t" x="74" y="31" font-size="20" font-weight="700">Windows için indir</text>
<text class="t" x="74" y="49" font-size="12.5" font-weight="500" fill-opacity=".7">Windows 10 / 11 · 64 bit · ücretsiz</text>
</svg>
`;
fs.writeFileSync(path.join(path.dirname(out), 'indir.svg'), btn);
console.log('indir.svg');
