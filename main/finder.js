// Klasör bulucu: "ders notlarım klasörünü aç" ya da "vize pdf" yazınca klasörü Gezgin'de, dosyayı kendi programında
// açar. Masaüstü, Belgeler, İndirilenler, Resimler, Videolar, Müzik ve OneDrive'daki klasör ve dosya ADLARININ listesi
// tutulur (dosya içi okunmaz, hiçbir yere gönderilmez); dosyalardan yalnız belge/slayt/tablo/resim/video/ses/arşiv
// türleri (store.FILE_KINDS). 10 dakikada bir arka planda tazelenir. Eşleştirme store.rankFolders'ta. Sayfa yol görmez:
// sonuçlarda kimlik gider, yol buradan bulunur.
const { app, dialog, shell } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const store = require('../store');

const DEPTH = 6;
const MAX = 60000; // klasör
const MAX_FILES = 40000;
const STALE_MS = 10 * 60000;
const MAX_ROOTS = 10;
// İçine girilmeyen klasörler (kendileri listede kalır): geliştirme ve sistem kalabalığı.
const NO_DESCEND = /^(node_modules|\.git|\.svn|__pycache__|\.venv|venv|env|site-packages|\.cache|cache|caches|temp|tmp|appdata|bin|obj|dist|build|target|vendor|packages|\.idea|\.vscode)$/i;
// Hiç listelenmeyenler: gizli/sistem adları.
const SKIP = /^(\.|\$|~\$)|^(desktop\.ini|thumbs\.db|system volume information)$/i;
// Başlat menüsündeki uygulama dışı kısayollar.
const NOT_APP = /uninstall|kald[ıi]r|readme|beni oku|help\b|yard[ıi]m|website|web sitesi|on facebook|manual|kılavuz/i;

