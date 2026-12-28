import { ARM_IN_ARM_PACE, PAIR_SECONDS, pairPlace, PEN_REST, PEN_WAY, SIGNING, type PairClipId, type PairPlace, type PairRole } from '../../avatar/public.ts';

import type { Step } from './wedding.ts';

/**
 * The ceremony (docs/PLACES.md §7): where the couple stands, what it does and where the camera is, `t` seconds into a step. Everybody calculates the
 * same from the server's clock, so nothing of it is sent. Metres of the wedding hall: the carpet runs along x = 0 towards +z, the registrar's desk is
 * at z 11 to 12, the dance floor lies in front of the stage.
 */
export type Side = 'a' | 'b';
export type Doing = 'yes' | 'kneel' | 'throw' | 'kiss' | 'celebrate' | 'clap' | 'wave' | 'idle';
export interface Pose {
  x: number;
  z: number;
  /** 0 looks towards +z, as everywhere in the world. */
  rot: number;
  movement: 'idle' | 'walk' | 'sit';
  animation?: Doing;
  /** A movement for two (or the signing) at this second of it. */
  held?: { clip: PairClipId; at: number };
}
export interface Shot {
  eye: { x: number; y: number; z: number };
  at: { x: number; y: number; z: number };
  wide: number;
}

/** Seconds of each step; null waits for somebody. The server has the same list (`_wedding_seconds`), a test compares them. */
export const STEP_SECONDS: Readonly<Record<Step, number | null>> = {
  gather: null, entrance: 24, speech: 14, ask_a: 120, yes_a: 6, ask_b: 120, yes_b: 6, witness: 25, sign: 32, pronounce: 19, dance: 52, bouquet: 14, photo: 20, party: null,
};

const WALK = 1.1;
/** Round the table and back, a little brisker. */
const BRISK = 1.3;
const ALTAR = 10.1;
const DOOR = -12.4;
const FLOOR = { x: 0, z: 5.1 };
/** Under the arch of flowers. */
const PHOTO = { x: 0, z: 9.7 };
/** When the bouquet leaves the hand, and when somebody has it (seconds into its step). */
export const CATCH_AT = 7.6;
export const THROW_AT = 5.6;
export const FLASHES = [5, 10, 15] as const;

interface Spot {
  x: number;
  z: number;
}
const side = (s: Side): number => (s === 'a' ? -1 : 1);
const towards = (dx: number, dz: number): number => Math.atan2(dx, dz);
const facing = (s: Side): number => (s === 'a' ? Math.PI / 2 : -Math.PI / 2);
/** Names of movements inside the clip file (the others there have an underscore). */
const KISSING = 'Kissing'; // i18n-ignore: clip name inside the GLB file
const HANDSHAKE = 'Handshake'; // i18n-ignore: clip name inside the GLB file
const roleOf = (s: Side, lead: Side): PairRole => (s === lead ? 'lead' : 'follow');
const GUESTS = Math.PI;

const far = (way: readonly Spot[]): number => way.slice(1).reduce((d, p, i) => d + Math.hypot(p.x - way[i]!.x, p.z - way[i]!.z), 0);
/** On the way along some points at walking pace; null when there (or before it begins). */
function walk(way: readonly Spot[], t: number, pace = WALK): Pose | null {
  let left = Math.max(0, t) * pace;
  for (let i = 1; i < way.length; i += 1) {
    const a = way[i - 1]!;
    const b = way[i]!;
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    if (left < d) return { x: a.x + ((b.x - a.x) * left) / d, z: a.z + ((b.z - a.z) * left) / d, rot: towards(b.x - a.x, b.z - a.z), movement: 'walk' };
    left -= d;
  }
  return null;
}
const stand = (x: number, z: number, rot: number, animation?: Doing): Pose => ({ x, z, rot, movement: 'idle', ...(animation ? { animation } : {}) });
const held = (at: PairPlace, clip: PairClipId, second: number): Pose => ({ ...at, movement: 'idle', held: { clip, at: second } });
const altar = (s: Side): Spot => ({ x: 0.55 * side(s), z: ALTAR });

