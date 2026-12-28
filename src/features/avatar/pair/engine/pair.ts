/**
 * Two avatars on one profile (pure; docs/PROFILE-PAIRS.md): what the server says about a pair, and where and how the two stand. The server
 * decides who may stand together and what the two are to each other; nothing here is a permission.
 */
import type { AvatarClipId, Sex } from '../../creator3d/engine/types.ts';

export const PAIR_KINDS = ['friends', 'engaged', 'married'] as const;
export type PairKind = (typeof PAIR_KINDS)[number];

export interface PairPerson {
  id: string;
  username: string;
  name: string;
  avatarUrl: string | null;
}
export interface Pair {
  partner: PairPerson;
  kind: PairKind;
  /** Since when a couple (ms); 0 for friends. */
  since: number;
}
export interface PairAsk {
  id: string;
  person: PairPerson;
  kind: PairKind;
}
export interface PairHome {
  pair: Pair | null;
  askedMe: PairAsk[];
  asked: PairAsk | null;
}
export interface PairFriend {
  person: PairPerson;
  kind: PairKind;
  points: number;
  taken: boolean;
}

type Row = Record<string, unknown>;
const row = (v: unknown): Row => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Row) : {});
const list = (v: unknown): Row[] => (Array.isArray(v) ? v.map(row) : []);
const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const kindOf = (v: unknown): PairKind => (PAIR_KINDS as readonly unknown[]).includes(v) ? (v as PairKind) : 'friends';

function personOf(v: unknown): PairPerson | null {
  const p = row(v);
  const username = text(p.username);
  return text(p.id) ? { id: text(p.id), username, name: text(p.display_name) || username, avatarUrl: text(p.avatar_url) || null } : null;
}
export function readPair(v: unknown): Pair | null {
  const partner = personOf(row(v).partner);
  return partner ? { partner, kind: kindOf(row(v).kind), since: Date.parse(text(row(v).since)) || 0 } : null;
}
function askOf(v: unknown): PairAsk | null {
  const person = personOf(row(v).person);
  return person && text(row(v).id) ? { id: text(row(v).id), person, kind: kindOf(row(v).kind) } : null;
}
export function readPairHome(v: unknown): PairHome {
  const h = row(v);
  return { pair: readPair(h.pair), askedMe: list(h.asked_me).map(askOf).filter((a) => a !== null), asked: askOf(h.asked) };
}
export function readPairFriends(v: unknown): { need: number; friends: PairFriend[] } {
  const need = Number(row(v).need) || 0;
  return {
    need,
    friends: list(row(v).friends).flatMap((f) => {
      const person = personOf(f.person);
      return person ? [{ person, kind: kindOf(f.kind), points: Number(f.points) || 0, taken: f.taken === true }] : [];
    }),
  };
}
/** Points still missing before a friend can be asked; a couple needs none. */
export const missingPoints = (f: PairFriend, need: number): number => (f.kind === 'friends' ? Math.max(0, need - f.points) : 0);

/** The day a couple is on today (the first day is 1); 0 for friends. */
export const pairDay = (p: Pick<Pair, 'since'>, now: number): number => (p.since ? Math.max(0, Math.floor((now - p.since) / 86_400_000)) + 1 : 0);

// ---- how they stand

/** Where one of the two stands (metres, radians; 0 looks at the viewer) and what the body does. */
export interface Stand {
  x: number;
  z: number;
  turn: number;
  clip: AvatarClipId;
  /** A movement now and then, once through: every so many seconds, the first time after `first`. */
  sometimes?: { clip: AvatarClipId; every: number; first: number };
}

const DEG = Math.PI / 180;
/** Half of the distance between the two: a man's shoulders are wider. */
const HALF: Readonly<Record<Sex, number>> = { male: 0.2, female: 0.17 };

/** The two on the left and on the right of the picture. */
const POSES: Readonly<Record<PairKind, readonly [Omit<Stand, 'x'>, Omit<Stand, 'x'>]>> = {
  // shoulder to shoulder, each a little outwards, like a photo of two old friends
  friends: [
    { z: -0.08, turn: -6 * DEG, clip: 'Idle' }, // i18n-ignore: clip name
    { z: 0.06, turn: 8 * DEG, clip: 'Hands_on_hips' }, // i18n-ignore: clip name
  ],
  // close, turned to each other; now and then a kiss blown across
  engaged: [
    { z: -0.1, turn: 34 * DEG, clip: 'Idle' }, // i18n-ignore: clip name
    { z: 0.08, turn: -38 * DEG, clip: 'Idle', sometimes: { clip: 'Kiss', every: 14, first: 3 } }, // i18n-ignore: clip name
  ],
  // side by side, half towards each other
  married: [
    { z: -0.08, turn: 24 * DEG, clip: 'Relaxed' }, // i18n-ignore: clip name
    { z: 0.08, turn: -24 * DEG, clip: 'Idle' }, // i18n-ignore: clip name
  ],
};

/** How the two stand: `[owner of the profile, the other one]`. A man stands on the left of a woman; otherwise the owner does. */
export function standsOf(kind: PairKind, owner: Sex, other: Sex): [Stand, Stand] {
  const ownerLeft = owner === other || owner === 'male';
  const [left, right] = POSES[kind];
  const a: Stand = { ...left, x: -HALF[ownerLeft ? owner : other] };
  // the elbows of hands on hips need room
  const b: Stand = { ...right, x: (kind === 'friends' ? 0.03 : 0) + HALF[ownerLeft ? other : owner] };
  return ownerLeft ? [a, b] : [b, a];
}

/** Which clip plays `t` seconds after the two came together; `length` is how long the clip of `sometimes` lasts. */
export function clipAt(s: Stand, t: number, length: number): AvatarClipId {
  const now = s.sometimes;
  if (!now || t < now.first) return s.clip;
  return (t - now.first) % now.every < length ? now.clip : s.clip;
}

/** The picture of two: this much of the bodies (metres), its middle this far below the eyes (the mean of both). */
export const PAIR_FRAME_M = 0.75;
export const PAIR_BELOW_EYES_M = 0.12;
