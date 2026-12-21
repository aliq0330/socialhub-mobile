import type { TableMeld } from '../engine/melds.ts';
import type { TileId } from '../engine/tiles.ts';
import type { OnTable } from '../engine/types.ts';
import { RACK_COLS, RACK_SLOTS } from '../engine/assist.ts';
import { TILE_D } from './rackShape.ts';

/**
 * Where everything lies on the 3D table (docs/OKEY-3D.md, "the real-table layout"). Pure numbers in metres on the felt plane
 * (x right, z toward me, y up from the felt), so the picture is the same on every phone and is tested. Seats are relative to the
 * viewer like the 2D table: 0 = me (front), 1 = right, 2 = across, 3 = left.
 *
 * Opened melds: every player lays them in front of their own rack, rows parallel to that rack, tiles facing their owner, one meld per
 * row: the first next to the rack, each next one a row closer to the centre, aligned to the owner's left. The draw pile and the
 * indicator lie in the centre, the discards in the four corners (the discards of a seat lie in front of the NEXT seat).
 */
export const TABLE_WIDTH = 1.42;
/** Cell of a laid tile (the tile plus a hair of space) and the distance between meld rows. */
export const CELL_W = 0.036;
export const CELL_H = 0.052;
export const ROW_GAP = 0.058;
/** Tiles on the felt are drawn this much larger than the rack tiles, so they stay readable from my seat. */
export const FLAT_SCALE = 1.2;
/** Distance from the centre to the first meld row of a seat, and the x (owner's view) where melds start. */
export const MELD_D0 = 0.37;
export const MELD_X0 = -0.2;
/** Rows per column of melds; beyond it a second column starts to the right. */
export const MELD_ROWS = 5;
export const RACK_D = 0.63;
export const DISCARD_X = 0.55;
/** The two corners near me are pulled in a little so they stay above my rack; the far corners lie further out. */
export const DISCARD_Z_NEAR = 0.43;
export const DISCARD_Z_FAR = 0.5;

export type Rel = 0 | 1 | 2 | 3;
export const relOf = (seat: number, me: number): Rel => ((seat - me + 4) % 4) as Rel;

/** Rotation about y of a seat: what turns the viewer's frame into that seat's frame (the seat looks toward the centre). */
export function seatAngle(rel: Rel): number {
  return rel === 0 ? 0 : rel === 1 ? Math.PI / 2 : rel === 2 ? Math.PI : -Math.PI / 2;
}

/** A point in a seat's own frame (x = to the seat's right, z = toward the seat) turned into table coordinates. */
export function toTable(rel: Rel, x: number, z: number): { x: number; z: number } {
  const a = seatAngle(rel);
  const c = Math.cos(a);
  const s = Math.sin(a);
  const wx = x * c + z * s;
  const wz = -x * s + z * c;
  return { x: Math.abs(wx) < 1e-12 ? 0 : wx, z: Math.abs(wz) < 1e-12 ? 0 : wz };
}

/** A tile lying on the felt: centre, height of its centre above the felt, turn about y, face up or down. */
export interface FlatTile { id: TileId; x: number; y: number; z: number; yaw: number; up: boolean; stands: { color: number; value: number } | null }

export interface MeldPlace {
  id: number;
  owner: number;
  rel: Rel;
  tiles: FlatTile[];
  /** The owner-colour line under the meld (centre, length, turn). */
  strip: { x: number; z: number; w: number; yaw: number };
  /** The empty cells left and right of the meld (where an added tile would go). */
  ends: { left: { x: number; z: number }; right: { x: number; z: number } };
  /** Corners of the meld's area (for tap targets). */
  corners: { x: number; z: number }[];
  yaw: number;
}

