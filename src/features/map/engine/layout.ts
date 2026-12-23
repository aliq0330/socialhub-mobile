/**
 * Where everything lies on the world map: the main island with the venues, its neighbourhoods, and the islands of homes that open one after another as
 * the plots run out. Plain numbers (x right, z towards the viewer, 1 = about 2.5 m); the server knows only the names and prices of the plots
 * (`land_areas`), so an island looks the same for everybody and nothing of it is downloaded.
 */
export interface Spot {
  x: number;
  z: number;
}
export interface VenueSpot extends Spot {
  id: string;
  ry: number;
  /** Half the ground it takes up (touch and camera). */
  size: number;
  /** Height its sign stands at. */
  top: number;
}

const venue = (id: string, x: number, z: number, top = 6, size = 9.5, ry = 0): VenueSpot => ({ id, x, z, ry, size, top });
export const VENUE_SPOTS: readonly VenueSpot[] = [
  venue('cinema-hall', -38, -13, 9.5),
  venue('cafe', -14, -12),
  venue('restaurant', 13, -12, 7.5),
  venue('shopping-mall', 36, -12, 7.5),
  venue('hotel-lobby', -38, 13, 12),
  venue('game-arcade', -15, 13, 8.5),
  venue('wedding-registry-office', 13, 13, 7),
  venue('courtroom', 36, 13, 7.5),
  venue('stadium', -72, -13, 11, 13),
  venue('concert-arena', -72, 15, 8.5, 10, 0.5),
  venue('park', -17, -36, 4, 12),
  venue('park-evening', 11, -36, 4, 10),
  venue('festival', 61, -12, 11.5),
  venue('nightclub', 60, 13, 8.5),
  venue('beach', 84, 0, 5, 11),
];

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
  { id: 'parks', x: -5, y: 3, z: -44, look: { x: -4, z: -36, d: 90 }, venues: ['park', 'park-evening'] },
  { id: 'coast', x: 76, y: 5, z: 4, look: { x: 70, z: 0, d: 105 }, venues: ['beach', 'festival', 'nightclub'] },
];

/** `town`: ordinary ground; `hill` and `sea` are the better places. */
export type AreaKind = 'town' | 'hill' | 'sea';
export interface Plot extends Spot {
  area: string;
  no: number;
  /** Turn of the plot: its front looks towards +z at 0. */
  ry: number;
}
export interface Area extends Spot {
  id: string;
  island: number;
  kind: AreaKind;
  plots: readonly Plot[];
}
export interface Island extends Spot {
  n: number;
  areas: readonly Area[];
}

/** Side of a plot. */
export const PLOT = 8;
type Row = readonly [x0: number, z: number, count: number, back: 0 | 1];

function areaOf(island: number, letter: 'a' | 'b' | 'c', kind: AreaKind, ox: number, oz: number, rows: readonly Row[]): Area {
  const id = `i${island}-${letter}`;
  const plots: Plot[] = [];
  for (const [x0, z, count, back] of rows) for (let i = 0; i < count; i++) plots.push({ area: id, no: plots.length + 1, x: ox + x0 + i * 9, z: oz + z, ry: back ? Math.PI : 0 });
  const xs = plots.map((p) => p.x);
  const zs = plots.map((p) => p.z);
  return { id, island, kind, plots, x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2 };
}

const NEAR: readonly Spot[] = [{ x: 214, z: -62 }, { x: -214, z: -62 }, { x: 214, z: 84 }, { x: -214, z: 84 }, { x: 78, z: -200 }, { x: -92, z: -200 }, { x: 78, z: 216 }, { x: -92, z: 216 }];
/** The middle of island n: 1 is the main island, then all around it, then in wider rings, without an end. */
export function islandSpot(n: number): Spot {
  if (n <= 1) return { x: 0, z: 0 };
  const near = NEAR[n - 2];
  if (near) return near;
  const k = n - 2 - NEAR.length;
  const ring = Math.floor(k / 14);
  const a = ((k % 14) / 14) * Math.PI * 2 + ring * 0.22;
  return { x: Math.round(Math.cos(a) * (420 + ring * 170)), z: Math.round(Math.sin(a) * (380 + ring * 160)) };
}

const made = new Map<number, Island>();
export function islandAt(n: number): Island {
  let is = made.get(n);
  if (is) return is;
  const { x, z } = islandSpot(n);
  const areas =
    n <= 1
      ? [
          areaOf(1, 'a', 'town', 0, 0, [[-53, 37, 6, 0], [-53, 49, 6, 1], [-53, 58, 6, 0]]),
          areaOf(1, 'b', 'hill', 0, 0, [[32, -35, 5, 1], [32, -47, 5, 0]]),
          areaOf(1, 'c', 'sea', 0, 0, [[8, 37, 6, 0], [8, 49, 6, 1], [8, 58, 6, 0]]),
        ]
      : [
          areaOf(n, 'a', 'town', x, z, [[-49, -20, 5, 0], [-49, -8, 5, 1], [-49, 8, 5, 0], [-49, 20, 5, 1]]),
          areaOf(n, 'b', 'town', x, z, [[13, -20, 5, 0], [13, -8, 5, 1], [13, 8, 5, 0], [13, 20, 5, 1]]),
          areaOf(n, 'c', 'sea', x, z, [[-27, -42, 7, 0], [-27, 42, 7, 1]]),
        ];
  is = { n, x, z, areas };
  made.set(n, is);
  return is;
}

const AREA_ID = /^i([1-9][0-9]{0,3})-([abc])$/;
export function areaById(id: string): Area | null {
  const m = AREA_ID.exec(id);
  return m ? (islandAt(Number(m[1])).areas.find((a) => a.id === id) ?? null) : null;
}
export const plotAt = (area: string, no: number): Plot | null => areaById(area)?.plots[no - 1] ?? null;

/** How far the camera may go: the middle and the reach of everything that is open. */
export function reachOf(islands: number): { x0: number; x1: number; z0: number; z1: number; d: number } {
  let r = { x0: -104, x1: 104, z0: -90, z1: 82 };
  for (let n = 2; n <= islands; n++) {
    const s = islandSpot(n);
    r = { x0: Math.min(r.x0, s.x - 30), x1: Math.max(r.x1, s.x + 30), z0: Math.min(r.z0, s.z - 30), z1: Math.max(r.z1, s.z + 30) };
  }
  return { ...r, d: islands <= 1 ? 720 : islands <= 9 ? 1150 : 1900 };
}
