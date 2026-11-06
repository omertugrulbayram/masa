// Çalan müzik (helper/media.ps1): Windows medya oturumu, kapak, ses seviyesi; oynat/duraklat/ileri/geri.
// Komutlar dosyayla gider: PowerShell -File ile stdin'e yazmak güvenilir değil.
const { spawn } = require('child_process');
const fs = require('fs');
const readline = require('readline');

const COMMANDS = ['toggle', 'next', 'prev'];

function createMedia(ctx) {
  let media = null;
  let art = '';
  let artId = 0;
  let child = null;
  let fails = 0;
  const commandFile = () => ctx.userFile('medya-komut.txt');

  function sendArt() {
    ctx.send('panels', 'media:art', { id: artId, data: art });
  }

  function stop() {
    const old = child;
    child = null;
    if (old) try { old.kill(); } catch {}
    media = null;
    art = '';
  }

  function start() {
    stop();
    if (process.platform !== 'win32' || !ctx.data.settings.music) return;
    const proc = spawn('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden',
      '-File', ctx.file('helper', 'media.ps1'),
      '-ParentPid', String(process.pid), '-Command', commandFile(),
    ], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    child = proc;
    readline.createInterface({ input: proc.stdout }).on('line', (line) => {
      if (!line.trim()) return;
      try {
        const j = JSON.parse(line);
        // Ses seviyesi saniyede 20 kez gelir: state'e girmez, doğrudan panele gider.
        if ('lv' in j) {
          ctx.send('panels', 'media:level', j.lv);
          return;
        }
        fails = 0;
        media = j.media || null;
        // Şarkı değişirken oturum bir anlığına kaybolabilir: kapak silinmez, yenisi gelince değişir.
        if ('art' in j) {
          art = j.art || '';
          artId++;
          sendArt();
        }
        ctx.pushState();
        ctx.lyrics.check();
      } catch { ctx.log(`müzik satırı okunamadı: ${line.slice(0, 120)}`); }
    });
    proc.stderr.on('data', (d) => ctx.log(`müzik: ${String(d).trim()}`));
    proc.on('error', (e) => ctx.log(`müzik yardımcısı başlatılamadı: ${e.message}`));
    proc.on('exit', (code) => {
      if (child !== proc || ctx.flags.quitting) return;
      child = null;
      ctx.log(`müzik yardımcısı kapandı: ${code}`);
      fails++;
      if (fails <= 5) setTimeout(() => { if (!child && ctx.data.settings.music) start(); }, 5000 * fails);
    });
  }

  function command(what) {
    if (!child || !COMMANDS.includes(what)) return;
    try { fs.writeFileSync(commandFile(), what); } catch (e) { ctx.log(`müzik komutu yazılamadı: ${e.message}`); }
  }

  // Ayardan aç/kapa: kapatınca kart kapağıyla birlikte kaybolur.
  function enable(on) {
    if (on) { fails = 0; start(); } else { stop(); artId++; sendArt(); }
  }

  return {
    start,
    stop,
    command,
    enable,
    sendArt,
    current: () => media,
    state: () => (media ? { ...media, artId } : null),
  };
}

module.exports = { createMedia };
