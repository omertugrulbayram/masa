import { host } from './host';
export const getVersion = async () => String(await host.invoke('nectar_version') || '1.12.1');