// ---- 1. The walk in, arm in arm. Whoever comes in on the left of the two has the half of the movement on that side.
/** They let go this far before the table and take the last steps to their own places. */
const LET_GO = ALTAR - 1.7;
const armInArm = (s: Side) => pairPlace('Arm_in_arm', s === 'a' ? 'lead' : 'follow', { x: 0, z: 0, rot: 0 });
const ENTER = WALK / ARM_IN_ARM_PACE;
function entering(s: Side, t: number): Pose {
  const own = armInArm(s);
  const z = DOOR + WALK * t;
  if (z < LET_GO) return { ...held({ x: own.x, z: z + own.z, rot: 0 }, s === 'a' ? 'Arm_in_arm_lead' : 'Arm_in_arm_follow', (t * ENTER) % PAIR_SECONDS.Arm_in_arm), movement: 'walk' };
  return walk([{ x: own.x, z: LET_GO + own.z }, altar(s)], t - (LET_GO - DOOR) / WALK) ?? stand(altar(s).x, ALTAR, 0);
}

// ---- 2. The signatures: round the table, onto the chairs, one after the other in the same book, and back.
/** The chairs of the two (`weddingHall.ts`), and how a body sits on one: the hips a little behind the middle and over the cushion. */
const CHAIR = { x: 0.55, z: 12.35, hipsBack: 0.03, hipsUp: 0.6 } as const;
const roundTheTable = (s: Side): Spot[] => [altar(s), { x: 2.95 * side(s), z: 10.55 }, { x: 2.95 * side(s), z: 12.9 }, { x: 1.15 * side(s), z: 12.9 }, { x: 1.15 * side(s), z: 12.4 }, { x: CHAIR.x * side(s), z: CHAIR.z }];
const THERE = far(roundTheTable('a')) / BRISK;
/** When a and b take the pen, and when they stand up. */
export const PEN_AT: Readonly<Record<Side, number>> = { a: 7, b: 14.9 };
const UP_AT = 24.4;
function signing(s: Side, lead: Side, t: number): Pose {
  const way = roundTheTable(s);
  if (t < THERE) return walk(way, t, BRISK)!;
  if (t < UP_AT) {
    const at = t - PEN_AT[s];
    const seat: Pose = { x: CHAIR.x * side(s), z: CHAIR.z, rot: GUESTS, movement: 'sit' };
    return at >= 0 && at < SIGNING.seconds ? { ...seat, held: { clip: roleOf(s, lead) === 'lead' ? 'Signing_lead' : 'Signing_follow', at } } : seat;
  }
  return walk([...way].reverse(), t - UP_AT, BRISK) ?? stand(altar(s).x, ALTAR, facing(s));
}

