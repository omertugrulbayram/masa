// build/splash/*.cs → build/splash/masa-kurulum.exe: kurulum dosyasının kendi penceresi (build/installer.nsh açar).
// Windows'ta hazır gelen .NET Framework 4.8 csc.exe ile derlenir. Yazı tipi (Outfit) exe'nin içine gömülür.
// Windows dışında ya da csc yoksa sessizce geçer; installer.nsh exe yoksa NSIS'in kendi penceresini kullanır.
// Kullanım: node tools/installer/build.js [--force]
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..', '..');
const dir = path.join(root, 'build', 'splash');
const out = path.join(dir, 'masa-kurulum.exe');
const win = process.env.SystemRoot || 'C:/Windows';
const fw = path.join(win, 'Microsoft.NET', 'Framework64', 'v4.0.30319');
const csc = path.join(fw, 'csc.exe');

if (process.platform !== 'win32' || !fs.existsSync(csc)) {
  console.log('masa-kurulum: csc bulunamadı, derlenmedi (NSIS penceresi kullanılır)');
  process.exit(0);
}
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.cs')).map((f) => path.join(dir, f));
// Yazı tipi + maskot görselleri (tools/maskot/hazirla.py üretir; yoksa pencere maskotu kodla çizer).
const res = ['outfit-400.ttf', 'outfit-600.ttf', ...fs.readdirSync(dir).filter((f) => /^maskot-.*\.png$/.test(f)).sort()]
  .map((f) => path.join(dir, f));
const icon = path.join(dir, 'icon.ico');
const inputs = [...files, ...res, icon, __filename];
const newest = Math.max(...inputs.map((f) => fs.statSync(f).mtimeMs));
if (!process.argv.includes('--force') && fs.existsSync(out) && fs.statSync(out).mtimeMs >= newest) {
  console.log('masa-kurulum: güncel');
  process.exit(0);
}
try {
  execFileSync(csc, ['-nologo', '-optimize+', '-platform:anycpu', '-target:winexe', '-codepage:65001', `-out:${out}`,
    `-win32icon:${icon}`, '-r:System.Windows.Forms.dll', '-r:System.Drawing.dll',
    ...res.map((r) => `-resource:${r},${path.basename(r).replace(/^maskot-\d+-/, 'maskot-')}`), ...files], { stdio: ['ignore', 'pipe', 'pipe'] });
} catch (e) {
  const msg = Buffer.concat([e.stdout || Buffer.alloc(0), e.stderr || Buffer.alloc(0)]).toString('latin1');
  console.error(msg);
  process.exit(1);
}
console.log(`masa-kurulum: derlendi (${Math.round(fs.statSync(out).size / 1024)} KB)`);
