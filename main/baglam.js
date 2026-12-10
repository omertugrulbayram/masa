// Çentiğin "Şu an" sayfası (3.90): Nectar'ın takvim/zamanlayıcı sayfasının yerine, o an öndeki uygulamaya göre
// değişen pano. Masa'da takvim zaten var; burada işe yarayan anlık şeyler:
// - öndeki uygulama + pencere başlığı (tarayıcıda sekme adı), o uygulamada bugün geçen süre, bugünkü toplam ekran süresi
// - son kopyalananlar (yalnız bellekte, diske yazılmaz; parola yöneticisi öndeyken kaydedilmez)
// - İndirilenler klasörüne son gelen dosyalar (tarayıcıdan indirdiğini sürükle, aç, klasörde göster)
// - Claude Code 5 saatlik limiti ve odak turu
// Sayfa açıkken 1,5 sn'de bir masa_context ister; çentik kapalıyken hiçbir şey sorulmaz (pano yoklaması hariç).
const { app, clipboard, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const store = require('../store');

const BROWSERS = /^(brave|chrome|msedge|firefox|opera|opera_gx|vivaldi|arc|zen)$/i;
const SECRET_APPS = /^(1password|bitwarden|keepass|keepassxc|lastpass|dashlane|enpass|proton ?pass)/i;
const PARTIAL = /\.(crdownload|part|partial|tmp|download|opdownload)$/i;
const CLIP_MAX = 8;

// Pencere başlığından tarayıcı adını at ("Ders notları - Brave" → "Ders notları").
function tidyTitle(title, appName) {
  let t = String(title || '').trim();
  t = t.replace(/\s+[-—–|]\s+(Brave|Google Chrome|Microsoft Edge|Mozilla Firefox|Opera|Vivaldi)(\s+.*)?$/i, '');
  if (appName && t.toLowerCase().endsWith(` - ${appName.toLowerCase()}`)) t = t.slice(0, -(appName.length + 3));
  return t.slice(0, 140);
}

// Kopyalananın türü: link, sayı/kod ya da yazı (sayfa simge seçer).
function clipKind(text) {
  if (/^https?:\/\/\S+$/i.test(text)) return 'link';
  if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(text)) return 'mail';
  return 'text';
}

