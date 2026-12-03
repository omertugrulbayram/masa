// Kısayollar kartı: uygulama, oyun, site kısayolu, dosya ya da klasör. Panel yalnızca id gönderir; yol main'deki
// veriden okunur (sürükle bırakta yol, var olup olmadığına bakılarak kabul edilir).
// - Seçme: Windows'ta kısayolları hedefine ÇEVİRMEYEN dosya penceresi (helper/kisayol.ps1 -Mode pick). Electron'un
//   penceresi .lnk'yi hedef exe'ye çeviriyordu: Chrome'un site kısayolu yalnız tarayıcıyı açıyor, oyun/başlatıcı
//   kısayolları "exe" olarak görünüyordu. Kısayolun kendisi saklanır ve açılır (argümanları, adresi korunur).
// - Simge: Gezgin'in gösterdiği simge (helper/kisayol.ps1 -Mode icons, IShellItemImageFactory): .url'lerde (Epic,
//   Steam) oyunun simgesi, .lnk'de hedefin simgesi. userData\kisayol-simge\<id>.png olarak saklanır, bir kez çıkarılır.
//   Simgeler duruma (saniyede birkaç kez giden) konmaz, ayrı kanaldan ve yalnız değişince gider.
const { app, dialog, shell, Menu } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const store = require('../store');

const PS = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden'];
const ICON_PX = 96;

