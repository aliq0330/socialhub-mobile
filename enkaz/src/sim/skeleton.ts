/** The monster's bones: the bind pose comes from the sculpt (`tools/sculpt_monster.py`), the pose of every moment is worked out here. */
import { type Q4, type V3, add, clamp, dot, len, mul, norm, q4, qaxis, qbetween, qmul, qrot, sub, v3 } from './math.ts';

export type BoneDef = { name: string; parent: number; head: [number, number, number]; tail: [number, number, number] };
export type SlotDef = [bone: number, x: number, y: number, z: number, nx: number, ny: number, nz: number, size: number];
const b = (name: string, parent: number, head: [number, number, number], tail: [number, number, number]): BoneDef => ({ name, parent, head, tail });
/** Same list and order as in the sculpt; `monster.test.ts` compares the two. */
export const BONES: BoneDef[] = [
  b('pelvis', -1, [0, 4.3, -0.1], [0, 5.2, -0.1]), b('spine', 0, [0, 5.2, -0.1], [0, 6.5, -0.05]), b('chest', 1, [0, 6.5, -0.05], [0, 8.1, 0.25]),
  b('neck', 2, [0, 8.1, 0.45], [0, 8.75, 1.15]), b('head', 3, [0, 8.75, 1.15], [0, 9.05, 2.9]), b('jaw', 4, [0, 8.55, 1.3], [0, 8.0, 2.75]),
  b('armL', 2, [2.15, 7.75, 0], [3.35, 5.45, -0.15]), b('foreL', 6, [3.35, 5.45, -0.15], [4.0, 2.95, 0.55]), b('handL', 7, [4.0, 2.95, 0.55], [4.15, 1.5, 0.95]),
  b('thighL', 0, [1.1, 4.25, -0.1], [1.5, 2.35, 0.45]), b('shinL', 9, [1.5, 2.35, 0.45], [1.6, 0.6, -0.2]), b('footL', 10, [1.6, 0.6, -0.2], [1.7, 0.15, 1.2]), b('ribL', 2, [0.95, 7.0, 0.9], [0.15, 7.0, 1.75]),
  b('armR', 2, [-2.15, 7.75, 0], [-3.35, 5.45, -0.15]), b('foreR', 13, [-3.35, 5.45, -0.15], [-4.0, 2.95, 0.55]), b('handR', 14, [-4.0, 2.95, 0.55], [-4.15, 1.5, 0.95]),
  b('thighR', 0, [-1.1, 4.25, -0.1], [-1.5, 2.35, 0.45]), b('shinR', 16, [-1.5, 2.35, 0.45], [-1.6, 0.6, -0.2]), b('footR', 17, [-1.6, 0.6, -0.2], [-1.7, 0.15, 1.2]), b('ribR', 2, [-0.95, 7.0, 0.9], [-0.15, 7.0, 1.75]),
  b('tail1', 0, [0, 4.2, -0.9], [0, 3.6, -2.3]), b('tail2', 20, [0, 3.6, -2.3], [0, 2.95, -3.75]), b('tail3', 21, [0, 2.95, -3.75], [0, 2.45, -5.2]), b('tail4', 22, [0, 2.45, -5.2], [0, 2.15, -6.7]),
];
export const BONE = Object.fromEntries(BONES.map((x, i) => [x.name, i])) as Record<string, number>;
const RADIUS: Record<string, number> = { pelvis: 1.0, spine: 1.0, chest: 1.5, neck: 0.7, head: 0.75, armL: 0.75, armR: 0.75, foreL: 0.75, foreR: 0.75, handL: 0.6, handR: 0.6, thighL: 0.75, thighR: 0.75, shinL: 0.5, shinR: 0.5, footL: 0.5, footR: 0.5, tail1: 0.6, tail2: 0.5, tail3: 0.35, tail4: 0.25 };
/** Bodies that others bump into: bone, radius in sculpt metres. */
export const HULL: { bone: number; r: number }[] = Object.entries(RADIUS).map(([n, r]) => ({ bone: BONE[n] as number, r }));
const head = BONES.map((x) => v3(...x.head)), tail = BONES.map((x) => v3(...x.tail));

export type PoseInput = {
  x: number; z: number; yaw: number; h: number; hips: number; lean: number; side: number; twist: number;
  footL: V3; footR: V3; liftL: number; liftR: number; handL: V3; handR: V3;
  headYaw: number; headPitch: number; jaw: number; ribs: number; breath: number; tail: number[]; tailLift: number;
};

export class Pose {
  /** World = t + s * (r applied to the bind-pose point). */
  readonly t: V3[] = BONES.map(() => v3()); readonly r: Q4[] = BONES.map(() => q4()); s = 1;

