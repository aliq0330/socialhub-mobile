import { clamp } from '../../../kit/physics/num.ts';

/**
 * One ball down the lane into ten pins: real bodies that slide, roll, tip, spin and knock each other over. The same small steps run on the
 * referee and on every phone (only + - * / and Math.sqrt, docs/GAME-REFEREE.md). Metres, kilograms, seconds; the foul line is z = 0, the
 * pins stand at negative z, y is up.
 */
export const LANE = { half: 0.527, gutter: 0.235, head: -18.288, deck: -19.25, pit: -20.05, sink: -0.42 } as const;
export const BALL = 0.1085;
const BALL_KG = 6.8;
const PIN_KG = 1.53;
/** Height of a pin, its centre of mass above the floor, and the radius of the foot it stands on. */
export const PIN = { tall: 0.381, middle: 0.147, foot: 0.0258 } as const;
/** The pin's outline as balls along its axis: height above the foot, radius. */
export const PROFILE: readonly (readonly [number, number])[] = [[0.05, 0.0462], [0.114, 0.0605], [0.17, 0.0525], [0.222, 0.0305], [0.28, 0.0245], [0.347, 0.0325]];
/** Resistance to tipping over and to turning around its own axis. */
const [TIP, TWIST] = [1 / 0.0136, 1 / 0.0019];
const BALL_TURN = 1 / (0.4 * BALL_KG * BALL * BALL);
const G = 9.81;
export const STEP = 1 / 240;
const ROW = 0.2639;
const SIDE = 0.1524;
/** Where the ten pins stand, 1 to 10 in the usual order. */
export const SPOTS: readonly (readonly [number, number])[] = [
  [0, 0], [-1, 1], [1, 1], [-2, 2], [0, 2], [2, 2], [-3, 3], [-1, 3], [1, 3], [3, 3],
].map(([x, r]) => [x! * SIDE, LANE.head - r! * ROW] as const);
export const ALL = 1023;

export type Oil = 'house' | 'sport';
/** Whole numbers from the hand: place on the line, direction, strength (0..1000), side spin. */
export interface Throw { x: number; aim: number; power: number; spin: number }
export interface Body {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  /** Turn: quaternion and speed (rad/s, world axes). */
  qx: number; qy: number; qz: number; qw: number;
  wx: number; wy: number; wz: number;
  asleep: boolean;
  still: number;
}
export interface Pin extends Body { id: number; /** Touched by anything yet. */ hit: boolean; gone: boolean }
export interface Bang { t: number; kind: 'pin' | 'clack' | 'gutter' | 'pit' | 'rail'; power: number; x: number }
export interface Roll { t: number; ball: Body & { gutter: number; over: boolean }; pins: Pin[]; bangs: Bang[]; oil: Oil; rails: boolean; quiet: number; done: boolean }

export const X_MAX = 0.4;
export const speedOf = (power: number): number => 5.4 + (power / 1000) * 4.2;
export const slopeOf = (aim: number): number => (aim / 1000) * 0.075;

const body = (x: number, y: number, z: number): Body => ({ x, y, z, vx: 0, vy: 0, vz: 0, qx: 0, qy: 0, qz: 0, qw: 1, wx: 0, wy: 0, wz: 0, asleep: false, still: 0 });

export function launch(w: Throw, mask: number, oil: Oil, rails: boolean): Roll {
  const v = speedOf(w.power);
  const s = slopeOf(w.aim);
  const n = Math.sqrt(1 + s * s);
  const ball = { ...body((w.x / 1000) * X_MAX, BALL, 0), gutter: 0, over: false };
  ball.vx = (v * s) / n;
  ball.vz = -v / n;
  // It leaves the hand sliding more than rolling, turned sideways by the spin.
  ball.wx = (ball.vz / BALL) * 0.35;
  ball.wz = -(w.spin / 1000) * 25;
  const pins = SPOTS.flatMap(([x, z], id): Pin[] => (mask & (1 << id) ? [{ ...body(x, PIN.middle, z), asleep: true, id, hit: false, gone: false }] : []));
  return { t: 0, ball, pins, bangs: [], oil, rails, quiet: 0, done: false };
}

