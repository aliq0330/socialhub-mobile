import type { Step } from './wedding.ts';

/**
 * The ceremony (docs/PLACES.md §7): where the couple stands, what it does and where the camera is, `t` seconds into a step. Everybody calculates the
 * same from the server's clock, so nothing of it is sent. Metres of the wedding hall: the carpet runs along x = 0 towards +z, the registrar's desk is
 * at z 11 to 12, the dance floor lies in front of the stage.
 */
export type Side = 'a' | 'b';
export type Doing = 'yes' | 'kneel' | 'sign' | 'throw' | 'slowDance' | 'slowFollow' | 'kiss' | 'celebrate' | 'clap' | 'wave' | 'idle';
export interface Pose {
  x: number;
  z: number;
  /** 0 looks towards +z, as everywhere in the world. */
  rot: number;
  movement: 'idle' | 'walk';
  animation?: Doing;
}
export interface Shot {
  eye: { x: number; y: number; z: number };
  at: { x: number; y: number; z: number };
  wide: number;
}

/** Seconds of each step; null waits for somebody. The server has the same list (`_wedding_seconds`), a test compares them. */
export const STEP_SECONDS: Readonly<Record<Step, number | null>> = {
  gather: null, entrance: 24, speech: 14, ask_a: 120, yes_a: 6, ask_b: 120, yes_b: 6, witness: 25, sign: 9, pronounce: 10, dance: 50, bouquet: 14, photo: 20, party: null,
};

/** The two stand this far apart in the dance hold: the movements were built for it (`HOLD_APART` in tools/avatars/build_clips.py). */
export const HOLD_APART = 0.5;
const WALK = 1.1;
const ALTAR = 10.1;
const DOOR = -12.4;
const FLOOR = { x: 0, z: 5.1 };
/** Under the arch of flowers. */
const PHOTO = { x: 0, z: 9.7 };
/** One turn of the couple on the dance floor. */
const TURN_SECONDS = 21;
/** When the bouquet leaves the hand, and when somebody has it (seconds into its step). */
export const CATCH_AT = 7.6;
export const THROW_AT = 5.6;
export const FLASHES = [5, 10, 15] as const;

const side = (s: Side): number => (s === 'a' ? -1 : 1);
const towards = (dx: number, dz: number): number => Math.atan2(dx, dz);
const facing = (s: Side): number => (s === 'a' ? Math.PI / 2 : -Math.PI / 2);
const GUESTS = Math.PI;

/** On the way from one place to another at walking pace; null when there. */
function walk(from: { x: number; z: number }, to: { x: number; z: number }, t: number): Pose | null {
  const d = Math.hypot(to.x - from.x, to.z - from.z);
  const k = d === 0 ? 1 : (t * WALK) / d;
  return k >= 1 ? null : { x: from.x + (to.x - from.x) * Math.max(0, k), z: from.z + (to.z - from.z) * Math.max(0, k), rot: towards(to.x - from.x, to.z - from.z), movement: 'walk' };
}
const stand = (x: number, z: number, rot: number, animation?: Doing): Pose => ({ x, z, rot, movement: 'idle', ...(animation ? { animation } : {}) });
const altar = (s: Side): { x: number; z: number } => ({ x: 0.55 * side(s), z: ALTAR });

function dancing(s: Side, lead: Side, t: number): Pose {
  const start = { x: FLOOR.x + (HOLD_APART / 2) * side(s), z: FLOOR.z };
  const way = walk(altar(s), start, t);
  if (way) return way;
  const angle = (Math.max(0, t - 6) / TURN_SECONDS) * 2 * Math.PI;
  const ux = Math.cos(angle) * side(s);
  const uz = Math.sin(angle) * side(s);
  return stand(FLOOR.x + (ux * HOLD_APART) / 2, FLOOR.z + (uz * HOLD_APART) / 2, towards(-ux, -uz), t < 5.4 ? 'idle' : s === lead ? 'slowDance' : 'slowFollow');
}

