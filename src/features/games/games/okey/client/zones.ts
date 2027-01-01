import { PAIR_LANES } from './meldGrid.ts';
import type { Rect, TableLayout } from './tableLayout.ts';

/** The two wide places at the sides of the table a tile can be let go over: out on my right, or back to the player on my left. */
export type Zone = 'throw' | 'back';

/** How far beside a zone the middle of a tile still counts: the finger covers the line. */
const REACH = 12;

/** The zone as it is shown while a tile is in the hand: the whole column beside the cloth, above the rack. */
export function zoneRect(L: TableLayout, zone: Zone): Rect | null {
  const g = L.grid;
  const top = g ? g.y - 2 : L.menu.y + L.menu.h + 6;
  const h = L.rack.y - 5 - top;
  if (zone === 'throw') {
    const x = g ? g.pairX[0] + g.cellW * PAIR_LANES * 2 + 4 : L.discard[0].x - 16;
    return { x, y: top, w: L.width - 4 - x, h };
  }
  return g ? { x: 4, y: top, w: g.laneX[0] - 8, h } : null;
}

/** Where a tile is let go: in a zone, or null for the cloth and everything else (it goes home then, nothing is thrown by accident). `back`: I hold a tile from the left. */
export function zoneAt(L: TableLayout, at: { x: number; y: number }, back: boolean, reach = REACH): Zone | null {
  if (at.y > L.rack.y) return null;
  const out = zoneRect(L, 'throw') as Rect;
  if (at.x >= out.x - reach) return 'throw';
  const home = back ? zoneRect(L, 'back') : null;
  return home && at.x <= home.x + home.w + reach ? 'back' : null;
}
