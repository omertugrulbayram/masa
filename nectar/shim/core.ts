import { host } from './host';
export function invoke<T = unknown>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  return host.invoke(cmd, args) as Promise<T>;
}
export const convertFileSrc = (p: string) => p;
