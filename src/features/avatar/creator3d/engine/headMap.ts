/**
 * The skin of a head as two height maps (pure): how far it reaches forward at (x, y) and to the side at (z, y). Hair and glasses are laid on it.
 * Metres of the 1.9 m model. Where there is no skin the value is -1.
 */
export interface HeightMap {
  at(u: number, v: number): number;
}

const CELL = 0.002;

/** `u`, `v`, `w`: which coordinate (0 x, 1 y, 2 z) lies across, up, and is the height. */
function heights(p: ArrayLike<number>, index: ArrayLike<number>, u: number, v: number, w: number, [u0, u1]: [number, number], [v0, v1]: [number, number], least: number): HeightMap {
  const nu = Math.round((u1 - u0) / CELL) + 1;
  const nv = Math.round((v1 - v0) / CELL) + 1;
  const h = new Float32Array(nu * nv).fill(-1);
  for (let t = 0; t + 2 < index.length; t += 3) {
    const [a, b, c] = [index[t]! * 3, index[t + 1]! * 3, index[t + 2]! * 3];
    const [aw, bw, cw] = [p[a + w]!, p[b + w]!, p[c + w]!];
    if (aw < least && bw < least && cw < least) continue;
    const [au, bu, cu] = [(p[a + u]! - u0) / CELL, (p[b + u]! - u0) / CELL, (p[c + u]! - u0) / CELL];
    const [av, bv, cv] = [(p[a + v]! - v0) / CELL, (p[b + v]! - v0) / CELL, (p[c + v]! - v0) / CELL];
    const d = (bv - cv) * (au - cu) + (cu - bu) * (av - cv);
    if (Math.abs(d) < 1e-9) continue;
    const [lu, hu] = [Math.max(0, Math.ceil(Math.min(au, bu, cu))), Math.min(nu - 1, Math.floor(Math.max(au, bu, cu)))];
    const [lv, hv] = [Math.max(0, Math.ceil(Math.min(av, bv, cv))), Math.min(nv - 1, Math.floor(Math.max(av, bv, cv)))];
    for (let j = lv; j <= hv; j += 1) {
      for (let i = lu; i <= hu; i += 1) {
        const ka = ((bv - cv) * (i - cu) + (cu - bu) * (j - cv)) / d;
        const kb = ((cv - av) * (i - cu) + (au - cu) * (j - cv)) / d;
        const kc = 1 - ka - kb;
        if (ka < -1e-4 || kb < -1e-4 || kc < -1e-4) continue;
        const x = ka * aw + kb * bw + kc * cw;
        if (x > h[j * nu + i]!) h[j * nu + i] = x;
      }
    }
  }
  return {
    at(x, y) {
      const i = Math.min(nu - 1.001, Math.max(0, (x - u0) / CELL));
      const j = Math.min(nv - 1.001, Math.max(0, (y - v0) / CELL));
      const [a, b] = [Math.floor(i), Math.floor(j)];
      const [f, g] = [i - a, j - b];
      const q = [h[b * nu + a]!, h[b * nu + a + 1]!, h[(b + 1) * nu + a]!, h[(b + 1) * nu + a + 1]!];
      const k = [(1 - f) * (1 - g), f * (1 - g), (1 - f) * g, f * g];
      let [sum, n] = [0, 0];
      for (let c = 0; c < 4; c += 1) {
        if (q[c]! <= -0.9) continue;
        sum += q[c]! * k[c]!;
        n += k[c]!;
      }
      return n > 0.01 ? sum / n : -1;
    },
  };
}

/** How far the face reaches forward at (x, y). */
export const frontOf = (positions: ArrayLike<number>, index: ArrayLike<number>): HeightMap => heights(positions, index, 0, 1, 2, [-0.1, 0.1], [1.6, 1.84], 0);
/** How far the left side of the head (ears too) reaches out at (z, y). */
export const sideOf = (positions: ArrayLike<number>, index: ArrayLike<number>): HeightMap => heights(positions, index, 2, 1, 0, [-0.14, 0.1], [1.66, 1.84], 0.02);
