import type { BrowserProps } from './browser';

/** YouTube does not let itself be opened inside another site: on the web there is the pasted link only. */
export const canBrowse = false;
export function YoutubeBrowser(_: BrowserProps) {
  return null;
}