/** The open book: a point of a signer (metres to their left, up, in front of the hips) in the hall. */
const before = (s: Side, p: readonly [number, number, number]): { x: number; y: number; z: number } => ({ x: CHAIR.x * side(s) + p[0], y: CHAIR.hipsUp + p[1], z: CHAIR.z + CHAIR.hipsBack - p[2] });
const penAt = (role: PairRole, seconds: number): [number, number, number] => {
  const way = PEN_WAY[role];
  const f = Math.min(way.length / 3 - 1, Math.max(0, seconds * 30));
  const i = Math.min(way.length / 3 - 2, Math.floor(f));
  const k = f - i;
  return [0, 1, 2].map((j) => way[i * 3 + j]! * (1 - k) + way[i * 3 + 3 + j]! * k) as [number, number, number];
};
const BEGIN = Math.round(SIGNING.begin * 30);
const END = Math.round(SIGNING.end * 30);
/** Where the book lies for each of the two: their line of the page is where their hand writes (from the middle of the hips: to the left, in front). */
const LINE: Readonly<Record<Side, number>> = { a: -0.02, b: 0.03 };
const bookFor = (s: Side): Spot => ({ x: CHAIR.x * side(s) + 0.015, z: CHAIR.z + CHAIR.hipsBack - PEN_WAY.lead[BEGIN * 3 + 2]! - LINE[s] });
const names = new Map<string, readonly (readonly [number, number])[]>();
/** The pen's way as points from the middle of the book. */
function nameOf(s: Side, role: PairRole): readonly (readonly [number, number])[] {
  const key = s + role;
  let way = names.get(key);
  if (!way) {
    const book = bookFor(s);
    way = Array.from({ length: END - BEGIN + 1 }, (_, i) => {
      const p = before(s, penAt(role, (BEGIN + i) / 30));
      return [p.x - book.x, p.z - book.z] as const;
    });
    names.set(key, way);
  }
  return way;
}
const smooth = (from: number, to: number, t: number): number => {
  const k = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return k * k * (3 - 2 * k);
};
export interface RegisterNow extends Spot {
  y: number;
  names: { way: readonly (readonly [number, number])[]; drawn: number }[];
  pen: { x: number; y: number; z: number; held: number };
}
/** The register on the table and its pen: before the couple signs it is empty, afterwards both names stay in it. */
export function registerAt(step: Step, t: number, lead: Side): RegisterNow {
  const order: readonly Step[] = ['gather', 'entrance', 'speech', 'ask_a', 'yes_a', 'ask_b', 'yes_b', 'witness'];
  const now = step === 'sign' ? t : order.includes(step) ? 0 : STEP_SECONDS.sign!;
  const pass = smooth(PEN_AT.a + SIGNING.seconds - 0.1, PEN_AT.b - 0.1, now);
  const [a, b] = [bookFor('a'), bookFor('b')];
  const who: Side = pass < 0.5 ? 'a' : 'b';
  const at = now - PEN_AT[who];
  const writing = at > 0 && at < SIGNING.seconds;
  const [from, to] = [before('a', PEN_REST), before('b', PEN_REST)];
  const tip = writing ? before(who, penAt(roleOf(who, lead), at)) : { x: from.x + (to.x - from.x) * pass, y: from.y, z: from.z + (to.z - from.z) * pass };
  const drawn = (s: Side): number => Math.min(END - BEGIN + 1, Math.max(0, (now - PEN_AT[s]) * 30 - BEGIN));
  return {
    x: a.x + (b.x - a.x) * pass,
    // the points of the pen are on the page while it writes
    y: before('a', penAt('lead', SIGNING.begin)).y,
    z: a.z + (b.z - a.z) * pass,
    names: (['a', 'b'] as const).map((s) => ({ way: nameOf(s, roleOf(s, lead)), drawn: drawn(s) })),
    pen: { ...tip, held: writing ? smooth(SIGNING.take, SIGNING.begin, at) * (1 - smooth(SIGNING.end, SIGNING.down, at)) : 0 },
  };
}

