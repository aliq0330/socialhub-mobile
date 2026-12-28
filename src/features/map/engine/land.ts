/** Land on the map as the app sees it: what is open, taken and mine, and what a plot costs. The server decides; this only reads and shows. Pure. */
import { buildingsOf, dealsOf, leaveWhyOf, type Building, type Deal, type LeaveWhy } from './buildings.ts';
import { HOMES_AREAS, islandAt, MAIN_AREAS } from './layout.ts';

export type StyleId = 'own' | 'cottage' | 'villa' | 'tower' | 'treehouse' | 'lighthouse' | 'dome' | 'castle';
export const STYLE_IDS: readonly StyleId[] = ['own', 'cottage', 'villa', 'tower', 'treehouse', 'lighthouse', 'dome', 'castle'];
export const styleOf = (v: unknown): StyleId => (STYLE_IDS.includes(v as StyleId) ? (v as StyleId) : 'cottage');
/** Colours of roofs: the server keeps the number. */
export const ROOFS: readonly string[] = ['#B9573C', '#5C5398', '#CC8040', '#3E8279', '#3F659C', '#D3A843', '#BC6F8A', '#434A5E', '#5F8C5A', '#8C6040'];

export interface AreaState {
  id: string;
  price: number;
  frontFrom: number | null;
  frontPrice: number;
  /** On an island that was opened a few days ago. */
  fresh: boolean;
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
  /** My floor in an apartment building; null = a house of my own. */
  flat: { building: string; floor: number; balcony: number; windows: number; leaveAt: string | null; leaveWhy: LeaveWhy; /** I left the community myself: moving costs the fee. */ leaveOwn: boolean } | null;
}
/** Where a friend lives. */
export interface FriendHome {
  area: string;
  no: number;
  id: string;
  name: string;
  avatarUrl: string | null;
}
export interface LandMap {
  areas: readonly AreaState[];
  styles: readonly HomeStyle[];
  mine: MyLand | null;
  friends: readonly FriendHome[];
  buildings: readonly Building[];
  /** Floors I could move into now: the other side has agreed. */
  deals: readonly Deal[];
  /** People who asked me for a floor in the building I manage. */
  asks: number;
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
  /** The floor in an apartment building; null = a house. */
  floor: number | null;
}

type J = Record<string, unknown>;
const obj = (v: unknown): J => (v && typeof v === 'object' && !Array.isArray(v) ? (v as J) : {});
const int = (v: unknown, or = 0): number => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : or);
const list = (v: unknown): J[] => (Array.isArray(v) ? v.map(obj) : []);
const roofOf = (v: unknown) => Math.max(0, Math.min(ROOFS.length - 1, int(v)));

export function myLandOf(v: unknown): MyLand | null {
  const m = obj(v);
  if (typeof m.area !== 'string') return null;
  return { area: m.area, no: int(m.no), style: styleOf(m.style), roof: roofOf(m.roof), hidden: m.hidden === true, mini: m.mini ?? null, miniVersion: typeof m.mini_version === 'number' ? m.mini_version : null, homeVersion: typeof m.home_version === 'number' ? m.home_version : null, flat: typeof m.building === 'string' ? { building: m.building, floor: int(m.floor), balcony: int(m.balcony), windows: int(m.windows), leaveAt: typeof m.leave_at === 'string' ? m.leave_at : null, leaveWhy: leaveWhyOf(m.leave_why), leaveOwn: m.leave_own === true } : null };
}
export function landMapOf(v: unknown): LandMap {
  const r = obj(v);
  return {
    areas: list(r.areas).filter((a) => typeof a.id === 'string').map((a) => ({ id: a.id as string, price: int(a.price), frontFrom: typeof a.front_from === 'number' ? a.front_from : null, frontPrice: int(a.front_price, int(a.price)), fresh: a.new === true, taken: Array.isArray(a.taken) ? a.taken.filter((n): n is number => typeof n === 'number') : [] })),
    styles: list(r.styles).filter((s) => STYLE_IDS.includes(s.id as StyleId)).map((s) => ({ id: s.id as StyleId, price: int(s.price), owned: s.owned === true })),
    mine: myLandOf(r.mine),
    friends: list(r.friends).filter((f) => typeof f.area === 'string' && typeof f.no === 'number' && typeof f.id === 'string').map((f) => ({ area: f.area as string, no: int(f.no), id: f.id as string, name: String(f.name ?? ''), avatarUrl: typeof f.avatar === 'string' ? f.avatar : null })),
    buildings: buildingsOf(r.buildings),
    deals: dealsOf(r.deals),
    asks: Math.max(0, int(r.asks)),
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
      floor: typeof n.floor === 'number' ? int(n.floor) : null,
    };
  });
}

/** What the place alone costs. */
export const placePrice = (a: AreaState, no: number): number => (a.frontFrom !== null && no >= a.frontFrom ? a.frontPrice : a.price);
/** What I would pay for it now. */
export const costOf = (land: Pick<LandMap, 'fee'>, a: AreaState, no: number): number => placePrice(a, no) + land.fee;
/** What my place costs whoever takes it now: the coins I would not get back. A floor is half of the place; whoever lives in a building alone gives up all of it. */
export function worthOf(land: Pick<LandMap, 'areas' | 'buildings'>, mine: Pick<MyLand, 'area' | 'no' | 'flat'>): number {
  const a = land.areas.find((x) => x.id === mine.area);
  if (!a) return 0;
  const shared = mine.flat && (land.buildings.find((b) => b.id === mine.flat!.building)?.flats.length ?? 2) > 1;
  return shared ? Math.floor(placePrice(a, mine.no) / 2) : placePrice(a, mine.no);
}
/** How many islands are open. */
export const islandsOf = (land: Pick<LandMap, 'areas'> | undefined): number => Math.max(1, ...(land?.areas ?? []).map((a) => Number(/^i(\d+)/.exec(a.id)?.[1] ?? 1)));

type Price = readonly [price: number, frontFrom: number | null, frontPrice: number | null];
const FREE: Price = [0, null, null];
/** How the server sells a new island (`_land_open`); used only while nobody is signed in. A test compares it with the migration. */
export const PRICES: { readonly main: Readonly<Record<keyof typeof MAIN_AREAS, Price>>; readonly more: Readonly<Record<keyof typeof HOMES_AREAS, Price>> } = {
  main: { a: FREE, b: [500, null, null], c: [800, 13, 1200], d: FREE, e: [1000, null, null], f: [650, null, null], g: [650, null, null], h: FREE },
  more: { a: FREE, b: FREE, c: FREE, d: FREE, e: [900, null, null], f: [900, null, null], g: [600, null, null] },
};
export const STYLE_PRICES: Readonly<Record<StyleId, number>> = { own: 0, cottage: 0, villa: 0, tower: 0, treehouse: 900, lighthouse: 1200, dome: 1500, castle: 2500 };
export function sampleLand(mine: MyLand | null): LandMap {
  return {
    areas: islandAt(1).areas.map((a) => {
      const [price, frontFrom, frontPrice] = PRICES.main[a.letter as keyof typeof PRICES.main];
      return { id: a.id, price, frontFrom, frontPrice: frontPrice ?? price, fresh: false, taken: mine?.area === a.id ? [mine.no] : [] };
    }),
    styles: STYLE_IDS.map((id) => ({ id, price: STYLE_PRICES[id], owned: STYLE_PRICES[id] === 0 })),
    mine,
    friends: [],
    buildings: [],
    deals: [],
    asks: 0,
    fee: 0,
    coins: 0,
  };
}
