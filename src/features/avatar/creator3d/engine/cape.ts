/**
 * A cape as cloth (pure): a small net of points hung from the shoulders. The skeleton says where every point would hang (`target`: the cape
 * as it was sewn, following the body and both legs); the cloth falls, swings, lags and is blown from there, but never comes forward of it, so
 * it can not pass through the body, a skirt or a kicking leg. One frame of a cape is a few thousand additions: nothing for a phone.
 * Positions are in metres in the world, `[x, y, z, x, y, z, ...]`, row by row from the collar to the hem.
 */
export const CAPE_COLS = 7;
export const CAPE_ROWS = 9;
export const CAPE_POINTS = CAPE_COLS * CAPE_ROWS;
/** The rows that lie on the shoulders: they go where the body goes. */
export const CAPE_HELD_ROWS = 2;

const STEP = 1 / 60;
const MAX_STEPS = 4;
/** A longer pause or a bigger jump of the body than this starts the cape anew. */
const PAUSE_S = 0.25;
const JUMP_M = 0.9;
const GRAVITY = 9.8;
/** How strongly the air takes the cloth along (1/s). */
const AIR = 2.3;
const KEEP = 0.985;
const ROUNDS = 5;
/** The cloth hangs from bent knees and a leaning back too: sewn a little shorter, it does not heap up on the floor. */
const HEM_UP = 0.97;
/** How far a point may swing in front of where it was sewn (metres). */
const FORWARD = 0.004;

export interface CapeFrame {
  /** Where the points would hang on the body now. */
  target: Float32Array;
  /** The way the body looks, level, length 1. */
  forward: { x: number; z: number };
  /** The air that meets the cape (m/s). */
  wind: { x: number; y: number; z: number };
  floor: number;
  /** Arms and legs, seven numbers each: one end, the other end, the radius. The cape slides over them. */
  limbs?: Float32Array;
}

export interface CapeCloth {
  /** Where the points are. */
  readonly points: Float32Array;
  update(dt: number, frame: CapeFrame): void;
}

