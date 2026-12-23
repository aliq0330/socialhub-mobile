/** The shape of the islands: where land is and how high it lies, on the island's own coordinates. Pure; what people built on it is in `ground.ts`. */
export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Even numbers from 0 to 1, the same for everybody. */
export function dice(seed: number): () => number {
  let s = (seed % 2147483646) + 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}
const spot = (x: number, z: number): number => {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
/** Soft noise, -1..1, a new hill about every unit. */
export function noise(x: number, z: number): number {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return lerp(lerp(spot(ix, iz), spot(ix + 1, iz), u), lerp(spot(ix, iz + 1), spot(ix + 1, iz + 1), u), v) * 2 - 1;
}
export const cloudy = (x: number, z: number): number => noise(x, z) * 0.55 + noise(x * 2.1 + 7, z * 2.1 - 3) * 0.29 + noise(x * 4.3 - 11, z * 4.3 + 5) * 0.16;

/** The level of the sea, of the lake and of the river. */
export const SEA = -0.9;

/** Distances to simple shapes: positive inside. */
const round = (x: number, z: number, cx: number, cz: number, rx: number, rz: number): number => (1 - Math.hypot((x - cx) / rx, (z - cz) / rz)) * Math.min(rx, rz);
const slab = (x: number, z: number, cx: number, cz: number, hx: number, hz: number, r: number): number => {
  const qx = Math.abs(x - cx) - hx + r, qz = Math.abs(z - cz) - hz + r;
  return r - Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - Math.min(Math.max(qx, qz), 0);
};
/** Joins two shapes with a round bay where they meet. */
const join = (a: number, b: number, k: number): number => {
  const h = clamp(0.5 + (0.5 * (a - b)) / k, 0, 1);
  return lerp(b, a, h) + k * h * (1 - h);
};
const along = (x: number, z: number, line: readonly (readonly [number, number])[]): number => {
  let best = 1e9;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1]!, [bx, bz] = line[i]!;
    const dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
};

/** The river: from the lake to the western sea. */
export const RIVER = [[-34, -96], [-56, -88], [-76, -80], [-98, -76], [-122, -66], [-150, -62]] as const;
/** The brook that falls from the mountain into the lake. */
export const BROOK = [[-46, -137], [-40, -126], [-33, -117], [-26, -108]] as const;
export const LAKE = { x: -14, z: -95, rx: 27, rz: 15 } as const;

const wobble = (x: number, z: number, n: number): number => cloudy(x * 0.03 + n * 17, z * 0.03 - n * 9) * 9 + noise(x * 0.11 + n, z * 0.11) * 2.2;

