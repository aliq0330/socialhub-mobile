import { TAU, cos, sin } from '../../../kit/physics/num.ts';

/** One throw at the hoop: gravity, ring, glass and floor. The same steps on the referee and on every phone. Metres and seconds. */
export const BALL = 0.12;
export const RING = 0.23;
export const RING_Y = 3.05;
const TUBE = 0.012;
/** Front of the glass and its size, seen from the middle of the ring. */
export const GLASS = { z: -0.38, w: 0.9, y0: 2.9, y1: 3.95, thick: 0.05 } as const;
export const HAND_Y = 1.95;
const G = 9.81;
export const STEP = 1 / 240;
/** Throwing angle, about 56 degrees. */
const [UP, ALONG] = [sin(0.98), cos(0.98)];

export interface Spot { id: 'left' | 'wing' | 'free' | 'right' | 'corner' | 'deep' | 'logo'; /** Degrees from straight ahead, metres from the ring. */ turn: number; far: number }
export const SPOTS: readonly Spot[] = [
  { id: 'free', turn: 0, far: 4.2 },
  { id: 'left', turn: -38, far: 5 },
  { id: 'right', turn: 38, far: 5 },
  { id: 'wing', turn: 22, far: 5.8 },
  { id: 'corner', turn: -68, far: 5.8 },
  { id: 'deep', turn: -12, far: 6.8 },
  { id: 'logo', turn: 0, far: 8.4 },
];
export const placeOf = (s: Spot): { x: number; z: number } => ({ x: sin((s.turn / 360) * TAU) * s.far, z: cos((s.turn / 360) * TAU) * s.far });

export type Aid = 'easy' | 'normal' | 'pro';
/** How much of a mistake is left, measured from the throw that would be right. */
const REST: Readonly<Record<Aid, number>> = { easy: 0.26, normal: 0.44, pro: 0.72 };
/** Half of the power scale around 500 that still goes in cleanly: what the meter shows as green. */
export const GREEN: Readonly<Record<Aid, number>> = { easy: 88, normal: 54, pro: 33 };
/** side -1000..1000, power 0..1000 (500 = just right), t = ms since the rack began. */
export interface Throw { side: number; power: number; t: number }
export interface Bang { t: number; kind: 'rim' | 'board' | 'net' | 'floor'; speed: number }
export interface Flight { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; in: boolean; clean: boolean; bangs: Bang[]; floors: number }

/** Where the ring stands (sideways) when it moves: a slow swing. */
export const SWING = { far: 0.5, turn: 4.4 } as const;
export const ringX = (moving: boolean, seconds: number): number => (moving ? SWING.far * sin((seconds / SWING.turn) * TAU) : 0);

/** The speed that brings a ball from the hand to the ring over this distance. */
const speedFor = (far: number): number => Math.sqrt((G * far * far) / (2 * ALONG * ALONG * (far * (UP / ALONG) - (RING_Y - HAND_Y))));

/** The throw that meets the ring wherever it will be: { 0, 500 } when it stands still. */
export function lead(spot: Spot, t: number, moving: boolean): { side: number; power: number } {
  if (!moving) return { side: 0, power: 500 };
  const v = speedFor(spot.far);
  const x = ringX(true, t / 1000 + spot.far / (v * ALONG));
  const p = placeOf(spot);
  // Angle between the way to the middle and the way to where the ring will be, and how much farther that is.
  const [dx, dz] = [x - p.x, -p.z];
  const cross = -p.x * dz + p.z * dx;
  const dot = -p.x * dx - p.z * dz;
  return { side: Math.round((cross / dot / 0.3) * 1000), power: Math.round(500 + ((speedFor(Math.sqrt(dx * dx + dz * dz)) / v - 1) / 0.3) * 1000) };
}

