import type { V3 } from '../engine/pick.ts';

export type CameraMode = 'orbit' | 'top';
export interface Pose {
  x: number;
  y: number;
  z: number;
  /** Turn around the point looked at, radians; 0 = from the front (+z). */
  yaw: number;
  /** 0 = level with the ground, PI/2 = from straight above. */
  tilt: number;
  /** Distance. */
  far: number;
  fov: number;
}

const NEAREST = 2.2;
const FARTHEST = 95;
const LOWEST = 0.06;
const HIGHEST = Math.PI / 2 - 0.001;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** The editor's camera: circles around a point on the floor, glides to where it is sent, and gives the ray under a finger. Pure numbers. */
export class Rig {
  goal: Pose = { x: 0, y: 0, z: 0, yaw: 0.6, tilt: 0.55, far: 24, fov: 42 };
  now: Pose = { ...this.goal };
  mode: CameraMode = 'orbit';
  private before: Pose | null = null;
  private w = 1;
  private h = 1;
  /** Part of the screen's height that something covers from below: the middle of the view moves up by half of it. */
  cover = 0;
  private covered = 0;
  /** Half the plot: the camera stays over it. */
  reach = 30;

  size(w: number, h: number): void {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
  }
  /** Shows a circle of this radius around a point. */
  frame(x: number, y: number, z: number, radius: number, more: Partial<Pose> = {}): void {
    const half = Math.tan(((more.fov ?? this.goal.fov) * Math.PI) / 360) * Math.min(1, this.w / this.h);
    this.goal = { ...this.goal, x, y, z, far: clamp(radius / Math.max(0.05, half), NEAREST, FARTHEST), ...more };
  }
  setMode(m: CameraMode): void {
    if (m === this.mode) return;
    this.mode = m;
    if (m === 'top') {
      this.before = this.goal;
      const half = Math.tan((this.goal.fov * Math.PI) / 360);
      const fov = 20;
      this.goal = { ...this.goal, yaw: Math.round(this.goal.yaw / (Math.PI / 2)) * (Math.PI / 2), tilt: HIGHEST, fov, far: clamp((this.goal.far * half) / Math.tan((fov * Math.PI) / 360), NEAREST, FARTHEST * 1.6) };
    } else {
      const b = this.before;
      this.goal = b ? { ...this.goal, tilt: b.tilt, fov: b.fov, far: b.far } : { ...this.goal, tilt: 0.8, fov: 42 };
    }
  }
  orbit(dx: number, dy: number): void {
    if (this.mode === 'top') return this.slide(dx, dy);
    this.goal = { ...this.goal, yaw: this.goal.yaw - dx * 0.006, tilt: clamp(this.goal.tilt + dy * 0.0055, LOWEST, HIGHEST) };
    this.now = { ...this.now, yaw: this.goal.yaw, tilt: this.goal.tilt };
  }
  /** Two fingers: the ground follows them. */
  slide(dx: number, dy: number): void {
    const p = this.goal;
    const px = (2 * p.far * Math.tan((p.fov * Math.PI) / 360)) / this.h;
    const s = Math.sin(p.yaw);
    const c = Math.cos(p.yaw);
    const up = (dy * px) / Math.max(0.35, Math.sin(p.tilt));
    const m = this.reach;
    const x = clamp(p.x - dx * px * c - up * s, -m, m);
    const z = clamp(p.z + dx * px * s - up * c, -m, m);
    this.goal = { ...p, x, z };
    this.now = { ...this.now, x, z };
  }
  zoom(ratio: number): void {
    const far = clamp(this.goal.far / clamp(ratio, 0.5, 2), NEAREST, FARTHEST * (this.mode === 'top' ? 1.6 : 1));
    this.goal = { ...this.goal, far };
    this.now = { ...this.now, far };
  }
  /** Quarter turns (the compass button). */
  turn(quarters: number): void {
    this.goal = { ...this.goal, yaw: (Math.round(this.goal.yaw / (Math.PI / 2)) + quarters) * (Math.PI / 2) };
  }

  /** Glides on; true while it moves. */
  step(dt: number): boolean {
    const k = 1 - Math.exp(-dt * 9);
    let moves = false;
    const n = { ...this.now };
    for (const a of ['x', 'y', 'z', 'yaw', 'tilt', 'far', 'fov'] as const) {
      const d = this.goal[a] - n[a];
      if (Math.abs(d) < 1e-4) n[a] = this.goal[a];
      else {
        n[a] += Math.abs(d) < 2e-3 ? d : d * k;
        moves = true;
      }
    }
    this.now = n;
    const d = this.cover - this.covered;
    this.covered += Math.abs(d) < 2e-3 ? d : d * k;
    return moves || d !== 0;
  }

  eye(): V3 {
    const p = this.now;
    const flat = Math.cos(p.tilt) * p.far;
    const high = Math.sin(p.tilt) * p.far;
    // lower, for a view that sits higher; but never into the ground
    const most = Math.max(0, high - 0.5) / Math.max(0.05, Math.cos(p.tilt));
    const low = Math.min(this.covered * Math.tan((p.fov * Math.PI) / 360) * p.far, most);
    const side = Math.sin(p.tilt) * low;
    return [p.x + Math.sin(p.yaw) * (flat + side), p.y + high - Math.cos(p.tilt) * low, p.z + Math.cos(p.yaw) * (flat + side)];
  }
  /** Right, up and forward of the picture. */
  axes(): { right: V3; up: V3; fwd: V3 } {
    const { yaw, tilt } = this.now;
    const s = Math.sin(yaw);
    const c = Math.cos(yaw);
    const st = Math.sin(tilt);
    const ct = Math.cos(tilt);
    return { right: [c, 0, -s], up: [-s * st, ct, -c * st], fwd: [-s * ct, -st, -c * ct] };
  }
  ray(px: number, py: number): { o: V3; d: V3 } {
    const { right, up, fwd } = this.axes();
    const t = Math.tan((this.now.fov * Math.PI) / 360);
    const u = ((px / this.w) * 2 - 1) * t * (this.w / this.h);
    const v = (1 - (py / this.h) * 2) * t;
    const d = [0, 1, 2].map((i) => fwd[i]! + right[i]! * u + up[i]! * v);
    const L = Math.hypot(d[0]!, d[1]!, d[2]!);
    return { o: this.eye(), d: [d[0]! / L, d[1]! / L, d[2]! / L] };
  }
  /** Where a point is on the screen; null behind the camera. */
  spot(x: number, y: number, z: number): { x: number; y: number; far: number } | null {
    const e = this.eye();
    const { right, up, fwd } = this.axes();
    const v = [x - e[0], y - e[1], z - e[2]];
    const dot = (a: V3) => a[0] * v[0]! + a[1] * v[1]! + a[2] * v[2]!;
    const far = dot(fwd);
    if (far < 0.05) return null;
    const t = Math.tan((this.now.fov * Math.PI) / 360) * far;
    return { x: ((dot(right) / (t * (this.w / this.h))) * 0.5 + 0.5) * this.w, y: (0.5 - (dot(up) / t) * 0.5) * this.h, far };
  }
}
