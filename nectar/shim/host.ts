// Masa ↔ Nectar köprüsü. Nectar'ın arayüzü Tauri için yazılmış; Masa'da Tauri yok. preload-notch.js
// window.nectarHost'u verir: invoke(komut, argümanlar) ana sürece gider (main/notch.js), olaylar oradan gelir.
type Handler = (payload: unknown) => void;
interface Host {
  invoke(cmd: string, args?: Record<string, unknown>): Promise<unknown>;
  on(event: string, cb: Handler): () => void;
  emit(event: string, payload?: unknown): void;
  label: string;
}
const fallback: Host = {
  invoke: async () => null,
  on: () => () => {},
  emit: () => {},
  label: 'main',
};
export const host: Host = (window as unknown as { nectarHost?: Host }).nectarHost || fallback;