// ---- 3. Husband and wife: the kiss, then the registrar shakes hands with both.
const KISS = { at: 3.5, from: 0.3, to: 6.7 } as const;
const kissing = (s: Side, lead: Side): PairPlace => pairPlace(KISSING, roleOf(s, lead), { x: 0, z: ALTAR, rot: facing(lead) });
/** Where the registrar stands when she comes round the table. */
const FRONT = { x: 0, z: 10.7 } as const;
const SHAKE: Readonly<Record<Side, number>> = { a: 11.6, b: 15.2 };
const SHAKE_PACE = 1.3;
const SHAKE_SECONDS = PAIR_SECONDS.Handshake / SHAKE_PACE;
/** The handshake seen from its middle, so that the registrar's half stands at `FRONT`. */
function shaking(s: Side): { own: PairPlace; hers: PairPlace } {
  const dx = altar(s).x - FRONT.x;
  const dz = ALTAR - FRONT.z;
  const rot = towards(-dx, -dz);
  const free = pairPlace(HANDSHAKE, 'follow', { x: 0, z: 0, rot });
  const middle = { x: FRONT.x - free.x, z: FRONT.z - free.z, rot };
  return { own: pairPlace(HANDSHAKE, 'lead', middle), hers: pairPlace(HANDSHAKE, 'follow', middle) };
}
const shakes = (s: Side, t: number): boolean => t >= SHAKE[s] && t < SHAKE[s] + SHAKE_SECONDS - 0.05;
function pronounced(s: Side, lead: Side, t: number): Pose {
  const kiss = kissing(s, lead);
  const hand = shaking(s).own;
  if (t < KISS.at) return walk([altar(s), kiss], t - KISS.at + 0.6, 0.6) && t > KISS.at - 0.6 ? { ...walk([altar(s), kiss], t - KISS.at + 0.6, 0.6)!, rot: kiss.rot } : t > KISS.at - 0.6 ? stand(kiss.x, kiss.z, kiss.rot) : stand(altar(s).x, ALTAR, facing(s));
  if (t < KISS.at + KISS.to - KISS.from) return held(kiss, s === lead ? 'Kissing_lead' : 'Kissing_follow', KISS.from + t - KISS.at);
  const step = walk([kiss, hand], t - (KISS.at + KISS.to - KISS.from), 0.8);
  // backwards, the eyes on each other
  if (step) return { ...step, rot: kiss.rot };
  if (shakes(s, t)) return held(hand, 'Handshake_lead', (t - SHAKE[s]) * SHAKE_PACE);
  const other = t < SHAKE.a + SHAKE_SECONDS ? 'a' : 'b';
  return stand(hand.x, hand.z, s === other || t > SHAKE.b ? hand.rot : towards(-side(s), 0.45), s !== other || t > SHAKE.b ? 'clap' : 'idle');
}

// ---- 4. The first dance: a salsa two people danced together, to a merengue whose beat falls on their steps.
/** The dance begins where the music has a beat, and goes at the pace of the music (the numbers: docs/PLACES.md §7). */
export const DANCE = { at: 4.62, pace: 1.094 } as const;
const dancer = (s: Side, lead: Side, end = false): PairPlace => pairPlace('Salsa_pair', roleOf(s, lead), { x: FLOOR.x, z: FLOOR.z, rot: lead === 'a' ? Math.PI : 0 }, end);
function dancing(s: Side, lead: Side, t: number): Pose {
  const start = dancer(s, lead);
  const from = shaking(s).own;
  const way = walk([from, start], t, Math.max(WALK, far([from, start]) / (DANCE.at - 0.3)));
  if (way) return way;
  const at = (t - DANCE.at) * DANCE.pace;
  if (at < 0) return stand(start.x, start.z, start.rot);
  if (at < PAIR_SECONDS.Salsa_pair - 0.05) return held(start, s === lead ? 'Salsa_pair_lead' : 'Salsa_pair_follow', at);
  const end = dancer(s, lead, true);
  return stand(end.x, end.z, end.rot);
}

