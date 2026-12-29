/**
 * Links into the app itself (a room, a post, an event ...) inside a text somebody wrote. The app never shows their bare address: it says what they lead to
 * (`useAppLinkWords`). A list has only the first 80 characters of a message, so a link that is cut off must still be told by its beginning.
 */
export type AppLinkKind = 'room' | 'post' | 'event' | 'game' | 'person' | 'group' | 'community' | 'app';

export interface AppLink {
  start: number;
  end: number;
  kind: AppLinkKind;
  /** Where a tap leads inside the app; null when the link does not say it. */
  path: string | null;
}

/** The app's own scheme, Expo Go, and the web site. */
const LINK = /\b(?:socialhub(?:mobile)?:\/\/|exps?:\/\/|https:\/\/aliq0330\.github\.io\/socialhub-mobile\/)[^\s<>"']*/gi;
const PLACES: readonly [AppLinkKind, RegExp][] = [
  ['room', /^world\/(?:join|room|code)(?:[/?]|$)/],
  ['post', /^post\//],
  ['event', /^(?:events|world\/event)(?:[/?]|$)/],
  ['game', /^games(?:[/?]|$)/],
  ['person', /^user\//],
  ['group', /^chat\/join\//],
  ['community', /^community\//],
];
const SAFE = /^[A-Za-z0-9_\-./?=&%]+$/;

function pathOf(url: string): string {
  if (/^exp/i.test(url)) return /\/--\/(.*)$/.exec(url)?.[1] ?? '';
  return url.replace(/^https:\/\/[^/]+\/socialhub-mobile\//i, '').replace(/^[a-z]+:\/\//i, '');
}

export function appLinksIn(text: string): AppLink[] {
  return [...text.matchAll(LINK)].flatMap((match) => {
    const url = match[0].replace(/[.,;:!?)\]}]+$/, '');
    const path = pathOf(url);
    const kind = PLACES.find(([, place]) => place.test(path))?.[0] ?? 'app';
    // Music, the film page and other files of the web site are ordinary web addresses.
    if (kind === 'app' && /^https/i.test(url)) return [];
    const start = match.index ?? 0;
    return [{ start, end: start + url.length, kind, path: kind !== 'app' && SAFE.test(path) && !path.includes('..') ? `/${path}` : null }];
  });
}

/** The text cut into links into the app and everything between them. */
export function splitAppLinks(text: string): { text: string; link: AppLink | null }[] {
  const parts: { text: string; link: AppLink | null }[] = [];
  let at = 0;
  for (const link of appLinksIn(text)) {
    if (link.start > at) parts.push({ text: text.slice(at, link.start), link: null });
    parts.push({ text: text.slice(link.start, link.end), link });
    at = link.end;
  }
  if (at < text.length) parts.push({ text: text.slice(at), link: null });
  return parts;
}
