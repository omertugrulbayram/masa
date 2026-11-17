# Gemini'nin 4x4 maskot sayfasından gerçek piksel sprite'ları: hücre → arka plan (kenardan taşma) → ızgara bul → blok medyanı → palet.
import sys, os, numpy as np
from PIL import Image
from collections import deque
src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
im = np.asarray(Image.open(src).convert('RGB')).astype(np.int32)
H, W, _ = im.shape
cw, ch = W / 4, H / 4
sprites = []
for n in range(16):
    r, c = divmod(n, 4)
    x0, y0 = int(c * cw) + 3, int(r * ch) + 3
    cell = im[y0:int((r + 1) * ch) - 3, x0:int((c + 1) * cw) - 3]
    h, w, _ = cell.shape
    border = np.concatenate([cell[0], cell[-1], cell[:, 0], cell[:, -1]])
    bg = np.median(border, axis=0)
    # arka plan: kenardan taşma, renk bg'ye yakınsa
    near = np.abs(cell - bg).sum(2) < 34
    seen = np.zeros((h, w), bool); q = deque()
    for y in range(h):
        for x in (0, w - 1):
            if near[y, x] and not seen[y, x]: seen[y, x] = True; q.append((y, x))
    for x in range(w):
        for y in (0, h - 1):
            if near[y, x] and not seen[y, x]: seen[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            yy, xx = y + a, x + b
            if 0 <= yy < h and 0 <= xx < w and not seen[yy, xx] and near[yy, xx]: seen[yy, xx] = True; q.append((yy, xx))
    fg = ~seen
    # numara etiketleri: hücrenin alt %22'si atılır (karakterler üstte)
    fg[int(h * 0.78):] = False
    ys, xs = np.nonzero(fg)
    if not len(ys): print(n + 1, 'boş'); continue
    by0, by1, bx0, bx1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    # ızgara: piksel boyu s ve kayma, blok içi sapmayı en aza indiren
    best = None
    for s in np.arange(4.4, 5.6, 0.04):
        for oy in np.arange(0, s, 1):
            for ox in np.arange(0, s, 1):
                cy = np.arange(by0 - oy + s / 2, by1, s); cx = np.arange(bx0 - ox + s / 2, bx1, s)
                cy = cy[(cy >= 1) & (cy < h - 1)].astype(int); cx = cx[(cx >= 1) & (cx < w - 1)].astype(int)
                if len(cy) < 4 or len(cx) < 4: continue
                g = np.ix_(cy, cx)
                cen = cell[g]
                err = 0
                for a, b in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    err += np.abs(cell[np.ix_(cy + a, cx + b)] - cen).sum()
                err /= cen.size
                if best is None or err < best[0]: best = (err, s, oy, ox)
    err, s, oy, ox = best
    cy = np.arange(by0 - oy + s / 2, by1, s).astype(int); cx = np.arange(bx0 - ox + s / 2, bx1, s).astype(int)
    cy = cy[cy < h]; cx = cx[cx < w]
    rgba = np.zeros((len(cy), len(cx), 4), np.uint8)
    for i, yy in enumerate(cy):
        for j, xx in enumerate(cx):
            ya, yb = max(0, int(yy - s / 2 + 1)), min(h, int(yy + s / 2))
            xa, xb = max(0, int(xx - s / 2 + 1)), min(w, int(xx + s / 2))
            blk = fg[ya:yb, xa:xb]
            if blk.mean() < 0.5: continue
            rgba[i, j, :3] = np.median(cell[ya:yb, xa:xb][blk], axis=0)
            rgba[i, j, 3] = 255
    # boş satır/sütunları kırp
    a = rgba[..., 3] > 0
    rr, cc = np.nonzero(a)
    rgba = rgba[rr.min():rr.max() + 1, cc.min():cc.max() + 1]
    # palet: en çok 20 renk (JPG kırıntılarını birleştirir)
    img = Image.fromarray(rgba, 'RGBA')
    rgb = img.convert('RGB').quantize(colors=20, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    q = np.dstack([np.asarray(rgb), rgba[..., 3]])
    Image.fromarray(q.astype(np.uint8), 'RGBA').save(f'{out}/m{n + 1:02d}.png')
    sprites.append((n + 1, q))
    print(f'{n + 1:2d}: {q.shape[1]}x{q.shape[0]} px, piksel {s:.2f}, sapma {err:.1f}')
# önizleme: 8x büyük, koyu zeminde
S = 8; cellw = 40 * S
sheet = Image.new('RGBA', (4 * cellw, 4 * cellw), (26, 29, 46, 255))
for n, q in sprites:
    r, c = divmod(n - 1, 4)
    big = Image.fromarray(q.astype(np.uint8), 'RGBA').resize((q.shape[1] * S, q.shape[0] * S), Image.NEAREST)
    sheet.alpha_composite(big, (c * cellw + (cellw - big.width) // 2, r * cellw + (cellw - big.height) // 2))
sheet.save(f'{out}/onizleme.png')
