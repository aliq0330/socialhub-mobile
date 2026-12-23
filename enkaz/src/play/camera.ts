/** The camera: over the shoulder in the fight, on rails when the monster is born and when it falls. */
import { type V3, add, clamp, damp, lerp3, mul, norm, smooth, sub, v3, wrap } from '../sim/math.ts';
import type { World } from '../sim/world.ts';
import type { Stage } from '../render/stage.ts';
import type { Controls } from './input.ts';

export class Rig {
  private pos = v3(60, 30, 60); private at = v3(); private back = 7; private fov = 66; private trauma = 0; private roll = 0; private dip = 0; private kick = 0; private angle = 0; private lift = 0; private spin = 1; private from = v3(); private look = v3(); private blend = 1; private last = ''; private dist = 0; private readonly s: Stage; private readonly c: Controls; t = 0;
  constructor(s: Stage, c: Controls) { this.s = s; this.c = c; }
  shake(k: number): void { this.trauma = Math.min(1, this.trauma + k); }
  land(k: number): void { this.dip = Math.min(1.4, this.dip + k); }
  punch(k: number): void { this.kick = k; }
  reset(): void { this.last = ''; this.blend = 1; this.trauma = 0; }
  /** The widest open view around a point. */
  private open(w: World, c: V3, r: number, y: number): number { let best = 0, d0 = -1; for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; let d = 0; for (const e of [-0.2, 0, 0.2]) { const h = w.city.ray(c, norm(v3(Math.sin(a + e) * r, y - c.y, Math.cos(a + e) * r)), r * 1.3); d += h ? h.dist : r * 1.3; } if (d > d0) { d0 = d; best = a; } } return best; }

  /** The match begins high behind the person, in open air: a straight line from the monster's face to the roof would go through buildings. */
  private above(w: World, p: V3): V3 { const f = v3(Math.sin(this.c.yaw), 0, Math.cos(this.c.yaw)), o = add(p, v3(0, 2.3, 0)); let best = add(o, v3(0, 3, 0)), far = 0; for (const up of [0.45, 0.8, 1.4]) { const d = norm(add(mul(f, -1), v3(0, up, 0))), h = w.city.ray(o, d, 24), l = h ? h.dist - 1.5 : 22; if (l > far + 3) { far = l; best = add(o, mul(d, l)); } } return best; }
  private walled(w: World, a: V3, b: V3): boolean { const d = sub(b, a), l = Math.hypot(d.x, d.y, d.z); return l > 0.5 && w.city.ray(a, norm(d), l) !== null; }

  update(w: World, dt: number): void {
    this.t += dt; const m = w.monster, p = w.me, cam = this.s.camera, tall = innerHeight > innerWidth; let pos: V3, at: V3, fov = tall ? 76 : 60; const phase = w.phase;
    if (phase !== this.last) { if (phase === 'play' || phase === 'finale') { this.from = { ...this.pos }; this.look = { ...this.at }; this.blend = 0; } if (phase === 'play') { this.c.yaw = Math.atan2(m.p.x - p.p.x, m.p.z - p.p.z); this.c.pitch = 0.02; this.from = this.above(w, p.p); this.look = v3(m.p.x, m.h * 0.6, m.p.z); } if (phase === 'finale') { this.dist = 0; this.lift = 0; this.angle = this.open(w, v3(m.p.x, m.h * 0.75, m.p.z), m.h * 1.25, m.h * 0.45); } this.last = phase; }
    if (phase === 'title') { const a = 0.62 + this.t * 0.022; pos = v3(Math.sin(a) * 74, 13 + Math.sin(this.t * 0.1) * 5, Math.cos(a) * 74); const h = w.city.ray(v3(0, 24, 0), norm(sub(pos, v3(0, 24, 0))), 90); if (h) pos = v3(Math.sin(a) * 34, 15, Math.cos(a) * 34); pos = v3(39 + Math.sin(this.t * 0.13) * 5, 5.5 + Math.sin(this.t * 0.17) * 2.5, 62 + Math.cos(this.t * 0.11) * 6); at = v3(3 + Math.sin(this.t * 0.07) * 4, 21, -8); fov = tall ? 78 : 58; }
    else if (phase === 'intro') {
      const t = w.clock, s = w.start; if (t < 2.1) { pos = v3(s.x + 4, 2.4, s.z + 33); at = lerp3(v3(s.x - 26, 62, s.z - 50), v3(s.x, 5, s.z), smooth(0.3, 2, t)); fov = tall ? 84 : 66; } else if (t < 5.3) { const k = smooth(2.1, 5.3, t); pos = v3(s.x + 4 - k * 9, 2.4 + k * 0.6, s.z + 33 - k * 7); at = v3(s.x, 4 + k * 6.5, s.z); fov = tall ? 80 : 62; } else { const k = smooth(5.3, 8.2, t); const hd = m.mouth(), a = m.yaw - 0.32; pos = lerp3(v3(s.x - 5, 3, s.z + 26), v3(m.p.x + Math.sin(a) * 25, 4.2, m.p.z + Math.cos(a) * 25), k); at = lerp3(v3(s.x, 10.5, s.z), v3((hd.x + m.p.x) / 2, 8.6, (hd.z + m.p.z) / 2), smooth(5.2, 6, t)); fov = tall ? 76 : 56; }
    } else if (phase === 'finale' || phase === 'result') {
      const c = w.won ? v3(m.p.x, Math.max(8, m.h * 0.42), m.p.z) : v3(m.p.x, m.h * 0.62, m.p.z); this.dist = damp(this.dist, 1, 1, dt); const r = m.h * (w.won ? 1.35 : 1.15) + 12, y = m.h * 0.38 + 6; const view = (g: number, up: number): { p: V3; ok: boolean; l: number } => { const d = norm(v3(Math.sin(g) * r, y + up - c.y, Math.cos(g) * r)), h = w.city.ray(c, d, r), l = h ? h.dist - 3 : r; return { p: add(c, mul(d, Math.max(m.h * 0.5, l))), ok: l >= m.h * 0.5, l }; };
      // in a narrow street it looks from above the roofs; where the corner of a building would come between, it turns back
      if (this.dist < 0.05) this.spin = 1; while (!view(this.angle, this.lift).ok && this.lift < m.h * 3) this.lift += m.h * 0.15;
      const now = view(this.angle, this.lift), next = this.angle + this.spin * dt * 0.07; if (view(next, this.lift).l < now.l - m.h * 0.12) this.spin = -this.spin; else this.angle = next; pos = view(this.angle, this.lift).p; pos.y = Math.max(3, pos.y); at = c; fov = tall ? 82 : 60;
    } else {
      // over the shoulder
      const held = p.state === 'cling' || p.state === 'zip'; if (this.c.sinceLook > 1.1 && !held) { const s = Math.hypot(p.v.x, p.v.z); if (s > 9) this.c.yaw += wrap(Math.atan2(p.v.x, p.v.z) - this.c.yaw) * Math.min(1, dt * 0.9 * clamp(s / 30, 0.2, 1)) * (this.c.input.my > -0.2 ? 1 : 0); this.c.pitch = damp(this.c.pitch, clamp(p.v.y * 0.006, -0.24, 0.16), 0.55, dt); }
      if (held && p.hook && this.c.sinceLook > 0.5) { const d = sub(p.hook.p, p.p); if (p.state === 'zip') this.c.yaw += wrap(Math.atan2(d.x, d.z) - this.c.yaw) * Math.min(1, dt * 3); }
      const y = this.c.yaw, x = this.c.pitch, f = v3(Math.sin(y) * Math.cos(x), Math.sin(x), Math.cos(y) * Math.cos(x)), right = v3(-Math.cos(y), 0, Math.sin(y)); const sp = p.speed; const near = add(p.p, v3(0, 1.75 - this.dip * 0.35, 0)); const want = (p.state === 'cling' ? 9.5 : 5.6 + clamp(sp / 40, 0, 1) * 2.2) * (tall ? 1.1 : 1); const o = add(add(near, mul(right, tall ? 0.45 : 1.0)), v3(0, 0.55, 0)); const h = w.city.ray(near, norm(sub(add(o, mul(f, -want)), near)), want + 0.7); this.back = h && h.dist < this.back + 0.6 ? Math.max(0.7, h.dist - 0.6) : damp(this.back, want, 4, dt); const dir = norm(sub(add(o, mul(f, -want)), near)); pos = add(near, mul(dir, this.back)); pos.y = Math.max(0.35, pos.y); at = add(add(o, mul(f, 30)), v3()); this.s.people.hideMe = this.back < 1.5; fov += clamp((sp - 12) / 45, 0, 1) * 17; const lat = (p.v.x * right.x + p.v.z * right.z) / 40; this.roll = damp(this.roll, p.state === 'swing' || p.glide ? -lat * 0.16 : 0, 3, dt); }
    if (phase !== 'play') this.s.people.hideMe = false; else this.s.uSpeed.value = damp(this.s.uSpeed.value, clamp((p.speed - 24) / 34, 0, 1), 4, dt); if (phase !== 'play') { this.roll = damp(this.roll, 0, 3, dt); this.s.uSpeed.value = damp(this.s.uSpeed.value, 0, 5, dt); }
    if (this.blend === 0 && phase === 'finale' && this.walled(w, this.from, pos)) this.blend = 1;
    if (this.blend < 1) { this.blend = Math.min(1, this.blend + dt / (phase === 'play' ? 1.3 : 0.9)); const k = smooth(0, 1, this.blend), q = lerp3(this.from, pos, k); if (w.city.chunkAtPoint(q) >= 0) this.blend = 1; else { pos = q; at = lerp3(this.look, at, k); } }
    this.kick = damp(this.kick, 0, 5, dt); this.dip = damp(this.dip, 0, 7, dt); this.fov = damp(this.fov, fov, phase === 'play' ? 5 : 12, dt); this.pos = pos; this.at = at; this.trauma = Math.max(0, this.trauma - dt * 0.85); const k = this.trauma * this.trauma, q = this.t; const n = (a: number, b: number): number => Math.sin(q * a) * 0.6 + Math.sin(q * b + 1.7) * 0.4; const close = phase === 'play' ? 0.34 : 0.7;
    cam.position.set(pos.x + n(41, 67) * k * close, Math.max(0.3, pos.y + n(47, 71) * k * close), pos.z + n(37, 59) * k * close); cam.lookAt(at.x, at.y, at.z); cam.rotateZ(this.roll + n(33, 53) * k * 0.03); cam.rotateX(n(29, 61) * k * 0.022); const F = this.fov + this.kick; if (Math.abs(cam.fov - F) > 0.02) { cam.fov = F; cam.updateProjectionMatrix(); } this.s.uShake.value = k * 1.6;
  }
}
