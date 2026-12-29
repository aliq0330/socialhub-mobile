/** The ground of an island as one mesh: heights, soft normals, the colour of the grass and how much sand, rock and snow lies at every point. Pure numbers. */
import { onceOn, type Ground } from '../engine/ground.ts';
import { cliffMain, clamp, cloudy, noise, smooth, themeOf, type Theme } from '../engine/terrain.ts';
import { bytesOf } from './kit.ts';

export interface LandMesh {
  position: Float32Array;
  normal: Int8Array;
  color: Uint8Array;
  /** Grass, sand, rock, snow. */
  mix: Uint8Array;
  index: Uint32Array;
  /** Every second point, and every third, for the far view and for an island far away. */
  middle: Uint32Array;
  coarse: Uint32Array;
}
const GRASS: Readonly<Record<Theme, readonly [string, string, string]>> = {
  green: ['#93B470', '#7A9F5E', '#B5C684'],
  tropic: ['#8BB571', '#6C9E60', '#AEC985'],
  snow: ['#DCE6EE', '#C6D6E0', '#EEF4F9'],
  autumn: ['#B7A46C', '#9C9058', '#C8B27A'],
  blossom: ['#9DBF7C', '#87AE6A', '#BCD096'],
  sun: ['#BDB284', '#A7A171', '#CFC298'],
};

/** Lawns of the gardens on such an island. */
export const LAWNS: Readonly<Record<Theme, string>> = { green: '#93B96C', tropic: '#8ABF66', snow: '#D6DCE6', autumn: '#A9B068', blossom: '#A0C77C', sun: '#A5B272' };

export const landMesh = onceOn(makeLand);
function* makeLand(g: Ground): Generator<void, LandMesh> {
  const { nx, nz, n } = g;
  const theme = themeOf(n);
  const [base, dark, light] = GRASS[theme].map(bytesOf) as unknown as (readonly [number, number, number])[];
  const total = nx * nz;
  const m: LandMesh = { position: new Float32Array(total * 3), normal: new Int8Array(total * 4), color: new Uint8Array(total * 4), mix: new Uint8Array(total * 4), index: new Uint32Array(0), middle: new Uint32Array(0), coarse: new Uint32Array(0) };
  const at = (i: number, j: number) => g.h[clamp(j, 0, nz - 1) * nx + clamp(i, 0, nx - 1)]!;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const q = j * nx + i;
      const x = g.x0 + i * g.step, z = g.z0 + j * g.step, y = g.h[q]!;
      m.position[q * 3] = x;
      m.position[q * 3 + 1] = y;
      m.position[q * 3 + 2] = z;
      const dx = (at(i - 1, j) - at(i + 1, j)) / (2 * g.step), dz = (at(i, j - 1) - at(i, j + 1)) / (2 * g.step);
      const l = Math.hypot(dx, 1, dz);
      m.normal[q * 4] = (dx / l) * 127;
      m.normal[q * 4 + 1] = 127 / l;
      m.normal[q * 4 + 2] = (dz / l) * 127;
      if (y < -7) continue;
      const land = g.land[q]!;
      const steep = 1 - 1 / l;
      const cliff = n <= 1 ? cliffMain(x, z) : 0;
      const wet = g.wet[q]!;
      let sand = Math.max(1 - smooth(7, 11.5, land + noise(x * 0.2, z * 0.2) * 1.6), smooth(-3.4, -1.2, wet) * 0.8);
      let rock = Math.max(smooth(0.08, 0.2, steep) * (y > 2 ? 1 : 0.3), smooth(15, 24, y + cloudy(x * 0.08, z * 0.08) * 6) * 0.9, cliff * sand * 0.75);
      let snow = theme === 'snow' ? 0.9 * smooth(9, 14, land) * (1 - rock * 0.6) : smooth(20, 29, y + cloudy(x * 0.09 + 5, z * 0.09) * 9) * (1 - smooth(0.32, 0.5, steep) * 0.7);
      if (snow > 0.5) rock *= 1 - snow * 0.5;
      const built = g.used[q]!;
      sand *= 1 - 0.9 * smooth(0.6, 0.9, built);
      rock *= 1 - smooth(0.3, 0.8, built);
      if (theme !== 'snow') snow *= 1 - built;
      const grass = clamp(1 - Math.max(sand, rock, snow), 0, 1);
      m.mix[q * 4] = grass * 255;
      m.mix[q * 4 + 1] = clamp(sand, 0, 1) * 255;
      m.mix[q * 4 + 2] = clamp(rock, 0, 1) * 255;
      m.mix[q * 4 + 3] = clamp(snow, 0, 1) * 255;
      // meadows and woods, seen from far away
      const v = cloudy(x * 0.02 + 2, z * 0.02 - 6), wood = clamp(cloudy(x * 0.022 + n * 5, z * 0.022) * 1.6 + (y > 6 ? 0.25 : 0), 0, 0.85) * (1 - built);
      const to = v > 0 ? light! : dark!, far = Math.min(1, Math.abs(v) * 1.7);
      for (let k = 0; k < 3; k++) {
        const a = base![k]! + (to[k]! - base![k]!) * far;
        m.color[q * 4 + k] = a + (dark![k]! * 0.9 - a) * wood;
      }
    }
    if (j % 10 === 9) yield;
  }
  const weave = (step: number): Uint32Array => {
    const out = new Uint32Array(Math.ceil(nx / step) * Math.ceil(nz / step) * 6);
    let o = 0;
    for (let j = 0; j + step < nz; j += step) for (let i = 0; i + step < nx; i += step) {
      const a = j * nx + i, b = a + step, c = a + step * nx, d = c + step;
      if (Math.max(g.h[a]!, g.h[b]!, g.h[c]!, g.h[d]!) < -6.5) continue;
      const odd = (i / step + j / step) % 2;
      out[o++] = a;
      out[o++] = c;
      out[o++] = odd ? b : d;
      out[o++] = odd ? b : a;
      out[o++] = odd ? c : d;
      out[o++] = odd ? d : b;
    }
    return out.slice(0, o);
  };
  m.index = weave(1);
  yield;
  m.middle = weave(2);
  yield;
  m.coarse = weave(3);
  return m;
}
