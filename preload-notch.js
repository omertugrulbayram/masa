// Çentik (Nectar) sayfasının köprüsü: Nectar'ın Tauri invoke/listen çağrıları nectar/shim/ üzerinden buraya gelir.
/* global window */
// Raf: dosya bırakma Tauri'de yerel olaydı; burada sayfanın sürükle-bırak olayları dinlenir, dosya yolları
// (webUtils) ana sürece kaydettirilir (main/notch.js yalnız kaydedilen yollarla iş yapar), sonra Nectar'a olay gider.
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const LABEL = new URLSearchParams(window.location.search).get('label') === 'dock' ? 'dock' : 'main';
const handlers = new Map(); // olay → Set(cb)
function dispatch(event, payload) {
  for (const cb of handlers.get(event) || []) { try { cb(payload); } catch (err) { console.error(err); } }
}
ipcRenderer.on('nectar:event', (_e, event, payload) => dispatch(event, payload));

let depth = 0;
const hasData = (e) => [...(e.dataTransfer?.types || [])].some((t) => t === 'Files' || t === 'text/plain');
window.addEventListener('dragenter', (e) => {
  if (!hasData(e)) return;
  e.preventDefault();
  if (depth++ === 0) dispatch('shelf-drag-enter', { label: LABEL });
}, true);
window.addEventListener('dragover', (e) => { if (hasData(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }, true);
window.addEventListener('dragleave', () => { if (depth > 0 && --depth === 0) dispatch('shelf-drag-leave', { label: LABEL }); }, true);
window.addEventListener('drop', async (e) => {
  if (!hasData(e)) return;
  e.preventDefault();
  depth = 0;
  const paths = [...(e.dataTransfer.files || [])].map((f) => { try { return webUtils.getPathForFile(f); } catch { return ''; } }).filter(Boolean).slice(0, 10);
  const text = paths.length ? undefined : (e.dataTransfer.getData('text/plain') || '').slice(0, 20000) || undefined;
  if (paths.length) await ipcRenderer.invoke('nectar:invoke', 'shelf_register', { paths });
  dispatch('shelf-drag-drop', { label: LABEL, paths: paths.length ? paths : undefined, text });
}, true);

contextBridge.exposeInMainWorld('nectarHost', {
  label: LABEL,
  invoke: (cmd, args) => ipcRenderer.invoke('nectar:invoke', String(cmd), args ?? {}),
  emit: (event, payload) => ipcRenderer.send('nectar:emit', String(event), payload),
  on: (event, cb) => {
    if (!handlers.has(event)) handlers.set(event, new Set());
    handlers.get(event).add(cb);
    return () => handlers.get(event)?.delete(cb);
  },
});
