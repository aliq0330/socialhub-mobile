/**
 * Who works in the night club besides the DJs of the queue (docs/PLACES.md §11): the bartender (the engine of the café's barista behind another counter), the house DJ, who plays
 * as long as nobody has the decks, and the person on the door. Like the barista, every phone works them out for itself from the same news; nothing is stored or sent.
 */
import type { BaristaClip, Counter, Guest, Spot2, Spot3, Task, Thing } from './barista.ts';
import type { TreatId } from './treats.ts';

/** Where things stand in the hall; the same numbers as the room's own (`world/engine/layouts/nightclub.ts`, tested). */
export const CLUB_DECKS = { x: 0, z: 11.42 } as const;
export const CLUB_ASIDE = { x: 2.75, z: 11.7 } as const;
export const CLUB_DOOR_DESK = { x: 2.2, z: -6.2 } as const;
export const CLUB_TABLES: readonly (readonly [number, number])[] = [[7.5, -5.2], [7.5, -1.4], [7.5, 2.6], [-5.6, -6.6], [5.2, -7.4]];
export const CLUB_BOOTHS: readonly number[] = [-4.7, 0, 4.7];

/** The bar: its top, the line one works at, the middle of the aisle, its two ends (tools/venues/scenes/nightclub.py). */
const TOP = 1.14;
const EDGE = 11.14;
const AISLE = 12.05;
const FROM = -6.6;
const TO = 4.2;
const ENDS = [-7.45, 5.05] as const;
/** On the guest's side of the bar. */
const SERVED_AT = 10.14;
const WORKS_AT = -1.1;
const DECK = 0.36;

const stool = (i: number): Spot3 => ({ x: SERVED_AT, y: TOP, z: -5.6 + 1.25 * i - 0.2 });
/** Where the guest of each seat finds their drink. */
export const CLUB_SERVE_AT: Readonly<Record<string, Spot3>> = (() => {
  const out: Record<string, Spot3> = {};
  for (let i = 0; i < 8; i += 1) out[`bar-${i + 1}`] = stool(i);
  CLUB_BOOTHS.forEach((z, i) => {
    const y = DECK + 0.54;
    out[`vip-${i + 1}-1`] = { x: -12.4, y, z: z - 0.17 };
    out[`vip-${i + 1}-2`] = { x: -12.4, y, z: z + 0.17 };
    out[`vip-${i + 1}-3`] = { x: -11.85, y, z: z - 0.38 };
    out[`vip-${i + 1}-4`] = { x: -11.85, y, z: z + 0.38 };
  });
  for (const [side, cx] of [['l', -8.9], ['r', 8.9]] as const) {
    [[-0.17, -11.34], [0.17, -11.34], [-0.17, -10.66], [0.17, -10.66]].forEach(([dx, z], i) => (out[`${side}${i + 1}`] = { x: cx + dx!, y: 0.42, z: z! }));
  }
  return out;
})();
/** Standing at one of the high tables: this near. */
const AT_TABLE = 1.05;
const HIGH = 1.076;

const GLASS: readonly Thing[] = [{ id: 'glass', what: 'glass', at: 'left' }, { id: 'cloth', what: 'cloth', at: 'right' }];
const SHAKER: readonly Thing[] = [{ id: 'shaker', what: 'shaker', at: 'right' }];
const BOTTLE: readonly Thing[] = [{ id: 'bottle', what: 'bottle', at: 'right' }, { id: 'glass', what: 'glass', at: 'left' }];
const at = (z: number): Spot2 => ({ x: EDGE, z });
const shake: Task = { at: at(WORKS_AT), clip: 'Staff_shake', for: 4.4, hands: SHAKER, sound: 'shake' };
const pour = (z: number): Task => ({ at: at(z), clip: 'Staff_pour', for: 4, hands: BOTTLE, sound: 'pour' });

