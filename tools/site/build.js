// Tanıtım sitesi (docs/) Masa'nın kendi çizim kodunu tarayıcıda çalıştırır: duvar kağıdı (flow.js), pixel oda ve
// sahneler (pixel.js, scenes*.js, games.js, arena.js, decor.js). Bu betik dosyaları ui/'dan docs/app/'e kopyalar ve
// sayıları (sahne, tarz, tema…) docs/app/counts.js'e yazar. Kullanım: npm run site
const fs = require('node:fs');
const path = require('node:path');
const store = require('../../store');

const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'docs', 'app');
fs.mkdirSync(OUT, { recursive: true });
const FILES = ['photo.js', 'flow.js', 'scenes.js', 'scenes2.js', 'scenes3.js', 'scenes4.js', 'games.js', 'arena.js', 'decor.js', 'pixel.js'];
for (const f of FILES) fs.copyFileSync(path.join(ROOT, 'ui', f), path.join(OUT, f));
const games = Object.keys(store.PIXEL_SCENE_NAMES).filter((k) => store.PIXEL_SCENE_NAMES[k].startsWith('Oyun:')).length;
const counts = {
  scenes: Object.keys(store.PIXEL_SCENE_NAMES).length - games,
  games: games + 2, // + dövüş arenası, boss savaşı
  walls: Object.keys(store.WALL_STYLE_NAMES).length,
  themes: Object.keys(store.THEME_NAMES).length,
  cards: Object.keys(store.LOOKS.cardStyle[1]).length,
  fonts: Object.keys(store.LOOKS.font[1]).length,
  scene: store.PIXEL_SCENE_NAMES, wall: store.WALL_STYLE_NAMES, theme: store.THEME_NAMES,
};
fs.writeFileSync(path.join(OUT, 'counts.js'), `// npm run site üretir, elle değiştirme.\nwindow.MASA_COUNTS = ${JSON.stringify(counts)};\n`);
console.log(`docs/app: ${FILES.length} dosya, ${JSON.stringify({ ...counts, scene: undefined, wall: undefined, theme: undefined })}`);
