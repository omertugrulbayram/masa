// Kısayollar kartı: uygulama, dosya ya da klasör. Panel yalnızca id gönderir; yol main'deki veriden okunur.
const { app, dialog, shell, Menu } = require('electron');
const crypto = require('crypto');
const store = require('../store');

function createShortcuts(ctx) {
  const icons = new Map();

  async function loadIcon(s) {
    try {
      const img = await app.getFileIcon(s.target, { size: 'large' });
      if (!img.isEmpty()) icons.set(s.id, img.toDataURL());
    } catch (e) { ctx.log(`simge alınamadı: ${e.message}`); }
  }

  async function pick(kind) {
    const res = await dialog.showOpenDialog({
      title: kind === 'folder' ? 'Kısayol için klasör seç' : 'Kısayol için uygulama ya da dosya seç',
      defaultPath: app.getPath('desktop'),
      properties: [kind === 'folder' ? 'openDirectory' : 'openFile'],
    });
    if (res.canceled || !res.filePaths[0]) return;
    try {
      const item = store.addShortcut(ctx.data, res.filePaths[0], kind, crypto.randomUUID());
      await loadIcon(item);
      ctx.persist();
      ctx.pushState();
    } catch (e) { ctx.notify('Kısayol eklenmedi', e.message); }
  }

  async function open(id) {
    const s = ctx.data.shortcuts.find((x) => x.id === id);
    if (!s) return;
    const err = await shell.openPath(s.target);
    if (err) ctx.notify('Açılamadı', `${s.name}: dosya taşınmış ya da silinmiş olabilir.`);
  }

  function addMenu() {
    Menu.buildFromTemplate([
      { label: 'Uygulama ya da dosya…', click: () => pick('file') },
      { label: 'Klasör…', click: () => pick('folder') },
    ]).popup({ window: ctx.win.panels });
  }

  function itemMenu(id) {
    const s = ctx.data.shortcuts.find((x) => x.id === id);
    if (!s) return;
    Menu.buildFromTemplate([
      { label: 'Aç', click: () => open(s.id) },
      { label: 'Bulunduğu klasörü göster', click: () => shell.showItemInFolder(s.target) },
      { type: 'separator' },
      { label: 'Kısayolu kaldır', click: () => { store.removeShortcut(ctx.data, s.id); icons.delete(s.id); ctx.persist(); ctx.pushState(); } },
    ]).popup({ window: ctx.win.panels });
  }

  return {
    loadAll: () => Promise.all(ctx.data.shortcuts.map(loadIcon)),
    open,
    addMenu,
    itemMenu,
    list: () => ctx.data.shortcuts.map((s) => ({ id: s.id, name: s.name, kind: s.kind, icon: icons.get(s.id) || '' })),
  };
}

module.exports = { createShortcuts };
