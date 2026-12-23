import { clamp, lerp } from './terrain.ts';

/**
 * The camera of the map: it looks at a point of the ground from a distance; the farther away, the steeper. Pure numbers, no three.js, so touches, signs
 * and flights are tested in Node; the renderer copies `eye` and `at`.
 */
export const NEAREST = 24;
/** The way the map is turned until somebody turns it. */
export const YAW = -0.32;
export const FOV = 34;
const TAN = Math.tan((FOV / 2) * (Math.PI / 180));

export interface Reach {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** The farthest distance. */
  d: number;
}
export interface Look {
  x: number;
  z: number;
  d: number;
  /** Left out in a flight: the map stays turned as it is. */
  yaw?: number;
}
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
interface Flight {
  from: Required<Look>;
  to: Required<Look>;
  t: number;
  ms: number;
  hop: number;
  done?: () => void;
}

export class MapCamera {
  x: number;
  z: number;
  d: number;
  yaw: number;
  /** Height of what is looked at: from near the camera goes up and down with the hills. */
  y = 0;
  /** Height of the ground at a point of the world. */
  floor: (x: number, z: number) => number = () => 0;
  /** Part of the height the picture is moved up by (a sheet covers the lower part). */
  lift = 0;
  private liftTo = 0;
  private vx = 0;
  private vz = 0;
  private flight: Flight | null = null;
  w = 390;
  h = 700;
  reach: Reach;
  /** No flights and no gliding on: everything is there at once. */
  still = false;
  // right, up, forward and the eye, kept by `place`
  readonly eye = [0, 0, 0] as [number, number, number];
  private r = [1, 0, 0];
  private u = [0, 1, 0];
  private f = [0, 0, -1];

  constructor(reach: Reach, look: Look) {
    this.reach = reach;
    this.x = look.x;
    this.z = look.z;
    this.d = look.d;
    this.yaw = look.yaw ?? YAW;
    this.place();
  }

  set(o: { still?: boolean; reach?: Reach }): void {
    if (o.still !== undefined) this.still = o.still;
    if (o.reach) this.reach = o.reach;
  }
  get look(): Required<Look> {
    return { x: this.x, z: this.z, d: this.d, yaw: this.yaw };
  }
  get flying(): boolean {
    return this.flight !== null;
  }
  size(w: number, h: number): void {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.place();
  }
  /** The whole main island in a picture of this shape. */
  whole(): Look {
    const a = this.w / this.h;
    return { x: -22, z: a < 0.8 ? 14 : 0, d: clamp(Math.max(620, 365 / a), 500, this.reach.d), yaw: a < 0.8 ? -0.1 : YAW };
  }
  /** Goes farther away on a narrow screen, so that the same ground is seen. */
  wide(d: number): number {
    return d * Math.max(1, 0.55 / (this.w / this.h));
  }

  place(): void {
    const f = clamp(Math.log(this.d / NEAREST) / Math.log(720 / NEAREST), 0, 1);
    const pitch = lerp(0.56, 1.06, f);
    this.y = this.floor(this.x, this.z) * (1 - clamp((this.d - 90) / 240, 0, 1));
    const up = Math.sin(pitch);
    const back = Math.cos(pitch);
    const sy = Math.sin(this.yaw);
    const cy = Math.cos(this.yaw);
    this.eye[0] = this.x + sy * back * this.d;
    this.eye[1] = this.y + up * this.d;
    this.eye[2] = this.z + cy * back * this.d;
    this.f = [-sy * back, -up, -cy * back];
    this.r = [cy, 0, -sy];
    this.u = [-sy * up, back, -cy * up];
  }

  /** A point of the world on the screen, and how far in front of the camera it is. */
  project(x: number, y: number, z: number): { x: number; y: number; far: number } {
    const dx = x - this.eye[0], dy = y - this.eye[1], dz = z - this.eye[2];
    const far = dx * this.f[0]! + dy * this.f[1]! + dz * this.f[2]!;
    const k = this.h / 2 / TAN / Math.max(0.01, far);
    return {
      x: this.w / 2 + (dx * this.r[0]! + dz * this.r[2]!) * k,
      y: this.h / 2 - (dx * this.u[0]! + dy * this.u[1]! + dz * this.u[2]!) * k - this.lift * this.h,
      far,
    };
  }
  /** What lies under a point of the screen, hills and all. */
  pick(sx: number, sy: number): { x: number; z: number } | null {
    let p = this.ground(sx, sy);
    for (let i = 0; p && i < 6; i++) {
      const y = this.floor(p.x, p.z);
      p = this.ground(sx, sy, y);
    }
    return p;
  }
  /** The ground (a flat one, as high as what is looked at) under a point of the screen; null above the horizon. */
  ground(sx: number, sy: number, y = this.y): { x: number; z: number } | null {
    const k = (2 * TAN) / this.h;
    const a = (sx - this.w / 2) * k;
    const b = (this.h / 2 - sy - this.lift * this.h) * k;
    const dy = this.f[1]! + this.u[1]! * b;
    if (dy > -0.02) return null;
    const t = (y - this.eye[1]) / dy;
    return { x: this.eye[0] + (this.f[0]! + this.r[0]! * a + this.u[0]! * b) * t, z: this.eye[2] + (this.f[2]! + this.r[2]! * a + this.u[2]! * b) * t };
  }

