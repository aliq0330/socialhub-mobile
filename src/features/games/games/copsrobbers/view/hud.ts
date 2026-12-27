import { BAG, FLAG, HZ, JEWEL, TIME, holeAt, wireAt, type View } from '../engine/sim.ts';
import { PLACES, inDen } from '../engine/town.ts';
import { TRUCK, placeOf } from '../engine/truck.ts';

/** What the words around the picture show. Coarse on purpose: a new object is only drawn when something here changes. */
export interface CopsHud {
  ph: View['ph'];
  /** Seconds left of the phase. */
  t: number; half: number;
  loot: number[]; gangs: number[];
  me: number; side: (0 | 1)[]; won: number[];
  /** My team: 0 were the thieves of the first half. Without a seat 0. */
  us: 0 | 1;
  /** Behind bars: seconds left, 0 = free. Only the thieves of now, by seat. */
  jail: number[];
  /** One figure a place: 1 = gold, 2 = the bell rings. */
  places: string;
  /** Double gold. */
  last: boolean;
  own: {
    side: 0 | 1; bag: number; gem: boolean;
    /** Twelfths of the breath; none left. */
    wind: number; spent: boolean;
    /** Eighths until the big button works again; seconds and eighths until whistle or smoke. */
    main: number; use: number; useFill: number;
    /** What the jump button does here: 0 jump, 1 wire, 2 drain. */
    jump: 0 | 1 | 2;
    /** Behind bars: seconds; in the hands of the police; waiting too long at a door. */
    jail: number; held: boolean; camp: boolean;
    /** The truck: 1 the horn sounds and I stand too near, 2 in its gas, 3 a thief stands beside it with something to throw. In the depot, and not safe there much longer. */
    truck: 0 | 1 | 2 | 3; hide: boolean;
    /** Busy taking (0..10) and opening the cage. */
    busy: number; save: number; full: boolean;
    /** A thief is near enough for a dive; a policeman comes near. */
    prey: boolean; danger: boolean;
  } | null;
}
const secs = (steps: number): number => Math.ceil(steps / HZ);

export function digest(v: View): CopsHud {
  const o = v.own;
  const other = o ? v.men.flatMap((m, i) => (v.side[i] !== o.side && !(m.f & (FLAG.jail | FLAG.safe)) ? [Math.sqrt((m.x - o.x) ** 2 + (m.z - o.z) ** 2 + ((m.y - o.y) * 1.5) ** 2)] : [])) : [];
  const close = Math.min(99, ...other);
  const [tx, tz] = placeOf(v.van.at);
  const van = o ? Math.sqrt((o.x - tx) ** 2 + (o.z - tz) ** 2) : 99;
  return {
    ph: v.ph, t: Math.max(0, secs(v.t)), half: v.half, loot: v.loot, gangs: v.gangs, me: v.me, side: v.side, won: v.won, us: v.half === 3 || v.me < 0 || v.side[v.me] === (v.half === 1 ? 0 : 1) ? 0 : 1,
    jail: v.men.map((m) => (m.f & FLAG.jail ? Math.max(1, m.w) : 0)), places: v.places.join(''), last: v.ph === 'play' && v.half < 3 && v.t <= TIME.last,
    own: o ? {
      side: o.side, bag: o.bag, gem: o.gem === 1, wind: Math.round((o.wind / TIME.breath) * 12), spent: o.spent === 1,
      main: 8 - Math.ceil((o.cm / (o.side === 1 ? TIME.diveAgain : TIME.slideAgain)) * 8), use: secs(o.cs), useFill: 8 - Math.ceil((o.cs / (o.side === 1 ? TIME.whistle : TIME.smoke)) * 8),
      jump: o.g && wireAt(o) >= 0 ? 1 : o.g && o.side === 0 && o.ch === 0 && holeAt(o) >= 0 ? 2 : 0,
      jail: secs(o.jail), held: o.held > 0, camp: o.slow === 2,
      truck: o.side === 1 ? (o.slow === 3 ? 2 : v.van.horn > 0 && van < TRUCK.guard + 0.5 ? 1 : 0) : o.bag > 0 || o.gem ? (van < 5 ? 3 : 0) : 0, hide: o.side === 0 && o.hide > TIME.hideWarn && inDen(o.x, o.z),
      busy: o.spot < 0 ? 0 : Math.min(10, Math.round((o.busy / (o.spot === JEWEL ? TIME.gemSecs : (PLACES[o.spot]?.secs ?? 2) * HZ)) * 10)), save: Math.min(10, Math.round((o.save / TIME.free) * 10)), full: o.bag >= BAG,
      prey: o.side === 1 && close < 3.2, danger: o.side === 0 && close < 7,
    } : null,
  };
}

