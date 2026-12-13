import type { Quaternion, Vector3 } from 'three';

import {
  V,
  axes,
  cruise,
  L,
  PI,
  sin,
  cos,
  C,
  gaps,
  jaws,
  jawEdge,
  cuts,
  cutterAngle,
  clamp,
  mix,
  smooth,
  road,
  type Axes,
} from './course.ts';

/*
 * The simulation of the "Subway Game" hoverboard time trial (MIT, (c) 2026 avenoxai, see docs/SUBWAY-GAME.md).
 * Fixed 120 Hz steps; the same `Run` is driven by the player's buttons, by the recorded winning run (replay) and by the tests.
 * Lap one is recorded; lap two is played on the line the first lap drew, against a ghost that follows the recorded poses.
 */
export const dt = 1 / 120;

/** The buttons held during one step. Steering and throttle are -1..1; `jump` and `flip` are edge-triggered inside `Run.step`. */
export interface Control {
  steer?: number;
  throttle?: number;
  jump?: boolean;
  flip?: boolean;
}
export const NONE: Control = Object.freeze({});
export const RAIL_RATIO = 0.88;
export const G = 36.2;

export type RunMode = 'road' | 'flight' | 'rail' | 'crash' | 'done';
export type FailReason = 'edge' | 'gap' | 'ram' | 'blade' | 'fall';
export type EventType = 'jump' | 'land' | 'near' | 'knot' | 'gate' | 'fail' | 'flip' | 'release' | 'win' | 'loss' | 'catch' | 'shortcut';
export interface RunEvent {
  type: EventType;
  side: number;
  t: number;
  p: number[];
  s: number;
}
/** One recorded pose of the board on lap one: the rail and the ghost are built from these. */
export interface Sample {
  s: number;
  d: number;
  t: number;
  p: Vector3;
  u: Vector3;
  f: Vector3;
  lean: number;
  air: number;
}
export interface Pose extends Axes {
  p: Vector3;
  s: number;
  d: number;
  t: number;
  lean: number;
  air: number;
}

const approach = (v: number, x: number, rate: number): number => mix(v, x, 1 - Math.exp(-rate * dt));
const wrap = (a: number): number => Math.atan2(sin(a), cos(a));
function sampleAt(samples: Sample[], key: 's' | 'd' | 't', x: number): Pose {
  let a = 0,
    b = samples.length - 1;
  while (b - a > 1) {
    const i = (a + b) >> 1;
    if (samples[i]![key] <= x) a = i;
    else b = i;
  }
  const lo = samples[a]!,
    hi = samples[b]!;
  return blend(lo, hi, clamp((x - lo[key]) / (hi[key] - lo[key] || 1)));
}
function blend(a: Sample, b: Sample, k: number): Pose {
  const point = a.p.clone().lerp(b.p, k),
    n = a.u.clone().lerp(b.u, k);
  return {
    ...axes(a.f.clone().lerp(b.f, k).normalize(), n),
    p: point,
    s: mix(a.s, b.s, k),
    d: mix(a.d, b.d, k),
    t: mix(a.t, b.t, k),
    lean: mix(a.lean, b.lean, k),
    air: mix(a.air, b.air, k),
  };
}
export class Run {
  time = 0;
  tick = 0;
  speed = cruise;
  s = 0;
  d = 0;
  lap = 1;
  mode: RunMode = 'road';
  x = 0;
  dx = 0;
  h = 0;
  dh = 0;
  samples: Sample[] = [];
  events: RunEvent[] = [];
  steer = 0;
  air = 0;
  flip = 0;
  angle = 0;
  bank = 0;
  prev: Control = NONE;
  /** Set by the first failure only: why the run ended. */
  reason: FailReason | undefined = undefined;
  /** Time of the crash, of the finish, and of the moment lap two started. */
  dead: number | undefined = undefined;
  finish: number | undefined = undefined;
  gate: number | undefined = undefined;
  margin = 0;
  won = false;
  railLength = 0;
  launchT = 0;
  startD = 0;
  launchAngle = 0;
  lockTime = 0;
  launchU: Vector3 = V();
  pull: Vector3 = V();
  v: Vector3 = V();
  p: Vector3 = V();
  f: Vector3 = V();
  r: Vector3 = V();
  u: Vector3 = V();
  q!: Quaternion;

