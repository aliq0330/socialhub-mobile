import type { Okey, TileId } from '../engine/tiles.ts';
import { isFalseOkey, isWild, printedFace } from '../engine/tiles.ts';

/**
 * The tile-face atlas of the 3D table (`assets/okey/tiles_atlas.png`, made by `tools/okey/build_okey3d_assets.py`). Cells are
 * 128 x 184 pixels, 16 per row, in a 2048 x 2576 picture. Cell = style * 53 + face: face = colour * 13 + (number - 1), 52 = the
 * false okey's star; style 0 = a dot in the number's colour, 1 = golden (the real okey), 2 = red bullseye ("işlek"). After the 159 faces
 * come a cell of tile side colour, the back of a tile, and the 53 faces of the tiles laid on the 101 cloth (a large number, no dot; the
 * last is the golden star of an okey standing in). Keep in step with the build script.
 */
export const ATLAS_W = 2048;
export const ATLAS_H = 2576;
export const ATLAS_COLS = 16;
export const CELL_W = 128;
export const CELL_H = 184;
export const FACES = 53;
export const STAR_FACE = 52;
export const SIDE_CELL = FACES * 3;
export const BACK_CELL = SIDE_CELL + 1;
export const LAID_CELL = BACK_CELL + 1;

export type Ring = 0 | 1 | 2;

/** Size of one cell in texture units (0..1). */
export const CELL_UV = { w: CELL_W / ATLAS_W, h: CELL_H / ATLAS_H };

/** Face index (0..52) a tile shows: its print, the star of the false okey. */
export function faceIndex(id: TileId): number {
  if (isFalseOkey(id)) return STAR_FACE;
  const f = printedFace(id);
  if (!f) return STAR_FACE;
  return f.color * 13 + (f.value - 1);
}

/** The atlas cell of a tile in the rack, in a corner or as the indicator. */
export function tileCell(id: TileId, okey: Okey, opts: { islek?: boolean } = {}): number {
  const ring: Ring = opts.islek ? 2 : isWild(id, okey) ? 1 : 0;
  return ring * FACES + faceIndex(id);
}

/** The cell of a tile laid on the 101 cloth: the number it counts as, or the golden star of an okey standing in. Where the cells of the cloth are `tall` (a tablet) a laid tile has the shape and the face of any other tile. */
export function laidCell(face: { color: number; value: number } | null, tall = false): number {
  const first = tall ? (face ? 0 : FACES) : LAID_CELL;
  return first + (face ? face.color * 13 + (face.value - 1) : STAR_FACE);
}

/** Top-left corner of a cell in texture units, with the origin at the picture's top-left (the texture is uploaded with flipY off). */
export function cellOrigin(cell: number): { u: number; v: number } {
  return { u: ((cell % ATLAS_COLS) * CELL_W) / ATLAS_W, v: (Math.floor(cell / ATLAS_COLS) * CELL_H) / ATLAS_H };
}