/** How far a point of the main island lies inside its coast (negative: out at sea). */
export function landMain(x: number, z: number): number {
  let d = slab(x, z, 2, 6, 104, 76, 44);
  d = join(d, round(x, z, 6, -122, 118, 88), 34);
  d = join(d, slab(x, z, -47, 120, 66, 78, 52), 20);
  d = join(d, round(x, z, -128, 4, 58, 62), 26);
  d = join(d, round(x, z, 108, -44, 26, 24), 18);
  return d + wobble(x, z, 0) * smooth(40, 4, Math.abs(d));
}
/** Water inside the island: positive in the lake and the river. */
export function wetMain(x: number, z: number): number {
  const lake = round(x, z, LAKE.x, LAKE.z, LAKE.rx, LAKE.rz) + noise(x * 0.13, z * 0.13) * 1.6;
  const river = 4.2 + noise(x * 0.09, z * 0.09) * 0.9 - along(x, z, RIVER);
  return Math.max(lake, river);
}
const hump = (x: number, z: number, cx: number, cz: number, r: number, h: number): number => {
  const t = 1 - Math.hypot(x - cx, z - cz) / r;
  return t <= 0 ? 0 : t * t * (3 - 2 * t) * h;
};
/** The hills of the main island without coast and water. */
export function hillsMain(x: number, z: number): number {
  // the mountain: ridges run down from its tops
  const far = Math.max(hump(x, z, -62, -152, 62, 1), hump(x, z, -28, -172, 46, 0.72), hump(x, z, -98, -140, 42, 0.5));
  let h = 0;
  if (far > 0) {
    const ridge = 1 - Math.abs(cloudy(x * 0.045 + 3, z * 0.045 + 8)) * 2;
    h = far * 46 * (0.72 + 0.34 * ridge) + noise(x * 0.3, z * 0.3) * far * 1.6;
    h *= smooth(-116, -134, z - x * 0.12) * 0.85 + 0.15;
  }
  // the hill of the villas and a lower one behind it
  h += hump(x, z, 66, -122, 60, 13) + hump(x, z, 18, -182, 40, 9);
  return h;
}
/** 0 where the sea rolls onto sand, 1 where rock stands in the water. */
export const cliffMain = (x: number, z: number): number => smooth(-118, -150, z);
const under = (d: number): number => SEA + Math.max(-9, d * 0.24 - (d < -6 ? (-d - 6) * 0.12 : 0));
const shore = (d: number, cliff: number): number => (d < 0 ? under(d) : lerp(SEA, 0, smooth(0, lerp(8, 2.5, cliff), d)));
/** How far inside the coast (`land`) and inside the water (`wet`) the point asked for last lies: worked out for its height anyway. */
export const lastPoint = { land: 0, wet: -99 };
export function heightMain(x: number, z: number): number {
  const d = (lastPoint.land = landMain(x, z));
  lastPoint.wet = -99;
  let h = shore(d, cliffMain(x, z));
  if (d <= 0) return h;
  h += hillsMain(x, z) * smooth(1, 26, d);
  const wet = (lastPoint.wet = wetMain(x, z));
  return wet > -7 ? lerp(h, wet > 0 ? SEA - Math.min(1.8, wet * 0.3) : lerp(SEA, Math.min(h, 1), smooth(0, -7, wet)), smooth(-7, -1, wet)) : h;
}

// --- the islands of homes: a round hill in the middle, rings of streets around it, a beach

export type Theme = 'green' | 'tropic' | 'snow' | 'autumn' | 'blossom' | 'sun';
const THEMES: readonly Theme[] = ['tropic', 'snow', 'autumn', 'blossom', 'sun'];
export const themeOf = (n: number): Theme => (n <= 1 ? 'green' : THEMES[(n - 2) % THEMES.length]!);
/** Which of the three plans of streets an island of homes has. */
export const planOf = (n: number): number => (n - 2) % 3;
/** The rings are pulled in and out: the same for the coast, the hill and the streets of a plan. */
export function lobe(plan: number, a: number): number {
  return [1 + 0.1 * Math.sin(a * 2 + 0.6) + 0.07 * Math.sin(a * 3 + 1), 1 + 0.11 * Math.sin(a * 3 + 2.1) + 0.04 * Math.sin(a * 5), 1 + 0.13 * Math.sin(a * 2 + 2.4) + 0.05 * Math.sin(a * 4 + 0.5)][plan]!;
}
export const HOMES_R = 125;
export function landHomes(x: number, z: number, n: number): number {
  const a = Math.atan2(z, x);
  const d = HOMES_R * lobe(planOf(n), a) - Math.hypot(x, z);
  return d + (cloudy(x * 0.03 + n * 17, z * 0.03 - n * 9) * 5 + noise(x * 0.11 + n, z * 0.11) * 2) * smooth(24, 2, Math.abs(d));
}
export function hillsHomes(x: number, z: number, n: number): number {
  const r = Math.hypot(x, z) / lobe(planOf(n), Math.atan2(z, x));
  return smooth(70, 14, r) * 9 + smooth(22, 4, r) * 3;
}
export function heightHomes(x: number, z: number, n: number): number {
  const d = (lastPoint.land = landHomes(x, z, n));
  lastPoint.wet = -99;
  return shore(d, 0) + (d > 0 ? hillsHomes(x, z, n) : 0);
}
export const landOf = (n: number, x: number, z: number): number => (n <= 1 ? landMain(x, z) : landHomes(x, z, n));
export const heightOf = (n: number, x: number, z: number): number => (n <= 1 ? heightMain(x, z) : heightHomes(x, z, n));
/** Height of the open country there, without the cut of coast and water: what a street or a plot is laid on. */
export const bedOf = (n: number, x: number, z: number): number => Math.max(0, n <= 1 ? hillsMain(x, z) * smooth(1, 26, landMain(x, z)) : hillsHomes(x, z, n));