function createBaglam(ctx) {
  let clips = []; // { id, text, kind, at }
  let lastClip = null, clipTimer = null, seq = 0;
  let dlCache = null, dlAt = 0;
  const icons = new Map();

  function pollClipboard() {
    clipTimer = setTimeout(pollClipboard, 1500);
    let text = '';
    try { text = clipboard.readText(); } catch { return; }
    // Electron 44'te readText bir Promise döndürebiliyor.
    if (text && typeof text.then === 'function') { text.then(onClip, () => {}); return; }
    onClip(text);
  }
  function onClip(text) {
    if (typeof text !== 'string') return;
    if (text === lastClip) return;
    const first = lastClip === null;
    lastClip = text;
    if (first) return; // açılışta panoda olanı sayma
    const t = String(text || '').trim();
    if (!t || t.length > 5000) return;
    const fg = ctx.sampler?.fgExe?.() || '';
    if (SECRET_APPS.test(fg)) return;
    clips = [{ id: ++seq, text: t, kind: clipKind(t), at: Date.now() }, ...clips.filter((c) => c.text !== t)].slice(0, CLIP_MAX);
  }

  function downloads() {
    if (dlCache && Date.now() - dlAt < 3000) return dlCache;
    const dir = (() => { try { return app.getPath('downloads'); } catch { return ''; } })();
    const out = [];
    try {
      for (const name of fs.readdirSync(dir)) {
        if (PARTIAL.test(name) || name.startsWith('.') || name === 'desktop.ini') continue;
        try {
          const p = path.join(dir, name);
          const st = fs.statSync(p);
          if (!st.isFile()) continue;
          out.push({ path: p, name, at: Math.max(st.birthtimeMs || 0, st.mtimeMs), size: st.size });
        } catch {}
      }
    } catch {}
    const since = Date.now() - 3 * 864e5;
    dlCache = out.filter((f) => f.at >= since).sort((a, b) => b.at - a.at).slice(0, 4);
    dlAt = Date.now();
    return dlCache;
  }
  const isDownload = (p) => typeof p === 'string' && downloads().some((f) => f.path === p);

  async function icon(p) {
    if (!p) return null;
    const k = p.toLowerCase();
    if (icons.has(k)) return icons.get(k);
    let d = null;
    try { d = (await app.getFileIcon(p, { size: 'normal' })).toDataURL(); } catch {}
    if (icons.size > 200) icons.clear();
    icons.set(k, d);
    return d;
  }

  async function context() {
    const list = await ctx.sampler?.ask?.('dockwin', 1500, 'dockwin');
    const fg = Array.isArray(list) ? list.find((w) => w.fg) : null;
    const usageName = ctx.sampler?.fgName?.() || fg?.name || '';
    const today = store.today(ctx.data);
    const secs = today.find((r) => r.name === usageName)?.secs || 0;
    const total = today.reduce((a, r) => a + r.secs, 0);
    const lim = ctx.claude?.limits?.()?.limits?.five_hour;
    const f = ctx.focus?.state?.();
    const dl = downloads();
    return {
      app: fg ? { name: fg.name, title: tidyTitle(fg.title, fg.name), browser: BROWSERS.test(fg.app || ''), icon: await icon(fg.path), secs } : null,
      today: total,
      top: today.slice(0, 3).map((r) => ({ name: r.name, secs: r.secs })),
      claude: lim ? { pct: Math.round(lim.used_percentage), resetsAt: lim.resets_at ? lim.resets_at * 1000 : null } : null,
      focus: f && f.phase !== 'idle' ? { phase: f.phase, running: !!f.running, left: f.running && f.endsAt ? Math.max(0, Math.round((f.endsAt - Date.now()) / 1000)) : f.left } : null,
      focusMin: ctx.data.settings.focusMin || 25,
      clips: clips.map(({ id, text, kind, at }) => ({ id, text: text.slice(0, 300), kind, at })),
      downloads: await Promise.all(dl.map(async (d) => ({ path: d.path, name: d.name, at: d.at, size: d.size, icon: await icon(d.path) }))),
    };
  }

  const COMMANDS = {
    masa_context: () => context(),
    clip_copy: ({ id }) => { const c = clips.find((x) => x.id === Number(id)); if (c) { clipboard.writeText(c.text); lastClip = c.text; } return !!c; },
    clip_open: ({ id }) => { const c = clips.find((x) => x.id === Number(id)); if (c?.kind === 'link') shell.openExternal(c.text); return null; },
    clip_pin: async ({ id }) => {
      const c = clips.find((x) => x.id === Number(id));
      if (!c || !ctx.pano) return false;
      clipboard.writeText(c.text); lastClip = c.text;
      return (await ctx.pano.capture())?.ok === true; // Masa'nın Pano kartına iğnele
    },
    clip_remove: ({ id }) => { clips = clips.filter((x) => x.id !== Number(id)); return null; },
    clip_clear: () => { clips = []; return null; },
    dl_open: ({ path: p }) => { if (isDownload(p)) shell.openPath(p); return null; },
    dl_show: ({ path: p }) => { if (isDownload(p)) shell.showItemInFolder(p); return null; },
    focus_toggle: () => {
      const f = ctx.focus?.state?.();
      if (!f) return null;
      ctx.focus.act(f.phase === 'idle' || f.phase === 'done' ? 'start:hang' : 'toggle'); // başlat / duraklat / sürdür
      if (ctx.focus.locked?.()) ctx.windows?.hideControl?.();
      ctx.pushState?.();
      return null;
    },
  };

  return {
    start: () => { if (!clipTimer) pollClipboard(); },
    stop: () => { clearTimeout(clipTimer); clipTimer = null; },
    has: (cmd) => Object.prototype.hasOwnProperty.call(COMMANDS, cmd),
    invoke: (cmd, a) => COMMANDS[cmd](a || {}),
    isDownload,
  };
}

module.exports = { createBaglam, tidyTitle, clipKind };
