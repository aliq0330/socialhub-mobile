/**
 * The monster: where it goes, what it does, and the pose that follows from it. It starts as a glowing core in a crater, builds its first
 * body from parked cars and grows with everything it eats.
 */
import { BONE, HULL, Pose, type PoseInput } from './skeleton.ts';
import { type Rng, type V3, add, ahead, clamp, clone, damp, damp3, dist, flat, lerp, lerp3, norm, segment, set, smooth, sub, v3, wrap } from './math.ts';

export const HEIGHT0 = 13, HEIGHT1 = 88;
export type Act = 'born' | 'walk' | 'eat' | 'slam' | 'beam' | 'throw' | 'roar' | 'stagger' | 'open' | 'dead' | 'idle';
export type Plate = { id: string; bone: number; at: V3; n: V3; alive: boolean; rip: number; r: number; /** Body height from which this weak point exists. */ from: number };
const plate = (id: string, bone: string, at: [number, number, number], n: [number, number, number], r: number, from: number): Plate => ({ id, bone: BONE[bone] as number, at: v3(...at), n: norm(v3(...n)), alive: from <= HEIGHT0, rip: 0, r, from });
export const plates = (): Plate[] => [
  plate('shoulderL', 'armL', [2.75, 8.35, 0.1], [0.5, 0.85, 0.1], 1.5, 0), plate('shoulderR', 'armR', [-2.75, 8.35, 0.1], [-0.5, 0.85, 0.1], 1.5, 24),
  plate('back', 'chest', [0, 7.6, -1.65], [0, 0.25, -1], 1.7, 0), plate('hip', 'pelvis', [0, 4.6, -1.25], [0, 0.3, -1], 1.4, 38), plate('knee', 'shinL', [1.55, 2.5, 1.15], [0.1, 0.3, 1], 1.1, 50), plate('arm', 'foreR', [-4.35, 4.5, 0.3], [-1, 0.1, 0.2], 1.3, 64),
];
export const HEART = { bone: BONE.chest as number, at: v3(0, 7.02, 0.75) };
export const MOUTH = { bone: BONE.head as number, at: v3(0, 8.6, 2.5) };

export class Monster {
  p = v3(); yaw = 0; h = HEIGHT0; speed = 0; act: Act = 'born'; at = 0; pose = new Pose(); mass = 0;
  plates = plates(); heart = 0; open = 0; jaw = 0; glow = 0.4; wounded = 0;
  target = v3(); eatAt: V3 = v3(); aim: V3 = v3(); beamTo: V3 = v3(); hits = 0;
  private phase = 0; private down = { L: true, R: true }; private feet = { L: v3(), R: v3(), L0: v3(), R0: v3() };
  private in_: PoseInput = { x: 0, z: 0, yaw: 0, h: HEIGHT0, hips: 4.2, lean: 0.3, side: 0, twist: 0, footL: v3(), footR: v3(), liftL: 0, liftR: 0, handL: v3(), handR: v3(), headYaw: 0, headPitch: 0, jaw: 0, ribs: 0, breath: 0, tail: [0, 0, 0, 0], tailLift: 0 };
  private readonly rng: Rng; private lastYaw = 0; stepped: { p: V3; power: number }[] = [];

  constructor(rng: Rng) { this.rng = rng; this.rest(); }
  get s(): number { return this.h / 10; }
  /** Point in front of the monster in its own directions: right, up, forward in body heights. */
  local(r: number, u: number, f: number): V3 { const a = ahead(this.yaw), h = this.h; return v3(this.p.x + (a.z * r + a.x * f) * h, u * h, this.p.z + (-a.x * r + a.z * f) * h); }
  mouth(): V3 { return this.pose.point(MOUTH.bone, MOUTH.at); }
  heartAt(): V3 { return this.pose.point(HEART.bone, HEART.at); }
  plateAt(i: number): V3 { const q = this.plates[i] as Plate; return this.pose.point(q.bone, q.at); }
  begin(a: Act): void { this.act = a; this.at = 0; this.hits = 0; }

