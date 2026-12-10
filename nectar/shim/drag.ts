import { host } from './host';
// Raftaki dosyayı dışarı sürükleme: Electron'da webContents.startDrag ana süreçten (main/notch.js shelf_start_drag).
export async function startDrag(opts: { item: string[]; icon: string; mode?: string }): Promise<void> {
  await host.invoke('shelf_start_drag', { path: opts.item[0], icon: opts.icon });
}