/** `sewn`: the points in the pose the cape was made in (any place, the same scale as the frames): it gives the lengths of the threads. */
export function createCapeCloth(sewn: Float32Array): CapeCloth {
  const p = new Float32Array(CAPE_POINTS * 3);
  const before = new Float32Array(CAPE_POINTS * 3);
  const from = new Float32Array(CAPE_POINTS * 3);
  const now = new Float32Array(CAPE_POINTS * 3);
  const threads: { a: number; b: number; length: number; give: number }[] = [];
  const tie = (a: number, b: number, give: number, part = 1) =>
    threads.push({ a: a * 3, b: b * 3, give, length: part * Math.hypot(sewn[a * 3]! - sewn[b * 3]!, sewn[a * 3 + 1]! - sewn[b * 3 + 1]!, sewn[a * 3 + 2]! - sewn[b * 3 + 2]!) });
  for (let r = 0; r < CAPE_ROWS; r += 1) {
    for (let c = 0; c < CAPE_COLS; c += 1) {
      const i = r * CAPE_COLS + c;
      if (r + 1 < CAPE_ROWS) tie(i, i + CAPE_COLS, 1, HEM_UP);
      if (c + 1 < CAPE_COLS) tie(i, i + 1, 0.6);
      // over one point: what keeps cloth from folding like paper
      if (r + 2 < CAPE_ROWS) tie(i, i + 2 * CAPE_COLS, 0.5, HEM_UP);
      if (c + 2 < CAPE_COLS) tie(i, i + 2, 0.5);
      if (r + 1 < CAPE_ROWS && c + 1 < CAPE_COLS) {
        tie(i, i + CAPE_COLS + 1, 0.4);
        tie(i + 1, i + CAPE_COLS, 0.4);
      }
    }
  }
  const held = CAPE_HELD_ROWS * CAPE_COLS * 3;
  let started = false;
  let owed = 0;

  const restart = (target: Float32Array) => {
    p.set(target);
    before.set(target);
    from.set(target);
    owed = 0;
    started = true;
  };

  /** How far forward each point may be: where it was sewn, evened out over the net, so that one lifted heel does not crease it. */
  const front = new Float32Array(CAPE_POINTS);
  const spare = new Float32Array(CAPE_POINTS);
  const readFront = (forward: { x: number; z: number }) => {
    for (let i = 0; i < CAPE_POINTS; i += 1) front[i] = now[i * 3]! * forward.x + now[i * 3 + 2]! * forward.z;
    for (let n = 0; n < 3; n += 1) {
      for (let r = 0; r < CAPE_ROWS; r += 1) {
        for (let c = 0; c < CAPE_COLS; c += 1) {
          const at = (y: number, x: number) => front[Math.min(y, CAPE_ROWS - 1) * CAPE_COLS + Math.min(Math.max(x, 0), CAPE_COLS - 1)]!;
          // down the last rows only: higher up the back has a shape of its own
          const mine = at(r, c);
          spare[r * CAPE_COLS + c] = r < 4 ? mine : mine * 0.4 + (at(r, c - 1) + at(r, c + 1)) * 0.2 + (at(r - 1, c) + (r + 1 < CAPE_ROWS ? at(r + 1, c) : 2 * mine - at(r - 1, c))) * 0.1;
        }
      }
      front.set(spare);
    }
  };

  const slideOver = (limbs: Float32Array, forward: { x: number; z: number }) => {
    for (let l = 0; l + 6 < limbs.length; l += 7) {
      const [ax, ay, az, r] = [limbs[l]!, limbs[l + 1]!, limbs[l + 2]!, limbs[l + 6]!];
      const [bx, by, bz] = [limbs[l + 3]! - ax, limbs[l + 4]! - ay, limbs[l + 5]! - az];
      const bb = bx * bx + by * by + bz * bz || 1e-6;
      for (let i = held; i < p.length; i += 3) {
        let dx = p[i]! - ax;
        const dy0 = p[i + 1]! - ay;
        let dz = p[i + 2]! - az;
        const t = Math.min(1, Math.max(0, (dx * bx + dy0 * by + dz * bz) / bb));
        dx -= bx * t;
        const dy = dy0 - by * t;
        dz -= bz * t;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= r * r) continue;
        // always out behind the limb, never to its front
        const f = dx * forward.x + dz * forward.z;
        if (f > 0) {
          dx -= 2 * f * forward.x;
          dz -= 2 * f * forward.z;
        }
        const k = r / Math.max(Math.sqrt(d2), 1e-4);
        const mx = ax + bx * t + dx * k - p[i]!;
        const my = ay + by * t + dy * k - p[i + 1]!;
        const mz = az + bz * t + dz * k - p[i + 2]!;
        // a little at a time: the threads bring the neighbours along
        const part = Math.min(1, 0.03 / Math.max(Math.hypot(mx, my, mz), 1e-6));
        p[i] = p[i]! + mx * part;
        p[i + 1] = p[i + 1]! + my * part;
        p[i + 2] = p[i + 2]! + mz * part;
      }
    }
  };

  const step = (frame: CapeFrame) => {
    const { forward, wind, floor, limbs } = frame;
    readFront(forward);
    for (let i = 0; i < held; i += 1) {
      before[i] = p[i]!;
      p[i] = now[i]!;
    }
    for (let i = held; i < p.length; i += 3) {
      const row = i / 3 / CAPE_COLS / (CAPE_ROWS - 1);
      const home = 0.05 * (1 - row) + 0.006;
      for (let k = 0; k < 3; k += 1) {
        const x = p[i + k]!;
        const v = ((x - before[i + k]!) / STEP) * KEEP;
        const air = k === 0 ? wind.x : k === 1 ? wind.y : wind.z;
        const a = AIR * (air - v) - (k === 1 ? GRAVITY : 0);
        before[i + k] = x;
        p[i + k] = x + (v + a * STEP) * STEP + (now[i + k]! - x) * home;
      }
    }
    for (let n = 0; n < ROUNDS; n += 1) {
      for (const t of threads) {
        const dx = p[t.b]! - p[t.a]!;
        const dy = p[t.b + 1]! - p[t.a + 1]!;
        const dz = p[t.b + 2]! - p[t.a + 2]!;
        const d = Math.hypot(dx, dy, dz) || 1e-6;
        // cloth does not stretch, and gathers a little
        const m = ((d - t.length) / d) * t.give * (d > t.length ? 1 : 0.8);
        const fixA = t.a < held;
        const fixB = t.b < held;
        if (fixA && fixB) continue;
        const wa = fixA ? 0 : fixB ? 1 : 0.5;
        const wb = fixB ? 0 : fixA ? 1 : 0.5;
        p[t.a] = p[t.a]! + dx * m * wa;
        p[t.a + 1] = p[t.a + 1]! + dy * m * wa;
        p[t.a + 2] = p[t.a + 2]! + dz * m * wa;
        p[t.b] = p[t.b]! - dx * m * wb;
        p[t.b + 1] = p[t.b + 1]! - dy * m * wb;
        p[t.b + 2] = p[t.b + 2]! - dz * m * wb;
      }
      for (let i = held; i < p.length; i += 3) {
        const d = p[i]! * forward.x + p[i + 2]! * forward.z - front[i / 3]! - FORWARD;
        if (d > 0) {
          p[i] = p[i]! - d * forward.x;
          p[i + 2] = p[i + 2]! - d * forward.z;
        }
        if (p[i + 1]! < floor) p[i + 1] = floor;
      }
      if (limbs && n % 2 === 0) slideOver(limbs, forward);
    }
  };

  return {
    points: p,
    update(dt, frame) {
      const { target } = frame;
      if (!started || !(dt >= 0) || dt > PAUSE_S || Math.hypot(target[0]! - from[0]!, target[1]! - from[1]!, target[2]! - from[2]!) > JUMP_M) {
        restart(target);
        return;
      }
      owed += dt;
      const steps = Math.min(MAX_STEPS, Math.floor(owed / STEP + 1e-6));
      if (steps > 0) {
        owed = Math.max(0, Math.min(owed - steps * STEP, STEP));
        for (let s = 1; s <= steps; s += 1) {
          for (let i = 0; i < now.length; i += 1) now[i] = from[i]! + ((target[i]! - from[i]!) * s) / steps;
          step(frame);
        }
        from.set(target);
      }
      // the shoulders never lag, whatever the frame rate
      for (let i = 0; i < held; i += 1) p[i] = target[i]!;
      if (!Number.isFinite(p[p.length - 1]!)) restart(target);
    },
  };
}

