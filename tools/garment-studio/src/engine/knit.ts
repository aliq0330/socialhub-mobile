/**
 * A rib-knit picture (knit columns of V stitches between recessed purl columns), as base colour and normal map, both tiling
 * without a seam in u and v. Ported from `tools/avatars/fit_garment.py` (knit_pictures): one picture covers 4.8 x 4.8 cm, 6 rib
 * columns and 8 stitch rows.
 */
import { rng } from './mesh.ts';

export const KNIT_TILE_M = 0.048;
const COLUMNS = 6, ROWS = 8;

function rollBlur(a: Float64Array, size: number, r: number): Float64Array {
  let out = a;
  for (let it = 0; it < r; it += 1) {
    const next = new Float64Array(out.length);
    for (let i = 0; i < size; i += 1) for (let j = 0; j < size; j += 1) {
      const c = out[i * size + j]!;
      const up = out[((i + size - 1) % size) * size + j]!, dn = out[((i + 1) % size) * size + j]!;
      const lf = out[i * size + ((j + size - 1) % size)]!, rt = out[i * size + ((j + 1) % size)]!;
      next[i * size + j] = (c * 4 + up + dn + lf + rt) / 8;
    }
    out = next;
  }
  return out;
}

function gauss(random: () => number): number {
  const u = Math.max(random(), 1e-12), v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** RGBA pixels (size x size) of the base colour and the normal map. */
export function knitPictures(colour: readonly number[], size = 512, seed = 3): { base: Uint8ClampedArray; normal: Uint8ClampedArray } {
  const random = rng(seed);
  const colW = (KNIT_TILE_M * 1000) / COLUMNS;
  const rowH = (KNIT_TILE_M * 1000) / ROWS;
  const knitShare = 0.8;
  const a = (30 * Math.PI) / 180;
  const sa = Math.sin(a), ca = Math.cos(a);
  let h: Float64Array = new Float64Array(size * size);
  for (let i = 0; i < size; i += 1) {
    const v = i / size;
    const rv = v * ROWS;
    const fy = rv - Math.floor(rv);
    for (let j = 0; j < size; j += 1) {
      const u = j / size;
      const cu = u * COLUMNS;
      const fx = cu - Math.floor(cu);
      let val = 0;
      if (fx < knitShare) {
        const xmm = (fx / knitShare - 0.5) * colW * knitShare;
        for (const dyRow of [-1, 0, 1]) {
          const ymm = -(fy - 0.5 + dyRow) * rowH;
          for (const s of [-1, 1]) {
            const dx = xmm - s * 1.25, dy = ymm;
            const along = dx * s * sa + dy * ca;
            const across = dx * ca - dy * s * sa;
            const lobe = 1 - (along / 4.3) ** 2 - (across / 1.55) ** 2;
            const leg = Math.sqrt(Math.min(1, Math.max(0, lobe)));
            const ply = 1 + 0.1 * Math.cos((2 * Math.PI * (along * 0.55 + across * 1.2 * s)) / 1.4);
            val = Math.max(val, leg * ply);
          }
        }
        val = Math.max(val, 0.05);
      } else {
        val = 0.12 + 0.08 * (0.5 + 0.5 * Math.cos(2 * Math.PI * rv * 2));
      }
      h[i * size + j] = val;
    }
  }
  h = rollBlur(h, size, 2);
  for (let i = 0; i < h.length; i += 1) h[i] = h[i]! + gauss(random) * 0.025;
  h = rollBlur(h, size, 1);
  const pxMm = (KNIT_TILE_M * 1000) / size;
  const depth = 1.1;
  const normal = new Uint8ClampedArray(size * size * 4);
  let hMin = Infinity, hMax = -Infinity;
  for (const x of h) {
    hMin = Math.min(hMin, x);
    hMax = Math.max(hMax, x);
  }
  for (let i = 0; i < size; i += 1) for (let j = 0; j < size; j += 1) {
    const gx = ((h[i * size + ((j + 1) % size)]! - h[i * size + ((j + size - 1) % size)]!) / (2 * pxMm)) * depth;
    const gy = ((h[((i + 1) % size) * size + j]! - h[((i + size - 1) % size) * size + j]!) / (2 * pxMm)) * depth;
    // green: +v of the UVs points down the picture, so the sign is flipped
    const nx = -gx, ny = gy, nz = 1;
    const l = Math.hypot(nx, ny, nz);
    const o = (i * size + j) * 4;
    normal[o] = Math.round((nx / l / 2 + 0.5) * 255);
    normal[o + 1] = Math.round((ny / l / 2 + 0.5) * 255);
    normal[o + 2] = Math.round((nz / l / 2 + 0.5) * 255);
    normal[o + 3] = 255;
  }
  let fibre: Float64Array = new Float64Array(size * size);
  for (let i = 0; i < fibre.length; i += 1) fibre[i] = 1 + gauss(random) * 0.035;
  fibre = rollBlur(fibre, size, 1);
  const shade = new Float64Array(size * size);
  let mean = 0;
  for (let i = 0; i < shade.length; i += 1) {
    shade[i] = 0.74 + 0.26 * ((h[i]! - hMin) / (hMax - hMin || 1));
    mean += shade[i]! * fibre[i]!;
  }
  mean /= shade.length;
  const base = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < shade.length; i += 1) {
    const k = ((shade[i]! / mean) * fibre[i]!) * 1.06;
    base[i * 4] = Math.floor(Math.min(255, colour[0]! * k));
    base[i * 4 + 1] = Math.floor(Math.min(255, colour[1]! * k));
    base[i * 4 + 2] = Math.floor(Math.min(255, colour[2]! * k));
    base[i * 4 + 3] = 255;
  }
  return { base, normal };
}