/** The pin's own axis (from the foot to the head) in the world. */
export const axisOf = (b: Body): [number, number, number] => [2 * (b.qx * b.qy - b.qw * b.qz), 1 - 2 * (b.qx * b.qx + b.qz * b.qz), 2 * (b.qy * b.qz + b.qw * b.qx)];
export const stands = (p: Pin): boolean => !p.gone && axisOf(p)[1] > 0.94 && p.y > PIN.middle - 0.03;

function turn(b: Body, dt: number): void {
  const [x, y, z, w] = [b.qx, b.qy, b.qz, b.qw];
  const h = dt / 2;
  b.qx = x + h * (b.wx * w + b.wy * z - b.wz * y);
  b.qy = y + h * (b.wy * w + b.wz * x - b.wx * z);
  b.qz = z + h * (b.wz * w + b.wx * y - b.wy * x);
  b.qw = w - h * (b.wx * x + b.wy * y + b.wz * z);
  const n = 1 / Math.sqrt(b.qx * b.qx + b.qy * b.qy + b.qz * b.qz + b.qw * b.qw);
  b.qx *= n; b.qy *= n; b.qz *= n; b.qw *= n;
}

/** Turning answer of a body to a torque; pins turn easily around their axis and hardly over it. Writes into `out`. */
const out = [0, 0, 0];
function answer(b: Body, isBall: boolean, x: number, y: number, z: number): void {
  if (isBall) { out[0] = x * BALL_TURN; out[1] = y * BALL_TURN; out[2] = z * BALL_TURN; return; }
  const ax = 2 * (b.qx * b.qy - b.qw * b.qz);
  const ay = 1 - 2 * (b.qx * b.qx + b.qz * b.qz);
  const az = 2 * (b.qy * b.qz + b.qw * b.qx);
  const k = (x * ax + y * ay + z * az) * (TWIST - TIP);
  out[0] = x * TIP + ax * k; out[1] = y * TIP + ay * k; out[2] = z * TIP + az * k;
}

/**
 * One touch: `a` is pushed along n away from `b` (or from something fixed) at the point p. Returns how hard it was (m/s).
 */
function touch(a: Body, aBall: boolean, b: Body | null, bBall: boolean, px: number, py: number, pz: number, nx: number, ny: number, nz: number, give: number, rub: number): number {
  const [rx, ry, rz] = [px - a.x, py - a.y, pz - a.z];
  let ux = a.vx + a.wy * rz - a.wz * ry;
  let uy = a.vy + a.wz * rx - a.wx * rz;
  let uz = a.vz + a.wx * ry - a.wy * rx;
  let [sx, sy, sz] = [0, 0, 0];
  if (b) {
    sx = px - b.x; sy = py - b.y; sz = pz - b.z;
    ux -= b.vx + b.wy * sz - b.wz * sy;
    uy -= b.vy + b.wz * sx - b.wx * sz;
    uz -= b.vz + b.wx * sy - b.wy * sx;
  }
  const un = ux * nx + uy * ny + uz * nz;
  if (un >= 0) return 0;
  const [ma, mb] = [1 / (aBall ? BALL_KG : PIN_KG), b ? 1 / (bBall ? BALL_KG : PIN_KG) : 0];
  // How easily the two give way along a direction d at the point.
  const ease = (dx: number, dy: number, dz: number): number => {
    let k = ma + mb;
    answer(a, aBall, ry * dz - rz * dy, rz * dx - rx * dz, rx * dy - ry * dx);
    k += (out[1]! * rz - out[2]! * ry) * dx + (out[2]! * rx - out[0]! * rz) * dy + (out[0]! * ry - out[1]! * rx) * dz;
    if (b) {
      answer(b, bBall, sy * dz - sz * dy, sz * dx - sx * dz, sx * dy - sy * dx);
      k += (out[1]! * sz - out[2]! * sy) * dx + (out[2]! * sx - out[0]! * sz) * dy + (out[0]! * sy - out[1]! * sx) * dz;
    }
    return k;
  };
  const push = (jx: number, jy: number, jz: number): void => {
    a.vx += jx * ma; a.vy += jy * ma; a.vz += jz * ma;
    answer(a, aBall, ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx);
    a.wx += out[0]!; a.wy += out[1]!; a.wz += out[2]!;
    if (!b) return;
    b.vx -= jx * mb; b.vy -= jy * mb; b.vz -= jz * mb;
    answer(b, bBall, sy * jz - sz * jy, sz * jx - sx * jz, sx * jy - sy * jx);
    b.wx -= out[0]!; b.wy -= out[1]!; b.wz -= out[2]!;
  };
  // Slow touches do not bounce, or nothing would ever lie still.
  const j = (-un * (1 + (un < -0.25 ? give : 0))) / ease(nx, ny, nz);
  const [tx, ty, tz] = [ux - un * nx, uy - un * ny, uz - un * nz];
  const tt = Math.sqrt(tx * tx + ty * ty + tz * tz);
  push(nx * j, ny * j, nz * j);
  if (tt > 1e-6) {
    const [dx, dy, dz] = [tx / tt, ty / tt, tz / tt];
    const f = Math.min(rub * j, tt / ease(dx, dy, dz));
    push(-dx * f, -dy * f, -dz * f);
  }
  return -un;
}

