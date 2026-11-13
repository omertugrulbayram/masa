// Müzik görselleştirici: kartlar sayfası bilgisayardan çıkan sesi (loopback) dinleyip frekanslarını çizer (ui/viz.js).
// Sayfa getDisplayMedia ister; yalnız kartlar penceresine ve yalnız ses için izin verilir. Görüntü izi sayfada hemen
// durdurulur, ses hiçbir yere kaydedilmez ya da gönderilmez.
const { desktopCapturer, session, webContents } = require('electron');

function installViz(ctx) {
  session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    const panels = ctx.win.panels;
    let from = null;
    try { from = request.frame && webContents.fromFrame(request.frame); } catch {}
    if (!panels || panels.isDestroyed() || from !== panels.webContents || !request.audioRequested) return callback({});
    desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } })
      .then((sources) => callback(sources[0] ? { video: sources[0], audio: 'loopback' } : {}))
      .catch((e) => { ctx.logOnce(`görselleştirici sesi alınamadı: ${e.message}`); callback({}); });
  }, { useSystemPicker: false });
}

module.exports = { installViz };
