/**
 * Everything that has been torn loose. A piece never needs a physics step: where it is follows from when and how it left (`where`), so the
 * graphics chip works out thousands of them by itself from the same few numbers, and a server would only have to send the moment of tearing.
 */
import type { Pose, SlotDef } from './skeleton.ts';
import { type Q4, type Rng, type V3, add, clamp, cross, len, lerp, lerp3, mul, norm, q4, qaxis, qbetween, qmul, qnorm, sub, v3 } from './math.ts';

export const GRAVITY = 22;
export const KINDS = 6; // 0..3 broken slabs of concrete, 4 car, 5 steel girders

export type Piece = {
  kind: number; tint: number; mode: 0 | 1 | 2 | 3; t0: number; dur: number;
  from: V3; q0: Q4; size0: number; size1: number;
  bone: number; at: V3; qb: Q4; slot: number;
  vel: V3; spin: V3; land: number; rest: number; until: number; dirty: boolean;
};
const blank = (): Piece => ({ kind: 0, tint: 0, mode: 0, t0: 0, dur: 1, from: v3(), q0: q4(), size0: 1, size1: 1, bone: 0, at: v3(), qb: q4(), slot: -1, vel: v3(), spin: v3(), land: 0, rest: 0, until: 1e9, dirty: true });

export class Rubble {
  readonly pieces: Piece[] = []; readonly slots: SlotDef[]; readonly taken: Int32Array; filled = 0;
  private readonly free: number[][] = Array.from({ length: KINDS }, () => []);
  /** Pieces of kind k are pieces[start[k]] .. pieces[start[k] + room[k] - 1]: one draw call each. */
  readonly start: number[] = []; readonly room = [420, 420, 420, 420, 260, 220];
  private readonly rng: Rng;
  private order: number[]; private cursor = 0;

  constructor(slots: SlotDef[], rng: Rng) {
    this.slots = slots; this.rng = rng; this.taken = new Int32Array(slots.length).fill(-1);
    for (let k = 0; k < KINDS; k++) { this.start.push(this.pieces.length); for (let n = 0; n < (this.room[k] as number); n++) { const p = blank(); p.kind = k; (this.free[k] as number[]).push(this.pieces.length); this.pieces.push(p); } }
    for (const f of this.free) f.reverse();
    this.order = slots.map((_, i) => i).sort(() => rng.next() - 0.5);
  }

