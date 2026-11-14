// pixelfx'i bütün pixel sahnelere açar.
// - window.MasaFx.make(ad, seç) → { update(dt), paint(B, x, y, ışık, yarım), done() }: tek bir efekt (kamp ateşi gibi).
// - window.MasaFx.burst(ad, x, y, seç): tek seferlik efekt (kıvılcım, su sıçraması, halka); sahne çizildikten sonra
//   MasaAtmo.apply onları da boyar. Oyunlar ve sahneler çağırır.
// - window.MasaAtmo.apply(B, durum): gerçek havaya göre yağmur, kar, kayan yıldız, ateş böceği, düşen yaprak/çiçek.
//   Açık sahnelerde her yerde, iç mekân sahnelerinde yalnız gök piksellerinde (B.m), odada pencerede.
// B: { d (RGBA), w, h, m? (gök işareti) }. Renk saydamlığıyla karışır, ışık eklenir.
import { createFx, createFrame, clearFrame } from './pixelfx/src/core/index.js';
import * as campfire from './pixelfx/src/fx/fire/campfire.js';
import * as rain from './pixelfx/src/fx/weather/rain.js';
import * as snow from './pixelfx/src/fx/weather/snow.js';
import * as shootingStars from './pixelfx/src/fx/weather/shooting-stars.js';
import * as fireflies from './pixelfx/src/fx/weather/fireflies.js';
import * as fallingLeaves from './pixelfx/src/fx/weather/falling-leaves.js';
import * as cherryBlossoms from './pixelfx/src/fx/weather/cherry-blossoms.js';
import * as hitSpark from './pixelfx/src/fx/impacts/hit-spark.js';
import * as collectBurst from './pixelfx/src/fx/pickups/collect-burst.js';
import * as splash from './pixelfx/src/fx/water/splash.js';
import * as ripples from './pixelfx/src/fx/water/ripples.js';
import * as bubbles from './pixelfx/src/fx/water/bubbles.js';
import * as candle from './pixelfx/src/fx/fire/candle.js';
import * as flyingSkull from './pixelfx/src/fx/critters/flying-skull.js';
import * as eyeball from './pixelfx/src/fx/critters/eyeball.js';
import * as torch from './pixelfx/src/fx/fire/torch.js';
import * as fireBreath from './pixelfx/src/fx/fire/fire-breath.js';
import * as slime from './pixelfx/src/fx/critters/slime.js';
import * as bat from './pixelfx/src/fx/critters/bat.js';
import * as ghost from './pixelfx/src/fx/critters/ghost.js';
import * as jellyfish from './pixelfx/src/fx/critters/jellyfish.js';
import * as fishSchool from './pixelfx/src/fx/critters/fish-school.js';
import * as butterfly from './pixelfx/src/fx/critters/butterfly.js';
import * as bird from './pixelfx/src/fx/critters/bird.js';
import * as chestOpen from './pixelfx/src/fx/pickups/chest-open.js';
import * as coinSpin from './pixelfx/src/fx/pickups/coin-spin.js';
import * as poof from './pixelfx/src/fx/spawn/poof.js';
import * as smallExplosion from './pixelfx/src/fx/explosions/small-explosion.js';
import * as fireworkBurst from './pixelfx/src/fx/explosions/firework-burst.js';
import * as lightningStrike from './pixelfx/src/fx/lightning/lightning-strike.js';
import * as coinDrop from './pixelfx/src/fx/spawn/coin-drop.js';
import * as levelUp from './pixelfx/src/fx/ui/level-up.js';

const FX = { campfire, rain, snow, shootingStars, fireflies, fallingLeaves, cherryBlossoms, hitSpark, collectBurst, splash, ripples, bubbles, candle, flyingSkull, eyeball,
  torch, fireBreath, slime, bat, ghost, jellyfish, fishSchool, butterfly, bird, chestOpen, coinSpin, poof, smallExplosion, fireworkBurst, lightningStrike, coinDrop, levelUp };

