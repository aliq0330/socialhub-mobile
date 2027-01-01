/**
 * What happened in the app lately, for a bug report (`src/features/bugs`): the last pages (route patterns, never an id), the connection, the app going
 * away and coming back, errors (scrubbed), and where the person is (which game, which venue). Kept in memory only; it leaves the phone with a report
 * that the person sends themselves. Pure: `node --test` loads it.
 */
export type StepKind = 'page' | 'offline' | 'online' | 'away' | 'back' | 'error';
export interface Step {
  /** Milliseconds since 1970. */
  at: number;
  kind: StepKind;
  /** A route pattern (`/games/room/[roomId]`) or the scrubbed words of an error. */
  text?: string;
  /** The game or venue of the page. */
  of?: string;
}
export const MOST_STEPS = 12;
const MOST_TEXT = 160;

let steps: Step[] = [];

export function noteStep(kind: StepKind, text?: string, of?: string, now: number = Date.now()): void {
  const last = steps[steps.length - 1];
  if (last && last.kind === kind && last.text === text && last.of === of) return;
  steps.push({ at: now, kind, ...(text ? { text: text.slice(0, MOST_TEXT) } : null), ...(of ? { of } : null) });
  if (steps.length > MOST_STEPS) steps = steps.slice(-MOST_STEPS);
}
export const lastSteps = (): readonly Step[] => steps;
export function forgetSteps(): void {
  steps = [];
}

/** Where the person is, said by the screen of a game or a venue while it is open. */
export interface Whereabouts {
  kind: 'game' | 'venue';
  /** Id of the game or of the venue type. */
  id: string;
  /** The room, as the staff panel knows it. */
  room?: string;
  people?: number;
  /** State of the room or the match, as the code calls it (`waiting`, `in_progress` ...). */
  state?: string;
}
const places: { since: number; where: Whereabouts }[] = [];

/** Says where the person is until the returned function is called. A second place (a game table over a venue) covers the first. */
export function enterPlace(where: Whereabouts, now: number = Date.now()): () => void {
  const entry = { since: now, where };
  places.push(entry);
  return () => {
    const i = places.indexOf(entry);
    if (i >= 0) places.splice(i, 1);
  };
}
export const whereNow = (): { since: number; where: Whereabouts } | null => places[places.length - 1] ?? null;