export const CLUB_COUNTER: Counter = {
  start: at(WORKS_AT),
  rot: -Math.PI / 2,
  walk: 1.75, // the hall is large
  behind: (p) => p.x > 10.75 && p.z > -7 && p.z < 4.6,
  along(from, to) {
    const s = Math.sign(to.z - from.z) * 0.35;
    return Math.abs(from.z - to.z) > 1 ? [{ x: AISLE - 0.45, z: from.z + s }, { x: AISLE - 0.45, z: to.z - s }, { ...to }] : [{ ...to }];
  },
  exit(from, to) {
    const cost = (end: number) => Math.abs(from.z - end) + Math.hypot(to.x - AISLE, to.z - end);
    const end = cost(ENDS[0]) <= cost(ENDS[1]) ? ENDS[0] : ENDS[1];
    return [{ x: AISLE, z: from.z + Math.sign(end - from.z) * Math.min(0.6, Math.abs(end - from.z)) }, { x: AISLE, z: end }];
  },
  door: (table) => ({ x: AISLE, z: table.z < -1.2 ? ENDS[0] : ENDS[1] }),
  work: [
    { at: at(1.55), clip: 'Staff_wipe', for: 13, hands: GLASS },
    shake,
    pour(-2.35),
    { at: at(-4.9), clip: 'Staff_wipe', for: 11, hands: GLASS },
    pour(0.1),
  ],
  make: (item: TreatId) => (item === 'cocktail' ? [{ ...shake, for: 3.2 }, pour(WORKS_AT)] : [pour(WORKS_AT)]),
  serve: CLUB_SERVE_AT,
  top(g: Guest) {
    const t = CLUB_TABLES.find(([x, z]) => Math.hypot(g.x - x, g.z - z) < AT_TABLE);
    if (t && !g.sits) {
      const d = Math.hypot(g.x - t[0], g.z - t[1]) || 1;
      return { x: t[0] + ((g.x - t[0]) / d) * 0.2, y: HIGH, z: t[1] + ((g.z - t[1]) / d) * 0.2 };
    }
    return { x: SERVED_AT, y: TOP, z: Math.max(FROM, Math.min(TO, g.z)) };
  },
  edge: (p) => at(p.z),
  onTop: (p) => p.y === TOP,
};

export type StaffClip = BaristaClip | 'Staff_dj' | 'Staff_dj_ear' | 'Staff_dj_up' | 'Staff_guard' | 'Staff_ear' | 'Staff_welcome' | 'Staff_groove';
export interface StaffPose extends Spot2 {
  rot: number;
  clip: StaffClip;
  speed: number;
  look: Spot2 | null;
  /** Seconds in the clip, where it goes with the music. */
  at?: number;
}
export interface Beat {
  bpm: number;
  /** ms of this phone's clock. */
  beatAt: number;
}

/** The clips at the decks were made at 120 beats a minute, this many beats long. */
const LONG: Readonly<Record<string, number>> = { Staff_dj: 16, Staff_dj_ear: 16, Staff_dj_up: 8, Staff_groove: 16 };
export const beatsAt = (b: Beat, ms: number): number => ((ms - b.beatAt) / 60_000) * b.bpm;
/** Seconds in a clip so that its beats fall on those of the track. */
export function inTime(clip: string, b: Beat, ms: number): number {
  const n = LONG[clip] ?? 16;
  return ((((beatsAt(b, ms) % n) + n) % n) / 120) * 60;
}
/** What hands do at the decks: mixing, an ear at the headphones before every new part, a hand in the air when the hall is asked for it, and now and then of itself. */
export function deckClip(b: Beat, ms: number, up: boolean): StaffClip {
  if (up) return 'Staff_dj_up';
  const part = ((Math.floor(beatsAt(b, ms) / 16) % 8) + 8) % 8;
  return part === 2 || part === 6 ? 'Staff_dj_ear' : part === 7 ? 'Staff_dj_up' : 'Staff_dj';
}

