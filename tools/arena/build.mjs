// Dövüş arenası sahnesini tek bir klasik betiğe derler: node tools/arena/build.mjs → ui/arena.js
// pixelfx (MIT) tools/arena/pixelfx/ içinde; yalnız kullanılan parçalar pakete girer.
import { build } from 'esbuild';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const r = await build({ entryPoints: [join(here, 'arena.js')], bundle: true, minify: true, format: 'iife', target: 'es2020', write: false, legalComments: 'none' });
const banner = '/* Masa · Dövüş arenası (kaynak: tools/arena/arena.js, node tools/arena/build.mjs ile derlenir; elle düzenleme).\n'
  + '   İskelet karakter ve efektler: pixelfx, Patch (MIT, https://github.com/patch-gg/pixelfx), Hugo Duprez\'in Sprite Fusion\n'
  + '   efektlerinden (MIT) ve rehan-remade/hollow-crown\'dan (MIT) uyarlanmıştır. Lisans: tools/arena/pixelfx/LICENSE. */\n';
const out = join(here, '..', '..', 'ui', 'arena.js');
writeFileSync(out, banner + r.outputFiles[0].text);
console.log(out, (r.outputFiles[0].text.length / 1024).toFixed(0) + ' KB');