/** Where one of the two is; null: free to go where they like. `lead` leads the dance, the other one throws the bouquet. */
export function poseOf(step: Step, t: number, s: Side, lead: Side): Pose | null {
  const k = side(s);
  switch (step) {
    case 'entrance':
      return entering(s, t);
    case 'speech':
    case 'witness':
    case 'ask_a':
    case 'ask_b':
      return stand(0.55 * k, ALTAR, 0);
    case 'yes_a':
    case 'yes_b': {
      const mine = step === `yes_${s}`;
      return stand(0.55 * k, ALTAR, t < 0.6 ? 0 : facing(s) * 0.7, mine && t < 4.4 ? 'yes' : 'idle');
    }
    case 'sign':
      return signing(s, lead, t);
    case 'pronounce':
      return pronounced(s, lead, t);
    case 'dance':
      return dancing(s, lead, t);
    case 'bouquet': {
      const from = dancing(s, lead, STEP_SECONDS.dance!);
      const to = s === lead ? { x: 1.7, z: ALTAR - 0.1 } : { x: 0, z: ALTAR };
      const way = walk([from, to], t);
      if (way) return way;
      // with the back to the guests, over the shoulder
      if (s !== lead) return stand(to.x, to.z, t < CATCH_AT ? 0 : GUESTS, t >= THROW_AT && t < CATCH_AT ? 'throw' : t < THROW_AT ? 'idle' : 'clap');
      return stand(to.x, to.z, GUESTS + 0.6, t > CATCH_AT ? 'clap' : 'idle');
    }
    case 'photo':
      // each new pose begins behind a flash
      if (t < FLASHES[0] + 0.07) return stand(PHOTO.x + 0.3 * k, PHOTO.z, GUESTS + 0.3 * k);
      if (t < FLASHES[1] + 0.07) return s === lead ? stand(PHOTO.x + 0.62 * k, PHOTO.z, facing(s) * 0.8, 'kneel') : stand(PHOTO.x + 0.2 * k, PHOTO.z, facing(s) * 0.6, 'kiss');
      // the last picture is taken in the middle of the kiss
      if (t < FLASHES[2] + 0.07) return held(pairPlace(KISSING, roleOf(s, lead), { x: PHOTO.x, z: PHOTO.z, rot: facing(lead) }), s === lead ? 'Kissing_lead' : 'Kissing_follow', 1 + (t - FLASHES[1]) * 0.8);
      return stand(PHOTO.x + 0.42 * k, PHOTO.z, GUESTS, 'celebrate');
    default:
      return null;
  }
}

/** Behind the table, between the two chairs. */
export const REGISTRAR = { x: 0, z: 12.72, rot: GUESTS } as const;
const HER_WAY: readonly Spot[] = [REGISTRAR, { x: 0.3, z: 12.95 }, { x: 2.95, z: 12.95 }, { x: 2.95, z: 10.62 }, FRONT];
/** She leaves as soon as both have signed. */
const SHE_GOES = 22.2;
/** The registrar: behind the table, in front of it to shake hands, and back again while the couple dances. */
export function registrarAt(step: Step, t: number): Pose {
  const at = (animation: Doing = 'idle'): Pose => stand(REGISTRAR.x, REGISTRAR.z, REGISTRAR.rot, animation);
  switch (step) {
    case 'entrance':
      return at(t > 14 ? 'clap' : 'idle');
    case 'yes_a':
    case 'yes_b':
      return at('clap');
    case 'sign':
      return t < SHE_GOES ? at() : (walk(HER_WAY, t - SHE_GOES, BRISK) ?? stand(FRONT.x, FRONT.z, GUESTS));
    case 'pronounce': {
      const who: Side = t < SHAKE.a + SHAKE_SECONDS ? 'a' : 'b';
      if (t < SHAKE.a - 0.6) return stand(FRONT.x, FRONT.z, GUESTS, t > KISS.at + 1.2 ? 'clap' : 'idle');
      const { hers } = shaking(who);
      return shakes(who, t) ? held(hers, 'Handshake_follow', (t - SHAKE[who]) * SHAKE_PACE) : stand(FRONT.x, FRONT.z, hers.rot);
    }
    case 'dance':
      return walk([...HER_WAY].reverse(), t - 1, BRISK) ?? at(t > 12 ? 'clap' : 'idle');
    default:
      return at();
  }
}

const ease = (a: number, b: number, k: number): number => a + (b - a) * Math.min(1, Math.max(0, k)) ** 0.9;