// Çizim: s = 1 (1:1), 2 ya da 4 (blok ortalaması, küçük sahneler için). x0, y0: efekt çerçevesinin sol üstü sahnede.
// mask: 'sky' ise yalnız gök pikselleri (B.m).
function blit(frame, B, x0, y0, k, s, mask) {
  if (s < 1) return blitUp(frame, B, x0, y0, k, Math.round(1 / s), mask);
  const { w, h } = frame, C = frame.color, Lt = frame.light, d = B.d, W = B.w, H = B.h, m = mask === 'sky' ? B.m : null;
  const jw = Math.ceil(w / s), jh = Math.ceil(h / s);
  const ja = Math.max(0, -y0), jb = Math.min(jh, H - y0), ia = Math.max(0, -x0), ib = Math.min(jw, W - x0);
  for (let j = ja; j < jb; j++) {
    const py = y0 + j;
    for (let i = ia; i < ib; i++) {
      const px = x0 + i;
      if (m && !m[py * W + px]) continue;
      let r = 0, g = 0, b = 0, a = 0, lr = 0, lg = 0, lb = 0, n = 0;
      for (let v = 0; v < s; v++) for (let u = 0; u < s; u++) {
        const sx = i * s + u, sy = j * s + v;
        if (sx >= w || sy >= h) continue;
        n++;
        const c = C[sy * w + sx], l = Lt[sy * w + sx];
        if (c) { const ca = (c >>> 24) / 255; r += (c & 255) * ca; g += ((c >>> 8) & 255) * ca; b += ((c >>> 16) & 255) * ca; a += ca; }
        if (l & 0xffffff) { lr += l & 255; lg += (l >>> 8) & 255; lb += (l >>> 16) & 255; }
      }
      if (!n || (!a && !lr && !lg && !lb)) continue;
      const q = (py * W + px) * 4;
      if (a > 0) {
        const al = Math.min(1, (a / n) * (s > 1 ? 1.35 : 1));
        d[q] += (r / a - d[q]) * al; d[q + 1] += (g / a - d[q + 1]) * al; d[q + 2] += (b / a - d[q + 2]) * al;
      }
      if (lr || lg || lb) { d[q] += (lr / n) * k; d[q + 1] += (lg / n) * k; d[q + 2] += (lb / n) * k; }
    }
  }
}

// Büyüterek çizim: her kaynak pikseli n×n (boss gibi iri yaratıklar).
function blitUp(frame, B, x0, y0, k, n, mask) {
  const { w, h } = frame, C = frame.color, Lt = frame.light, d = B.d, W = B.w, H = B.h, m = mask === 'sky' ? B.m : null;
  for (let sy = 0; sy < h; sy++) for (let sx = 0; sx < w; sx++) {
    const c = C[sy * w + sx], l = Lt[sy * w + sx] & 0xffffff;
    if (!c && !l) continue;
    const a = (c >>> 24) / 255;
    for (let v = 0; v < n; v++) {
      const py = y0 + sy * n + v;
      if (py < 0 || py >= H) continue;
      for (let u = 0; u < n; u++) {
        const px = x0 + sx * n + u;
        if (px < 0 || px >= W || (m && !m[py * W + px])) continue;
        const q = (py * W + px) * 4;
        if (c) { d[q] += ((c & 255) - d[q]) * a; d[q + 1] += (((c >>> 8) & 255) - d[q + 1]) * a; d[q + 2] += (((c >>> 16) & 255) - d[q + 2]) * a; }
        if (l) { d[q] += (l & 255) * k; d[q + 1] += ((l >>> 8) & 255) * k; d[q + 2] += ((l >>> 16) & 255) * k; }
      }
    }
  }
}

function make(name, opts = {}) {
  const mod = FX[name];
  if (!mod) return null;
  const [w, h] = mod.meta.size, [ox, oy] = mod.meta.origin;
  const frame = createFrame(w, h);
  const fx = createFx(mod, { x: ox, y: oy, ...opts });
  const render = () => { clearFrame(frame); fx.draw(frame, 'back'); fx.draw(frame, 'front'); };
  return {
    meta: mod.meta,
    update: (dt) => fx.update(dt),
    done: () => fx.done(),
    // (x, y): efektin dayanma noktası (origin) sahnede. half: true = yarım ölçek, ya da 2/3/4.
    paint(B, x, y, k = 1, half = false) {
      render();
      const s = half === true ? 2 : half || 1;
      blit(frame, B, Math.round(x) - Math.round(ox / s), Math.round(y) - Math.round(oy / s), k, s, null);
    },
    // Sol üst köşesi (x, y)'de, s ölçekte (1 = 1:1); genişlik yetmezse yan yana tekrarlanır.
    cover(B, x, y, k = 1, mask = null, s = 1) {
      render();
      for (let tx = x; tx < B.w; tx += Math.ceil(w / s)) blit(frame, B, tx, y, k, s, mask);
    },
  };
}

