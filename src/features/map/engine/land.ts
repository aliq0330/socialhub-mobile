/** Land on the map as the app sees it: what is open, taken and mine, and what a plot costs. The server decides; this only reads and shows. Pure. */
import { islandAt, type AreaKind } from './layout.ts';

export type StyleId = 'own' | 'cottage' | 'villa' | 'tower' | 'treehouse' | 'lighthouse' | 'dome' | 'castle';
export const STYLE_IDS: readonly StyleId[] = ['own', 'cottage', 'villa', 'tower', 'treehouse', 'lighthouse', 'dome', 'castle'];
export const styleOf = (v: unknown): StyleId => (STYLE_IDS.includes(v as StyleId) ? (v as StyleId) : 'cottage');
/** Colours of roofs: the server keeps the number. */
export const ROOFS: readonly string[] = ['#FF6B7A', '#7A4DFF', '#FF8E42', '#22B5A0', '#2C6BE8', '#FFC93A', '#FF7EB6', '#4C3D9E', '#5FC27A', '#A9713F'];

export interface AreaState {
  id: string;
  price: number;
  frontFrom: number | null;
  frontPrice: number;
  taken: readonly number[];
}
export interface HomeStyle {
  id: StyleId;
  price: number;
  owned: boolean;
}
export interface MyLand {
  area: string;
  no: number;
  style: StyleId;
  roof: number;
  hidden: boolean;
  /** As the server keeps it; read with `readMini`. */
  mini: unknown;
  miniVersion: number | null;
  homeVersion: number | null;
}
export interface LandMap {
  areas: readonly AreaState[];
  styles: readonly HomeStyle[];
  mine: MyLand | null;
  /** Coins for moving, on top of the price of the place. */
  fee: number;
  coins: number;
}
/** A house in a neighbourhood. Without an `owner` it is somebody who is not shown to me. */
export interface Neighbour {
  no: number;
  style: StyleId;
  roof: number;
  mini: unknown;
  owner: { id: string; name: string; username: string; avatarUrl: string | null } | null;
  mine: boolean;
  friend: boolean;
  /** Has a home, whether it is open to me or not. */
  built: boolean;
  /** Name of the home, when I may go in. */
  home: string | null;
  canVisit: boolean;
  canKnock: boolean;
  people: number;
}

type J = Record<string, unknown>;
const obj = (v: unknown): J => (v && typeof v === 'object' && !Array.isArray(v) ? (v as J) : {});
const int = (v: unknown, or = 0): number => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : or);
const list = (v: unknown): J[] => (Array.isArray(v) ? v.map(obj) : []);
const roofOf = (v: unknown) => Math.max(0, Math.min(ROOFS.length - 1, int(v)));

export function myLandOf(v: unknown): MyLand | null {
  const m = obj(v);
  if (typeof m.area !== 'string') return null;
  return { area: m.area, no: int(m.no), style: styleOf(m.style), roof: roofOf(m.roof), hidden: m.hidden === true, mini: m.mini ?? null, miniVersion: typeof m.mini_version === 'number' ? m.mini_version : null, homeVersion: typeof m.home_version === 'number' ? m.home_version : null };
}
export function landMapOf(v: unknown): LandMap {
  const r = obj(v);
  return {
    areas: list(r.areas).filter((a) => typeof a.id === 'string').map((a) => ({ id: a.id as string, price: int(a.price), frontFrom: typeof a.front_from === 'number' ? a.front_from : null, frontPrice: int(a.front_price, int(a.price)), taken: Array.isArray(a.taken) ? a.taken.filter((n): n is number => typeof n === 'number') : [] })),
    styles: list(r.styles).filter((s) => STYLE_IDS.includes(s.id as StyleId)).map((s) => ({ id: s.id as StyleId, price: int(s.price), owned: s.owned === true })),
    mine: myLandOf(r.mine),
    fee: Math.max(0, int(r.fee)),
    coins: Math.max(0, int(r.coins)),
  };
}
export function neighboursOf(v: unknown): Neighbour[] {
  return list(v).filter((n) => typeof n.no === 'number').map((n) => {
    const known = typeof n.owner_id === 'string';
    return {
      no: int(n.no),
      style: styleOf(n.style),
      roof: known ? roofOf(n.roof) : int(n.no) % 5,
      mini: n.mini ?? null,
      owner: known ? { id: n.owner_id as string, name: String(n.owner_name ?? ''), username: String(n.username ?? ''), avatarUrl: typeof n.owner_avatar === 'string' ? n.owner_avatar : null } : null,
      mine: n.mine === true,
      friend: n.friend === true,
      built: n.built === true,
      home: typeof n.home === 'string' ? n.home : null,
      canVisit: n.can_visit === true,
      canKnock: n.can_knock === true,
      people: Math.max(0, int(n.people)),
    };
  });
}

/** What the place alone costs. */
export const placePrice = (a: AreaState, no: number): number => (a.frontFrom !== null && no >= a.frontFrom ? a.frontPrice : a.price);
/** What I would pay for it now. */
export const costOf = (land: Pick<LandMap, 'fee'>, a: AreaState, no: number): number => placePrice(a, no) + land.fee;
/** How many islands are open. */
export const islandsOf = (land: Pick<LandMap, 'areas'> | undefined): number => Math.max(1, ...(land?.areas ?? []).map((a) => Number(/^i(\d+)/.exec(a.id)?.[1] ?? 1)));

/** How the server sells a new island (`_land_open`); used only while nobody is signed in. A test compares it with the migration. */
export const PRICES: Readonly<Record<'main' | 'more', Readonly<Partial<Record<AreaKind, readonly [price: number, frontFrom: number | null, frontPrice: number | null]>>>>> = {
  main: { town: [0, null, null], hill: [500, null, null], sea: [800, 13, 1200] },
  more: { town: [0, null, null], sea: [900, null, null] },
};
export const STYLE_PRICES: Readonly<Record<StyleId, number>> = { own: 0, cottage: 0, villa: 0, tower: 0, treehouse: 900, lighthouse: 1200, dome: 1500, castle: 2500 };
export function sampleLand(mine: MyLand | null): LandMap {
  return {
    areas: islandAt(1).areas.map((a) => {
      const [price, frontFrom, frontPrice] = PRICES.main[a.kind]!;
      return { id: a.id, price, frontFrom, frontPrice: frontPrice ?? price, taken: mine?.area === a.id ? [mine.no] : [] };
    }),
    styles: STYLE_IDS.map((id) => ({ id, price: STYLE_PRICES[id], owned: STYLE_PRICES[id] === 0 })),
    mine,
    fee: 0,
    coins: 0,
  };
}