/** Evens out how far the points moved (`offset`, three numbers each) before the mesh is drawn from them: no creases of a single point. */
export function smoothCape(offset: Float32Array, spare: Float32Array): void {
  for (const stride of [CAPE_COLS * 3, 3]) {
    spare.set(offset);
    for (let r = CAPE_HELD_ROWS; r < CAPE_ROWS; r += 1) {
      for (let c = 0; c < CAPE_COLS; c += 1) {
        const i = (r * CAPE_COLS + c) * 3;
        const [n, last] = stride === 3 ? [c, CAPE_COLS - 1] : [r, CAPE_ROWS - 1];
        for (let k = i; k < i + 3; k += 1) {
          // at an edge the line goes on as it came, so a hem keeps its swing
          const a = n > 0 ? spare[k - stride]! : 2 * spare[k]! - spare[k + stride]!;
          const b = n < last ? spare[k + stride]! : 2 * spare[k]! - spare[k - stride]!;
          offset[k] = spare[k]! * 0.5 + (a + b) * 0.25;
        }
      }
    }
  }
}

/** The direction the cloth faces at every point (not of length 1 at a fold's middle; good enough to turn the shading). */
export function capeNormals(points: Float32Array, out: Float32Array): void {
  const at = (r: number, c: number) => (Math.min(Math.max(r, 0), CAPE_ROWS - 1) * CAPE_COLS + Math.min(Math.max(c, 0), CAPE_COLS - 1)) * 3;
  for (let r = 0; r < CAPE_ROWS; r += 1) {
    for (let c = 0; c < CAPE_COLS; c += 1) {
      const [l, m, u, d] = [at(r, c - 1), at(r, c + 1), at(r - 1, c), at(r + 1, c)];
      const [ax, ay, az] = [points[m]! - points[l]!, points[m + 1]! - points[l + 1]!, points[m + 2]! - points[l + 2]!];
      const [bx, by, bz] = [points[d]! - points[u]!, points[d + 1]! - points[u + 1]!, points[d + 2]! - points[u + 2]!];
      const [x, y, z] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
      const n = Math.hypot(x, y, z) || 1;
      const i = at(r, c);
      out[i] = x / n;
      out[i + 1] = y / n;
      out[i + 2] = z / n;
    }
  }
}

/**
 * The air a walking body feels, from its feet: the foot that stands tells how fast the ground passes. That is right for a body that crosses a
 * room and for one that runs on the spot in the creator (there the standing foot slides back, and the air with it).
 */
export function createHeadwind(): (dt: number, feet: readonly { x: number; y: number; z: number }[], floor: number, seconds: number) => { x: number; y: number; z: number } {
  const last: { x: number; z: number }[] = [];
  const air = { x: 0, z: 0 };
  return (dt, feet, floor, seconds) => {
    let low = 0;
    feet.forEach((f, i) => {
      if (f.y < feet[low]!.y) low = i;
    });
    const f = feet[low];
    const was = last[low];
    if (f && was && dt > 0.001 && dt < PAUSE_S && f.y - floor < 0.17) {
      const vx = (f.x - was.x) / dt;
      const vz = (f.z - was.z) / dt;
      const k = Math.min(1, 9 / Math.max(Math.hypot(vx, vz), 1e-6));
      const take = 1 - Math.exp(-dt / 0.28);
      air.x += (vx * k - air.x) * take;
      air.z += (vz * k - air.z) * take;
    }
    feet.forEach((q, i) => {
      last[i] = { x: q.x, z: q.z };
    });
    // a breath of air, so that a standing cape is not a board
    const breath = 0.16 * Math.sin(seconds * 1.1) + 0.1 * Math.sin(seconds * 2.3 + 1.7);
    return { x: air.x + breath, y: 0, z: air.z + breath * 0.8 };
  };
}
