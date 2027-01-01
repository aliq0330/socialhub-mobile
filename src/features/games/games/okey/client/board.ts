import type { TableMeld } from '../engine/melds.ts';
import { printedFace } from '../engine/tiles.ts';
import type { TileId } from '../engine/tiles.ts';
import type { OnTable } from '../engine/types.ts';
import { GRID_COLS, GRID_ROWS, growthCol, placeMelds, placePairs } from './meldGrid.ts';
import type { GridPlan, Rect } from './tableLayout.ts';

/** One tile laid on the 101 cloth and the place it fills, in screen points. `face` is what is printed on it, whatever it stands for: a tile never
 * changes its look on the cloth. null = a false okey (the star); `okey` = the real okey (face down). */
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
  if (g.seen) for (const x of [...out.tiles, ...out.melds, ...out.aims]) x.rect = g.seen(x.rect);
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

/** How far round a group a finger may let go, in points: about a tile and a half, the cells are smaller than a fingertip. */
const REACH = 36;
export interface Drop { id: number; /** The place the tile would take (or the group that does not take it). */ rect: Rect; fits: boolean; /** The group with that place: the wide area that counts. */ around: Rect }
const union = (a: Rect, b: Rect): Rect => { const x = Math.min(a.x, b.x); const y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; };
const gap = (v: number, from: number, to: number): number => Math.max(from - v, 0, v - to);
/** The groups that take the tile in question with the places beside them, once each: shown as wide green areas. */
export function aroundAims(board: Board): Rect[] {
  const out = new Map<number, Rect>();
  for (const a of board.aims) { const meld = out.get(a.id) ?? board.melds.find((m) => m.id === a.id)?.rect; out.set(a.id, meld ? union(meld, a.rect) : a.rect); }
  return [...out.values()];
}
/** Where a tile let go at a point of the screen goes: of the groups it fits and that are near enough the one whose place is nearest, else the group right under it (which does not take it), else nowhere. */
export function dropTarget(board: Board, at: { x: number; y: number }): Drop | null {
  let best: Drop | null = null;
  let near = Infinity;
  for (const a of board.aims) {
    const meld = board.melds.find((m) => m.id === a.id);
    const around = meld ? union(meld.rect, a.rect) : a.rect;
    if (Math.hypot(gap(at.x, around.x, around.x + around.w), gap(at.y, around.y, around.y + around.h)) > REACH) continue;
    const d = Math.hypot(at.x - a.rect.x - a.rect.w / 2, at.y - a.rect.y - a.rect.h / 2);
    if (d >= near) continue;
    near = d;
    best = { id: a.id, rect: a.rect, fits: true, around };
  }
  if (best) return best;
  const under = board.melds.find(({ rect: r }) => at.x >= r.x && at.x < r.x + r.w && at.y >= r.y && at.y < r.y + r.h);
  return under ? { id: under.id, rect: under.rect, fits: false, around: under.rect } : null;
}