  rest(): void {
    const f = this.feet; for (const k of ['L', 'R'] as const) { const x = this.local(k === 'L' ? 0.16 : -0.16, 0, 0); set(f[k], x.x, 0, x.z); set(f[`${k}0`], x.x, 0, x.z); }
    this.in_.handL = this.local(0.38, 0.26, 0.1); this.in_.handR = this.local(-0.38, 0.26, 0.1);
  }

  /** Moves towards `target`; true when it is within reach. */
  approach(dt: number, reach: number): boolean {
    const d = flat(this.p, this.target); const want = Math.atan2(this.target.x - this.p.x, this.target.z - this.p.z); const off = wrap(want - this.yaw);
    const top = 6.2 + this.h * 0.105; const go = d > reach ? top * clamp(1.25 - Math.abs(off) * 1.1, 0.12, 1) : 0;
    this.speed = damp(this.speed, go, 1.6, dt); this.yaw = wrap(this.yaw + clamp(off, -1, 1) * Math.min(1, dt * lerp(1.5, 0.8, this.h / HEIGHT1)));
    return d <= reach && Math.abs(off) < 0.5;
  }

  animate(dt: number, now: number): void {
    const I = this.in_, h = this.h, a = this.act, t = this.at, s = this.s; const moving = this.speed;
    const f = ahead(this.yaw); this.p.x += f.x * this.speed * dt; this.p.z += f.z * this.speed * dt;
    // feet: each one stays where it was put until its turn comes
    const period = 1.0 * Math.sqrt(h / 13) + 0.35; const turning = Math.abs(wrap(this.yaw - this.lastYaw)) / Math.max(dt, 1e-4); this.lastYaw = this.yaw;
    const walk = clamp(moving / 3 + turning * 1.5, 0, 1); if (walk > 0.05) this.phase = (this.phase + dt / period) % 1;
    for (const k of ['L', 'R'] as const) {
      const ph = (this.phase + (k === 'L' ? 0 : 0.5)) % 1, up = ph < 0.42 && walk > 0.05, foot = this.feet[k], from = this.feet[`${k}0`]; const sx = k === 'L' ? 0.165 : -0.165; let lift = 0;
      if (up) {
        if (this.down[k]) { this.down[k] = false; set(from, foot.x, 0, foot.z); }
        const u = ph / 0.42, e = u * u * (3 - 2 * u), goal = this.local(sx, 0, 0.02), lead = moving * period * 0.42; goal.x += f.x * lead; goal.z += f.z * lead;
        foot.x = lerp(from.x, goal.x, e); foot.z = lerp(from.z, goal.z, e); lift = Math.sin(Math.PI * u); foot.y = lift * h * 0.085 * (0.4 + 0.6 * walk);
      } else if (!this.down[k]) { this.down[k] = true; foot.y = 0; this.stepped.push({ p: clone(foot), power: h / HEIGHT1 }); }
      const ankle = v3(foot.x, foot.y + 0.6 * s, foot.z); if (k === 'L') { I.footL = ankle; I.liftL = lift; } else { I.footR = ankle; I.liftR = lift; }
    }
    const sway = Math.sin(this.phase * Math.PI * 2);
    // everything below is a goal; the body follows it slowly, the bigger it is
    const g = { hips: 4.15, lean: 0.34, side: sway * 0.06 * walk, twist: sway * -0.16 * walk, headYaw: 0, headPitch: 0.08, jaw: 0.12 + 0.06 * Math.sin(now * 1.3), ribs: this.open, tailLift: 0, glow: 0.42 + 0.08 * Math.sin(now * 2.1) };
    let hl = this.local(0.36 + 0.02 * sway, 0.25 + 0.03 * Math.max(0, sway), 0.12 - sway * 0.17 * walk), hr = this.local(-0.36 + 0.02 * sway, 0.25 + 0.03 * Math.max(0, -sway), 0.12 + sway * 0.17 * walk); let quick = 5;
    const look = (p: V3): void => { const m = this.pose.headOf(BONE.head as number); g.headYaw = clamp(wrap(Math.atan2(p.x - m.x, p.z - m.z) - this.yaw), -1.0, 1.0); g.headPitch = clamp(-Math.atan2(p.y - m.y, Math.max(1, flat(p, m))), -0.7, 0.75); };
    if (a === 'walk' || a === 'idle') look(this.aim);
    else if (a === 'eat') {
      look(this.eatAt); g.jaw = 0.75 + 0.2 * Math.sin(now * 5); g.lean = 0.42; g.glow = 1; const c = (t * 0.62) % 1, left = Math.floor(t * 0.62) % 2 === 0; const grab = c < 0.4 ? smooth(0, 0.4, c) : 1 - smooth(0.45, 0.95, c);
      const m = this.mouth(); const goal = lerp3(add(m, v3(0, -0.06 * h, 0)), this.eatAt, grab); const other = this.local(left ? -0.3 : 0.3, 0.42, 0.24); if (left) { hl = goal; hr = other; } else { hr = goal; hl = other; } quick = 7;
    } else if (a === 'slam') {
      const up = smooth(0, 0.85, t) * (1 - smooth(1.0, 1.16, t)), hit = smooth(1.0, 1.16, t) * (1 - smooth(1.7, 2.5, t)); g.lean = 0.34 - up * 0.62 + hit * 0.62; g.hips = 4.15 + up * 0.2 - hit * 1.15; g.jaw = 0.3 + up * 0.6; g.headPitch = -up * 0.4 + hit * 0.3; quick = t > 0.95 && t < 1.4 ? 22 : 6;
      for (const q of [1, -1]) { const base = q > 0 ? hl : hr; const top = this.local(0.2 * q, 1.12, 0.14), low = this.local(0.13 * q, 0.13, 0.42); const w = lerp3(lerp3(base, top, up), low, hit); if (q > 0) hl = w; else hr = w; } g.glow = 0.5 + up * 0.7;
    } else if (a === 'beam') {
      const wind = smooth(0, 1.1, t) * (1 - smooth(1.2, 1.45, t)), on = smooth(1.2, 1.45, t) * (1 - smooth(3.9, 4.3, t)); if (t > 1.1) look(this.beamTo); g.headPitch = g.headPitch * (t > 1.1 ? 1 : 0) - wind * 0.75; g.lean = 0.3 - wind * 0.35 + on * 0.2; g.jaw = 0.25 + on * 0.95 + wind * 0.2; g.glow = 0.5 + wind * 0.9 + on * 0.9; quick = 6;
      hl = this.local(0.4, 0.32, -0.02); hr = this.local(-0.4, 0.32, -0.02);
    } else if (a === 'throw') {
      const wind = smooth(0, 0.9, t) * (1 - smooth(1.05, 1.25, t)), rel = smooth(1.05, 1.25, t) * (1 - smooth(1.6, 2.2, t)); hr = lerp3(lerp3(hr, this.local(-0.3, 1.0, -0.22), wind), this.local(-0.12, 0.72, 0.46), rel); g.twist = wind * -0.5 + rel * 0.55; g.lean = 0.3 - wind * 0.3 + rel * 0.35; look(this.aim); g.jaw = 0.4 + rel * 0.4; quick = 11;
    } else if (a === 'roar' || a === 'born') {
      const k = a === 'born' ? smooth(5.2, 6.4, t) * (1 - smooth(9.0, 9.9, t)) : smooth(0, 0.6, t) * (1 - smooth(1.9, 2.6, t)); const r = Math.sin(now * 37) * 0.02 * k; g.lean = 0.34 - k * 0.66 + r; g.headPitch = -k * 0.55 + r; g.jaw = 0.1 + k * 0.95 + r; g.glow = 0.45 + k * 0.9; hl = lerp3(hl, this.local(0.52, 0.48, 0.02), k); hr = lerp3(hr, this.local(-0.52, 0.48, 0.02), k); g.tailLift = k * 0.5;
      if (a === 'born') { const rise = smooth(2.6, 5.4, t); g.hips = lerp(1.7, 4.15, rise); g.lean += (1 - rise) * 1.15; if (rise < 1) { hl = lerp3(this.local(0.3, 0.05, 0.42), hl, rise); hr = lerp3(this.local(-0.3, 0.05, 0.42), hr, rise); } }
    } else if (a === 'stagger') {
      const k = smooth(0, 0.18, t) * (1 - smooth(1.2, 2.4, t)); g.lean = 0.34 - k * 0.72; g.side = k * 0.2 * (this.hits ? 1 : -1); g.headPitch = -k * 0.5; g.headYaw = k * 0.6; g.jaw = 0.2 + k * 0.8; g.hips = 4.15 - k * 0.35; g.glow = 0.4 + k * 1.2; hl = lerp3(hl, this.local(0.55, 0.6, -0.1), k); hr = lerp3(hr, this.local(-0.5, 0.42, -0.2), k); quick = 9;
    } else if (a === 'open') {
      const k = smooth(0, 1.2, t); const r = Math.sin(now * 23) * 0.012; g.hips = 4.15 - k * 1.5; g.lean = 0.3 - k * 0.42 + r; g.headPitch = -k * 0.5 + r; g.jaw = 0.4 + 0.35 * Math.sin(now * 3); g.glow = 1.1; hl = lerp3(hl, this.local(0.47, 0.16, 0.12), k); hr = lerp3(hr, this.local(-0.47, 0.16, 0.12), k);
    } else if (a === 'dead') {
      const k = smooth(0, 3.4, t); g.hips = 4.15 - k * 2.7; g.lean = -0.1 + k * 1.1; g.headPitch = -0.6 + k * 1.2; g.jaw = 0.9; g.ribs = 1; g.glow = 2.2 * (1 - smooth(2.6, 4.2, t)); hl = this.local(0.5, 0.4 - k * 0.35, 0.2); hr = this.local(-0.5, 0.4 - k * 0.35, 0.2); quick = 2.5;
    }
    const slow = quick * lerp(1, 0.62, h / HEIGHT1); I.x = this.p.x; I.z = this.p.z; I.yaw = this.yaw; I.h = h; I.breath = Math.sin(now * 1.5);
    const bob = Math.abs(Math.cos(this.phase * Math.PI * 2)) * 0.14 * walk; I.hips = damp(I.hips, g.hips - bob, slow, dt); I.lean = damp(I.lean, g.lean, slow, dt); I.side = damp(I.side, g.side, slow, dt); I.twist = damp(I.twist, g.twist, slow, dt); I.headYaw = damp(I.headYaw, g.headYaw, slow * 0.8, dt); I.headPitch = damp(I.headPitch, g.headPitch, slow, dt);
    I.jaw = damp(I.jaw, g.jaw, 9, dt); I.ribs = damp(I.ribs, g.ribs, 3, dt); I.tailLift = damp(I.tailLift, g.tailLift, slow, dt); damp3(I.handL, hl, slow * 1.3, dt); damp3(I.handR, hr, slow * 1.3, dt); this.jaw = I.jaw; this.glow = damp(this.glow, g.glow + this.wounded * 0.6, 5, dt); this.wounded = Math.max(0, this.wounded - dt * 0.7);
    for (let q = 0; q < 4; q++) I.tail[q] = damp(I.tail[q] ?? 0, Math.sin(now * 0.9 - q * 0.75) * (0.1 + 0.05 * q) - clamp(turning, 0, 1) * 0.1, 3, dt);
    this.pose.solve(I); this.at += dt;
  }

  /** Nearest part of the body to a point: how deep it is inside (negative = outside) and which way is out. */
  touch(p: V3, slack: number): { deep: number; n: V3; bone: number } | null {
    if (dist(p, v3(this.p.x, this.h * 0.45, this.p.z)) > this.h * 1.15) return null;
    let best: { deep: number; n: V3; bone: number } | null = null;
    for (const b of HULL) {
      const a = this.pose.headOf(b.bone), e = this.pose.tailOf(b.bone), q = segment(p, a, e), deep = b.r * this.s + slack - q.d; if (deep > 0 && (!best || deep > best.deep)) best = { deep, n: norm(sub(p, lerp3(a, e, q.t))), bone: b.bone };
    }
    return best;
  }
  jitter(r: number): V3 { return v3(this.rng.range(-r, r), this.rng.range(-r, r), this.rng.range(-r, r)); }
}

