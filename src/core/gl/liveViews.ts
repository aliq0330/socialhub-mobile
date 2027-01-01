/**
 * How the 3D view in front runs right now: pictures a second over the last seconds and the last minute, the worst second, and how often it
 * stood still. Asked for by a bug report (`src/features/bugs`); nothing is sent from here. Pure: `node --test` loads it.
 */
import { STOP_MS } from './smoothness.ts';

/** Seconds that are kept. */
const KEPT = 60;
/** "Now" is the average of this many seconds. */
const NOW = 3;
/** Longer than this the app was not in front. */
const AWAY_MS = 4000;

export interface LiveView {
  area: string;
  level: string;
  /** Pictures a second now, over the last minute, and in the worst second of it. */
  fps: number;
  average: number;
  lowest: number;
  /** Pictures that took a tenth of a second or more, in the last minute. */
  stops: number;
}
interface Second { at: number; frames: number; ms: number; stops: number }
interface Entry { area: string; level: () => string; last: number; seconds: Second[] }

const open = new Set<Entry>();

export function openLiveView(area: string, level: () => string, clock: () => number = Date.now) {
  const entry: Entry = { area, level, last: 0, seconds: [] };
  open.add(entry);
  return {
    frame(ms: number): void {
      if (!(ms > 0) || ms > AWAY_MS) return;
      const now = clock();
      const at = Math.floor(now / 1000);
      entry.last = now;
      let s = entry.seconds[entry.seconds.length - 1];
      if (!s || s.at !== at) {
        s = { at, frames: 0, ms: 0, stops: 0 };
        entry.seconds.push(s);
        if (entry.seconds.length > KEPT) entry.seconds.shift();
      }
      s.frames += 1;
      s.ms += ms;
      if (ms >= STOP_MS) s.stops += 1;
    },
    close(): void {
      open.delete(entry);
    },
  };
}

const rate = (list: readonly Second[]): number => {
  const ms = list.reduce((n, s) => n + s.ms, 0);
  return ms > 0 ? Math.round((list.reduce((n, s) => n + s.frames, 0) * 1000) / ms) : 0;
};

/**
 * The view that drew last, or null when none has drawn within the last seconds (an ordinary page). `resting`: also one that stands still since less than
 * a minute (a board between two moves), with the pace of its last drawings.
 */
export function liveView(now: number = Date.now(), resting = false): LiveView | null {
  const since = resting ? KEPT * 1000 : NOW * 1000;
  let entry: Entry | null = null;
  for (const e of open) if (now - e.last < since && (!entry || e.last >= entry.last)) entry = e;
  if (!entry) return null;
  const second = Math.floor(now / 1000);
  const drew = Math.floor(entry.last / 1000);
  const minute = entry.seconds.filter((s) => second - s.at < KEPT);
  // a second of which only a sliver was drawn says nothing about its pace
  const whole = minute.filter((s) => s.ms >= 500);
  return {
    area: entry.area,
    level: entry.level(),
    fps: rate(minute.filter((s) => drew - s.at <= NOW)),
    average: rate(minute),
    lowest: whole.length > 0 ? Math.min(...whole.map((s) => rate([s]))) : rate(minute),
    stops: minute.reduce((n, s) => n + s.stops, 0),
  };
}