  private take(kind: number, now: number): number {
    const f = this.free[kind] as number[]; const n = f.pop(); if (n !== undefined) return n;
    // full: the piece that has been lying on the ground the longest goes
    let best = -1, t = now - 1.5; const s = this.start[kind] as number;
    for (let i = s; i < s + (this.room[kind] as number); i++) { const p = this.pieces[i] as Piece; if (p.mode === 2 && p.t0 + p.land < t) { t = p.t0 + p.land; best = i; } }
    return best;
  }
  private turn(): Q4 { const r = this.rng; return qnorm(q4(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1), r.range(-1, 1))); }

  /** Sends a piece to a free place on the body, or into the mouth when the body is full. Returns its number or -1. */
  eat(kind: number, from: V3, size: number, tint: number, now: number, h: number, wanted: ((s: SlotDef, i: number) => boolean) | null, mouth: { bone: number; at: V3 }): number {
    const n = this.take(kind, now); if (n < 0) return -1; const p = this.pieces[n] as Piece; const r = this.rng;
    p.tint = tint; p.t0 = now; p.from = { ...from }; p.q0 = this.turn(); p.size0 = size; p.dirty = true; p.until = 1e9; p.vel = v3(r.range(-1, 1), r.range(0.2, 1), r.range(-1, 1));
    let slot = -1;
    for (let a = 0; a < this.order.length; a++) { const s = this.order[(this.cursor + a) % this.order.length] as number; if ((this.taken[s] as number) < 0 && (!wanted || wanted(this.slots[s] as SlotDef, s))) { slot = s; this.cursor = (this.cursor + a + 1) % this.order.length; break; } }
    p.dur = r.range(1.1, 2.1) + h * 0.006;
    if (slot < 0) { p.mode = 3; p.bone = mouth.bone; p.at = { ...mouth.at }; p.qb = this.turn(); p.size1 = 0.02; p.until = now + p.dur; p.slot = -1; return n; }
    const s = this.slots[slot] as SlotDef; const nrm = v3(s[4], s[5], s[6]); p.mode = 1; p.slot = slot; this.taken[slot] = n; this.filled++;
    p.bone = s[0]; p.size1 = s[7] * r.range(1.05, 1.4); p.at = add(v3(s[1], s[2], s[3]), mul(nrm, s[7] * r.range(-0.02, 0.16)));
    p.qb = qmul(qbetween(v3(0, 1, 0), nrm), qmul(qaxis(v3(0, 1, 0), r.range(0, 6.28)), qaxis(norm(v3(r.range(-1, 1), 0, r.range(-1, 1))), r.range(-0.42, 0.42))));
    return n;
  }

  /** Lets a piece fly on its own. */
  drop(kind: number, from: V3, size: number, tint: number, now: number, vel: V3, life = 26): number {
    const n = this.take(kind, now); if (n < 0) return -1; this.fly(n, from, this.turn(), size, vel, now, life); (this.pieces[n] as Piece).tint = tint; return n;
  }
  fly(n: number, from: V3, q: Q4, size: number, vel: V3, now: number, life: number): void {
    const p = this.pieces[n] as Piece, r = this.rng; if (p.slot >= 0) { this.taken[p.slot] = -1; p.slot = -1; this.filled--; }
    p.mode = 2; p.t0 = now; p.from = { ...from }; p.q0 = q; p.size0 = p.size1 = size; p.vel = { ...vel }; p.rest = size * 0.24;
    const spin = r.range(0.4, 2.6) * (6 / (size + 3)); const ax = norm(v3(r.range(-1, 1), r.range(-0.4, 0.4), r.range(-1, 1))); p.spin = mul(ax, spin);
    const drop = Math.max(0, from.y - p.rest); p.land = (vel.y + Math.sqrt(vel.y * vel.y + 2 * GRAVITY * drop)) / GRAVITY; p.until = now + p.land + life * r.range(0.8, 1.2); p.dirty = true;
  }
  /** Tears one rider off the body. */
  release(n: number, pose: Pose, h: number, vel: V3, now: number, life = 20): V3 { const w = this.where(n, now, pose); this.fly(n, w.p, w.q, w.size * 1, vel, now, life); void h; return w.p; }

  /** Where a piece is. The vertex shader in `render/rubble.ts` does exactly this. */
  where(n: number, now: number, pose: Pose): { p: V3; q: Q4; size: number } {
    const p = this.pieces[n] as Piece; const t = now - p.t0;
    if (p.mode === 1 || p.mode === 3) {
      const u = clamp(t / p.dur, 0, 1), goal = pose.point(p.bone, p.at), e = u * u * (3 - 2 * u), k = u * u * e;
      const path = lerp3(p.from, goal, k); const d = sub(goal, p.from), l = len(d); const side = norm(cross(d, v3(0.13, 1, 0.07))), arc = Math.sin(Math.PI * Math.min(1, k + (e - k) * 0.6)) * l * 0.22;
      const a = p.vel.x * 3 + u * 5.5; path.x += side.x * Math.cos(a) * arc; path.y += Math.sin(a) * arc * 0.6 + e * (1 - k) * l * 0.28; path.z += side.z * Math.cos(a) * arc;
      const qr = qmul(pose.r[p.bone] as Q4, p.qb), s = p.q0.x * qr.x + p.q0.y * qr.y + p.q0.z * qr.z + p.q0.w * qr.w < 0 ? -1 : 1;
      return { p: path, q: qnorm(q4(lerp(p.q0.x * s, qr.x, k), lerp(p.q0.y * s, qr.y, k), lerp(p.q0.z * s, qr.z, k), lerp(p.q0.w * s, qr.w, k))), size: lerp(p.size0, p.size1 * pose.s, k) };
    }
    const hop = p.land, up = Math.min(7, Math.abs(p.vel.y - GRAVITY * hop) * 0.16), hopT = (2 * up) / GRAVITY; const a = Math.min(t, hop), b2 = clamp(t - hop, 0, hopT);
    const y = t < hop ? p.from.y + p.vel.y * t - 0.5 * GRAVITY * t * t : p.rest + up * b2 - 0.5 * GRAVITY * b2 * b2; const run = a + b2 * 0.45, turn = a + b2 * 0.7;
    return { p: v3(p.from.x + p.vel.x * run, y, p.from.z + p.vel.z * run), q: qmul(qaxis(norm(p.spin), len(p.spin) * turn), p.q0), size: p.size0 };
  }

  step(now: number): void {
    for (let n = 0; n < this.pieces.length; n++) { const p = this.pieces[n] as Piece; if (p.mode !== 0 && now > p.until) { p.mode = 0; p.dirty = true; p.slot = -1; (this.free[p.kind] as number[]).push(n); } }
  }
  /** Riders whose place on the body fulfils a condition. */
  riders(test: (s: SlotDef) => boolean): number[] { const out: number[] = []; for (let i = 0; i < this.taken.length; i++) { const n = this.taken[i] as number; if (n >= 0 && test(this.slots[i] as SlotDef)) out.push(n); } return out; }
}