  point(bone: number, p: V3): V3 { const q = qrot(this.r[bone] as Q4, p), t = this.t[bone] as V3; return v3(t.x + q.x * this.s, t.y + q.y * this.s, t.z + q.z * this.s); }
  dir(bone: number, p: V3): V3 { return qrot(this.r[bone] as Q4, p); }
  headOf(bone: number): V3 { return this.point(bone, head[bone] as V3); }
  tailOf(bone: number): V3 { return this.point(bone, tail[bone] as V3); }

  private put(bone: number, r: Q4, at: V3): void { this.r[bone] = r; const q = qrot(r, head[bone] as V3); const t = this.t[bone] as V3; t.x = at.x - q.x * this.s; t.y = at.y - q.y * this.s; t.z = at.z - q.z * this.s; }
  private child(bone: number, local: Q4): void { const p = (BONES[bone] as BoneDef).parent; this.put(bone, qmul(this.r[p] as Q4, local), this.point(p, head[bone] as V3)); }
  /** Two bones that reach for a goal; `bend` says to which side the middle joint goes. */
  private reach(up: number, low: number, end: number, goal: V3, bend: V3, turnEnd: Q4 | null): void {
    const par = (BONES[up] as BoneDef).parent, F = this.r[par] as Q4, o = this.point(par, head[up] as V3);
    const a = len(sub(head[low] as V3, head[up] as V3)) * this.s, c = len(sub(head[end] as V3, head[low] as V3)) * this.s;
    let to = sub(goal, o); let d = len(to); const max = (a + c) * 0.998; if (d > max) { to = mul(to, max / d); d = max; } if (d < Math.abs(a - c) * 1.05) d = Math.abs(a - c) * 1.05 + 1e-3;
    const u = norm(to); let side = sub(bend, mul(u, dot(bend, u))); side = norm(side);
    const cos = clamp((a * a + d * d - c * c) / (2 * a * d), -1, 1), sin = Math.sqrt(1 - cos * cos);
    const knee = add(o, add(mul(u, a * cos), mul(side, a * sin))), tip = add(o, mul(u, d));
    const ru = qmul(qbetween(qrot(F, norm(sub(head[low] as V3, head[up] as V3))), norm(sub(knee, o))), F); this.put(up, ru, o);
    const rl = qmul(qbetween(qrot(F, norm(sub(head[end] as V3, head[low] as V3))), norm(sub(tip, knee))), F); this.put(low, rl, knee);
    this.put(end, turnEnd ?? rl, tip);
  }

  solve(i: PoseInput): void {
    const s = (this.s = i.h / 10); const Y = qaxis(v3(0, 1, 0), i.yaw), X = v3(1, 0, 0), Z = v3(0, 0, 1), U = v3(0, 1, 0);
    const fw = qrot(Y, Z), rt = qrot(Y, X);
    this.put(0, qmul(Y, qmul(qaxis(X, i.lean * 0.35), qaxis(Z, i.side))), v3(i.x + rt.x * i.side * -1.2 * s, i.hips * s, i.z + rt.z * i.side * -1.2 * s));
    this.child(1, qmul(qaxis(X, i.lean * 0.4 + i.breath * 0.02), qmul(qaxis(U, i.twist * 0.5), qaxis(Z, -i.side * 0.7))));
    this.child(2, qmul(qaxis(X, i.lean * 0.4 - i.breath * 0.035), qmul(qaxis(U, i.twist * 0.7), qaxis(Z, -i.side * 0.7))));
    this.child(3, qmul(qaxis(U, i.headYaw * 0.45), qaxis(X, -i.lean * 0.5 + i.headPitch * 0.45)));
    this.child(4, qmul(qaxis(U, i.headYaw * 0.55), qaxis(X, -i.lean * 0.45 + i.headPitch * 0.55)));
    this.child(5, qaxis(X, i.jaw * 0.75));
    this.child(BONE.ribL as number, qmul(qaxis(U, i.ribs * 1.75), qaxis(Z, i.ribs * 0.2))); this.child(BONE.ribR as number, qmul(qaxis(U, -i.ribs * 1.75), qaxis(Z, -i.ribs * 0.2)));
    const down = v3(0, -0.35, 0);
    this.reach(6, 7, 8, i.handL, add(add(mul(rt, 0.75), mul(fw, -0.7)), down), null); this.reach(13, 14, 15, i.handR, add(add(mul(rt, -0.75), mul(fw, -0.7)), down), null);
    const foot = (lift: number): Q4 => qmul(Y, qaxis(X, lift * 0.5));
    this.reach(9, 10, 11, i.footL, add(fw, mul(rt, 0.25)), foot(i.liftL)); this.reach(16, 17, 18, i.footR, add(fw, mul(rt, -0.25)), foot(i.liftR));
    for (let q = 0; q < 4; q++) this.child(20 + q, qmul(qaxis(U, i.tail[q] ?? 0), qaxis(X, -i.lean * (q === 0 ? 0.35 : 0) + i.tailLift * (q === 0 ? 0.6 : 0.3))));
  }
}
