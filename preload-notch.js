// Çentik (Nectar) sayfasının köprüsü: Nectar'ın Tauri invoke/listen çağrıları nectar/shim/ üzerinden buraya gelir.
const { contextBridge, ipcRenderer } = require('electron');

const handlers = new Map(); // olay → Set(cb)
ipcRenderer.on('nectar:event', (_e, event, payload) => {
  for (const cb of handlers.get(event) || []) { try { cb(payload); } catch (err) { console.error(err); } }
});

contextBridge.exposeInMainWorld('nectarHost', {
  label: 'main',
  invoke: (cmd, args) => ipcRenderer.invoke('nectar:invoke', String(cmd), args ?? {}),
  emit: (event, payload) => ipcRenderer.send('nectar:emit', String(event), payload),
  on: (event, cb) => {
    if (!handlers.has(event)) handlers.set(event, new Set());
    handlers.get(event).add(cb);
    return () => handlers.get(event)?.delete(cb);
  },
});
