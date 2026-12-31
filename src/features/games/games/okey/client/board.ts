import type { TableMeld } from '../engine/melds.ts';
import { printedFace } from '../engine/tiles.ts';
import type { TileId } from '../engine/tiles.ts';
import type { OnTable } from '../engine/types.ts';
import { GRID_COLS, GRID_ROWS, growthCol, placeMelds, placePairs } from './meldGrid.ts';
import type { GridPlan, Rect } from './tableLayout.ts';

/** One tile laid on the 101 cloth and the place it fills, in screen points. `face` is what is printed on it, whatever it stands for: a tile never
 * changes its look on the cloth. null = a false okey (the star); `okey` = the real okey (golden). */
export interface BoardTile { id: TileId; meld: number; owner: number; rect: Rect; face: { color: number; value: number } | null; okey: boolean }
/** One group: its place (for a tap) and the line in its owner's colour under it. */
export interface BoardMeld { id: number; owner: number; rect: Rect }
export interface Board { tiles: BoardTile[]; melds: BoardMeld[]; aims: { id: number; tile?: TileId; rect: Rect }[] }
/** A tile that fits a group: what the group would become. */
export interface Aim { id: number; next: TableMeld; tile?: TileId }

/**
 * The 101 cloth as a picture: where every laid tile lies (`meldGrid.ts` gives the order the owner asked for: column = number, one group a
 * row, 13 rows, then the second half; pairs far right).
 */
export function boardOf(melds: readonly OnTable[], g: GridPlan, aims: readonly Aim[] = []): Board {
  const byId = new Map(melds.map((m) => [m.id, m] as const));
  const out: Board = { tiles: [], melds: [], aims: [] };
  // one place is shown once, however many of my tiles fit it
  const aim = (a: Aim, x: number, y: number) => { if (!out.aims.some((o) => o.rect.x === x && o.rect.y === y)) out.aims.push({ id: a.id, ...(a.tile === undefined ? {} : { tile: a.tile }), rect: { x, y, w: g.cellW, h: g.cellH } }); };
  const put = (m: OnTable, x: number, y: number) => {
    m.meld.tiles.forEach((s, k) => out.tiles.push({ id: s.id, meld: m.id, owner: m.owner, rect: { x: x + k * g.cellW, y, w: g.cellW, h: g.cellH }, face: printedFace(s.id), okey: s.wild }));
    // the place of an okey the chosen tile can take
    for (const a of aims) if (a.id === m.id && a.next.tiles.length === m.meld.tiles.length) aim(a, x + a.next.tiles.findIndex((s, k) => s.id !== m.meld.tiles[k]?.id) * g.cellW, y);
    out.melds.push({ id: m.id, owner: m.owner, rect: { x, y, w: g.cellW * m.meld.tiles.length, h: g.cellH } });
  };
  for (const p of placeMelds(melds)) {
    const m = byId.get(p.id);
    if (!m) continue;
    const lane = g.laneX[p.lane as 0 | 1];
    const y = g.y + p.row * g.cellH;
    put(m, lane + (p.col - 1) * g.cellW, y);
    for (const a of aims) if (a.id === p.id && a.next.tiles.length > m.meld.tiles.length) aim(a, lane + (growthCol(m.meld, a.next) - 1) * g.cellW, y);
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

/** How far beside a place a finger may let go: the cells are smaller than a fingertip. */
const REACH = 26;
/** Where a tile let go at a point of the screen goes: the nearest place where it fits, else the group right under it (which does not take it), else nowhere. */
export function dropTarget(board: Board, at: { x: number; y: number }): { id: number; rect: Rect; fits: boolean } | null {
  let best: { id: number; rect: Rect; fits: boolean } | null = null;
  let near = Infinity;
  for (const a of board.aims) {
    const dx = Math.abs(at.x - a.rect.x - a.rect.w / 2);
    const dy = Math.abs(at.y - a.rect.y - a.rect.h / 2);
    if (dx > Math.max(REACH, a.rect.w) || dy > Math.max(REACH, a.rect.h) || Math.hypot(dx, dy) >= near) continue;
    near = Math.hypot(dx, dy);
    best = { id: a.id, rect: a.rect, fits: true };
  }
  if (best) return best;
  const under = board.melds.find(({ rect: r }) => at.x >= r.x && at.x < r.x + r.w && at.y >= r.y && at.y < r.y + r.h);
  return under ? { id: under.id, rect: under.rect, fits: false } : null;
}
