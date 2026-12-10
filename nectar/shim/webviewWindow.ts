import { host } from './host';
import { listen } from './event';
const win = {
  label: host.label,
  isVisible: async () => !document.hidden,
  listen,
  // Pencereye dosya bırakma: Masa'da şimdilik yok (raf için HTML5 sürükle-bırak kullanılır).
  onDragDropEvent: async () => () => {},
  onFocusChanged: async (cb: (e: { payload: boolean }) => void) => {
    const f = () => cb({ payload: true });
    const b = () => cb({ payload: false });
    window.addEventListener('focus', f);
    window.addEventListener('blur', b);
    return () => { window.removeEventListener('focus', f); window.removeEventListener('blur', b); };
  },
};
export const getCurrentWebviewWindow = () => win;
export const getCurrentWindow = () => win;
export class WebviewWindow {}