function createShortcuts(ctx) {
  const icons = new Map(); // id → dataURL
  let sentIcons = '';
  const iconDir = () => ctx.userFile('kisayol-simge');
  const iconFile = (id) => path.join(iconDir(), `${id}.png`);
  const win = process.platform === 'win32';

  function readIcon(id) {
    try {
      const buf = fs.readFileSync(iconFile(id));
      if (buf.length > 16) { icons.set(id, `data:image/png;base64,${buf.toString('base64')}`); return true; }
    } catch { /* yok */ }
    return false;
  }

  // Windows dışında (ve yardımcı başarısız olursa) Electron'un simgesi: .lnk/.url'de genel simge olabilir.
  async function fallbackIcon(s) {
    try {
      const img = await app.getFileIcon(s.target, { size: 'large' });
      if (!img.isEmpty()) icons.set(s.id, img.toDataURL());
    } catch (e) { ctx.log(`simge alınamadı: ${e.message}`); }
  }

  function runHelper(args, timeout = 60000) {
    return new Promise((resolve) => {
      execFile('powershell.exe', [...PS, '-File', ctx.helper('kisayol.ps1'), ...args], { windowsHide: true, timeout }, (err, out, errOut) => {
        if (err) ctx.log(`kısayol yardımcısı: ${String(errOut || err.message).trim().slice(0, 300)}`);
        else if (String(out).trim()) ctx.log(`kısayol simgesi: ${String(out).trim().slice(0, 300)}`);
        resolve(!err);
      });
    });
  }

  // Eksik simgeleri tek PowerShell çağrısıyla çıkarır.
  async function extract(list) {
    const need = list.filter((s) => !readIcon(s.id));
    if (!need.length) return;
    if (!win) { await Promise.all(need.map(fallbackIcon)); return; }
    fs.mkdirSync(iconDir(), { recursive: true });
    const listFile = path.join(iconDir(), 'liste.json');
    fs.writeFileSync(listFile, JSON.stringify(need.map((s) => ({ id: s.id, path: s.target }))));
    await runHelper(['-Mode', 'icons', '-List', listFile, '-Out', iconDir(), '-Size', String(ICON_PX)]);
    for (const s of need) if (!readIcon(s.id)) await fallbackIcon(s);
  }

  function sendIcons(force = false) {
    const map = Object.fromEntries(ctx.data.shortcuts.map((s) => [s.id, icons.get(s.id) || '']));
    const text = JSON.stringify(map);
    if (!force && text === sentIcons) return;
    sentIcons = text;
    ctx.send('panels', 'shortcut:icons', map);
  }

  async function add(paths, kind) {
    const added = [], errors = [];
    for (const p of paths) {
      try {
        const k = kind || (fs.statSync(p).isDirectory() ? 'folder' : 'file');
        added.push(store.addShortcut(ctx.data, p, k, crypto.randomUUID()));
      } catch (e) { errors.push(e.message); }
    }
    if (added.length) {
      ctx.persist();
      ctx.pushState();
      await extract(added);
      sendIcons();
    }
    if (errors.length) ctx.notify('Kısayol eklenmedi', [...new Set(errors)].join(' '));
  }

  // Windows'ta kısayolu çevirmeyen pencere; başka yerde (ya da yardımcı açılmazsa) Electron'unki.
  async function pickFile() {
    if (win) {
      const out = path.join(app.getPath('temp'), `masa-sec-${process.pid}.txt`);
      try { fs.unlinkSync(out); } catch { /* yok */ }
      const ok = await runHelper(['-Mode', 'pick', '-Out', out, '-Start', app.getPath('desktop')], 30 * 60000);
      if (ok && fs.existsSync(out)) {
        const p = fs.readFileSync(out, 'utf8').replace(/^\uFEFF/, '').trim();
        try { fs.unlinkSync(out); } catch { /* yok */ }
        return p;
      }
    }
    const res = await dialog.showOpenDialog({ title: 'Kısayol için uygulama ya da dosya seç', defaultPath: app.getPath('desktop'), properties: ['openFile'] });
    return res.canceled ? '' : res.filePaths[0] || '';
  }

  async function pick(kind) {
    let p = '';
    if (kind === 'folder') {
      const res = await dialog.showOpenDialog({ title: 'Kısayol için klasör seç', defaultPath: app.getPath('desktop'), properties: ['openDirectory'] });
      p = res.canceled ? '' : res.filePaths[0] || '';
    } else p = await pickFile();
    if (p) await add([p], kind === 'folder' ? 'folder' : 'file');
  }

  // Masaüstünden ya da Başlat'tan sürüklenen dosyalar: yalnız var olan yollar, en çok kalan yer kadar.
  function drop(list) {
    const paths = (Array.isArray(list) ? list : []).filter((p) => typeof p === 'string' && p.length < 1024 && path.isAbsolute(p) && fs.existsSync(p)).slice(0, 24);
    if (paths.length) add(paths);
  }

  async function open(id) {
    const s = ctx.data.shortcuts.find((x) => x.id === id);
    if (!s) return;
    const err = await (global.__masaShell || shell).openPath(s.target); // testler global.__masaShell ile yakalar
    if (err) ctx.notify('Açılamadı', `${s.name}: dosya taşınmış ya da silinmiş olabilir.`);
  }

  function reorder(ids) {
    store.orderShortcuts(ctx.data, Array.isArray(ids) ? ids.map(String) : []);
    ctx.persist();
    ctx.pushState();
  }

  function remove(id) {
    store.removeShortcut(ctx.data, id);
    icons.delete(id);
    try { fs.unlinkSync(iconFile(id)); } catch { /* yok */ }
    ctx.persist();
    ctx.pushState();
    sendIcons();
  }

  function addMenu() {
    Menu.buildFromTemplate([
      { label: 'Uygulama, oyun ya da dosya…', click: () => pick('file') },
      { label: 'Klasör…', click: () => pick('folder') },
      { type: 'separator' },
      { label: 'İpucu: masaüstünden kısayolu karta sürükleyebilirsin', enabled: false },
    ]).popup({ window: ctx.win.panels });
  }

  function itemMenu(id) {
    const s = ctx.data.shortcuts.find((x) => x.id === id);
    if (!s) return;
    Menu.buildFromTemplate([
      { label: 'Aç', click: () => open(s.id) },
      { label: 'Bulunduğu klasörü göster', click: () => shell.showItemInFolder(s.target) },
      { label: 'Simgeyi yenile', click: async () => { icons.delete(s.id); try { fs.unlinkSync(iconFile(s.id)); } catch { /* yok */ } await extract([s]); sendIcons(); } },
      { type: 'separator' },
      { label: 'Kısayolu kaldır', click: () => remove(s.id) },
    ]).popup({ window: ctx.win.panels });
  }

  return {
    loadAll: async () => { await extract(ctx.data.shortcuts); sendIcons(true); },
    sendIcons: () => sendIcons(true),
    open,
    addMenu,
    itemMenu,
    drop,
    reorder,
    list: () => ctx.data.shortcuts.map((s) => ({ id: s.id, name: s.name, kind: s.kind })),
    max: store.MAX_SHORTCUTS,
  };
}

module.exports = { createShortcuts };
