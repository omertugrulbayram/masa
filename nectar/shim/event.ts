import { host } from './host';
export interface Event<T> { event: string; id: number; payload: T }
export type UnlistenFn = () => void;
let seq = 0;
export async function listen<T>(event: string, cb: (e: Event<T>) => void): Promise<UnlistenFn> {
  return host.on(event, (payload) => cb({ event, id: ++seq, payload: payload as T }));
}
export async function once<T>(event: string, cb: (e: Event<T>) => void): Promise<UnlistenFn> {
  const off = host.on(event, (payload) => { off(); cb({ event, id: ++seq, payload: payload as T }); });
  return off;
}
export async function emit(event: string, payload?: unknown): Promise<void> { host.emit(event, payload); }
export async function emitTo(_target: unknown, event: string, payload?: unknown): Promise<void> { host.emit(event, payload); }