/** One meld per row per owner, in the order they were laid (by id). */
export function placeMelds3d(melds: readonly OnTable[], me: number): MeldPlace[] {
  const out: MeldPlace[] = [];
  const bySeat = new Map<number, OnTable[]>();
  for (const m of [...melds].sort((a, b) => a.id - b.id)) {
    const list = bySeat.get(m.owner) ?? [];
    list.push(m);
    bySeat.set(m.owner, list);
  }
  for (const [owner, list] of bySeat) {
    const rel = relOf(owner, me);
    const yaw = seatAngle(rel);
    let colX = MELD_X0;
    let widest = 0;
    list.forEach((m, i) => {
      const row = i % MELD_ROWS;
      if (i > 0 && row === 0) { colX += widest + CELL_W; widest = 0; }
      const n = m.meld.tiles.length;
      widest = Math.max(widest, n * CELL_W);
      const z = MELD_D0 - row * ROW_GAP;
      const tiles: FlatTile[] = m.meld.tiles.map((s, k) => {
        const p = toTable(rel, colX + k * CELL_W + CELL_W / 2, z);
        return { id: s.id, x: p.x, y: TILE_D / 2, z: p.z, yaw, up: true, stands: s.wild ? { color: s.color, value: s.value } : null };
      });
      const sp = toTable(rel, colX + (n * CELL_W) / 2, z + CELL_H / 2 + 0.001);
      const left = toTable(rel, colX - CELL_W / 2, z);
      const right = toTable(rel, colX + n * CELL_W + CELL_W / 2, z);
      const corners = [
        toTable(rel, colX - CELL_W, z - CELL_H / 2),
        toTable(rel, colX + (n + 1) * CELL_W, z - CELL_H / 2),
        toTable(rel, colX + (n + 1) * CELL_W, z + CELL_H / 2),
        toTable(rel, colX - CELL_W, z + CELL_H / 2),
      ];
      out.push({ id: m.id, owner, rel, tiles, strip: { x: sp.x, z: sp.z, w: n * CELL_W, yaw }, ends: { left, right }, corners, yaw });
    });
  }
  return out;
}

/** Which end of a meld a tile goes to when the meld grows from `old` to `next` (the tile not in `old`). */
export function growthEnd(old: TableMeld, next: TableMeld): 'left' | 'right' {
  const had = new Set(old.tiles.map((s) => s.id));
  const i = next.tiles.findIndex((s) => !had.has(s.id));
  return i === 0 ? 'left' : 'right';
}

/** The corner where the discards of a seat lie (in front of the next seat): mine bottom right, right player's top right, and so on. */
export function discardSpot(rel: Rel): { x: number; z: number } {
  if (rel === 0) return { x: DISCARD_X, z: DISCARD_Z_NEAR };
  if (rel === 1) return { x: DISCARD_X, z: -DISCARD_Z_FAR };
  if (rel === 2) return { x: -DISCARD_X, z: -DISCARD_Z_FAR };
  return { x: -DISCARD_X, z: DISCARD_Z_NEAR };
}

/** At most this many discards are drawn per corner (the top one face up, the ones below slightly fanned). */
export const DISCARD_SHOWN = 4;

/** The discards of one seat: a small fanned stack, the newest on top, every tile face up and readable from my seat. */
export function discardTiles(pile: readonly TileId[], rel: Rel): FlatTile[] {
  const spot = discardSpot(rel);
  const shown = pile.slice(-DISCARD_SHOWN);
  return shown.map((id, i) => {
    const k = i - (shown.length - 1);
    return { id, x: spot.x + k * 0.004 * (spot.x > 0 ? 1 : -1), y: TILE_D / 2 + i * TILE_D, z: spot.z + k * 0.006, yaw: (rel % 2 === 0 ? 0.06 : -0.06) * (i % 2 ? 1 : -1), up: true, stands: null };
  });
}

export const PILE_SPOT = { x: -0.05, z: 0 };
export const INDICATOR_SPOT = { x: 0.04, z: 0.005 };
/** Face-down tiles drawn for the draw pile: one per four tiles, in two stacks, at most 12. */
export function pileTiles(count: number): { x: number; y: number; z: number; yaw: number }[] {
  const n = count <= 0 ? 0 : Math.min(12, Math.max(1, Math.ceil(count / 4)));
  const out: { x: number; y: number; z: number; yaw: number }[] = [];
  for (let i = 0; i < n; i++) {
    const stack = i % 2;
    const level = Math.floor(i / 2);
    out.push({ x: PILE_SPOT.x + (stack ? -0.019 : 0.019), y: TILE_D / 2 + level * TILE_D, z: PILE_SPOT.z + (stack ? 0.0005 : -0.0005), yaw: 0.02 * level + (stack ? 0.01 : -0.01) });
  }
  return out;
}

/** Height of the draw pile (top of the stack above the felt): where its count label sits. */
export function pileTop(count: number): number {
  const n = pileTiles(count).length;
  return Math.ceil(n / 2) * TILE_D;
}