const wake = (p: Pin): void => { p.asleep = false; p.still = 0; p.hit = true; };
const near = [0, 0, 0, 0, 0, 0, 0];

function ballStep(r: Roll): void {
  const b = r.ball;
  if (b.over) return;
  if (b.z < LANE.pit + BALL) {
    r.bangs.push({ t: r.t, kind: 'pit', power: Math.min(1, -b.vz / 8), x: b.x });
    b.over = true;
    b.vx = b.vy = b.vz = 0;
    return;
  }
  if (b.gutter === 0 && b.z > LANE.deck && Math.abs(b.x) > LANE.half) {
    if (r.rails) {
      const s = b.x > 0 ? 1 : -1;
      b.x = s * LANE.half;
      if (b.vx * s > 0) { r.bangs.push({ t: r.t, kind: 'rail', power: Math.min(1, Math.abs(b.vx)), x: b.x }); b.vx *= -0.75; b.wz *= -0.4; }
    } else { b.gutter = b.x > 0 ? 1 : -1; r.bangs.push({ t: r.t, kind: 'gutter', power: 1, x: b.x }); }
  }
  b.vy -= G * STEP;
  b.x += b.vx * STEP; b.y += b.vy * STEP; b.z += b.vz * STEP;
  turn(b, STEP);
  if (b.gutter !== 0) {
    // The ball drops into the channel and rolls on to the end.
    const to = b.gutter * (LANE.half + LANE.gutter / 2);
    b.vx += (to - b.x) * 60 * STEP - b.vx * 7 * STEP;
    if (b.y < BALL - 0.09) { b.y = BALL - 0.09; b.vy = 0; b.wx = b.vz / BALL; b.wz *= 0.98; }
    return;
  }
  if (b.z < LANE.deck) return;
  if (b.y > BALL) return;
  b.y = BALL;
  if (b.vy < 0) b.vy *= -0.2;
  // The point on the wood slides; the oil lets it, the dry boards at the end grip.
  const dry = r.oil === 'sport' ? clamp((-b.z - 12.6) / 0.8, 0, 1) : clamp((-b.z - 11.2) / 1.6, 0, 1);
  const grip = (r.oil === 'sport' ? 0.032 : 0.04) + dry * (r.oil === 'sport' ? 0.2 : 0.17);
  const ux = b.vx + b.wz * BALL;
  const uz = b.vz - b.wx * BALL;
  const u = Math.sqrt(ux * ux + uz * uz);
  if (u < 1e-5) return;
  // A rolling ball needs 2/7 of the slip to stop it; never more friction than that.
  const dv = Math.min(grip * G * STEP, (u * 2) / 7);
  const [fx, fz] = [(-ux / u) * dv, (-uz / u) * dv];
  b.vx += fx; b.vz += fz;
  b.wz += (fx * BALL_KG * BALL) * BALL_TURN;
  b.wx -= (fz * BALL_KG * BALL) * BALL_TURN;
}

/** The floor under a place: the deck, the channels beside it, the pit behind it. */
const floorAt = (x: number, y: number, z: number): number => (z < LANE.deck || y < -0.15 ? LANE.sink : x > LANE.half || x < -LANE.half ? -0.085 : 0);

