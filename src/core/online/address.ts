import type { OnlineFile } from './files.ts';

/**
 * The file server (`server/files/`, docs/ONLINE-FILES.md): plain files on Cloudflare, public like the app itself. A file is asked for by its
 * content (its hash), so an address never changes its meaning and a phone may keep what it has for ever. For work on new files without a deploy:
 * `node tools/files/serve.mjs` and `EXPO_PUBLIC_FILES_URL=http://<computer>:8790`.
 */
export const FILES_URL = (process.env.EXPO_PUBLIC_FILES_URL?.trim() || 'https://socialhub-files.aliq0330.workers.dev').replace(/\/+$/, '');

export const typeOf = (name: string): string => name.slice(name.lastIndexOf('.') + 1);
/** The name of the file on the server and on the phone. */
export const storedName = (name: string, file: OnlineFile): string => `${file[0]}.${typeOf(name)}`;
export const addressOf = (name: string, file: OnlineFile): string => `${FILES_URL}/f/${storedName(name, file)}`;
