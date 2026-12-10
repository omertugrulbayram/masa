// Ana süreç modüllerinin ortak bağlamı: veri, pencereler, günlük, bildirim, kayıt.
// Modüller birbirini require etmez; birbirlerine ctx üzerinden (ctx.media, ctx.matches…) çalışma anında ulaşır.
const { app, Notification, net, powerMonitor } = require('electron');
const EN = require('../ui/i18n-en');
const fs = require('fs');
const os = require('os');
const path = require('path');
const store = require('../store');

const ROOT = path.join(__dirname, '..');

function createContext({ dev }) {
  const userFile = (name) => path.join(app.getPath('userData'), name);
  const seen = new Map();
  const shown = new Set();
  let savedText = ''; // tıklanabilir bildirimler kapanana kadar tutulur (yoksa tıklama olayı kaybolur)
  const ctx = {
    ROOT,
    dev,
    data: null,
    dataFile: null,
    // Açık pencereler: duvar kağıdı (görünmez), masaüstü kartları, ayar penceresi, kilit saati.
    win: { wall: null, panels: null, control: null, clock: null, finder: null, hang: null, full: null, chooser: null, arrange: null, notch: null, dock: null },
    flags: { quitting: false, locked: false },
    userFile,
    file: (...parts) => path.join(ROOT, ...parts),
    // PowerShell yardımcıları paketin içinde (app.asar) okunamaz; kurulumda yanındaki app.asar.unpacked'e çıkarılır.
    helper: (name) => path.join(ROOT, 'helper', name).replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`),
    // Seçili logo (Ayarlar → Logo); bilinmiyorsa asıl Masa logosu.
    logoId: () => { const id = ctx.data?.settings?.logo; return store.LOGO_NAMES[id] ? id : 'masa'; },
    iconPath: (size) => path.join(ROOT, 'assets', 'logo', `${ctx.logoId()}${size ? `-${size}` : ''}.png`),
    wantsScene: () => ctx.data.settings.mode === 'scene',
    // Bilgisayarın belleği/çekirdeği ve hafif mod (store.liteOn).
    hw: { mem: os.totalmem(), cpus: os.cpus().length },
    // Otomatik hafif mod zayıf bilgisayarda ve pildeyken açıktır.
    lite: () => store.liteOn(ctx.data?.settings, ctx.hw, powerMonitor.isOnBatteryPower()),
    log(text) {
      try { fs.appendFileSync(userFile('yardimci.log'), `${new Date().toISOString()} ${text}\n`); } catch {}
    },
    // Tekrarlayan uyarı (internet yokken her dakika aynı istek hatası) saatte bir kez yazılır.
    logOnce(text) {
      const now = Date.now();
      if (now - (seen.get(text) || 0) < 3600000) return;
      if (seen.size > 200) seen.clear();
      seen.set(text, now);
      ctx.log(text);
    },
    // Bildirim: geliştirme/test kopyasında (MASA_NOTIFY=1 değilse) ve Ayarlar'da kapalıysa gösterilmez, günlüğe yazılır.
    // Ana süreçteki yazılar (bildirim, tepsi menüsü): English seçiliyse ui/i18n-en.js sözlüğüyle çevrilir.
    t(text) {
      if (ctx.data?.settings?.lang !== 'en') return text;
      return EN.translate(text) ?? text;
    },
    notify(title, body, onClick) {
      title = ctx.t(title); body = ctx.t(body);
      const quiet = (dev && process.env.MASA_NOTIFY !== '1') || ctx.data?.settings?.notify === false;
      if (quiet) return ctx.log(`bildirim gösterilmedi: ${title} · ${body}`);
      if (!Notification.isSupported()) return;
      const n = new Notification({ title, body, icon: ctx.iconPath() });
      if (onClick) {
        shown.add(n);
        n.on('click', () => { shown.delete(n); onClick(); });
        n.on('close', () => shown.delete(n));
        setTimeout(() => shown.delete(n), 6 * 3600000);
      }
      n.show();
    },
    // Veri dosyası yalnız değiştiyse yazılır (geçici dosya + yeniden adlandırma: yarım kalan yazım eskisini bozmaz).
    persist() {
      try {
        const text = JSON.stringify(ctx.data);
        if (text === savedText) return;
        store.saveText(ctx.dataFile, text);
        savedText = text;
      } catch (e) { ctx.log(`kayıt hatası: ${e.message}`); }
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
