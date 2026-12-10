/**
 * Pure helpers for the skin and eye details drawn by the runtime shaders: where freckles may appear, where a short haircut
 * shades the scalp, and the iris layout of the eye pictures. Relative `.ts` imports only (runs under `node --test`).
 */
import { dilateMask } from './wardrobe.ts';

/** Hair styles too sparse to hide the scalp: the skin under them is tinted with the hair colour (`scalpMask`). */
export const SCALP_SHADE_HAIR: ReadonlySet<string> = new Set(['hair_buzz', 'hair_cornrows']);

/** How strongly the hair colour shades the scalp under a `SCALP_SHADE_HAIR` style (0–1). */
export const SCALP_SHADE = 0.85;

/** How strongly the beard colour shades the skin under any beard (0–1): the cut-out cards alone looked thin at the edges. */
export const BEARD_SHADE = 0.45;

/**
 * Iris centres and radius in the eye pictures' UV space (0–1, glTF orientation), measured by tools/avatar-creator/derive_eyes.py
 * from the MakeHuman eye textures: iris A sits where u > v, iris B where u <= v.
 */
export const IRIS_UV = { a: [0.7047, 0.2987], b: [0.2909, 0.7061], radius: 0.12 } as const;

/** Iris size slider (-1..1) to the iris scale used by the eye shader: 0.8x .. 1.25x. */
export function irisScale(irisSize: number): number {
  const v = Math.max(-1, Math.min(1, irisSize));
  return v >= 0 ? 1 + 0.25 * v : 1 + 0.2 * v;
}

/**
 * Per body vertex weight (0–1) of the face, neck and shoulders, where freckles show: 0 below ~80 % of the height,
 * 1 above ~86 %, smooth between. `positions` are the body's rest positions (y up, feet at 0).
 */
export function freckleRegion(positions: ArrayLike<number>, height: number): Float32Array {
  const n = Math.floor(positions.length / 3);
  const out = new Float32Array(n);
  const lo = height * 0.8;
  const hi = height * 0.86;
  for (let v = 0; v < n; v++) {
    const y = positions[v * 3 + 1]!;
    const t = Math.max(0, Math.min(1, (y - lo) / (hi - lo)));
    out[v] = t * t * (3 - 2 * t);
  }
  return out;
}

/**
 * Per body vertex scalp weight (0–1) under a hair item: 1 for the body vertices the hair is bound to (`bindIndex`, four per
 * hair vertex, `bindWeight` > 0), 0.5 for one ring around them so the shade fades out at the hairline.
 */
export function scalpMask(bindIndex: ArrayLike<number>, bindWeight: ArrayLike<number>, vertexCount: number, bodyTriangles: ArrayLike<number>): Float32Array {
  const core = new Uint8Array(vertexCount);
  for (let i = 0; i < bindIndex.length; i++) {
    const b = bindIndex[i]!;
    if (bindWeight[i]! > 0 && b < vertexCount) core[b] = 1;
  }
  const ring = dilateMask(core, bodyTriangles, 1);
  const out = new Float32Array(vertexCount);
  for (let v = 0; v < vertexCount; v++) out[v] = core[v] ? 1 : ring[v] ? 0.5 : 0;
  return out;
}
