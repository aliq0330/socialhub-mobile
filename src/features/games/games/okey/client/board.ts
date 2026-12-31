import type { TableMeld } from '../engine/melds.ts';
import type { TileId } from '../engine/tiles.ts';
import type { OnTable } from '../engine/types.ts';
import { GRID_COLS, GRID_ROWS, growthCol, placeMelds, placePairs } from './meldGrid.ts';
import type { GridPlan, Rect } from './tableLayout.ts';

/** One tile laid on the 101 cloth and the place it fills, in screen points. `face` is what the grid shows; null = an okey standing in (a golden star). */
export interface BoardTile { id: TileId; meld: number; owner: number; rect: Rect; face: { color: number; value: number } | null }
/** One group: its place (for a tap) and the line in its owner's colour under it. */
export interface BoardMeld { id: number; owner: number; rect: Rect }
export interface Board { tiles: BoardTile[]; melds: BoardMeld[]; aims: { id: number; rect: Rect }[] }

/**
 * The 101 cloth as a picture: where every laid tile lies (`meldGrid.ts` gives the order the owner asked for: column = number, one group a
 * row, 13 rows, then the second half; pairs far right). The flat table draws it as it is, the 3D table puts its tiles under the same places.
 */
export function boardOf(melds: readonly OnTable[], g: GridPlan, aims: readonly { id: number; next: TableMeld }[] = []): Board {
  const byId = new Map(melds.map((m) => [m.id, m] as const));
  const out: Board = { tiles: [], melds: [], aims: [] };
  const put = (m: OnTable, x: number, y: number) => {
    m.meld.tiles.forEach((s, k) => out.tiles.push({ id: s.id, meld: m.id, owner: m.owner, rect: { x: x + k * g.cellW, y, w: g.cellW, h: g.cellH }, face: s.wild ? null : { color: s.color, value: s.value } }));
    out.melds.push({ id: m.id, owner: m.owner, rect: { x, y, w: g.cellW * m.meld.tiles.length, h: g.cellH } });
  };
  for (const p of placeMelds(melds)) {
    const m = byId.get(p.id);
    if (!m) continue;
    const lane = g.laneX[p.lane as 0 | 1];
    const y = g.y + p.row * g.cellH;
    put(m, lane + (p.col - 1) * g.cellW, y);
    const next = aims.find((a) => a.id === p.id)?.next;
    if (next) out.aims.push({ id: p.id, rect: { x: lane + (growthCol(m.meld, next) - 1) * g.cellW, y, w: g.cellW, h: g.cellH } });
  }
  for (const p of placePairs(melds)) {
    const m = byId.get(p.id);
    if (m) put(m, g.pairX[p.lane as 0 | 1 | 2], g.y + p.row * g.cellH);
  }
  return out;
}

/** The five fields of the cloth: the two halves and the three for pairs. */
export function boardFields(g: GridPlan): { rect: Rect; cols: number }[] {
  const h = g.cellH * GRID_ROWS;
  return [
    ...g.laneX.map((x) => ({ rect: { x, y: g.y, w: g.cellW * GRID_COLS, h }, cols: GRID_COLS })),
    ...g.pairX.map((x) => ({ rect: { x, y: g.y, w: g.cellW * 2, h }, cols: 2 })),
  ];
}