function createFinder(ctx) {
  let entries = [];
  let known = new Map(); // kimlik → yol
  let builtAt = 0;
  let building = null;

  const idOf = (p) => crypto.createHash('sha1').update(p.toLowerCase()).digest('hex').slice(0, 16);

  function roots() {
    // Testler standart yerler yerine kendi geçici klasörlerinde arar (gerçek Masaüstü'ne bakılmaz).
    const test = process.env.MASA_FINDER_ROOTS;
    const list = test
      ? test.split(path.delimiter).filter(Boolean).map((p) => ({ path: p, name: path.basename(p) }))
      : [['desktop', 'Masaüstü', 'desktop'], ['documents', 'Belgeler', 'documents belgelerim'], ['downloads', 'İndirilenler', 'downloads indirilen'],
        ['pictures', 'Resimler', 'pictures resimlerim'], ['videos', 'Videolar', 'videos videolarim'], ['music', 'Müzik', 'music muziklerim']]
        .map(([key, name, alias]) => { try { return { path: app.getPath(key), name, alias }; } catch { return null; } });
    const od = process.env.OneDrive || process.env.OneDriveConsumer;
    if (od && !test) list.push({ path: od, name: 'OneDrive', alias: 'onedrive' });
    // Başlat menüsü: kurulu uygulama ve oyunların kısayolları (Valorant, Steam/Epic oyunları…). Yalnız kısayollar alınır.
    if (!test && process.platform === 'win32') {
      for (const base of [process.env.APPDATA, process.env.ProgramData]) {
        if (base) list.push({ path: path.join(base, 'Microsoft', 'Windows', 'Start Menu', 'Programs'), name: 'Başlat menüsü', alias: '', apps: true });
      }
    }
    for (const p of ctx.data?.settings.finderRoots || []) if (typeof p === 'string') list.push({ path: p, name: path.basename(p) || p });
    const seen = new Set();
    return list.filter((r) => r && fs.existsSync(r.path) && !seen.has(r.path.toLowerCase()) && seen.add(r.path.toLowerCase()));
  }

  async function build() {
    const next = [];
    const paths = new Set();
    const queue = [];
    for (const r of roots()) {
      if (paths.has(r.path.toLowerCase())) continue;
      paths.add(r.path.toLowerCase());
      if (!r.apps) next.push({ path: r.path, name: r.name, parent: '', depth: 0, alias: r.alias, where: '' });
      queue.push({ dir: r.path, depth: 0, where: r.name, apps: !!r.apps });
    }
    let steps = 0, dirs = next.length, files = 0;
    while (queue.length && dirs < MAX) {
      const { dir, depth, where, apps } = queue.shift();
      let list;
      try { list = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { continue; }
      for (const d of list) {
        if (d.isSymbolicLink() || SKIP.test(d.name)) continue;
        if (d.isFile()) {
          const kind = files < MAX_FILES && store.fileKind(d.name);
          // Başlat menüsünde yalnız kısayollar; kaldırma/yardım/site kısayolları listelenmez.
          if (kind && (!apps || (kind === 'app' && !NOT_APP.test(d.name)))) {
            files++;
            next.push({ path: path.join(dir, d.name), name: d.name, parent: path.basename(dir), depth: apps ? 0 : depth + 1, where, file: true, kind });
          }
          continue;
        }
        if (!d.isDirectory()) continue;
        const p = path.join(dir, d.name);
        // OneDrive Masaüstü/Belgeler'i kendi içine alabilir: aynı klasör iki kez sayılmaz.
        if (paths.has(p.toLowerCase())) continue;
        paths.add(p.toLowerCase());
        dirs++;
        if (!apps) next.push({ path: p, name: d.name, parent: path.basename(dir), depth: depth + 1, where });
        if (depth + 1 < DEPTH && !NO_DESCEND.test(d.name)) queue.push({ dir: p, depth: depth + 1, where: `${where} › ${d.name}`, apps });
      }
      if (++steps % 200 === 0) await new Promise((r) => setImmediate(r));
    }
    entries = next;
    known = new Map(next.map((e) => [idOf(e.path), e.path]));
    builtAt = Date.now();
  }

  function refresh() {
    if (!building) {
      building = build()
        .catch((e) => ctx.log(`klasör listesi çıkarılamadı: ${e.message}`))
        .finally(() => { building = null; });
    }
    return building;
  }

  async function query(text) {
    if (!builtAt) await refresh();
    else if (Date.now() - builtAt > STALE_MS) refresh();
    const used = ctx.data.finder?.used || {};
    return store.rankFolders(entries, String(text || '').slice(0, 200), used)
      .map((e) => ({ id: idOf(e.path), name: e.kind === 'app' ? e.name.replace(/\.(lnk|url|appref-ms)$/i, '') : e.name, where: e.where, ...(e.file ? { file: true, kind: e.kind } : {}) }));
  }

  // reveal: açmak yerine Gezgin'de yerini göster (dosya seçili gelir).
  async function open(id, text, reveal = false) {
    const p = typeof id === 'string' ? known.get(id) : null;
    if (!p) return { ok: false, error: 'Bu sonuç listede yok.' };
    if (!fs.existsSync(p)) { refresh(); return { ok: false, error: 'Bu klasör ya da dosya artık yok.' }; }
    if (reveal) shell.showItemInFolder(p);
    else {
      const err = await shell.openPath(p);
      if (err) return { ok: false, error: err };
    }
    store.useFolder(ctx.data, p, Date.now(), String(text || '').slice(0, 200));
    ctx.persist();
    return { ok: true };
  }

  // Arama yerleri değişti: süren tarama eski yerlerle başladıysa bitince bir kez daha taranır.
  const rebuildSoon = () => (building ? building.then(refresh) : refresh());

  // Ayarlardan ek arama yeri: klasör seçme penceresi ana süreçte açılır.
  async function addRoot() {
    const roots = (ctx.data.settings.finderRoots ||= []);
    if (roots.length >= MAX_ROOTS) return { ok: false, error: `En fazla ${MAX_ROOTS} ek yer eklenebilir.` };
    const win = ctx.win.control && !ctx.win.control.isDestroyed() ? ctx.win.control : undefined;
    const res = await dialog.showOpenDialog(win, { title: 'Klasör aç için arama yeri seç', defaultPath: app.getPath('home'), properties: ['openDirectory'] });
    const p = res.canceled ? '' : res.filePaths[0];
    if (!p) return { ok: true };
    if (roots.some((r) => r.toLowerCase() === p.toLowerCase())) return { ok: false, error: 'Bu klasör zaten ekli.' };
    roots.push(p);
    ctx.persist();
    ctx.pushState();
    rebuildSoon();
    return { ok: true };
  }

  function removeRoot(i) {
    const roots = ctx.data.settings.finderRoots || [];
    if (!Number.isInteger(i) || i < 0 || i >= roots.length) return { ok: false, error: 'Bu yer listede yok.' };
    roots.splice(i, 1);
    ctx.persist();
    ctx.pushState();
    rebuildSoon();
    return { ok: true };
  }

  return { refresh, query, open, addRoot, removeRoot };
}

module.exports = { createFinder };
