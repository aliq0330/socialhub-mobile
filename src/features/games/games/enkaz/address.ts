import type { Language } from '@/core/i18n';

/** ENKAZ is a web page of its own (`enkaz/`, docs/ENKAZ.md); the app only opens it. */
export const ENKAZ_PAGE = 'https://aliq0330.github.io/socialhub-mobile/enkaz/';
/** What the page says when the player wants to go back to the app. */
export const ENKAZ_LEAVE = 'enkaz:leave';

/** `app=1` gives the page its "back to the app" button. */
export const enkazAddress = (language: Language): string => `${ENKAZ_PAGE}?app=1&lang=${language}`;
/** The game itself stays in the frame; every other address (the sources, a licence) opens in the browser. */
export const isEnkazPage = (url: string): boolean => url.split(/[?#]/)[0] === ENKAZ_PAGE || url === 'about:blank';