function pinStep(r: Roll, p: Pin): void {
  if (p.asleep || p.gone) return;
  p.vy -= G * STEP;
  p.x += p.vx * STEP; p.y += p.vy * STEP; p.z += p.vz * STEP;
  turn(p, STEP);
  const drag = 1 - 0.25 * STEP;
  p.wx *= drag; p.wy *= drag; p.wz *= drag;
  const [ax, ay, az] = axisOf(p);
  let deep = 0;
  // The foot: the lowest point of its rim.
  const [fx, fy, fz] = [p.x - ax * PIN.middle, p.y - ay * PIN.middle, p.z - az * PIN.middle];
  const flat = Math.sqrt(Math.max(0, 1 - ay * ay));
  if (ay > 0.2) {
    const [ex, ey, ez] = flat > 1e-4 ? [(ay * ax) / flat, (ay * ay - 1) / flat, (ay * az) / flat] : [0, 0, 0];
    const [qx, qy, qz] = [fx + ex * PIN.foot, fy + ey * PIN.foot, fz + ez * PIN.foot];
    const g = floorAt(qx, qy, qz);
    if (qy < g) { deep = Math.max(deep, g - qy); touch(p, false, null, false, qx, qy, qz, 0, 1, 0, 0.12, 0.38); }
  }
  for (const [h, rad] of PROFILE) {
    const k = h - PIN.middle;
    const [cx, cy, cz] = [p.x + ax * k, p.y + ay * k, p.z + az * k];
    const g = floorAt(cx, cy, cz);
    if (cy - rad < g) { deep = Math.max(deep, g - cy + rad); touch(p, false, null, false, cx, cy - rad, cz, 0, 1, 0, 0.32, 0.3); }
    // The walls beside the deck and the curtain behind it.
    const wall = LANE.half + LANE.gutter + 0.03;
    if (cx > wall - rad) { p.x -= cx - wall + rad; const f = touch(p, false, null, false, wall, cy, cz, -1, 0, 0, 0.5, 0.2); if (f > 1) r.bangs.push({ t: r.t, kind: 'clack', power: Math.min(1, f / 6), x: cx }); }
    if (cx < rad - wall) { p.x -= cx + wall - rad; const f = touch(p, false, null, false, -wall, cy, cz, 1, 0, 0, 0.5, 0.2); if (f > 1) r.bangs.push({ t: r.t, kind: 'clack', power: Math.min(1, f / 6), x: cx }); }
    if (cz < LANE.pit + rad) { p.z += LANE.pit + rad - cz; touch(p, false, null, false, cx, cy, LANE.pit, 0, 0, 1, 0.1, 0.5); }
  }
  if (deep > 0) p.y += Math.min(0.02, deep * 0.6);
  // Rest: a pin that hardly moves for a while stays where it is.
  const e = p.vx * p.vx + p.vy * p.vy + p.vz * p.vz + (p.wx * p.wx + p.wy * p.wy + p.wz * p.wz) * 0.01;
  if (e < 0.006 && (deep > 0 || flat < 0.02)) {
    p.still += 1;
    const calm = 1 - 5 * STEP;
    p.wx *= calm; p.wy *= calm; p.wz *= calm; p.vx *= calm; p.vz *= calm;
    if (p.still > 45) { p.asleep = true; p.vx = p.vy = p.vz = p.wx = p.wy = p.wz = 0; }
  } else p.still = 0;
}

/** The deepest touch between the balls of two outlines; `near` gets point and direction. */
function pinPin(a: Pin, b: Pin): number {
  const [ax, ay, az] = axisOf(a);
  const [bx, by, bz] = axisOf(b);
  let best = 0;
  for (const [h, rad] of PROFILE) {
    const k = h - PIN.middle;
    const [cx, cy, cz] = [a.x + ax * k, a.y + ay * k, a.z + az * k];
    // Only the part of the other pin that is near this height of it.
    const along = (cx - b.x) * bx + (cy - b.y) * by + (cz - b.z) * bz + PIN.middle;
    for (const [h2, rad2] of PROFILE) {
      if (h2 - along > 0.1 || along - h2 > 0.1) continue;
      const m = h2 - PIN.middle;
      const [dx, dy, dz] = [cx - b.x - bx * m, cy - b.y - by * m, cz - b.z - bz * m];
      const q = dx * dx + dy * dy + dz * dz;
      const reach = rad + rad2;
      if (q >= reach * reach || q < 1e-12) continue;
      const d = Math.sqrt(q);
      if (reach - d <= best) continue;
      best = reach - d;
      near[0] = dx / d; near[1] = dy / d; near[2] = dz / d;
      near[3] = cx - near[0] * rad; near[4] = cy - near[1] * rad; near[5] = cz - near[2] * rad;
    }
  }
  return best;
}

