"""Maskot görsellerini hazırlar (3.78). Ham görseller (ChatGPT/Codex görsel üretimi, 1024×1024, şeffaf) →
ui/img/maskot/<ad>.png (400×400) ve build/splash/maskot-<ad>.png (kurulum penceresi, 256×256).

Hizalama: pozlar arasında geçerken karakter kaymasın diye her görselde ayakların altı aynı çizgiye (yüksekliğin
%97'si) ve bacakların ortası yatay ortaya getirilir. Ölçek değişmez (ham görseller aynı çerçevede üretildi).
Kenardaki yarı saydam artıklar temizlenir. Kullanım: python tools/maskot/hazirla.py <ham klasör>
"""
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'tools' / 'maskot' / 'ham'
UI = ROOT / 'ui' / 'img' / 'maskot'
SPLASH = ROOT / 'build' / 'splash'
SPLASH_POSES = {'01-idle', '02-blink', '06-cheer', '13-carry', '14-sad'}
FOOT = 0.97


def legs_center(a, bbox):
    """Alt %20'deki opak piksellerin yatay ortası (bacaklar); uzanan kol ortayı kaydırmasın."""
    x0, y0, x1, y1 = bbox
    top = y1 - max(1, (y1 - y0) // 5)
    px = a.load()
    xs = [x for y in range(top, y1) for x in range(x0, x1) if px[x, y] > 128]
    return sum(xs) / len(xs) if xs else (x0 + x1) / 2


def prepare(path):
    im = Image.open(path).convert('RGBA')
    a = im.getchannel('A')
    # Çok saydam kenar artıklarını sıfırla.
    a = a.point(lambda v: 0 if v < 12 else v)
    im.putalpha(a)
    bbox = a.getbbox()
    if not bbox:
        raise SystemExit(f'{path.name}: boş görsel')
    W, H = im.size
    cx = legs_center(a, bbox)
    dx = round(W / 2 - cx)
    dy = round(H * FOOT - bbox[3])
    out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    out.paste(im, (dx, dy), im)
    return out


def main():
    files = sorted(p for p in SRC.glob('[0-9][0-9]-*.png'))
    if not files:
        raise SystemExit(f'ham görsel yok: {SRC}')
    UI.mkdir(parents=True, exist_ok=True)
    for p in files:
        img = prepare(p)
        img.resize((400, 400), Image.LANCZOS).save(UI / p.name, optimize=True)
        if p.stem in SPLASH_POSES:
            img.resize((256, 256), Image.LANCZOS).save(SPLASH / f'maskot-{p.stem}.png', optimize=True)
        print(f'{p.name}: tamam')


if __name__ == '__main__':
    main()
