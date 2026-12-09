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
}

/** Splits a message into plain and mention parts so the UI can highlight mentions. */
export function splitMentions(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const match of text.matchAll(MENTION)) {
    const start = (match.index ?? 0) + (match[1]?.length ?? 0);
    const end = start + 1 + (match[2]?.length ?? 0);
    if (start > last) parts.push({ text: text.slice(last, start), mention: false });
    parts.push({ text: text.slice(start, end), mention: true });
    last = end;
  }
  if (last < text.length) parts.push({ text: text.slice(last), mention: false });
  return parts;
}
