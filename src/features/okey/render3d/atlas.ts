import type { Okey, TileId } from '../engine/tiles.ts';
import { isFalseOkey, isWild, printedFace } from '../engine/tiles.ts';

/**
 * The tile-face atlas of the 3D table (`assets/okey/tiles_atlas.png`, made by `tools/okey/build_okey3d_assets.py`). Cells are
 * 128 x 184 pixels, 16 per row, in a 2048 x 2048 picture. Cell = ring * 53 + face: face = colour * 13 + (number - 1), 52 = the
 * false okey's star; ring 0 = plain ring, 1 = filled red ring (the real okey), 2 = red bullseye ("işlek"). After the 159 faces come
 * one cell of tile side colour and one of tile back colour. Keep in step with the build script.
 */
export const ATLAS_SIZE = 2048;
export const ATLAS_COLS = 16;
export const CELL_W = 128;
export const CELL_H = 184;
export const FACES = 53;
export const STAR_FACE = 52;
export const SIDE_CELL = FACES * 3;
export const BACK_CELL = SIDE_CELL + 1;

export type Ring = 0 | 1 | 2;

/** Size of one cell in texture units (0..1). */
export const CELL_UV = { w: CELL_W / ATLAS_SIZE, h: CELL_H / ATLAS_SIZE };

/** Face index (0..52) a tile shows: what it stands for in a meld when given, otherwise its print; the false okey always shows its star. */
export function faceIndex(id: TileId, stands?: { color: number; value: number } | null): number {
  if (isFalseOkey(id)) return STAR_FACE;
  const f = stands ?? printedFace(id);
  if (!f) return STAR_FACE;
  return f.color * 13 + (f.value - 1);
}

/** The atlas cell of a tile as drawn on the table or in the rack. */
export function tileCell(id: TileId, okey: Okey, opts: { stands?: { color: number; value: number } | null; islek?: boolean } = {}): number {
  const ring: Ring = opts.islek ? 2 : isWild(id, okey) ? 1 : 0;
  return ring * FACES + faceIndex(id, opts.stands ?? null);
}

/** Top-left corner of a cell in texture units, with the origin at the picture's top-left (the texture is uploaded with flipY off). */
export function cellOrigin(cell: number): { u: number; v: number } {
  return { u: ((cell % ATLAS_COLS) * CELL_W) / ATLAS_SIZE, v: (Math.floor(cell / ATLAS_COLS) * CELL_H) / ATLAS_SIZE };
}

/** Centre of a cell (used for the plain side and back colours). */
export function cellCentre(cell: number): { u: number; v: number } {
  const o = cellOrigin(cell);
  return { u: o.u + CELL_UV.w / 2, v: o.v + CELL_UV.h / 2 };
}