function pinBall(a: Pin, b: Body): number {
  const [ax, ay, az] = axisOf(a);
  let best = 0;
  for (const [h, rad] of PROFILE) {
    const k = h - PIN.middle;
    const [dx, dy, dz] = [a.x + ax * k - b.x, a.y + ay * k - b.y, a.z + az * k - b.z];
    const q = dx * dx + dy * dy + dz * dz;
    const reach = rad + BALL;
    if (q >= reach * reach || q < 1e-12) continue;
    const d = Math.sqrt(q);
    if (reach - d <= best) continue;
    best = reach - d;
    near[0] = dx / d; near[1] = dy / d; near[2] = dz / d;
    near[3] = b.x + near[0] * BALL; near[4] = b.y + near[1] * BALL; near[5] = b.z + near[2] * BALL;
  }
  return best;
}

/** One small step; false = everything lies still and the throw is over. */
export function step(r: Roll): boolean {
  if (r.done) return false;
  r.t += STEP;
  ballStep(r);
  const b = r.ball;
  const close = !b.over && b.gutter === 0 && b.z < LANE.head + 0.3;
  if (close || r.pins.some((p) => !p.asleep && !p.gone)) {
    for (const p of r.pins) pinStep(r, p);
    for (let i = 0; i < r.pins.length; i += 1) {
      const p = r.pins[i]!;
      if (p.gone) continue;
      if (close) {
        const [dx, dz] = [p.x - b.x, p.z - b.z];
        if (dx * dx + dz * dz < 0.16) {
          const deep = pinBall(p, b);
          if (deep > 0) {
            if (p.asleep) wake(p);
            const f = touch(p, false, b, true, near[3]!, near[4]!, near[5]!, near[0]!, near[1]!, near[2]!, 0.62, 0.12);
            p.x += near[0]! * deep * 0.8; p.y += Math.max(0, near[1]! * deep * 0.8); p.z += near[2]! * deep * 0.8;
            if (f > 0.4) r.bangs.push({ t: r.t, kind: 'pin', power: Math.min(1, f / 9), x: p.x });
          }
        }
      }
      for (let k = i + 1; k < r.pins.length; k += 1) {
        const o = r.pins[k]!;
        if (o.gone || (p.asleep && o.asleep)) continue;
        const [dx, dy, dz] = [p.x - o.x, p.y - o.y, p.z - o.z];
        if (dx * dx + dy * dy + dz * dz > 0.2) continue;
        const deep = pinPin(p, o);
        if (deep <= 0) continue;
        if (p.asleep) wake(p);
        if (o.asleep) wake(o);
        const [nx, ny, nz] = [near[0]!, near[1]!, near[2]!];
        const f = touch(p, false, o, false, near[3]!, near[4]!, near[5]!, nx, ny, nz, 0.6, 0.12);
        const h = deep * 0.4;
        p.x += nx * h; p.y += Math.max(0, ny * h); p.z += nz * h;
        o.x -= nx * h; o.y += Math.max(0, -ny * h); o.z -= nz * h;
        if (f > 0.6) r.bangs.push({ t: r.t, kind: 'clack', power: Math.min(1, f / 7), x: p.x });
      }
      if (p.y < LANE.sink + 0.2 && p.z < LANE.deck - 0.05 && p.vx * p.vx + p.vz * p.vz < 0.09) p.asleep = true;
    }
  }
  const calm = b.over && r.pins.every((p) => p.asleep || p.gone);
  r.quiet = calm ? r.quiet + 1 : 0;
  // Nobody waits for one pin that will not stop rocking.
  if (r.quiet > 30 || r.t > 8 || (b.over && r.t > 7)) r.done = true;
  return !r.done;
}

export interface Result { /** Pins still standing. */ left: number; down: number; time: number; gutter: boolean }
/** A whole throw at once. */
export function roll(w: Throw, mask: number, oil: Oil, rails: boolean): Result {
  const r = launch(w, mask, oil, rails);
  while (step(r));
  return resultOf(r, mask);
}
export function resultOf(r: Roll, mask: number): Result {
  let left = 0;
  for (const p of r.pins) if (stands(p)) left |= 1 << p.id;
  return { left, down: count(mask) - count(left), time: r.t, gutter: r.ball.gutter !== 0 };
}
export const count = (mask: number): number => { let n = 0; for (let m = mask; m; m &= m - 1) n += 1; return n; };
