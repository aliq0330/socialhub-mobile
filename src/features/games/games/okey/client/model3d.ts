import { boardOf } from './board.ts';
import type { Rel, TableLayout } from './tableLayout.ts';
import { TILE_T, onPlane, tileOn, type Table3 } from './view3d.ts';
import type { Okey, TileId } from '../engine/tiles.ts';
import { isWild, printedFace } from '../engine/tiles.ts';
import type { PlayerView } from '../engine/view.ts';

/** Cells of `assets/okey/faces.png`, 16 a row (`tools/okey/build_faces.py`): numbers with a paw, and from `LARGE` on the large ones for the cloth. */
export const CELLS = 16;
const LARGE = CELLS;
const STAR = 13;
export const PAW_CELL = LARGE + 14;

/** One tile of the scene. `ink`: the colour of its print, a tile colour or `back` (face down in the pile), `plain` (a turned okey on the cloth, white with a paw), `hidden` (the others' tiles: nothing is printed). */
export interface Tile3 {
  key: string;
  x: number; z: number; /** Its lower side over the cloth. */ y: number;
  size: number;
  cell: number; ink: 0 | 1 | 2 | 3 | 'back' | 'plain' | 'hidden';
  gold: boolean;
  /** Whose group it lies in: the colour of its lower half. */
  owner?: number;
  /** Stands on a rack: where it looks. */
  yaw?: number;
  /** Who it comes from, when it is new on the table. */
  from?: Rel;
}

const inkOf = (id: TileId): 0 | 1 | 2 | 3 => printedFace(id)?.color ?? 1;
const numberOf = (id: TileId): number => { const f = printedFace(id); return f ? f.value - 1 : STAR; };

/** How high a tile of a far rack stands, and how large it is. */
export const RACK_TILE = 0.86;
export const RACK_Y = 0.78;
/** At most so many tiles are shown on a far rack: as many as a real one holds side by side. */
const SHOWN = 16;

/** Everything that lies on the table, for the scene. `hidden`: tiles that are on their way over the picture (an opening) or in the hand (a tile being drawn). */
export function tiles3(t: Table3, flat: TableLayout, view: PlayerView, o: { hidden?: ReadonlySet<number>; /** Tiles that have flown over the picture: they are simply there. */ landed?: ReadonlySet<number>; lifted?: TileId | null } = {}): Tile3[] {
  const out: Tile3[] = [];
  const okey: Okey = view.okey;
  const relOf = (seat: number): Rel => ((seat - view.seat + 4) % 4) as Rel;
  // mine come from my finger, not from the scene
  const comes = (id: TileId, rel: Rel) => (rel === 0 || o.landed?.has(id) ? {} : { from: rel });
  if (flat.grid) {
    for (const b of boardOf(view.melds, flat.grid).tiles) {
      if (o.hidden?.has(b.id)) continue;
      const at = onPlane(t.plane, b.rect.x + b.rect.w / 2, b.rect.y + b.rect.h / 2);
      out.push({ key: `t${b.id}`, ...at, y: 0, size: 0.955, cell: b.okey ? PAW_CELL : LARGE + numberOf(b.id), ink: b.okey ? 'plain' : inkOf(b.id), gold: false, owner: b.owner, ...comes(b.id, relOf(b.owner)) });
    }
  }
  const thick = TILE_T * 0.62;
  const shown = flat.grid ? 1 : 3;
  for (const rel of [0, 1, 2, 3] as const) {
    const pile = (view.discards[(view.seat + rel) % 4] ?? []).filter((id) => id !== o.lifted).slice(-shown);
    const p = tileOn(t, flat.discard[rel]);
    const side = rel === 2 || rel === 3 ? -1 : 1;
    pile.forEach((id, i) => {
      const k = pile.length - 1 - i;
      out.push({ key: `t${id}`, x: p.x + side * k * p.size * 0.24, z: p.z, y: i * p.size * thick * 0.5, size: p.size, cell: numberOf(id), ink: inkOf(id), gold: isWild(id, okey), ...comes(id, rel) });
    });
  }
  const sign = tileOn(t, flat.indicator);
  out.push({ key: 'sign', ...sign, y: 0, cell: numberOf(view.indicator), ink: inkOf(view.indicator), gold: false });
  const stack = tileOn(t, flat.pile);
  const high = Math.min(4, Math.ceil(view.pileCount / 5));
  for (let i = 0; i < high; i++) out.push({ key: `p${i}`, ...stack, y: i * stack.size * thick * 0.55, cell: PAW_CELL, ink: 'back', gold: false });
  if (t.racks) {
    for (const rel of [1, 2, 3] as const) {
      const r = t.racks[rel];
      const n = Math.min(SHOWN, view.counts[(view.seat + rel) % 4] ?? 0);
      const step = Math.min(RACK_TILE * 1.05, (r.long - 0.8) / Math.max(1, n));
      for (let i = 0; i < n; i++) {
        const along = (i - (n - 1) / 2) * step;
        out.push({ key: `r${rel}:${i}`, x: r.x + Math.cos(r.yaw) * along, z: r.z - Math.sin(r.yaw) * along, y: RACK_Y, size: step / 1.05, cell: PAW_CELL, ink: 'hidden', gold: false, yaw: r.yaw });
      }
    }
  }
  return out;
}