/** Where one of the two is; null: free to go where they like. `lead` leads the dance, the other one throws the bouquet. */
export function poseOf(step: Step, t: number, s: Side, lead: Side): Pose | null {
  const k = side(s);
  switch (step) {
    case 'entrance': {
      const from = { x: 0.42 * k, z: DOOR };
      return walk(from, altar(s), t) ?? stand(0.55 * k, ALTAR, 0);
    }
    case 'speech':
    case 'witness':
      return stand(0.55 * k, ALTAR, 0);
    case 'ask_a':
    case 'ask_b':
      return stand(0.55 * k, ALTAR, 0);
    case 'yes_a':
    case 'yes_b': {
      const mine = step === `yes_${s}`;
      return stand(0.55 * k, ALTAR, t < 0.6 ? 0 : facing(s) * 0.7, mine && t < 4.4 ? 'yes' : 'idle');
    }
    case 'sign': {
      const begin = s === 'a' ? 0 : 4.4;
      return stand(0.55 * k, ALTAR + 0.5, 0, t >= begin && t < begin + 4.2 ? 'sign' : 'idle');
    }
    case 'pronounce':
      if (t < 1.4) return stand(0.4 * k, ALTAR, facing(s));
      return stand(0.4 * k, ALTAR, t < 5 ? GUESTS + 0.35 * k : GUESTS, t < 5 ? 'kiss' : 'celebrate');
    case 'dance':
      return dancing(s, lead, t);
    case 'bouquet': {
      const from = dancing(s, lead, STEP_SECONDS.dance!);
      const to = s === lead ? { x: 1.7, z: ALTAR - 0.1 } : { x: 0, z: ALTAR };
      const way = walk(from, to, t);
      if (way) return way;
      // with the back to the guests, over the shoulder
      if (s !== lead) return stand(to.x, to.z, t < CATCH_AT ? 0 : GUESTS, t >= THROW_AT && t < CATCH_AT ? 'throw' : t < THROW_AT ? 'idle' : 'clap');
      return stand(to.x, to.z, GUESTS + 0.6, t > CATCH_AT ? 'clap' : 'idle');
    }
    case 'photo':
      // each new pose begins behind a flash
      if (t < FLASHES[0] + 0.07) return stand(PHOTO.x + 0.3 * k, PHOTO.z, GUESTS + 0.3 * k);
      if (t < FLASHES[1] + 0.07) return s === lead ? stand(PHOTO.x + 0.62 * k, PHOTO.z, facing(s) * 0.8, 'kneel') : stand(PHOTO.x + 0.2 * k, PHOTO.z, facing(s) * 0.6, 'kiss');
      return stand(PHOTO.x + 0.42 * k, PHOTO.z, GUESTS, 'celebrate');
    default:
      return null;
  }
}

/** The registrar stands behind the desk and joins in. */
export const REGISTRAR = { x: 0, z: 12.72, rot: GUESTS } as const;
export function registrarDoes(step: Step, t: number): Doing {
  if (step === 'entrance') return t > 14 ? 'clap' : 'idle';
  if (step === 'yes_a' || step === 'yes_b' || step === 'pronounce') return 'clap';
  return 'idle';
}

const ease = (a: number, b: number, k: number): number => a + (b - a) * Math.min(1, Math.max(0, k)) ** 0.9;

