"""assets/canavarlar/anim/*.png -> ui/mascot-data.js (kart sayfası CSP'si yalnız data: görsele izin verir).

Kareler PixelLab animate_image ile üretildi (64x64, 0 = girdi kare, 1..8 = üretilen).
Çalıştırma: python tools/canavar/veri.py
"""
import base64, glob, json, os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, 'assets', 'canavarlar', 'anim')
NAMES = {'m04': 'ejderha', 'm10': 'hayalet'}
ANIMS = ('idle', 'jump', 'wave', 'sleep')

data = {}
for mid, name in NAMES.items():
    data[name] = {}
    for a in ANIMS:
        fs = sorted(glob.glob(os.path.join(SRC, f'{mid}_{a}_[0-9]*.png')), key=lambda p: int(p.rsplit('_', 1)[1][:-4]))
        assert fs, (mid, a)
        data[name][a] = ['data:image/png;base64,' + base64.b64encode(open(f, 'rb').read()).decode() for f in fs]

out = os.path.join(ROOT, 'ui', 'mascot-data.js')
with open(out, 'w', encoding='utf-8', newline='\n') as f:
    f.write('// Üretilmiş dosya: tools/canavar/veri.py. Elle düzenleme.\n')
    f.write('window.MASCOT_FRAMES = ' + json.dumps(data, separators=(',', ':')) + ';\n')
print(out, os.path.getsize(out), {n: {a: len(v) for a, v in d.items()} for n, d in data.items()})