export function launch(spot: Spot, w: Throw, aid: Aid, moving: boolean): Flight {
  const p = placeOf(spot);
  const to = lead(spot, w.t, moving);
  const power = to.power + (w.power - to.power) * REST[aid];
  const side = to.side + (w.side - to.side) * REST[aid];
  const just = speedFor(spot.far);
  // A little longer than exact: a ball over the front of the ring is the middle of what goes in.
  const v = just * (1.004 + ((power - 500) / 1000) * 0.3);
  const a = (side / 1000) * 0.3;
  const [dx, dz] = [-p.x / spot.far, -p.z / spot.far];
  const [c, s] = [cos(a), sin(a)];
  return { x: p.x, y: HAND_Y, z: p.z, vx: (dx * c - dz * s) * v * ALONG, vy: v * UP, vz: (dz * c + dx * s) * v * ALONG, t: 0, in: false, clean: true, bangs: [], floors: 0 };
}

function bounce(f: Flight, px: number, py: number, pz: number, reach: number, give: number, kind: Bang['kind'], mx: number): boolean {
  let [nx, ny, nz] = [f.x - px, f.y - py, f.z - pz];
  const q = nx * nx + ny * ny + nz * nz;
  if (q >= reach * reach || q === 0) return false;
  const d = Math.sqrt(q);
  nx /= d; ny /= d; nz /= d;
  f.x = px + nx * reach; f.y = py + ny * reach; f.z = pz + nz * reach;
  const vn = (f.vx - mx) * nx + f.vy * ny + f.vz * nz;
  if (vn >= 0) return false;
  f.vx -= nx * vn * (1 + give); f.vy -= ny * vn * (1 + give); f.vz -= nz * vn * (1 + give);
  if (-vn > 0.35) f.bangs.push({ t: f.t, kind, speed: -vn });
  return true;
}

/** One small step; false = the throw is over. */
export function step(f: Flight, w: Throw, moving: boolean): boolean {
  if (f.t > 4.5 || f.floors >= 3) return false;
  f.t += STEP;
  const at = w.t / 1000 + f.t;
  const cx = ringX(moving, at);
  const mx = moving ? (cx - ringX(true, at - STEP)) / STEP : 0;
  f.vy -= G * STEP;
  const before = f.y;
  f.x += f.vx * STEP; f.y += f.vy * STEP; f.z += f.vz * STEP;
  const rx = f.x - cx;
  if (f.y > RING_Y - 0.3 && f.y < GLASS.y1 + 0.3 && f.z < 1) {
    // Glass: the nearest point of the board.
    const bx = cx + Math.min(GLASS.w, Math.max(-GLASS.w, rx));
    const by = Math.min(GLASS.y1, Math.max(GLASS.y0, f.y));
    const bz = Math.min(GLASS.z, Math.max(GLASS.z - GLASS.thick, f.z));
    if (bounce(f, bx, by, bz, BALL, 0.62, 'board', mx)) f.clean = false;
    // Ring: the nearest point of the circle.
    const l = Math.sqrt((f.x - cx) * (f.x - cx) + f.z * f.z);
    if (l > 1e-6 && bounce(f, cx + ((f.x - cx) / l) * RING, RING_Y, (f.z / l) * RING, BALL + TUBE, 0.5, 'rim', mx)) f.clean = false;
  }
  if (!f.in && before >= RING_Y && f.y < RING_Y && f.vy < 0) {
    const l = (f.x - cx) * (f.x - cx) + f.z * f.z;
    if (l < (RING - 0.02) * (RING - 0.02)) { f.in = true; f.bangs.push({ t: f.t, kind: 'net', speed: -f.vy }); }
  }
  // The net brakes the ball and lets it drop.
  if (f.in && f.y > RING_Y - 0.42) { const k = 1 - 7 * STEP; f.vx = mx + (f.vx - mx) * k; f.vz *= k; if (f.vy < -2.4) f.vy *= 1 - 5 * STEP; }
  if (f.y < BALL) { f.y = BALL; if (f.vy < 0) { f.bangs.push({ t: f.t, kind: 'floor', speed: -f.vy }); f.vy *= -0.68; f.vx *= 0.82; f.vz *= 0.82; f.floors += 1; } }
  return true;
}

/** A whole throw at once. `time` = seconds until it is decided: in the net, or on the floor. */
export function fly(spot: Spot, w: Throw, moving: boolean, aid: Aid): { in: boolean; clean: boolean; time: number } {
  const f = launch(spot, w, aid, moving);
  while (!f.in && f.floors === 0 && step(f, w, moving));
  return { in: f.in, clean: f.in && f.clean, time: f.t };
}
