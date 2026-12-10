// Masa'nın dock'u: Nectar dock-main.tsx + Masa görünümü. Ayarlar ana süreçte (main/dock.js DEFAULTS + veri.json).
for (const [k, v] of [['nectar-tour-seen', '1'], ['nectar-time-format-24h', 'true'], ['nectar-theme-accent', 'system']]) {
  if (localStorage.getItem(k) == null) localStorage.setItem(k, v);
}
import './src/dock-main';
import './masa.css';