/** A rack around the table: centre on the felt and turn about y. Mine is not here (it is fixed to the camera). */
export function rackSpot(rel: Rel): { x: number; z: number; yaw: number } {
  const p = toTable(rel, 0, RACK_D);
  return { x: p.x, z: p.z, yaw: seatAngle(rel) };
}

/** Rack slots of an opponent's hidden tiles: filled from the left, alternating rows, like a real player keeps them. */
export function hiddenSlots(count: number): number[] {
  const n = Math.max(0, Math.min(RACK_SLOTS, count));
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const row = i % 2;
    const col = Math.floor(i / 2);
    out.push(row * RACK_COLS + col);
  }
  return out;
}

/**
 * The camera: above my seat, looking down at the table, close like a player leaning in. The picture fills the whole screen; the table's
 * near edge goes on behind my rack and the far rack may be cut by the top of the screen. What must be seen is framed between two lines
 * (screen points from the top): `top` (the top bar) and `near` (just above my seat plate): my meld rows and the two near corners stay
 * above `near`, the far player's first meld row and the far corners below `top`. The camera tilt is fixed (`CAMERA_PITCH`); the field
 * of view and a vertical shift of the picture centre (a view offset) are solved so both lines hold. If the width does not fit, the
 * picture zooms out keeping the near line.
 */
export const CAMERA_PITCH = 40;
export const NEAR_POINTS: readonly (readonly [number, number, number])[] = [[-0.58, 0, 0.46], [0.58, 0, 0.46], [0, 0, 0.41]];
export const FAR_POINTS: readonly (readonly [number, number, number])[] = [[0, 0, -0.42], [-0.55, 0.01, -0.52], [0.55, 0.01, -0.52]];
const CAM_DIST = 1.55;

export interface CameraPlan {
  position: [number, number, number];
  target: [number, number, number];
  /** Vertical field of view and aspect of the virtual picture; the screen shows rows `offsetY .. offsetY + height` of it. */
  fov: number;
  aspect: number;
  fullHeight: number;
  offsetY: number;
}

/** Tangent-space position of a point seen from the camera at `pitch` aimed at the table centre (x right, y up). */
export function tangentOf(pitch: number, p: readonly [number, number, number]): { x: number; y: number } {
  const cy = Math.sin(pitch) * CAM_DIST;
  const cz = Math.cos(pitch) * CAM_DIST;
  const dy = p[1] - cy;
  const dz = p[2] - cz;
  const fwd = -Math.sin(pitch) * dy - Math.cos(pitch) * dz;
  return { x: p[0] / fwd, y: (Math.cos(pitch) * dy - Math.sin(pitch) * dz) / fwd };
}

/** Screen row (points from the top) where a point lands with a plan (for tests and touch targets). */
export function screenRow(plan: CameraPlan, height: number, pitch: number, p: readonly [number, number, number]): number {
  const t = tangentOf(pitch, p).y;
  const h = Math.tan((plan.fov * Math.PI) / 360) * (height / plan.fullHeight);
  const c = (plan.fullHeight / 2 - plan.offsetY) / height;
  return (c - t / (2 * h)) * height;
}

export function planCamera(width: number, height: number, lines: { top: number; near: number }, pitchDeg = CAMERA_PITCH): CameraPlan {
  const pitch = (pitchDeg * Math.PI) / 180;
  const sTop = lines.top / height;
  const sNear = Math.max(sTop + 0.2, lines.near / height);
  const tn = Math.min(...NEAR_POINTS.map((p) => tangentOf(pitch, p).y));
  const tf = Math.max(...FAR_POINTS.map((p) => tangentOf(pitch, p).y));
  const xm = Math.max(...[...NEAR_POINTS, ...FAR_POINTS].map((p) => Math.abs(tangentOf(pitch, p).x)));
  const aspect = width / height;
  // h = tan of half the screen's vertical view; c = where the picture centre sits (fraction of the screen from the top)
  const h = Math.max((tf - tn) / (2 * (sNear - sTop)), xm / (aspect * 0.96));
  const c = sNear + tn / (2 * h);
  const fullHeight = 2 * Math.max(c, 1 - c) * height;
  const offsetY = fullHeight / 2 - c * height;
  const fov = 2 * Math.atan(h * (fullHeight / height)) * (180 / Math.PI);
  return { position: [0, Math.sin(pitch) * CAM_DIST, Math.cos(pitch) * CAM_DIST], target: [0, 0, 0], fov, aspect: width / fullHeight, fullHeight, offsetY };
}
