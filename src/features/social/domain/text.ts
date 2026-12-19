// Hashtags and @mentions of a post or comment. The database reads the same patterns (`_post_tags` and `_post_mentions` in
// 20261223000000_social_posts.sql); a test compares the two, so change both together.

export const MAX_TAGS = 10;
export const MAX_MENTIONS = 5;

const TAG_CHARS = 'A-Za-z0-9_ÇĞİıÖŞÜçğöşü';
const TAG_RE = `(^|[^${TAG_CHARS}/&#])#([${TAG_CHARS}]{2,30})(?![${TAG_CHARS}])`;
const MENTION_RE = '(^|[^A-Za-z0-9_@])@([A-Za-z0-9_]{3,20})(?![A-Za-z0-9_])';

/** Lower-case that treats the Turkish capitals first, so the result does not depend on the device locale. */
export function lowerTr(text: string): string {
  return text.replace(/[ÇĞİÖŞÜ]/g, (c) => ({ Ç: 'ç', Ğ: 'ğ', İ: 'i', Ö: 'ö', Ş: 'ş', Ü: 'ü' })[c] ?? c).toLowerCase();
}

/** Same as the tags the database stores for a text: lower-case, unique, in order, at most 10, never only digits. */
export function extractTags(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(new RegExp(TAG_RE, 'g'))) {
    const tag = lowerTr(m[2] ?? '');
    if (/^[0-9_]+$/.test(tag) || out.includes(tag)) continue;
    out.push(tag);
    if (out.length >= MAX_TAGS) break;
  }
  return out;
}

export function extractMentions(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(new RegExp(MENTION_RE, 'g'))) {
    const name = (m[2] ?? '').toLowerCase();
    if (out.includes(name)) continue;
    out.push(name);
    if (out.length >= MAX_MENTIONS) break;
  }
  return out;
}

/** The tag in a user typed search box or a route parameter, in the form the database uses. `null` when it is not a valid tag. */
export function normalizeTag(raw: string): string | null {
  const tag = lowerTr(raw.trim().replace(/^#+/, ''));
  return new RegExp(`^[a-z0-9_çğıöşü]{2,30}$`).test(tag) && !/^[0-9_]+$/.test(tag) ? tag : null;
}

export type TextSegment =
  | { kind: 'text'; text: string }
  | { kind: 'tag'; text: string; tag: string }
  | { kind: 'mention'; text: string; username: string };

/** Splits a text into plain parts, `#tags` and `@mentions` for display. Joining the `text` of all segments gives the original. */
export function parseRichText(text: string): TextSegment[] {
  const found: Array<{ start: number; end: number; segment: TextSegment }> = [];
  for (const m of text.matchAll(new RegExp(TAG_RE, 'g'))) {
    const word = m[2] ?? '';
    const tag = lowerTr(word);
    if (/^[0-9_]+$/.test(tag)) continue;
    const start = (m.index ?? 0) + (m[1] ?? '').length;
    found.push({ start, end: start + word.length + 1, segment: { kind: 'tag', text: `#${word}`, tag } });
  }
  for (const m of text.matchAll(new RegExp(MENTION_RE, 'g'))) {
    const word = m[2] ?? '';
    const start = (m.index ?? 0) + (m[1] ?? '').length;
    found.push({ start, end: start + word.length + 1, segment: { kind: 'mention', text: `@${word}`, username: word.toLowerCase() } });
  }
  found.sort((a, b) => a.start - b.start);
  const out: TextSegment[] = [];
  let at = 0;
  for (const f of found) {
    if (f.start < at) continue;
    if (f.start > at) out.push({ kind: 'text', text: text.slice(at, f.start) });
    out.push(f.segment);
    at = f.end;
  }
  if (at < text.length) out.push({ kind: 'text', text: text.slice(at) });
  return out;
}
