import { clamp, cos, heading, length, sin } from '../../../kit/physics/num.ts';

/**
 * The gang's truck: drives slowly around the neighbourhood and takes the gold. Nobody can stop it; it pushes people aside. Whoever of the police stays
 * at it too long hears the horn and then stands in gas. All its measures are here; they were found by playing (`tools/games/copsrobbers/balance.mjs`).
 */
const HZ = 30;
const T = (seconds: number): number => Math.round(seconds * HZ);
export const TRUCK = {
  /** Metres a second; every `round` steps it stands for `stop`. */
  speed: 2.6, round: T(25), stop: T(4),
  /** Half its width and length, metres; higher than that nobody is pushed. */
  wide: 0.9, long: 2.05, tall: 2.3,
  /** So near at its side gold can be thrown in; steps between two throws. */
  throws: 1.35, gap: T(0.8),
  /** The police: how near is too near, how long, horn before the gas, how long gas hangs there and stays in the lungs, rest before the next. */
  guard: 4.5, warn: T(4), horn: T(1), fog: T(4), choke: T(2), cough: 20, again: T(10),
} as const;

/** The corners of its way, clear of cars, crates and lamps (a test walks along it), and how round each one is driven. */
const CORNERS: readonly (readonly [x: number, z: number, r: number])[] = [
  [-25.75, 16.7, 2.4], [23.45, 16.7, 2.4], [23.45, -10.4, 2], [25.65, -13.4, 1.6], [25.65, -16.6, 2], [-25.75, -16.6, 2.6],
];
/** The way in short straight pieces: x, z and metres since the first. */
const LINE: readonly (readonly [x: number, z: number, at: number])[] = (() => {
  const n = CORNERS.length;
  const out: [number, number, number][] = [];
  const put = (x: number, z: number): void => { const p = out.at(-1); out.push([x, z, p ? p[2] + length(x - p[0], z - p[1]) : 0]); };
  for (let i = 0; i < n; i += 1) {
    const [x, z, r] = CORNERS[i]!;
    const a = CORNERS[(i + n - 1) % n]!;
    const b = CORNERS[(i + 1) % n]!;
    const la = length(a[0] - x, a[1] - z);
    const lb = length(b[0] - x, b[1] - z);
    const [ax, az, bx, bz] = [x + ((a[0] - x) / la) * r, z + ((a[1] - z) / la) * r, x + ((b[0] - x) / lb) * r, z + ((b[1] - z) / lb) * r];
    for (let k = 0; k <= 6; k += 1) { const t = k / 6; const s = 1 - t; put(s * s * ax + 2 * s * t * x + t * t * bx, s * s * az + 2 * s * t * z + t * t * bz); }
  }
  put(out[0]![0], out[0]![1]);
  return out;
})();
export const LAP = LINE.at(-1)![2];
/** Where it can stand when a half begins: in the middle of the south street and of the north street. Thieves and police are equally far from both. */
export const BAYS: readonly number[] = [16.7, -16.6].map((z) => { let best = 0; for (let m = 0, near = 1e9; m < LAP; m += 0.25) { const [x, q] = placeOf(m); const d = length(x, q - z); if (d < near) { near = d; best = m; } } return best; });

/** Where the middle of the truck is after so many metres, and where it looks. */
export function placeOf(metres: number): [x: number, z: number, r: number] {
  const m = metres - Math.floor(metres / LAP) * LAP;
  let i = 1;
  while (i < LINE.length - 1 && LINE[i]![2] < m) i += 1;
  const [a, b] = [LINE[i - 1]!, LINE[i]!];
  const t = clamp((m - a[2]) / Math.max(1e-6, b[2] - a[2]), 0, 1);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, heading(b[0] - a[0], b[1] - a[1])];
}

export interface Truck {
  /** Metres driven, steps on the road. */
  at: number; k: number;
  /** Steps left: until the gas after the horn, the gas around it, until it may be used again. */
  horn: number; fog: number; rest: number;
}
export const park = (bay: number): Truck => ({ at: BAYS[bay] ?? BAYS[0]!, k: 0, horn: 0, fog: 0, rest: 0 });
/** Does it stand still now? */
export const stands = (v: Truck): boolean => v.k % TRUCK.round < TRUCK.stop;
/** One step on its way; the phone does the same. */
export function roll(v: Truck): void { if (!stands(v)) v.at = (v.at + TRUCK.speed / HZ) % LAP; v.k += 1; }

/** Metres from its sides; 0 = inside. */
export function beside(v: Truck, x: number, z: number): number {
  const [tx, tz, r] = placeOf(v.at);
  const [s, c] = [sin(r), cos(r)];
  const [dx, dz] = [x - tx, z - tz];
  return length(Math.max(0, Math.abs(dx * c - dz * s) - TRUCK.wide), Math.max(0, Math.abs(dx * s + dz * c) - TRUCK.long));
}
/** Out of its way: to the nearest side. */
export function shove(v: Truck, p: { x: number; z: number; y: number }, body: number): void {
  if (p.y > TRUCK.tall) return;
  const [tx, tz, r] = placeOf(v.at);
  if (length(p.x - tx, p.z - tz) > TRUCK.long + TRUCK.wide + body) return;
  const [s, c] = [sin(r), cos(r)];
  const [dx, dz] = [p.x - tx, p.z - tz];
  let side = dx * c - dz * s;
  let ahead = dx * s + dz * c;
  const [w, l] = [TRUCK.wide + body, TRUCK.long + body];
  if (Math.abs(side) >= w || Math.abs(ahead) >= l) return;
  if (w - Math.abs(side) <= l - Math.abs(ahead)) side = side < 0 ? -w : w; else ahead = ahead < 0 ? -l : l;
  p.x = tx + side * c + ahead * s;
  p.z = tz - side * s + ahead * c;
}
