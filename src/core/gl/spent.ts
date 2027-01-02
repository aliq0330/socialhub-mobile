/**
 * Where the time of a picture goes in a running match, in milliseconds. Every 3D view that knows its parts hands them to its watch (`watch.ts`);
 * the phone keeps them for the staff panel ("3D performance", "This phone"). Pure: `node --test` loads it.
 */
export const PARTS = ['rules', 'scene', 'draw', 'chip', 'rest'] as const;
/**
 * `rules`: the game's own sums, the computer's players and what the server sent · `scene`: moving people, camera, effects · `draw`: telling the chip what to draw ·
 * `chip`: waiting for the graphics chip · `rest`: everything outside the picture (buttons and words on the screen, sounds, the phone), and idle time.
 */
export type Part = (typeof PARTS)[number];
export type Parts = Record<Part, number>;

let rules = 0;
/** Counts what a game's own sums took, inside the picture they belong to. */
export function asRules<T>(work: () => T): T {
  const from = performance.now();
  try { return work(); } finally { rules += performance.now() - from; }
}
export function takeRules(): number { const out = rules; rules = 0; return out; }

/** A picture that took half as long again as it should. */
export const slowFrom = (want: number): number => 1500 / Math.max(1, want);
const AWAY_MS = 4000;
const STOP_MS = 100;

/** One look at a 3D view, as the phone keeps it. */
export interface ViewRecord {
  area: string;
  /** When it began (ms), which is also its name, and how long it was drawn (s). */
  at: number;
  seconds: number;
  fps: number;
  want: number;
  /** Pictures of a tenth of a second or more, the longest one (ms), and the share of slow pictures (%). */
  stops: number;
  longest: number;
  slow: number;
  level: string;
  load: number;
  /** The parts of an average slow picture (ms), and of the longest one; null for a view that does not know its parts, or without a slow picture. */
  parts: Parts | null;
  worst: Parts | null;
}

const none = (): Parts => ({ rules: 0, scene: 0, draw: 0, chip: 0, rest: 0 });
const round = (n: number) => Math.round(n * 10) / 10;

export function createRecord(area: string, at: number) {
  let [time, pictures, stops, longest, slow, known] = [0, 0, 0, 0, 0, 0];
  const sum = none();
  let worst: Parts | null = null;
  return {
    /** One picture: the time since the one before, and what it was spent on without `rest`, which is what is left. */
    frame(ms: number, want: number, parts?: Omit<Parts, 'rest'>): void {
      if (!(ms > 0) || ms > AWAY_MS) return;
      time += ms; pictures += 1;
      if (ms >= STOP_MS) stops += 1;
      const most = ms > longest;
      if (most) longest = ms;
      if (ms < slowFrom(want)) return;
      slow += 1;
      if (!parts) return;
      const rest = Math.max(0, ms - parts.rules - parts.scene - parts.draw - parts.chip);
      known += 1;
      for (const p of PARTS) sum[p] += p === 'rest' ? rest : parts[p];
      if (most) worst = { ...parts, rest };
    },
    seconds: () => time / 1000,
    take(want: number, level: string, load: number): ViewRecord {
      const mean = (p: Parts, by: number) => Object.fromEntries(PARTS.map((k) => [k, round(p[k] / by)])) as Parts;
      return {
        area, at, seconds: Math.round(time / 1000), fps: time > 0 ? round((pictures * 1000) / time) : 0, want, stops, longest: Math.round(longest),
        slow: pictures > 0 ? Math.round((slow * 100) / pictures) : 0, level, load, parts: known > 0 ? mean(sum, known) : null, worst: worst ? mean(worst, 1) : null,
      };
    },
  };
}

/** Reads what the phone kept; anything else is thrown away. */
export function recordFrom(text: string | null): ViewRecord | null {
  try {
    const r = JSON.parse(text ?? '') as ViewRecord;
    const fine = typeof r.area === 'string' && typeof r.level === 'string' && [r.at, r.seconds, r.fps, r.want, r.stops, r.longest, r.slow, r.load].every(Number.isFinite);
    const ok = (p: unknown) => p === null || (typeof p === 'object' && PARTS.every((k) => Number.isFinite((p as Parts)[k])));
    return fine && ok(r.parts) && ok(r.worst) ? r : null;
  } catch { return null; }
}

/** The part that grew most in the slow pictures: the first one to look at. */
export const mostOf = (p: Parts): Part => PARTS.reduce((a, b) => (p[b] > p[a] ? b : a));
