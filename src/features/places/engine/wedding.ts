import { personOf } from './spots.ts';

/** What the server says about proposals, couples and weddings, in ms of this phone's clock (docs/PLACES.md §7). */
export interface Person {
  id: string;
  name: string;
  avatarUrl: string | null;
}
export const RINGS = ['ring_silver', 'ring_gold', 'ring_diamond'] as const;
export type RingId = (typeof RINGS)[number];
export const GIFTS = ['gift_flowers', 'gift_gold', 'gift_bracelet'] as const;
export type GiftId = (typeof GIFTS)[number];
export type WeddingAccess = 'invite' | 'friends' | 'public';

export interface WeddingCard {
  id: string;
  a: Person;
  b: Person;
  ring: RingId;
  startsAt: number;
  access: WeddingAccess;
  status: 'planned' | 'open' | 'done';
  witnesses: [Person | null, Person | null];
  /** The hall is open and can be entered. */
  open: boolean;
  people: number;
}
export interface Couple {
  status: 'engaged' | 'married';
  ring: RingId;
  partner: Person;
  /** The partner's page. */
  username: string;
  since: number;
}
export interface Asked {
  id: string;
  person: Person;
  ring: RingId;
}
export interface WeddingHome {
  /** Points of the bond two people need. */
  need: number;
  /** I own and wear wedding clothes. */
  dressed: boolean;
  couple: (Couple & { partnerDressed: boolean }) | null;
  wedding: (WeddingCard & { guests: string[]; came: number; gifts: Partial<Record<GiftId, number>> }) | null;
  askedMe: Asked[];
  asked: Asked | null;
  invitations: WeddingCard[];
}
export interface Candidate {
  person: Person;
  points: number;
  taken: boolean;
}

export const STEPS = ['gather', 'entrance', 'speech', 'ask_a', 'yes_a', 'ask_b', 'yes_b', 'witness', 'sign', 'pronounce', 'dance', 'bouquet', 'photo', 'party'] as const;
export type Step = (typeof STEPS)[number];
export interface WeddingNow extends WeddingCard {
  step: Step;
  stepAt: number;
  signed: [boolean, boolean];
  bouquetTo: string | null;
  bouquetPerson: Person | null;
  married: boolean;
  here: [boolean, boolean];
  dressed: [boolean, boolean];
  gifts: { id: string; from: Person; item: GiftId }[];
}

type Row = Record<string, unknown>;
const row = (v: unknown): Row => (v && typeof v === 'object' ? (v as Row) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const oneOf = <T extends string>(all: readonly T[], v: unknown, otherwise: T): T => (all.includes(v as T) ? (v as T) : otherwise);
const person = (v: unknown): Person | null => (v ? personOf(v) : null);
const pair = (v: unknown): [boolean, boolean] => [list(v)[0] === true, list(v)[1] === true];

/** Times of the server in the time of this phone. */
function clock(v: unknown, now: number): (x: unknown) => number {
  const server = Date.parse(String(v));
  const skew = Number.isFinite(server) ? server - now : 0;
  return (x) => {
    const ms = Date.parse(String(x));
    return Number.isFinite(ms) ? ms - skew : now;
  };
}

function readCard(v: unknown, at: (x: unknown) => number): WeddingCard {
  const r = row(v);
  return {
    id: String(r.id ?? ''), a: personOf(r.a), b: personOf(r.b), ring: oneOf(RINGS, r.ring, 'ring_gold'), startsAt: at(r.starts_at), access: oneOf(['invite', 'friends', 'public'] as const, r.access, 'friends'),
    status: oneOf(['planned', 'open', 'done'] as const, r.status, 'planned'), witnesses: [person(list(r.witnesses)[0]), person(list(r.witnesses)[1])], open: r.open === true, people: Number(r.people) || 0,
  };
}
const readAsked = (v: unknown): Asked => ({ id: String(row(v).id ?? ''), person: personOf(row(v).person), ring: oneOf(RINGS, row(v).ring, 'ring_gold') });

export function readWeddingHome(v: unknown, now: number): WeddingHome {
  const r = row(v);
  const at = clock(r.now, now);
  const c = r.couple ? row(r.couple) : null;
  const w = r.wedding ? row(r.wedding) : null;
  const gifts: Partial<Record<GiftId, number>> = {};
  for (const [id, n] of Object.entries(row(w?.gifts))) if ((GIFTS as readonly string[]).includes(id)) gifts[id as GiftId] = Number(n) || 0;
  return {
    need: Number(r.need) || 200, dressed: r.dressed === true,
    couple: c ? { status: c.status === 'married' ? 'married' : 'engaged', ring: oneOf(RINGS, c.ring, 'ring_gold'), partner: personOf(c.partner), username: String(row(c.partner).username ?? ''), partnerDressed: c.partner_dressed === true, since: at(c.married_at ?? c.engaged_at) } : null,
    wedding: w ? { ...readCard(w, at), guests: list(w.guests).map(String), came: Number(w.came) || 0, gifts } : null,
    askedMe: list(r.asked_me).map(readAsked), asked: r.asked ? readAsked(r.asked) : null, invitations: list(r.invitations).map((x) => readCard(x, at)),
  };
}

export const readCandidates = (v: unknown): Candidate[] => list(v).map((x) => ({ person: personOf(row(x).person), points: Number(row(x).points) || 0, taken: row(x).taken === true }));

export function readCouple(v: unknown): Couple | null {
  if (!v) return null;
  const r = row(v);
  return { status: r.status === 'married' ? 'married' : 'engaged', ring: oneOf(RINGS, r.ring, 'ring_gold'), partner: personOf(r.partner), username: String(row(r.partner).username ?? ''), since: Date.parse(String(r.since)) || 0 };
}

export function readWeddingNow(v: unknown, now: number): WeddingNow | null {
  if (!v) return null;
  const r = row(v);
  const at = clock(r.now, now);
  return {
    ...readCard(r, at), step: oneOf(STEPS, r.step, 'gather'), stepAt: at(r.step_at), signed: pair(r.signed), bouquetTo: person(r.bouquet_to)?.id ?? null, bouquetPerson: person(r.bouquet_to), married: r.married === true,
    here: pair(r.here), dressed: pair(r.dressed),
    gifts: list(r.gifts).map((g) => ({ id: String(row(g).id), from: personOf(row(g).from), item: oneOf(GIFTS, row(g).item, 'gift_flowers') })),
  };
}

/** The days offered for a wedding, and the times of a day (whole and half hours still to come). */
export function weddingTimes(day: number, now: number): Date[] {
  const d = new Date(now);
  const out: Date[] = [];
  for (let h = 0; h < 24; h += 0.5) {
    const at = new Date(d.getFullYear(), d.getMonth(), d.getDate() + day, Math.floor(h), (h % 1) * 60);
    if (at.getTime() > now + 5 * 60_000 && at.getHours() >= 10) out.push(at);
  }
  return out;
}
