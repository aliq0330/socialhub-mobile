import { splitAppLinks, type AppLink } from '../../../shared/utils/appLinks.ts';

/** `@username` tokens in a message. Usernames are letters, digits, `_` and `.`; matching is case-insensitive. */
const MENTION = /(^|[^A-Za-z0-9_.])@([A-Za-z0-9_.]{2,30})/g;

export function extractMentionNames(text: string): string[] {
  const names = new Set<string>();
  for (const match of text.matchAll(MENTION)) {
    const name = (match[2] ?? '').replace(/\.+$/, '').toLowerCase();
    if (name.length >= 2) names.add(name);
  }
  return [...names];
}

/** Maps typed `@names` to user ids using the members of the conversation. Unknown names are ignored. */
export function resolveMentions(text: string, members: ReadonlyArray<{ userId: string; username: string }>): string[] {
  const byName = new Map(members.map((m) => [m.username.toLowerCase(), m.userId]));
  const ids: string[] = [];
  for (const name of extractMentionNames(text)) {
    const id = byName.get(name);
    if (id) ids.push(id);
  }
  return ids;
}

export interface TextPart {
  text: string;
  mention: boolean;
  /** Set for a web address: what a tap opens. */
  url?: string;
  /** Set for a link into the app itself: shown by its name, never as an address. */
  app?: AppLink;
}

const LINK = /\bhttps?:\/\/[^\s<>"']+/gi;

/** Splits plain text into web addresses and the rest. A full stop or bracket after an address is not part of it. */
function splitLinks(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    const start = match.index ?? 0;
    const url = match[0].replace(/[.,;:!?)\]}]+$/, '');
    if (start > last) parts.push({ text: text.slice(last, start), mention: false });
    parts.push({ text: url, mention: false, url });
    last = start + url.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), mention: false });
  return parts;
}

/** Splits a message into plain parts, mentions and web addresses, so the UI can highlight the first and open the second. */
export function splitMentions(text: string): TextPart[] {
  const pieces = splitAppLinks(text).flatMap((p): TextPart[] => (p.link ? [{ text: p.text, mention: false, app: p.link }] : splitLinks(p.text)));
  return pieces.flatMap((part) => {
    if (part.url || part.app) return [part];
    const parts: TextPart[] = [];
    let last = 0;
    for (const match of part.text.matchAll(MENTION)) {
      const start = (match.index ?? 0) + (match[1]?.length ?? 0);
      const end = start + 1 + (match[2]?.length ?? 0);
      if (start > last) parts.push({ text: part.text.slice(last, start), mention: false });
      parts.push({ text: part.text.slice(start, end), mention: true });
      last = end;
    }
    if (last < part.text.length) parts.push({ text: part.text.slice(last), mention: false });
    return parts;
  });
}

const TYPING = /(^|[^A-Za-z0-9_.])@([A-Za-z0-9_.]{0,30})$/;

/** Who could be meant by the `@…` being typed at the end of the text: names starting with it first, then names containing it. */
export function suggestMentions<P extends { username: string; displayName: string | null }>(text: string, people: readonly P[], limit = 5): P[] {
  const typed = TYPING.exec(text)?.[2]?.toLowerCase();
  if (typed === undefined) return [];
  const rank = (p: P) => {
    const username = p.username.toLowerCase();
    const name = (p.displayName ?? '').toLowerCase();
    if (username === typed) return -1; // already complete
    if (username.startsWith(typed) || name.startsWith(typed)) return 2;
    return username.includes(typed) || name.includes(typed) ? 1 : 0;
  };
  // A whole name was typed: only longer names that begin with it are still possible.
  const least = people.some((p) => p.username.toLowerCase() === typed) ? 1 : 0;
  return people.map((p) => ({ p, r: rank(p) })).filter((x) => x.r > least).sort((a, b) => b.r - a.r).slice(0, limit).map((x) => x.p);
}

/** Puts the chosen name in place of the `@…` at the end. */
export function completeMention(text: string, username: string): string {
  return text.replace(TYPING, (_all, before: string) => `${before}@${username} `);
}
