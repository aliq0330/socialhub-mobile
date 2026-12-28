/** Apartment buildings as the app sees them. The server decides (`supabase/migrations/20270113000000_buildings.sql`, `20270223000000_moving.sql`); this only reads and shows. Pure. */

export const MOST_FLOORS = 7;
export const SHAPES = ['classic', 'modern', 'round', 'steps'] as const;
export const BALCONIES = ['none', 'iron', 'glass', 'flowers', 'awning'] as const;
export const WINDOWS = ['plain', 'tall', 'wide', 'arched', 'shutters'] as const;
/** Colours a founder can choose: the walls, and what goes with them (doors, cloth, shutters). The server keeps the number. */
export const BUILDING_COLOURS: readonly (readonly [wall: string, tint: string])[] = [
  ['#F6EBDA', '#C25E43'],
  ['#EFC9A6', '#3E7C78'],
  ['#E39A7C', '#F3E3C6'],
  ['#C6D5B4', '#4E7A4C'],
  ['#B9CFDF', '#3D628F'],
  ['#F1C6C5', '#A8506B'],
  ['#F2D388', '#7A5AA0'],
  ['#8C97A8', '#E3B04B'],
  ['#C9705A', '#F2E6D2'],
  ['#9ED0C6', '#D9715A'],
];

/** Why somebody has to leave: their neighbours voted, or they are no member of the building's community any more. */
export type LeaveWhy = 'vote' | 'club';
export const leaveWhyOf = (v: unknown): LeaveWhy => (v === 'club' ? 'club' : 'vote');

export interface FlatLook {
  floor: number;
  balcony: number;
  windows: number;
  /** Somebody is in: the windows shine. */
  lit: boolean;
}
/** Everything needed to draw one. */
export interface BuildingLook {
  shape: number;
  colour: number;
  floors: number;
  community: boolean;
  /** Floors somebody lives on. */
  flats: readonly FlatLook[];
}
export interface Club {
  id: string;
  name: string;
  avatarPath: string | null;
}
/** A building on the map. */
export interface Building {
  id: string;
  area: string;
  no: number;
  /** Empty: it has no name, and whose it is I may not know. Shown through `buildingName`. */
  name: string;
  shape: number;
  colour: number;
  floors: number;
  community: Club | null;
  flats: readonly Omit<FlatLook, 'lit'>[];
}
/** An agreement that waits for my yes. */
export interface Deal {
  building: string;
  area: string;
  no: number;
  name: string;
  kind: 'invite' | 'ask';
  from: string;
}
export type J = Record<string, unknown>;
export const obj = (v: unknown): J => (v && typeof v === 'object' && !Array.isArray(v) ? (v as J) : {});
export const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const text = (v: unknown): string | null => (typeof v === 'string' ? v : null);
/** A whole number between 0 and `most`. */
export const num = (v: unknown, most: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(most, Math.trunc(v))) : 0);
export const kindOf = (v: unknown) => (v === 'invite' ? ('invite' as const) : ('ask' as const));
function clubOf(v: unknown): Club | null {
  const c = obj(v);
  return typeof c.id === 'string' ? { id: c.id, name: text(c.name) ?? '', avatarPath: text(c.avatar_path) } : null;
}
/** What the map and the sheet both know. */
export function basis(r: J) {
  return {
    id: String(r.id),
    area: String(r.area),
    no: num(r.no, 1e6),
    name: text(r.name) ?? '',
    shape: num(r.shape, SHAPES.length - 1),
    colour: num(r.colour, BUILDING_COLOURS.length - 1),
    floors: Math.max(1, num(r.floors, MOST_FLOORS)),
    community: clubOf(r.community),
  };
}
export function buildingsOf(v: unknown): Building[] {
  return list(v)
    .map(obj)
    .filter((b) => typeof b.id === 'string' && typeof b.area === 'string')
    .map((b) => ({ ...basis(b), flats: list(b.flats).map(list).map(([floor, balcony, windows]) => ({ floor: num(floor, MOST_FLOORS - 1), balcony: num(balcony, BALCONIES.length - 1), windows: num(windows, WINDOWS.length - 1) })) }));
}
export function dealsOf(v: unknown): Deal[] {
  return list(v)
    .map(obj)
    .filter((d) => typeof d.building === 'string' && typeof d.area === 'string')
    .map((d) => ({ building: String(d.building), area: String(d.area), no: num(d.no, 1e6), name: text(d.name) ?? '', kind: kindOf(d.kind), from: text(d.from) ?? '' }));
}
/** How a building looks now. `lit`: floors where somebody is at home, as far as I may know. */
export const buildingLook = (b: Building, lit: ReadonlySet<number>): BuildingLook => ({
  shape: b.shape,
  colour: b.colour,
  floors: b.floors,
  community: b.community !== null,
  flats: b.flats.map((q) => ({ ...q, lit: lit.has(q.floor) })),
});
