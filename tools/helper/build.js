// helper/yardimci/*.cs → helper/masa-yardimci.exe. Windows'ta hazır gelen .NET Framework 4.8 csc.exe ile derlenir
// (Visual Studio / SDK gerekmez). WinRT medya türleri System32\WinMetadata'daki .winmd'lerden gelir.
// Windows dışında ya da csc yoksa sessizce geçer: Masa o zaman yedek yol sampler.ps1'i kullanır.
// Kullanım: node tools/helper/build.js [--force]
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..', '..');
const src = path.join(root, 'helper', 'yardimci');
const out = path.join(root, 'helper', 'masa-yardimci.exe');
const win = process.env.SystemRoot || 'C:\\Windows';
const fw = path.join(win, 'Microsoft.NET', 'Framework64', 'v4.0.30319');
const csc = path.join(fw, 'csc.exe');
const md = path.join(win, 'System32', 'WinMetadata');

if (process.platform !== 'win32' || !fs.existsSync(csc)) {
  console.log('masa-yardimci: csc bulunamadı, derlenmedi (yedek PowerShell yolu kullanılır)');
  process.exit(0);
}
const files = fs.readdirSync(src).filter((f) => f.endsWith('.cs')).map((f) => path.join(src, f));
const newest = Math.max(...files.map((f) => fs.statSync(f).mtimeMs), fs.statSync(__filename).mtimeMs);
if (!process.argv.includes('--force') && fs.existsSync(out) && fs.statSync(out).mtimeMs >= newest) {
  console.log('masa-yardimci: güncel');
  process.exit(0);
}
const refs = [
  path.join(fw, 'System.Management.dll'), path.join(fw, 'System.Runtime.dll'),
  ...['Windows.Foundation', 'Windows.Media', 'Windows.Storage', 'Windows.Devices', 'Windows.Networking', 'Windows.Security'].map((n) => path.join(md, `${n}.winmd`)),
];
try {
  execFileSync(csc, ['-nologo', '-optimize+', '-platform:anycpu', '-target:exe', '-codepage:65001', `-out:${out}`,
    ...refs.map((r) => `-r:${r}`), ...files], { stdio: ['ignore', 'pipe', 'pipe'] });
} catch (e) {
  // csc iletileri sistem kod sayfasında (Türkçe Windows'ta 857) gelir.
  const msg = Buffer.concat([e.stdout || Buffer.alloc(0), e.stderr || Buffer.alloc(0)]).toString('latin1');
  console.error(msg);
  process.exit(1);
}
console.log(`masa-yardimci: derlendi (${Math.round(fs.statSync(out).size / 1024)} KB)`);