/** Round the table, the hand of a, the hand of b, and the page with both names. */
function signShot(t: number): Shot {
  if (t < 2.4) return { eye: { x: 0, y: 2.1, z: ease(4.6, 5.2, t / 2.4) }, at: { x: 0, y: 1.25, z: 11 }, wide: 5 };
  if (t < THERE + 0.7) return { eye: { x: ease(-1.1, -0.6, (t - 2.4) / 4), y: 2.15, z: 8.6 }, at: { x: 0, y: 1.45, z: 12.4 }, wide: 3.3 };
  for (const s of ['a', 'b'] as const) {
    const at = t - PEN_AT[s];
    const k = side(s);
    if (at >= SIGNING.seconds + (s === 'a' ? 0.4 : -0.2)) continue;
    // from the outer side of the table: the flowers stand in the middle
    if (at < 1.4) return { eye: { x: 0.8 * k, y: 2.2, z: 9.9 }, at: { x: 0.52 * k, y: 1.42, z: 12.1 }, wide: 1.25 };
    return { eye: { x: ease(1.25, 1.1, (at - 1.4) / 5) * k, y: 1.95, z: 10.9 }, at: { x: CHAIR.x * k - 0.06, y: 1.14, z: 11.94 }, wide: 0.62 };
  }
  // the page with both names, over the shoulder
  if (t < UP_AT + 0.2) return { eye: { x: ease(1.2, 1.12, t - 22), y: 1.95, z: 12.55 }, at: { x: 0.5, y: 1.09, z: 11.9 }, wide: 0.52 };
  return { eye: { x: ease(-1, 0, (t - UP_AT) / 7), y: 2, z: 5.6 }, at: { x: 0, y: 1.3, z: 11 }, wide: 5 };
}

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
      return signShot(t);
    case 'pronounce': {
      if (t < KISS.at + 0.4) return { eye: { x: 0, y: 1.75, z: ease(6.6, 6, t / 4) }, at: { x: 0, y: 1.45, z: ALTAR + 0.3 }, wide: 2.9 };
      // the kiss from the side, a little from the hall
      if (t < SHAKE.a - 0.4) return { eye: { x: ease(-2.5, -2, (t - KISS.at) / 7), y: 1.9, z: 8.3 }, at: { x: 0, y: 1.6, z: ALTAR }, wide: 1.7 };
      // past the one who waits, on the two hands
      const k = 1 - smooth(SHAKE.a + SHAKE_SECONDS - 0.3, SHAKE.b, t) * 2;
      return { eye: { x: 0.75 * k, y: 1.9, z: 7.7 }, at: { x: -0.36 * k, y: 1.38, z: 10.28 }, wide: 1.75 };
    }
    case 'dance': {
      if (t < 5) return { eye: { x: 0, y: 1.5, z: ease(0.4, 0.9, t / 5) }, at: { x: 0, y: 1.2, z: ease(8.4, FLOOR.z, t / 5) }, wide: 3 };
      const angle = -Math.PI / 2 + ((t - 5) / 47) * Math.PI * 1.15;
      const away = 4.4 - 0.8 * Math.sin(((t - 5) / 47) * Math.PI);
      return { eye: { x: FLOOR.x + Math.cos(angle) * away, y: ease(1.4, 1.9, (t - 5) / 47), z: FLOOR.z + Math.sin(angle) * away }, at: { x: FLOOR.x, y: 1.02, z: FLOOR.z }, wide: 2.6 };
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
export const WEDDING_TRACKS = { bridal: 64, canon: 150, merengue: 54, romance: 197.7 } as const;
export function musicOf(step: Step, stepAt: number, now: number): { id: keyof typeof WEDDING_TRACKS; startedAt: number; level: number } {
  const round = (id: keyof typeof WEDDING_TRACKS, level: number) => {
    const length = WEDDING_TRACKS[id] * 1000;
    return { id, startedAt: stepAt + Math.max(0, Math.floor((now - stepAt) / length)) * length, level };
  };
  if (step === 'entrance') return { id: 'bridal', startedAt: stepAt, level: 0.75 };
  if (step === 'dance') return { id: 'merengue', startedAt: stepAt, level: 0.8 };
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