  private bound(): void {
    this.x = clamp(this.x, this.reach.x0, this.reach.x1);
    this.z = clamp(this.z, this.reach.z0, this.reach.z1);
    this.d = clamp(this.d, NEAREST, this.reach.d);
  }
  stop(): void {
    this.flight = null;
    this.vx = this.vz = 0;
  }
  /** The ground under the finger stays under the finger. */
  drag(ax: number, ay: number, bx: number, by: number): void {
    this.flight = null;
    const a = this.ground(ax, ay);
    const b = this.ground(bx, by);
    if (!a || !b) return;
    this.vx = a.x - b.x;
    this.vz = a.z - b.z;
    this.x += this.vx;
    this.z += this.vz;
    this.bound();
    this.place();
  }
  /** Lets go: glides on at the finger's speed (points per second). */
  release(speedX: number, speedY: number): void {
    const cx = this.w / 2;
    const cy = this.h / 2;
    const a = this.ground(cx, cy);
    const b = this.ground(cx + clamp(speedX, -2500, 2500) / 10, cy + clamp(speedY, -2500, 2500) / 10);
    this.vx = a && b ? (a.x - b.x) * 10 : 0;
    this.vz = a && b ? (a.z - b.z) * 10 : 0;
    if (this.still || Math.hypot(speedX, speedY) < 60) this.vx = this.vz = 0;
  }
  /** `by` < 1 comes closer; the ground under the point stays there. */
  zoom(by: number, sx: number, sy: number): void {
    this.flight = null;
    this.vx = this.vz = 0;
    const a = this.ground(sx, sy);
    this.d = clamp(this.d * by, NEAREST, this.reach.d);
    this.place();
    const b = this.ground(sx, sy);
    if (a && b) {
      this.x += a.x - b.x;
      this.z += a.z - b.z;
    }
    this.bound();
    this.place();
  }
  /** Turns the map around the point between two fingers. */
  turn(by: number, sx: number, sy: number): void {
    this.flight = null;
    const a = this.ground(sx, sy);
    this.yaw = wrap(this.yaw + by);
    this.place();
    const b = this.ground(sx, sy);
    if (a && b) {
      this.x += a.x - b.x;
      this.z += a.z - b.z;
    }
    this.bound();
    this.place();
  }
  fly(to: Look, ms = 1100, done?: () => void): void {
    this.vx = this.vz = 0;
    const goal = { x: clamp(to.x, this.reach.x0, this.reach.x1), z: clamp(to.z, this.reach.z0, this.reach.z1), d: clamp(to.d, NEAREST, this.reach.d), yaw: this.yaw + wrap((to.yaw ?? this.yaw) - this.yaw) };
    if (this.still) {
      this.flight = null;
      Object.assign(this, goal);
      this.place();
      done?.();
      return;
    }
    // over a long way the camera rises a little and comes down again
    const far = Math.hypot(goal.x - this.x, goal.z - this.z);
    this.flight = { from: this.look, to: goal, t: 0, ms, hop: goal.d < 200 ? Math.min(0.55, far / 220) : 0, done };
  }
  raise(part: number): void {
    this.liftTo = part;
    if (this.still) this.lift = part;
    this.place();
  }

  /** Moves on by `dt` seconds; true while something moves. */
  step(dt: number): boolean {
    let moving = false;
    const g = this.flight;
    if (g) {
      moving = true;
      g.t = Math.min(1, g.t + (dt * 1000) / g.ms);
      const e = g.t < 0.5 ? 4 * g.t ** 3 : 1 - (-2 * g.t + 2) ** 3 / 2;
      this.x = lerp(g.from.x, g.to.x, e);
      this.z = lerp(g.from.z, g.to.z, e);
      this.yaw = lerp(g.from.yaw, g.to.yaw, e);
      this.d = Math.min(this.reach.d, Math.exp(lerp(Math.log(g.from.d), Math.log(g.to.d), e) + Math.sin(Math.PI * e) * g.hop));
      if (g.t >= 1) {
        this.flight = null;
        this.yaw = wrap(this.yaw);
        g.done?.();
      }
    } else if (Math.hypot(this.vx, this.vz) > this.d * 0.01) {
      moving = true;
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      const k = Math.exp(-dt * 4.6);
      this.vx *= k;
      this.vz *= k;
      this.bound();
    } else this.vx = this.vz = 0;
    if (Math.abs(this.lift - this.liftTo) > 0.001) {
      moving = true;
      this.lift = lerp(this.lift, this.liftTo, 1 - Math.exp(-dt * 7));
    } else this.lift = this.liftTo;
    if (moving) this.place();
    return moving;
  }
}
