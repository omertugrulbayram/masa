// Ses kartı: uygulama başına ses ve susturma, ana ses, çıkış aygıtı (hoparlör / kulaklık). Windows'un ses oturumları
// yardımcı exe'nin komut kanalından okunur ve değiştirilir (helper/yardimci/Commands.cs). Kart açıkken ve kartlar
// görünürken 2 sn'de bir okunur; bir şey değiştirilince hemen. Uygulama simgeleri bir kez çıkarılıp ayrı kanaldan gider.
const { app } = require('electron');

const POLL_MS = 2000;

function createMixer(ctx) {
  let last = '';
  let timer = null;
  let soon = null;
  const icons = new Map(); // exe yolu → data URL ('' = alınamadı)
  let iconsSent = '';

  const wanted = () => {
    const s = ctx.data?.settings;
    return !!s && !(s.hidden || []).includes('ses') && (ctx.visibility ? ctx.visibility.visible() : true) && !!ctx.win.panels;
  };

  async function iconsFor(apps) {
    let changed = false;
    for (const a of apps) {
      if (!a.path || icons.has(a.path)) continue;
      icons.set(a.path, '');
      try { icons.set(a.path, (await app.getFileIcon(a.path, { size: 'normal' })).toDataURL()); changed = true; } catch { /* simgesiz */ }
    }
    if (icons.size > 200) icons.clear();
    if (!changed) return;
    const map = Object.fromEntries([...icons].filter(([, v]) => v));
    const key = Object.keys(map).join('|');
    if (key !== iconsSent) { iconsSent = key; ctx.send('panels', 'audio:icons', map); }
  }

  function onAudio(a) {
    if (!a || typeof a !== 'object') return;
    ctx.notch?.onAudio(a);
    // Ses çalanlar önce, sonra ada göre; Masa'nın kendisi listede yok.
    const apps = (Array.isArray(a.apps) ? a.apps : []).filter((x) => !/^(Masa|electron)$/i.test(String(x.path || '').split(/[\\/]/).pop().replace(/\.exe$/i, '')))
      .sort((x, y) => (y.active - x.active) || String(x.name).localeCompare(String(y.name), 'tr'));
    const view = { master: a.master, mute: a.mute, dev: a.dev, devs: a.devs || [], apps: apps.slice(0, 8) };
    const key = JSON.stringify(view);
    if (key !== last) { last = key; ctx.send('panels', 'audio', view); }
    iconsFor(view.apps);
  }

  function poll() {
    clearTimeout(timer);
    timer = null;
    if (!wanted()) return;
    ctx.sampler.command('audio');
    timer = setTimeout(poll, POLL_MS);
  }
  // Kart açılınca, görünür olunca, yardımcı yeniden başlayınca: hemen okunur.
  function wake() { if (!timer || !wanted()) poll(); }
  // Değişiklikten hemen sonra yeni durum (art arda kaydırmada son değer).
  function refreshSoon() { clearTimeout(soon); soon = setTimeout(() => ctx.sampler.command('audio'), 120); }

  function set(what) {
    if (!what || typeof what !== 'object') return;
    const v = Math.max(0, Math.min(1, Number(what.v)));
    if (what.kind === 'app' && Number.isInteger(what.pid)) {
      if ('v' in what && Number.isFinite(v)) ctx.sampler.command('vol', what.pid, v.toFixed(3));
      if ('m' in what) ctx.sampler.command('mute', what.pid, what.m ? 1 : 0);
    } else if (what.kind === 'master') {
      if ('v' in what && Number.isFinite(v)) ctx.sampler.command('master', v.toFixed(3));
      if ('m' in what) ctx.sampler.command('mastermute', what.m ? 1 : 0);
    } else if (what.kind === 'dev' && typeof what.id === 'string' && what.id.length < 300) {
      ctx.sampler.command('dev', what.id);
      return;
    }
    refreshSoon();
  }

  // Sayfa yeniden yüklenince son durum ve simgeler yeniden gider.
  function resend() { last = ''; iconsSent = ''; wake(); }

  return { onAudio, wake, set, resend, available: () => ctx.sampler.canCommand() };
}

module.exports = { createMixer };
