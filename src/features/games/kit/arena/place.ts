/**
 * The place of a match from the settings of its room: a chosen one, or for `surprise` one drawn from the match itself, the same on the server and on every phone.
 * `old` is what a room without the setting was played in.
 */
export function placeOf<T extends string>(settings: Readonly<Record<string, unknown>>, ids: readonly T[], old: T): T {
  const m = settings.map;
  if (typeof m === 'string' && (ids as readonly string[]).includes(m)) return m as T;
  if (m !== 'surprise') return old;
  let h = 2166136261;
  for (const c of String(settings.match ?? '')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ids[((h ^ (h >>> 15)) >>> 0) % ids.length]!;
}
