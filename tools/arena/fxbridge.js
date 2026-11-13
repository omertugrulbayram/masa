// pixelfx efektlerini diğer pixel sahnelere açar: window.MasaFx.make(ad, seçenekler) → { update(dt), paint(B, x, y) }.
// (x, y) sahnedeki efektin dayanma noktası (çoğu efektte ayak / zemin). Renk sahnenin tamponuna saydamlığıyla karışır,
// ışık üstüne eklenir. Sahneler (ui/scenes.js) bunu varsa kullanır, yoksa eski çizimlerine döner.
import { createFx, createFrame, clearFrame } from './pixelfx/src/core/index.js';
import * as campfire from './pixelfx/src/fx/fire/campfire.js';

// Yeni sahne efekti eklemek: içe aktar, buraya ekle, build.mjs ile derle.
const FX = { campfire };

function make(name, opts = {}) {
  const mod = FX[name];
  if (!mod) return null;
  const [w, h] = mod.meta.size, [ox, oy] = mod.meta.origin;
  const frame = createFrame(w, h);
  const fx = createFx(mod, { x: ox, y: oy, ...opts });
  return {
    update: (dt) => fx.update(dt),
    // k: ışığın gücü (gündüz az, gece çok). half: efekt yarım ölçekte (2×2 ortalama), küçük sahneler için.
    paint(B, x, y, k = 1, half = false) {
      clearFrame(frame);
      fx.draw(frame, 'back');
      fx.draw(frame, 'front');
      const C = frame.color, Lt = frame.light, d = B.d, W = B.w, H = B.h, s = half ? 2 : 1;
      const x0 = Math.round(x) - Math.round(ox / s), y0 = Math.round(y) - Math.round(oy / s);
      for (let j = 0; j < Math.ceil(h / s); j++) {
        const py = y0 + j;
        if (py < 0 || py >= H) continue;
        for (let i = 0; i < Math.ceil(w / s); i++) {
          const px = x0 + i;
          if (px < 0 || px >= W) continue;
          // Bloğun rengi saydamlıkla ağırlıklı ortalama, ışığı ortalama.
          let r = 0, g = 0, b2 = 0, a = 0, lr = 0, lg = 0, lb = 0, n = 0;
          for (let v = 0; v < s; v++) for (let u = 0; u < s; u++) {
            const sx = i * s + u, sy = j * s + v;
            if (sx >= w || sy >= h) continue;
            n++;
            const c = C[sy * w + sx], l = Lt[sy * w + sx];
            if (c) { const ca = (c >>> 24) / 255; r += (c & 255) * ca; g += ((c >>> 8) & 255) * ca; b2 += ((c >>> 16) & 255) * ca; a += ca; }
            if (l & 0xffffff) { lr += l & 255; lg += (l >>> 8) & 255; lb += (l >>> 16) & 255; }
          }
          if (!n) continue;
          const q = (py * W + px) * 4;
          if (a > 0) {
            const al = Math.min(1, a / n * (half ? 1.35 : 1));
            d[q] += (r / a - d[q]) * al; d[q + 1] += (g / a - d[q + 1]) * al; d[q + 2] += (b2 / a - d[q + 2]) * al;
          }
          if (lr || lg || lb) { d[q] += (lr / n) * k; d[q + 1] += (lg / n) * k; d[q + 2] += (lb / n) * k; }
        }
      }
    },
  };
}

window.MasaFx = { make, names: Object.keys(FX) };