/** Where the camera is; null: the usual one behind the player. */
export function shotOf(step: Step, t: number, lead: Side): Shot | null {
  switch (step) {
    case 'entrance': {
      const z = Math.min(ALTAR, DOOR + WALK * t);
      if (t < 5) return { eye: { x: 0, y: 1.7, z: ease(-3.2, -4, t / 5) }, at: { x: 0, y: 1.2, z }, wide: 3.4 };
      if (t < 14) return { eye: { x: 1.9, y: 1.75, z: z + 4.4 }, at: { x: 0, y: 1.2, z }, wide: 2.8 };
      return { eye: { x: ease(-1.5, -0.6, (t - 14) / 10), y: 2.3, z: ease(-1.5, 5.6, (t - 14) / 9) }, at: { x: 0, y: 1.35, z: Math.max(z, 6) }, wide: 4.6 };
    }
    case 'speech':
      return { eye: { x: 0, y: 1.9, z: ease(4.6, 5.8, t / 14) }, at: { x: 0, y: 1.55, z: 12 }, wide: 5.2 };
    case 'ask_a':
    case 'yes_a':
      return { eye: { x: 0.35, y: 1.62, z: 11.5 }, at: { x: -0.52, y: 1.43, z: ALTAR }, wide: 1.1 };
    case 'ask_b':
    case 'yes_b':
      return { eye: { x: -0.35, y: 1.62, z: 11.5 }, at: { x: 0.52, y: 1.43, z: ALTAR }, wide: 1.1 };
    case 'witness':
      return { eye: { x: ease(-3.4, -2.6, t / 25), y: 2.1, z: 6.2 }, at: { x: 0, y: 1.3, z: 10.8 }, wide: 4.6 };
    case 'sign':
      return { eye: { x: ease(-1.3, 1.3, t / 9), y: 2.05, z: 12.35 }, at: { x: 0, y: 1.2, z: ALTAR + 0.4 }, wide: 2.2 };
    case 'pronounce':
      return { eye: { x: 0, y: 1.6, z: ease(6.6, 5.2, t / 10) }, at: { x: 0, y: 1.6, z: ALTAR + 0.6 }, wide: 4.4 };
    case 'dance': {
      if (t < 5) return { eye: { x: 0, y: 1.5, z: ease(0.4, 0.9, t / 5) }, at: { x: 0, y: 1.2, z: ease(8.4, FLOOR.z, t / 5) }, wide: 3 };
      const angle = -Math.PI / 2 + ((t - 5) / 45) * Math.PI * 1.15;
      const far = 4.1 - 0.9 * Math.sin(((t - 5) / 45) * Math.PI);
      return { eye: { x: FLOOR.x + Math.cos(angle) * far, y: ease(1.4, 1.9, (t - 5) / 45), z: FLOOR.z + Math.sin(angle) * far }, at: { x: FLOOR.x, y: 1.12, z: FLOOR.z }, wide: 2.5 };
    }
    case 'bouquet':
      return { eye: { x: lead === 'a' ? -1.2 : 1.2, y: 1.8, z: ease(4.6, 5.6, t / 6) }, at: { x: 0.4, y: 1.4, z: ALTAR }, wide: 3.8 };
    case 'photo':
      return { eye: { x: PHOTO.x, y: 1.45, z: t < FLASHES[0] + 0.07 ? 5.1 : 5.7 }, at: { x: PHOTO.x, y: t < FLASHES[1] + 0.07 ? 1.2 : 1.32, z: PHOTO.z }, wide: t < FLASHES[1] + 0.07 ? 2.5 : 2.2 };
    default:
      return null;
  }
}

/** What is played: a track, when it began, and how loud. Before and after the ceremony the music goes round and round. */
export const WEDDING_TRACKS = { bridal: 64, canon: 150, waltz: 110, romance: 197.7 } as const;
export function musicOf(step: Step, stepAt: number, now: number): { id: keyof typeof WEDDING_TRACKS; startedAt: number; level: number } {
  const round = (id: keyof typeof WEDDING_TRACKS, level: number) => {
    const length = WEDDING_TRACKS[id] * 1000;
    return { id, startedAt: stepAt + Math.max(0, Math.floor((now - stepAt) / length)) * length, level };
  };
  if (step === 'entrance') return { id: 'bridal', startedAt: stepAt, level: 0.75 };
  if (step === 'dance') return { id: 'waltz', startedAt: stepAt, level: 0.8 };
  if (step === 'gather') return round('canon', 0.35);
  if (step === 'party' || step === 'bouquet' || step === 'photo') return round('romance', 0.55);
  return round('canon', 0.22);
}

/** The guests' chairs, the best view first (nearest to the two): where the guests are led when the couple comes in. */
export function guestSeats(seats: readonly { id: string; x: number; z: number }[]): string[] {
  return seats
    .filter((s) => s.id.startsWith('guest'))
    .map((s) => ({ id: s.id, d: Math.hypot(s.x, s.z - ALTAR) }))
    .sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : 1))
    .map((s) => s.id);
}
