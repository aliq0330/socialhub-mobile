/**
 * Did the app close by itself the last time? No log of the phone can be read from Expo Go, so a run writes down every few seconds that it is in front
 * and where (page pattern, game, 3D view, warnings about memory; never an id or a name). A run whose last word is "in front" was closed from outside
 * JavaScript: by the phone (memory), by a native error, or by a reload. The next start reports it once (`bootStore.ts`). Pure: `node --test` loads it.
 */
export interface LastRun {
  startedAt: number;
  /** When this was written. */
  at: number;
  /** The app was in front (false as soon as the phone covers it or sends it away). */
  front: boolean;
  page: string | null;
  /** Id of the game or the venue type that was open. */
  place: string | null;
  /** The 3D view that drew last and the level it drew at. */
  view: string | null;
  level: string | null;
  fps: number | null;
  /** How often the phone said that its memory runs short, in this run. */
  warnings: number;
  /** Seconds into the run when it said so first, and what JavaScript held at the last word (`scriptMemory.ts`), MB. */
  firstWarning: number | null;
  /** The pages on which it said so and how often (`warnedOn`). */
  warned?: string | null;
  heap: number | null;
  outside: number | null;
}

/** Pages with their number of warnings, the last one first: what stood there tells what was too heavy. Short enough for one tag. */
export function warnedOn(pages: readonly string[]): string | null {
  const counts = new Map<string, number>();
  for (const p of [...pages].reverse()) counts.set(p, (counts.get(p) ?? 0) + 1);
  return counts.size > 0 ? [...counts].map(([p, n]) => `${p} ${n}`).join(', ').slice(0, 80) : null;
}

/** So often the running app writes down where it is, ms. */
export const BEAT_MS = 10_000;

const word = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v.slice(0, 80) : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Reads what the last run wrote; anything else is "nothing known" (never throws). */
export function parseLastRun(raw: string | null | undefined): LastRun | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<Record<keyof LastRun, unknown>> | null;
    if (!v || typeof v !== 'object') return null;
    const startedAt = num(v.startedAt);
    const at = num(v.at);
    if (startedAt === null || at === null) return null;
    return { startedAt, at, front: v.front === true, page: word(v.page), place: word(v.place), view: word(v.view), level: word(v.level), fps: num(v.fps), warnings: num(v.warnings) ?? 0, firstWarning: num(v.firstWarning), warned: word(v.warned), heap: num(v.heap), outside: num(v.outside) };
  } catch {
    return null;
  }
}

/** What is reported about a run that ended in front; null when it ended as it should. `quiet`: seconds between its last word and this start. */
export function closedByItself(last: LastRun | null, now: number): { tags: Record<string, string> } | null {
  if (!last?.front) return null;
  const s = (ms: number): string => String(Math.max(0, Math.round(ms / 1000)));
  const known = Object.entries({ page: last.page, place: last.place, view: last.view, level: last.level, fps: last.fps, firstWarning: last.firstWarning, warned: last.warned ?? null, heap: last.heap, outside: last.outside }).filter(([, v]) => v !== null);
  return { tags: { ...Object.fromEntries(known.map(([k, v]) => [k, String(v)])), warnings: String(last.warnings), ran: s(last.at - last.startedAt), quiet: s(now - last.at) } };
}