/** What the view itself shows of it; clock, breath, buttons and hints follow their own numbers (`Display.tsx`). */
export const coarse = (h: CopsHud): unknown => [h.ph, h.half, h.loot, h.me, h.side, h.won, h.us, h.jail.map((n) => n > 0), h.places, h.own?.side ?? -1];

type HintId = 'hintJail' | 'hintCamp' | 'hintSaving' | 'hintTaking' | 'hintCatch' | 'hintCop' | 'hintGem' | 'hintFull' | 'hintWire' | 'hintDrain' | 'hintHome' | 'hintThief' | 'hintHorn' | 'hintGas' | 'hintHide' | 'hintThrow';
/** What to do now, or null. */
export function hintOf(g: CopsHud | null): HintId | null {
  const o = g?.own;
  if (!g || !o || g.ph !== 'play' || o.held) return null;
  const none = g.half < 3 && g.loot[g.half - 1] === 0;
  if (o.jail > 0) return 'hintJail';
  if (o.truck === 2) return 'hintGas';
  if (o.truck === 1) return 'hintHorn';
  if (o.camp) return 'hintCamp';
  if (o.hide) return 'hintHide';
  if (o.truck === 3) return 'hintThrow';
  if (o.save > 0) return 'hintSaving';
  if (o.busy > 0) return 'hintTaking';
  if (o.side === 1) return o.prey && o.main === 8 ? 'hintCatch' : g.t > 8 && none ? 'hintCop' : null;
  if (o.gem) return 'hintGem';
  if (o.full) return 'hintFull';
  if (o.jump === 1) return 'hintWire';
  if (o.jump === 2) return 'hintDrain';
  return o.bag > 0 ? 'hintHome' : none ? 'hintThief' : null;
}

/** Seats from most points to fewest. */
export const ranking = (score: readonly number[]): number[] => score.map((_, i) => i).sort((a, b) => score[b]! - score[a]! || a - b);
export const clockText = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Where the arrow on the ground leads: a thief with a full hand to the truck, otherwise to gold or to the cage; the police to the bell or to whoever is marked. */
export function lead(v: View, truck: { x: number; z: number }): { x: number; z: number; kind: 'home' | 'gold' | 'jail' | 'thief' | 'bell' | 'gem' } | null {
  const o = v.own;
  if (!o || v.ph !== 'play' || o.jail > 0 || o.held > 0) return null;
  const nearest = <T extends { x: number; z: number }>(list: readonly T[], cost: (q: T) => number = () => 0): T | null => list.reduce<T | null>((a, b) => (!a || Math.hypot(b.x - o.x, b.z - o.z) + cost(b) < Math.hypot(a.x - o.x, a.z - o.z) + cost(a) ? b : a), null);
  const gem = v.drops.find((d) => d[4] === JEWEL);
  if (o.side === 0) {
    if (o.bag >= 2 || o.gem || (o.bag > 0 && v.t < 20 * HZ)) return { x: truck.x, z: truck.z, kind: 'home' };
    if (v.men.some((m, i) => v.side[i] === 0 && m.f & FLAG.jail) && Math.hypot(26.7 - o.x, 5.4 - o.z) < 16) return { x: 26.7, z: 5.4, kind: 'jail' };
    if (gem) return { x: gem[1], z: gem[2], kind: 'gem' };
    const p = nearest(PLACES.filter((_, i) => (v.places[i] ?? 0) & 1), (q) => (q.worth > 1 ? -9 : 0));
    return p ? { x: p.x, z: p.z, kind: 'gold' } : o.bag > 0 ? { x: truck.x, z: truck.z, kind: 'home' } : null;
  }
  const seen = nearest(v.men.filter((m, i) => v.side[i] === 0 && m.f & (FLAG.marked | FLAG.gem) && !(m.f & FLAG.jail)));
  if (seen) return { x: seen.x, z: seen.z, kind: 'thief' };
  const rings = nearest(PLACES.filter((_, i) => (v.places[i] ?? 0) & 2));
  if (rings) return { x: rings.x, z: rings.z, kind: 'bell' };
  return gem ? { x: gem[1], z: gem[2], kind: 'gem' } : null;
}
