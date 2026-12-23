/**
 * Where everything lies on the world map: the main island with the venues, its neighbourhoods, and the islands of homes that open one after another as
 * the plots run out. Plain numbers (x right, z towards the viewer, 1 = about 2.5 m); the server knows only the names and prices of the plots
 * (`land_areas`), so an island looks the same for everybody and nothing of it is downloaded.
 */
import { HOMES_PLOTS, MAIN_PLOTS } from './plotData.ts';
import { bedOf, HOMES_R, planOf } from './terrain.ts';
import type { Spot } from './venueSpots.ts';

export { VENUE_SPOTS, type Spot, type VenueSpot } from './venueSpots.ts';

/** The parts of the main island that carry a name from far away. `d`: how close the camera goes. */
export interface Zone extends Spot {
  id: 'centre' | 'stadium' | 'parks' | 'coast';
  y: number;
  look: Spot & { d: number };
  venues: readonly string[];
}
export const ZONES: readonly Zone[] = [
  { id: 'centre', x: 14, y: 3, z: 0, look: { x: 0, z: 0, d: 120 }, venues: ['cinema-hall', 'cafe', 'restaurant', 'shopping-mall', 'hotel-lobby', 'game-arcade', 'wedding-registry-office', 'courtroom'] },
  { id: 'stadium', x: -72, y: 9, z: -8, look: { x: -70, z: 0, d: 105 }, venues: ['stadium', 'concert-arena'] },
  { id: 'parks', x: -5, y: 3, z: -40, look: { x: -4, z: -36, d: 90 }, venues: ['park', 'park-evening'] },
  { id: 'coast', x: 76, y: 5, z: 4, look: { x: 70, z: 0, d: 105 }, venues: ['beach', 'festival', 'nightclub'] },
];

/** `town`: ordinary ground; the others are the better places. */
export type AreaKind = 'town' | 'hill' | 'sea' | 'lake';
/** The neighbourhoods by letter, on the main island and on every later one. The server has the same list (`_land_open`); a test compares them. */
export const MAIN_AREAS = { a: 'town', b: 'hill', c: 'sea', d: 'town', e: 'sea', f: 'hill', g: 'lake', h: 'town' } as const satisfies Record<string, AreaKind>;
export const HOMES_AREAS = { a: 'town', b: 'town', c: 'town', d: 'town', e: 'sea', f: 'sea', g: 'hill' } as const satisfies Record<string, AreaKind>;

export interface Plot extends Spot {
  area: string;
  no: number;
  /** Height of its ground. */
  y: number;
  /** Turn of the plot: its front looks towards +z at 0. */
  ry: number;
}
export interface Area extends Spot {
  id: string;
  island: number;
  letter: string;
  kind: AreaKind;
  y: number;
  plots: readonly Plot[];
  /** How far its plots reach from its middle. */
  reach: number;
}
export interface Island extends Spot {
  n: number;
  areas: readonly Area[];
}

/** Side of a plot. */
export const PLOT = 8;

function areaOf(n: number, letter: string, kind: AreaKind, ox: number, oz: number, data: readonly number[]): Area {
  const id = `i${n}-${letter}`;
  const plots: Plot[] = [];
  for (let i = 0; i < data.length; i += 3) {
    const [x, z] = [data[i]!, data[i + 1]!];
    const ry = data[i + 2]!;
    // on a slope a plot lies nearly as high as the street before it
    const y = bedOf(n, x, z) * 0.35 + bedOf(n, x + Math.sin(ry) * 6.4, z + Math.cos(ry) * 6.4) * 0.65;
    plots.push({ area: id, no: plots.length + 1, x: ox + x, z: oz + z, y: Math.round(y * 100) / 100, ry });
  }
  const mid = (v: readonly number[]) => (Math.min(...v) + Math.max(...v)) / 2;
  const x = mid(plots.map((p) => p.x));
  const z = mid(plots.map((p) => p.z));
  return { id, island: n, letter, kind, plots, x, z, y: Math.max(...plots.map((p) => p.y)), reach: Math.max(...plots.map((p) => Math.hypot(p.x - x, p.z - z))) + PLOT / 2 };
}

const NEAR: readonly Spot[] = [{ x: 318, z: -60 }, { x: -368, z: -80 }, { x: 296, z: 246 }, { x: -336, z: 236 }, { x: 50, z: -400 }, { x: -270, z: -390 }, { x: -20, z: 392 }, { x: 372, z: -372 }];
/** The middle of island n: 1 is the main island, then all around it, then in wider rings, without an end. */
export function islandSpot(n: number): Spot {
  if (n <= 1) return { x: 0, z: 0 };
  const near = NEAR[n - 2];
  if (near) return near;
  let k = n - 2 - NEAR.length;
  for (let ring = 0; ; ring++) {
    const r = 840 + ring * 330;
    const room = Math.floor((r * 6.283) / 345);
    if (k < room) {
      const a = (k / room) * Math.PI * 2 + ring * 0.22 + 0.4;
      return { x: Math.round(Math.cos(a) * r), z: Math.round(Math.sin(a) * r) };
    }
    k -= room;
  }
}
/** Half the size of the ground of an island (its coast lies inside). */
export const sizeOf = (n: number): { w: number; d: number; x: number; z: number } => (n <= 1 ? { w: 400, d: 460, x: -26, z: -4 } : { w: 330, d: 330, x: 0, z: 0 });

const made = new Map<number, Island>();
export function islandAt(n: number): Island {
  let is = made.get(n);
  if (is) return is;
  const { x, z } = islandSpot(n);
  const kinds: Readonly<Record<string, AreaKind>> = n <= 1 ? MAIN_AREAS : HOMES_AREAS;
  const data = n <= 1 ? MAIN_PLOTS : HOMES_PLOTS[planOf(n)]!;
  is = { n, x, z, areas: Object.entries(kinds).map(([letter, kind]) => areaOf(n, letter, kind, x, z, data[letter]!)) };
  made.set(n, is);
  return is;
}

const AREA_ID = /^i([1-9][0-9]{0,3})-([a-h])$/;
export function areaById(id: string): Area | null {
  const m = AREA_ID.exec(id);
  return m ? (islandAt(Number(m[1])).areas.find((a) => a.id === id) ?? null) : null;
}
export const plotAt = (area: string, no: number): Plot | null => areaById(area)?.plots[no - 1] ?? null;

/** How far the camera may go: the middle and the reach of everything that is open. */
export function reachOf(islands: number): { x0: number; x1: number; z0: number; z1: number; d: number } {
  let r = { x0: -170, x1: 124, z0: -190, z1: 180 };
  for (let n = 2; n <= islands; n++) {
    const s = islandSpot(n);
    r = { x0: Math.min(r.x0, s.x - HOMES_R + 20), x1: Math.max(r.x1, s.x + HOMES_R - 20), z0: Math.min(r.z0, s.z - HOMES_R + 20), z1: Math.max(r.z1, s.z + HOMES_R - 20) };
  }
  return { ...r, d: islands <= 1 ? 1050 : islands <= 9 ? 1700 : 2600 };
}
