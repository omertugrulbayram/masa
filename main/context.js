// Ana süreç modüllerinin ortak bağlamı: veri, pencereler, günlük, bildirim, kayıt.
// Modüller birbirini require etmez; birbirlerine ctx üzerinden (ctx.media, ctx.matches…) çalışma anında ulaşır.
const { app, Notification, net } = require('electron');
const fs = require('fs');
const path = require('path');
const store = require('../store');

const ROOT = path.join(__dirname, '..');

function createContext({ dev }) {
  const userFile = (name) => path.join(app.getPath('userData'), name);
  const ctx = {
    ROOT,
    dev,
    data: null,
    dataFile: null,
    // Açık pencereler: duvar kağıdı (görünmez), masaüstü kartları, ayar penceresi, kilit saati.
    win: { wall: null, panels: null, control: null, clock: null },
    flags: { quitting: false, locked: false },
    userFile,
    file: (...parts) => path.join(ROOT, ...parts),
    iconPath: () => path.join(ROOT, 'assets', 'icon.png'),
    wantsScene: () => ctx.data.settings.mode === 'scene',
    log(text) {
      try { fs.appendFileSync(userFile('yardimci.log'), `${new Date().toISOString()} ${text}\n`); } catch {}
    },
    notify(title, body) {
      if (Notification.isSupported()) new Notification({ title, body, icon: ctx.iconPath() }).show();
    },
    persist() {
      try { store.save(ctx.dataFile, ctx.data); } catch (e) { ctx.log(`kayıt hatası: ${e.message}`); }
    },
    async fetchJson(url) {
      const res = await net.fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    },
    // Pencere açıksa ona mesaj gönderir.
    send(name, channel, payload) {
      const w = ctx.win[name];
      if (w && !w.isDestroyed()) w.webContents.send(channel, payload);
    },
    pushState: () => {},
  };
  return ctx;
}

module.exports = { createContext, ROOT };
