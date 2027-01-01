import { boardOf } from './board.ts';
import { slotSpot } from './rackModel.ts';
import type { Rect, Rel, TableLayout } from './tableLayout.ts';
import type { Rack } from '../engine/assist.ts';
import type { OnTable } from '../engine/types.ts';

/** ms between two groups, and between two tiles of one. */
const GROUP_MS = 420;
const TILE_MS = 70;
/** All groups have started by then, however many there are. */
const LONGEST_MS = 2000;

export interface OpeningPlan { flights: { id: number; from: { x: number; y: number }; to: Rect; delay: number }[]; melds: { rect: Rect; delay: number }[]; /** When the last tile lies, ms. */ ends: number }

/** How freshly laid groups come to the cloth: my tiles from their places on the rack, the others' from their bar; one group after the other, `fly` ms each tile. */
export function planOpening(L: TableLayout, all: readonly OnTable[], fresh: readonly OnTable[], rack: Rack, rel: Rel, fly: number): OpeningPlan | null {
  if (!L.grid || fresh.length === 0) return null;
  const board = boardOf(all, L.grid);
  const step = Math.min(GROUP_MS, LONGEST_MS / fresh.length);
  const bar = L.names?.[rel] ?? L.rack;
  const out: OpeningPlan = { flights: [], melds: [], ends: 0 };
  fresh.forEach((m, k) => {
    const tiles = board.tiles.filter((t) => t.meld === m.id);
    tiles.forEach((t, i) => {
      const slot = rel === 0 ? rack.indexOf(t.id) : -1;
      const p = slot < 0 ? null : slotSpot(L.metrics, slot);
      const from = p ? { x: L.rack.x + p.x, y: L.rack.y + p.y } : { x: bar.x + bar.w / 2 - L.metrics.tileW / 2, y: bar.y + bar.h / 2 - L.metrics.tileH / 2 };
      out.flights.push({ id: t.id, from, to: t.rect, delay: k * step + i * TILE_MS });
    });
    const lies = k * step + (tiles.length - 1) * TILE_MS + fly;
    const at = board.melds.find((x) => x.id === m.id);
    if (at) out.melds.push({ rect: at.rect, delay: lies });
    out.ends = Math.max(out.ends, lies);
  });
  return out;
}
