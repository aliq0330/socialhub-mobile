/**
 * How smoothly a 3D view really ran on this phone, counted while it draws: the average, the longest picture and how often it stood still.
 * Pure numbers, nothing kept per picture; `watch.ts` sends them (only when the person shares usage data).
 */
export interface Smoothness {
  /** Pictures a second while something moved. */
  fps: number;
  /** The longest picture (ms). */
  ms: number;
  /** Stops a minute: pictures that took a tenth of a second or more. This is what a player calls "it froze". */
  stops: number;
}

export const STOP_MS = 100;
/** Longer than this the app was not in front: not the view's doing. */
const AWAY_MS = 4000;
/** The first word after a minute of drawing (a game that closes the app later is counted all the same), then every five minutes. */
export const FIRST_MS = 60_000;
export const NEXT_MS = 300_000;
/** Less than this says nothing. */
export const LEAST_MS = 20_000;

export function createSmoothness() {
  let time = 0;
  let pictures = 0;
  let longest = 0;
  let stops = 0;
  let due = FIRST_MS;
  const take = (): Smoothness => {
    const out = { fps: Math.round((pictures * 10_000) / time) / 10, ms: Math.round(longest), stops: Math.round((stops * 600_000) / time) / 10 };
    time = pictures = longest = stops = 0;
    due = NEXT_MS;
    return out;
  };
  return {
    /** One picture: the time since the one before (0 or less: the first after a rest). Answers the numbers when it is time to send them. */
    frame(ms: number): Smoothness | null {
      if (!(ms > 0) || ms > AWAY_MS) return null;
      time += ms;
      pictures += 1;
      if (ms > longest) longest = ms;
      if (ms >= STOP_MS) stops += 1;
      return time >= due ? take() : null;
    },
    /** What is left when the view closes; null when it is too little. */
    rest: (): Smoothness | null => (time >= LEAST_MS ? take() : null),
  };
}