const wrap = (a: number) => ((((a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
const turned = (rot: number, to: number, step: number) => rot + Math.max(-step, Math.min(step, wrap(to - rot)));

export interface HouseDj {
  /** `taken`: somebody of the queue has the decks, or stands at them. `now` in seconds. */
  step(now: number, taken: boolean, beat: Beat, up: boolean): StaffPose;
}
/** Plays for the empty queue; steps aside at once for a person and comes back when they are gone. The stage is open floor between the two places. */
export function createHouseDj(taken: boolean): HouseDj {
  const pos: Spot2 = { ...(taken ? CLUB_ASIDE : CLUB_DECKS) };
  let rot = Math.PI;
  let last = -1;
  return {
    step(now, gone, beat, up) {
      const dt = last < 0 ? 0 : Math.max(0, Math.min(2, now - last));
      last = now;
      const goal = gone ? CLUB_ASIDE : CLUB_DECKS;
      const d = Math.hypot(goal.x - pos.x, goal.z - pos.z);
      const ms = now * 1000;
      if (d > 0.02) {
        const to = Math.atan2(goal.x - pos.x, goal.z - pos.z);
        rot = turned(rot, to, 6 * dt);
        const speed = Math.abs(wrap(to - rot)) > 1 ? 0 : 1.2 * Math.max(0.3, Math.min(1, d / 0.4));
        const step = Math.min(d, speed * dt);
        pos.x += ((goal.x - pos.x) / d) * step;
        pos.z += ((goal.z - pos.z) / d) * step;
        return { ...pos, rot, clip: 'Walk', speed, look: null };
      }
      rot = turned(rot, gone ? Math.PI + 0.5 : Math.PI, 5 * dt);
      const clip = gone ? 'Staff_groove' : deckClip(beat, ms, up);
      return { ...pos, rot, clip, speed: 0, look: gone ? CLUB_DECKS : null, at: inTime(clip, beat, ms) };
    },
  };
}

/** Behind the desk at the end of the carpet, looking at the doors. */
export const DOORMAN_AT = { x: CLUB_DOOR_DESK.x + 0.02, z: CLUB_DOOR_DESK.z + 0.56 } as const;
const WELCOME = 2.9;
const SAYS = 3.8;

export interface Doorman {
  step(now: number, guests: readonly Guest[]): StaffPose & { hello: string | null };
  /** Welcomes somebody, once; `again` when nobody could see the first one. */
  greet(id: string, again?: boolean): void;
}
export interface Post extends Spot2 {
  rot: number;
}
/** Stands still, puts a hand to the ear now and then (`ear`), follows who passes with the eyes, and welcomes everybody by name. Also at other doors: `venueStaff.ts`. */
export function createDoorman(post: Post = { ...DOORMAN_AT, rot: Math.PI }, ear = true): Doorman {
  let rot = post.rot;
  let last = -1;
  let greeted = new Set<string>();
  const wait: string[] = [];
  let who: string | null = null;
  let since = 0;
  return {
    greet(id, again = false) {
      if (wait.includes(id) || who === id || (greeted.has(id) && !again)) return;
      greeted.add(id);
      wait.push(id);
    },
    step(now, guests) {
      const dt = last < 0 ? 0 : Math.max(0, Math.min(1, now - last));
      last = now;
      const here = new Set(guests.map((g) => g.id));
      greeted = new Set([...greeted].filter((id) => here.has(id) || wait.includes(id)));
      if (who && (now - since > SAYS || !here.has(who))) who = null;
      while (!who && wait.length > 0) {
        const id = wait.shift()!;
        if (!here.has(id)) continue;
        who = id;
        since = now;
      }
      const g = who ? guests.find((q) => q.id === who) : undefined;
      let near: Guest | null = null;
      for (const q of guests) {
        const d = Math.hypot(q.x - post.x, q.z - post.z);
        if (d < 5 && (!near || d < Math.hypot(near.x - post.x, near.z - post.z))) near = q;
      }
      const eyes = g ?? near;
      // turns the whole body only for a welcome; otherwise the head is enough
      const to = g ? post.rot + Math.max(-1.7, Math.min(1.7, wrap(Math.atan2(g.x - post.x, g.z - post.z) - post.rot))) : post.rot;
      rot = turned(rot, to, 3.4 * dt);
      const clip: StaffClip = g && now - since < WELCOME ? 'Staff_welcome' : ear && now % 26 < 4.43 ? 'Staff_ear' : 'Staff_guard';
      return { x: post.x, z: post.z, rot, clip, speed: 0, look: eyes ? { x: eyes.x, z: eyes.z } : null, hello: who };
    },
  };
}