// ── Tek seferlik efektler: sahne çizildikten sonra boyanır, bitince silinir.
let bursts = [];
const SCALE = { hitSpark: 3, collectBurst: 3, splash: 3, ripples: 3 };
function burst(name, x, y, opts = {}) {
  if (bursts.length > 24) return;
  const { scale, ...o } = opts;
  const f = make(name, { seed: 1 + Math.floor(Math.random() * 999), ...o });
  if (f) bursts.push({ f, x, y, s: scale ?? SCALE[name] ?? 2 });
}

// ── Hava katmanı. Sahne türü: açık (her yer), gök (yalnız gök pikselleri), pencere (odanın penceresi, her yer),
// yıldız (yalnız kayan yıldız, gökte). Listede olmayan sahnelere (akvaryum, teraryum, oyunlar) hava çizilmez.
const MODE = { kamp: 'acik', koi: 'acik', iskele: 'acik', dovus: 'acik', karinca: 'gok', tren: 'yildiz', uzay: 'yildiz', oda: 'pencere',
  pazar: 'acik', insa: 'acik', bahce: 'acik', dag: 'acik', kale: 'acik', balkon: 'acik', kutuphane: 'gok', panorama: 'acik', kervan: 'gok' }; // çölde yaprak ve ateş böceği yok
const season = (m) => (m >= 2 && m <= 4 ? 'spring' : m >= 5 && m <= 7 ? 'summer' : m >= 8 && m <= 10 ? 'autumn' : 'winter');
let live = {}, liveId = '';
function wanted(mode, s) {
  if (!mode) return [];
  const out = [], wet = s.kind === 'rain' || s.kind === 'storm', clear = s.kind === 'clear' || s.kind === 'part', seas = season(s.month ?? 0);
  if (mode !== 'yildiz') {
    if (wet) out.push('rain');
    else if (s.kind === 'snow') out.push('snow');
  }
  if (s.night && clear) out.push('shootingStars');
  if (mode === 'acik' || mode === 'pencere') {
    const dry = !wet && s.kind !== 'snow';
    if (dry && s.night && (seas === 'summer' || seas === 'spring')) out.push('fireflies');
    if (dry && !s.night && seas === 'autumn') out.push('fallingLeaves');
    if (dry && !s.night && seas === 'spring') out.push('cherryBlossoms');
  }
  return out;
}
// Sahne kendi yağmurunu/karını çizmesin mi (bu katman çiziyor).
const handles = (id, kind) => { const m = MODE[id]; return !!m && m !== 'yildiz' && (kind === 'rain' || kind === 'storm' || kind === 'snow'); };
// Efekt çerçevesinin hangi şeridi görünsün: ateş böcekleri ortada uçar (altta çimen var), gerisi üstten.
const OFFSET = { fireflies: -62 };
// Yapraklar ve çiçekler büyük çizilmiş: küçük kartta yarım ölçek.
const COVER_SCALE = { fallingLeaves: 2, cherryBlossoms: 2 };

function apply(B, s) {
  const id = s.id || '';
  if (id !== liveId) { live = {}; liveId = id; bursts = []; }
  const dt = Math.min(0.1, Math.max(0, s.dt || 0));
  const mode = MODE[id];
  const want = new Set(wanted(mode, s));
  for (const name of Object.keys(live)) if (!want.has(name)) delete live[name];
  const k = s.night ? 1 : 0.55;
  for (const name of want) {
    const f = live[name] || (live[name] = make(name, { seed: 7 }));
    f.update(dt);
    // Yüksek çözünürlüklü sahnede (≈100 satır) ateş böcekleri yine ortada, yaprak/çiçek daha küçük ölçekte.
    const hd = B.h > 80, off = name === 'fireflies' ? -Math.max(0, Math.round((180 - B.h) / 2) + 2) : OFFSET[name] || 0;
    f.cover(B, 0, off, k, mode === 'gok' || mode === 'yildiz' || name === 'shootingStars' ? 'sky' : null, (COVER_SCALE[name] || 1) + (hd && COVER_SCALE[name] ? 1 : 0));
  }
  for (const b of bursts) { b.f.update(dt); b.f.paint(B, b.x, b.y, 1, b.s); }
  bursts = bursts.filter((b) => !b.f.done());
}

window.MasaFx = { make, burst, names: Object.keys(FX) };
window.MasaAtmo = { apply, handles, modes: MODE };
