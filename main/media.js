// Çalan müzik (helper/media.ps1): Windows medya oturumu, kapak, ses seviyesi; oynat/duraklat/ileri/geri.
// Betik ayrı bir süreç değil, ölçüm yardımcısının (sampler.js) PowerShell sürecinde çalışır; satırları onLine'a gelir.
// Komutlar dosyayla gider: PowerShell -File ile stdin'e yazmak güvenilir değil.
const fs = require('fs');

const COMMANDS = ['toggle', 'next', 'prev'];

function createMedia(ctx) {
  let media = null;
  let art = '';
  let artId = 0;
  let lastLevel = 0;
  const commandFile = () => ctx.userFile('medya-komut.txt');

  function sendArt() {
    ctx.send('panels', 'media:art', { id: artId, data: art });
  }

  // Yardımcı (yeniden) başladı: eski şarkı bilgisi bırakılır, yenisi gelince yazılır.
  function reset() {
    media = null;
    art = '';
  }

  function onLine(j) {
    // Ses seviyesi saniyede 20 kez gelir: state'e girmez, doğrudan panele gider.
    if ('lv' in j) {
      ctx.notch?.onLevel(j.lv); // çentiğin görselleştiricisi kartlar görünmese de çalışır
      // Hafif modda saniyede en çok 10 kez.
      // Kartlar görünmüyorsa (örtülü, kilitli) sayfaya gitmez; yardımcı da ölçmeyi bırakır (quiet bayrağı).
      if (ctx.visibility && !ctx.visibility.visible()) return;
      const now = Date.now();
      if (ctx.lite() && now - lastLevel < 95) return;
      lastLevel = now;
      ctx.send('panels', 'media:level', j.lv);
      return;
    }
    if (!ctx.data.settings.music) return;
    media = j.media || null;
    // Şarkı değişirken oturum bir anlığına kaybolabilir: kapak silinmez, yenisi gelince değişir.
    if ('art' in j) {
      art = j.art || '';
      artId++;
      sendArt();
    }
    ctx.pushState();
    ctx.notch?.onMedia(j);
    ctx.lyrics.check();
  }

  function command(what) {
    if (!ctx.sampler.running() || !ctx.data.settings.music || !COMMANDS.includes(what)) return;
    try { fs.writeFileSync(commandFile(), what); } catch (e) { ctx.log(`müzik komutu yazılamadı: ${e.message}`); }
  }

  // Ayardan aç/kapa: yardımcı müzik betiğiyle ya da onsuz yeniden başlar. Kapatınca kart kapağıyla birlikte kaybolur.
  function enable(on) {
    if (!on) { reset(); artId++; sendArt(); }
    ctx.sampler.restart();
  }

  return {
    onLine,
    reset,
    command,
    enable,
    sendArt,
    commandFile,
    current: () => media,
    art: () => art,
    state: () => (media ? { ...media, artId } : null),
  };
}

module.exports = { createMedia };
