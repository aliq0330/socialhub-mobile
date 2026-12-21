/**
 * The kahvehane around the Okey table, painted in code (no picture files, nothing to licence): wooden floor boards, a warm pool of
 * lamp light under the table that fades into the dark room, and the walls with wood panelling below a warm patterned wallpaper.
 * Pure pixel functions (tested) + small RGBA buffers for `DataTexture`s in `scene.ts`.
 */

/** Deterministic hash noise in 0..1 for integer coordinates (no Math.random: the same room every time). */
export function hash2(x: number, y: number, seed = 0): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

const clamp8 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

/** Floor boards: `boards` planks across, each with its own tone, a grain and a dark seam; tiles seamlessly. */
export function floorPixels(size: number, boards = 4): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(size * size * 4);
  const bw = size / boards;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const b = Math.floor(x / bw);
    // boards are cut at different lengths: a seam across each board at its own height
    const cut = Math.floor(hash2(b, 7) * size);
    const seg = ((y - cut + size) % size) < size / 2 ? 0 : 1;
    const tone = 0.78 + 0.3 * hash2(b, seg, 3);
    const grain = 0.9 + 0.1 * Math.sin((x % bw) * 0.9 + Math.sin(y * 0.045 + b * 2) * 3) + 0.06 * (hash2(x, y, 5) - 0.5);
    const edge = (x % bw) < 1.2 || Math.abs(((y - cut + size) % size) - size / 2) < 1 || ((y - cut + size) % size) < 1 ? 0.45 : 1;
    const k = tone * grain * edge;
    const i = (y * size + x) * 4;
    out[i] = clamp8(112 * k);
    out[i + 1] = clamp8(72 * k);
    out[i + 2] = clamp8(42 * k);
    out[i + 3] = 255;
  }
  return out;
}

/** Darkness of the room at a distance (metres) from the table centre: 0 inside the lamp's pool, rising to `max` at the edge. */
export function roomShade(r: number, inner = 1.0, outer = 2.6, max = 0.82): number {
  if (r <= inner) return 0;
  if (r >= outer) return max;
  const u = (r - inner) / (outer - inner);
  return max * u * u * (3 - 2 * u);
}

/** Black with the alpha of `roomShade`, for a disc of `radius` metres laid on the floor. */
export function shadePixels(size: number, radius: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = ((x + 0.5) / size - 0.5) * 2 * radius;
    const dy = ((y + 0.5) / size - 0.5) * 2 * radius;
    const i = (y * size + x) * 4;
    out[i + 3] = clamp8(255 * roomShade(Math.hypot(dx, dy), 1.0, radius * 0.98, 0.85));
  }
  return out;
}

/**
 * One repeat of the wall, `w` x `h` pixels, bottom row = floor: dark wood panelling up to `panel` (0..1 of the height) with framed
 * panels and a rail, a warm wallpaper with a small diamond pattern above it.
 */
export function wallPixels(w: number, h: number, panel = 0.36): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(w * h * 4);
  const railY = Math.round(h * panel);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fy = h - 1 - y; // height above the floor in pixels
    let r: number; let g: number; let b: number;
    if (fy < railY - 3) {
      // panelling: a frame around a sunken panel
      const px = x % (w / 2);
      const inPanel = px > 6 && px < w / 2 - 6 && fy > 8 && fy < railY - 10;
      const k = (inPanel ? 0.82 : 1) * (0.92 + 0.08 * Math.sin(x * 0.7 + fy * 0.05)) * (0.95 + 0.1 * hash2(x, fy, 9));
      r = 86 * k; g = 50 * k; b = 26 * k;
    } else if (fy < railY + 3) {
      r = 128; g = 82; b = 42; // the rail
    } else {
      const u = x % 16;
      const v = (fy - railY) % 20;
      const diamond = Math.abs(u - 8) / 8 + Math.abs(v - 10) / 10 < 0.32 ? 1 : 0;
      const k = 0.96 + 0.04 * hash2(x, fy, 11);
      r = (diamond ? 118 : 104) * k; g = (diamond ? 70 : 64) * k; b = (diamond ? 40 : 38) * k;
    }
    const i = (y * w + x) * 4;
    out[i] = clamp8(r); out[i + 1] = clamp8(g); out[i + 2] = clamp8(b); out[i + 3] = 255;
  }
  return out;
}