  constructor() {
    this.time = 0;
    this.tick = 0;
    this.speed = cruise;
    this.s = 0;
    this.d = 0;
    this.lap = 1;
    this.mode = 'road';
    this.x = 0;
    this.dx = 0;
    this.h = 0;
    this.dh = 0;
    this.samples = [];
    this.events = [];
    this.steer = 0;
    this.air = 0;
    this.flip = 0;
    this.angle = 0;
    this.bank = 0;
    this.prev = NONE;
    this.roadPose();
    this.record();
  }
  private setAxes(a: Axes): void {
    this.f = a.f;
    this.r = a.r;
    this.u = a.u;
    this.q = a.q;
  }
  event(type: EventType, side = 0): void {
    this.events.push({ type, side, t: this.time, p: this.p.toArray(), s: this.s });
  }
  fail(reason: FailReason): void {
    if (!this.reason) {
      this.reason = reason;
      this.event('fail');
      this.mode = 'crash';
      this.v = this.f
        .clone()
        .multiplyScalar(this.speed * 0.68)
        .addScaledVector(this.u, 6);
      this.dead = this.time;
    }
  }
  sample(s: number): Pose {
    return sampleAt(this.samples, 's', s);
  }
  byD(d: number): Pose {
    return sampleAt(this.samples, 'd', d);
  }
  /** The ghost's pose on lap two, `null` on lap one. */
  ghost(): Pose | null {
    if (this.lap === 1) return null;
    const gate = this.gate ?? 0,
      t = this.ghostTime();
    return t > gate ? this.extra(t - gate) : sampleAt(this.samples, 't', t);
  }
  ghostTime(): number {
    const gate = this.gate ?? 0,
      t = this.time - gate;
    return (
      t +
      (gate / 18.96 - 1) * t +
      0.22 * (1 - smooth(2, 12, t)) +
      0.89 * smooth(6.2, 10.9, t) * (1 - smooth(12, 17, t))
    );
  }
  extra(t: number): Pose {
    const last = this.samples[this.samples.length - 1]!;
    return { ...blend(last, last, 0), p: last.p.clone().addScaledVector(last.f, t * cruise) };
  }
  record(): void {
    const prev = this.samples[this.samples.length - 1],
      d = prev ? prev.d + this.p.distanceTo(prev.p) : 0;
    this.samples.push({
      s: this.s,
      d,
      t: this.time,
      p: this.p.clone(),
      u: this.u.clone(),
      f: this.f.clone(),
      lean: this.steer,
      air: this.air,
    });
  }
  roadPose(): void {
    const { p, f, r, u, bank } = road(this.s);
    this.p = p.addScaledVector(r, this.x).addScaledVector(u, this.h);
    this.bank = bank;
    const v = f
      .addScaledVector(r, this.dx / this.speed)
      .addScaledVector(u, this.dh / this.speed)
      .normalize();
    this.setAxes(axes(v, u));
  }
  /** Advance one 120 Hz step with the buttons held now. */
  step(control: Control = NONE): void {
    this.tick++;
    this.time = this.tick * dt;
    const jump = control.jump && !this.prev.jump,
      flip = control.flip && !this.prev.flip,
      steer = control.steer || 0;
    this.prev = control;
    if (this.mode === 'crash') {
      this.v.y -= G * dt;
      this.p.addScaledVector(this.v, dt);
      return;
    }
    if (this.mode === 'done') {
      this.speed *= Math.exp(-dt * 1.6);
      this.p.addScaledVector(this.f, this.speed * dt);
      this.angle = approach(this.angle, 0, 4);
      this.align(this.samples[this.samples.length - 1]!);
      return;
    }
    this.steer = approach(this.steer, steer, 9);
    const old = this.s;
    if (this.lap === 1) {
      this.speed = approach(this.speed, cruise * (1 + 0.1 * (control.throttle || 0)), 2.4);
      this.dx = approach(this.dx, steer * 9.4 - this.x * 1.3, 10);
      this.x += this.dx * dt;
      if (jump && this.h === 0) {
        this.dh = 26.7;
        this.event('jump');
      }
      this.s = Math.min(L, this.s + this.speed * dt);
      if (this.dh || this.h) {
        this.h += dt * (this.dh - G * dt * 0.5);
        this.dh -= G * dt;
        if (this.h <= 0) {
          this.h = 0;
          this.dh = 0;
          this.event('land');
        }
      }
      this.air = smooth(0, 6, this.h);
      this.roadPose();
      if (Math.abs(this.x) > road(this.s).w + 0.1 && !this.h) return this.fail('edge');
      if (!this.h && gaps.some(([lo, hi]) => this.s > lo && this.s < hi)) return this.fail('gap');
      for (const j of jaws) {
        const [s, side] = j;
        if (Math.abs(this.s - s) < 1.8 && this.h < 4.9 && this.x * side < jawEdge(j, this.time) + 0.56)
          return this.fail('ram');
        if (old < s && this.s >= s) this.event('near', -side);
      }
      if (old < C[19]! && this.s >= C[19]!) this.event('knot');
      this.record();
      if (this.s > L - 1e-6) {
        this.lap = 2;
        this.gate = this.time;
        this.railLength = this.samples[this.samples.length - 1]!.d;
        this.mode = 'flight';
        this.launchT = this.time;
        this.s = 0;
        this.d = 0;
        this.startD = 0;
        this.angle = 0;
        this.launchAngle = 0;
        this.speed = cruise * 0.945;
        this.launchU = this.u.clone();
        this.v = V(-1, 0, 0.022)
          .multiplyScalar(this.speed)
          .addScaledVector(this.r, this.dx * 0.84);
        this.v.y = 1.25;
        this.event('gate');
      }
      return;
    }
    if (this.mode === 'rail') {
      if (flip) {
        this.flip = 1 - this.flip;
        this.event('flip', this.flip ? 1 : -1);
      }
      const target = this.flip * PI + steer * 1.19 * (this.flip ? -1 : 1);
      this.angle += clamp(target - this.angle, -dt * 10.25, dt * 10.25);
      this.speed =
        approach(this.speed, cruise * (RAIL_RATIO + 0.1 * (control.throttle || 0)), 2.1) -
        this.f.y * dt * 5.2;
      if (jump) {
        this.mode = 'flight';
        this.launchT = this.time - dt;
        this.startD = this.d;
        this.launchU = this.u.clone();
        this.launchAngle = this.angle;
        this.v = this.f
          .clone()
          .multiplyScalar(this.speed)
          .addScaledVector(this.u, this.u.y < -0.65 ? 5.4 : 12);
        this.event(this.u.y < -0.65 ? 'release' : 'jump');
      } else {
        this.d += this.speed * dt;
        const b = this.byD(this.d);
        this.s = b.s;
        this.p = b.p;
        this.align(b);
        this.air = 0;
        // Finite travel of the suspension keeps the board continuous as the
        // magnets engage. Its contact point is constrained to this strand.
        const age = this.time - this.lockTime;
        if (age < 0.083) this.p.addScaledVector(this.pull, (1 - age / 0.083) ** 2);
        if (this.d >= this.railLength) {
          this.finish = this.time;
          this.mode = 'done';
          this.margin =
            this.ghostTime() > (this.gate ?? 0)
              ? ((this.gate ?? 0) - this.ghostTime()) * cruise
              : this.railLength - this.ghost()!.d;
          this.won = this.margin > 0;
          this.event(this.won ? 'win' : 'loss');
          return;
        }
      }
    }
    if (this.mode === 'flight') this.flight(steer);
    if (this.mode === 'rail') {
      for (const c of cuts) {
        const [s] = c;
        if (Math.abs(s - this.s) < 1.75 && Math.abs(wrap(this.angle - cutterAngle(c, this.time))) < 0.96)
          return this.fail('blade');
        if (old < s && this.s >= s && this.s - old < 4)
          this.event('near', Math.sign(sin(this.angle)) || 1);
      }
    }
  }
  align(b: { f: Vector3; u: Vector3 }): void {
    const n = b.u.clone().applyAxisAngle(b.f, this.angle);
    this.setAxes(axes(b.f, n));
  }
  flight(steer: number): void {
    const age = this.time - this.launchT;
    this.v.y -= G * dt;
    this.v.addScaledVector(this.r, steer * 11 * dt);
    this.p.addScaledVector(this.v, dt);
    const gate = this.startD === 0;
    this.air = smooth(0, 0.26, age);
    const f = this.v.clone().normalize();
    this.angle = this.launchAngle * (1 - smooth(0.09, 0.99, age));
    const basis = axes(f);
    this.align(basis);
    // Only free bodies can query other segments. Search swept rail segments in
    // world space. The grind integrator above only advances its own arc length.
    let min = gate ? 1.16 : 1.32,
      hit: Pose | null = null;
    if (age > (gate ? 0.55 : 0.29))
      for (let i = 1; i < this.samples.length; i++) {
        const a = this.samples[i - 1]!,
          b = this.samples[i]!;
        if (b.d < this.startD + 7 || a.p.distanceToSquared(this.p) > 6.25) continue;
        const edge = b.p.clone().sub(a.p),
          k = clamp(this.p.clone().sub(a.p).dot(edge) / (edge.lengthSq() || 1));
        const sep = a.p.clone().addScaledVector(edge, k).distanceTo(this.p);
        if (sep < min && f.dot(b.f) > 0.35 && (gate || this.v.y <= 0)) {
          min = sep;
          hit = blend(a, b, k);
        }
      }
    if (hit) {
      this.lockTime = this.time;
      this.pull = this.p.clone().sub(hit.p);
      this.d = hit.d;
      this.s = hit.s;
      this.mode = 'rail';
      this.flip = 0;
      this.angle = 0;
      this.align(hit);
      this.air = 0;
      this.speed = clamp(this.v.dot(hit.f), cruise * 0.75, cruise * 1.16);
      this.event(gate ? 'catch' : this.d - this.startD > 130 ? 'shortcut' : 'land');
      this.events[this.events.length - 1]!.p = hit.p.toArray();
    } else if (age > 2.35 || this.p.y < -78) this.fail('fall');
  }
}
