/** Everything torn loose: where a piece is follows from when it left (`sim/rubble.ts` `where`, repeated here for the graphics chip). */
import { GRAVITY, KINDS, type Piece, type Rubble } from '../sim/rubble.ts';
import { Rng } from '../sim/math.ts';
import type { Pose } from '../sim/skeleton.ts';
import type { CityLook, Models } from './city.ts';
import { Many, type Sight, THREE, U, box, finish, lit, merge, nz, qaxisS, qmulS, solid, turn } from './shared.ts';
import { type Sh, abs, clamp, cos, cross, dot, float, floor, fract, length, max, min, mix, normalGeometry, normalize, positionGeometry, positionWorld, select, sin, smoothstep, step, texture, uniformArray, uv, varying, vec2, vec3 } from './tsl.ts';

export type Bones = { t: THREE.Vector4[]; q: THREE.Vector4[]; T: Sh; Q: Sh };
export const bones = (n: number): Bones => { const t = Array.from({ length: n }, () => new THREE.Vector4(0, -500, 0, 1)), q = Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 1)); return { t, q, T: uniformArray(t, 'vec4'), Q: uniformArray(q, 'vec4') }; };

/** A slab of concrete with broken edges and bent steel sticking out. */
function slab(seed: number): THREE.BufferGeometry {
  const r = new Rng(seed), shape = ([[1, 0.42, 0.85], [0.8, 0.6, 0.7], [1.15, 0.3, 0.6], [0.7, 0.7, 0.75]] as const)[seed % 4] as readonly [number, number, number]; const b = new THREE.BoxGeometry(...shape, 3, 2, 3), p = b.getAttribute('position'), seen = new Map<string, [number, number, number]>(); const cut = new THREE.Vector3(r.range(-1, 1), r.range(-0.4, 0.4), r.range(-1, 1)).normalize(), at = r.range(0.34, 0.46);
  for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i), k = v.toArray().map((x) => x.toFixed(3)).join(); let j = seen.get(k); if (!j) { j = [r.range(-0.075, 0.075), r.range(-0.05, 0.05), r.range(-0.075, 0.075)]; seen.set(k, j); } v.x += j[0]; v.y += j[1]; v.z += j[2]; const o = v.dot(cut) - at; if (o > 0) v.addScaledVector(cut, -o * 0.92); p.setXYZ(i, v.x, v.y, v.z); }
  const flat = b.toNonIndexed(); flat.computeVertexNormals(); const u = flat.getAttribute('uv'); for (let i = 0; i < u.count; i++) u.setXY(i, 0, 0); const list: THREE.BufferGeometry[] = [flat];
  for (let i = 0; i < 4; i++) { const bar = new THREE.CylinderGeometry(0.011, 0.011, r.range(0.25, 0.5), 3, 1, true); bar.rotateZ(Math.PI / 2 + r.range(-0.5, 0.5)); bar.rotateY(r.range(0, 6.28)); const a = r.range(0, 6.28); bar.translate(Math.sin(a) * shape[0] * 0.5, r.range(-0.1, 0.1), Math.cos(a) * shape[2] * 0.5); const t = bar.getAttribute('uv'); for (let q = 0; q < t.count; q++) t.setXY(q, 1, 0); list.push(bar); } return merge(list);
}
function girders(): THREE.BufferGeometry { const l: THREE.BufferGeometry[] = []; const beam = (r: [number, number, number], x: number, y: number, z: number, n: number): void => { const g = merge([box(n, 0.02, 0.14, 0, 0.08, 0), box(n, 0.02, 0.14, 0, -0.08, 0), box(n, 0.15, 0.025)]); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r)).setPosition(x, y, z)); l.push(g); }; beam([0.1, 0.2, 0.05], 0, 0, 0, 1.25); beam([0.4, 1.1, 0.3], 0.1, 0.05, 0.1, 0.8); beam([-0.2, -0.7, -0.35], -0.15, 0.03, -0.12, 0.9); beam([0.2, 0.4, 1.2], 0.2, 0.1, -0.1, 0.6); const g = merge(l), u = g.getAttribute('uv'); for (let i = 0; i < u.count; i++) u.setXY(i, 1, 0); return g; }

export class RubbleView {
  readonly root = new THREE.Group(); private readonly sets: Many[] = []; private readonly rubble: Rubble;
  constructor(rubble: Rubble, b: Bones, look: CityLook, models: Models) {
    this.rubble = rubble;
    for (let k = 0; k < KINDS; k++) {
      let geo: THREE.BufferGeometry; if (k < 4) geo = slab(k + 4); else if (k === 4) { geo = (models.cars[0] as { far: THREE.BufferGeometry }).far.clone(); geo.translate(0, -0.7, 0); geo.scale(1 / 4.4, 1 / 4.4, 1 / 4.4); } else geo = girders();
      const m = new Many(geo, rubble.room[k] as number, 6, true); this.sets.push(m); const [a, q0, c, d, e, f] = [0, 1, 2, 3, 4, 5].map((i) => m.at(i)) as [Sh, Sh, Sh, Sh, Sh, Sh];
      const from = a.xyz, t = max(U.time.sub(a.w), 0), mode = e.z, dur = e.w; const riding = mode.sub(2).abs().greaterThan(0.5);
      // on the way to the body, or part of it
      const bone = c.w.toInt(), T = b.T.element(bone), Q = b.Q.element(bone); const goal = T.xyz.add(turn(Q, c.xyz).mul(T.w)); const u = clamp(t.div(dur), 0, 1), ease = u.mul(u).mul(float(3).sub(u.mul(2))), k1 = u.mul(u).mul(ease); const D = goal.sub(from), l = length(D), side = normalize(cross(D, vec3(0.13, 1, 0.07))), arc = sin(min(1, k1.add(ease.sub(k1).mul(0.6))).mul(Math.PI)).mul(l).mul(0.22), an = f.z.mul(3).add(u.mul(5.5));
      const way = mix(from, goal, k1).add(vec3(side.x.mul(cos(an)).mul(arc), sin(an).mul(arc).mul(0.6).add(ease.mul(float(1).sub(k1)).mul(l).mul(0.28)), side.z.mul(cos(an)).mul(arc))); const qr = qmulS(Q, d), sg = select(dot(q0, qr).lessThan(0), float(-1), float(1)), qRide = normalize(mix(q0.mul(sg), qr, k1)), sRide = mix(e.x, e.y.mul(T.w).mul(0.8), k1);
      // flying on its own
      const land = f.w, up = min(7, abs(c.y.sub(land.mul(GRAVITY))).mul(0.16)), ta = min(t, land), tb = clamp(t.sub(land), 0, up.mul(2 / GRAVITY)); const y = select(t.lessThan(land), from.y.add(c.y.mul(t)).sub(t.mul(t).mul(GRAVITY / 2)), d.w.add(up.mul(tb)).sub(tb.mul(tb).mul(GRAVITY / 2))); const run = ta.add(tb.mul(0.45)); const fly = vec3(from.x.add(c.x.mul(run)), y, from.z.add(c.z.mul(run))); const spin = max(length(d.xyz), 1e-4), qFly = qmulS(qaxisS(d.xyz.div(spin), spin.mul(ta.add(tb.mul(0.7)))), q0);
      const pos = select(riding, way, fly), q = select(riding, qRide, qFly), size = select(mode.lessThan(0.5), float(0), select(riding, sRide, e.x)); const local = varying(positionGeometry), N = normalize(varying(turn(q, normalGeometry))), p = positionWorld; const steel = step(0.5, uv().x), tint = f.x;
      const style = floor(tint.mul(8)).toInt(), tone = fract(tint.mul(8)); const layer = select(style.equal(1), 1, 0); const scale = 1.15; const nn = abs(normalGeometry), w1 = select(nn.y.greaterThan(max(nn.x, nn.z)), local.xz, select(nn.x.greaterThan(nn.z), local.zy, local.xy)).mul(scale).add(f.y.mul(3)); const con = texture(look.wall, w1).depth(layer).rgb; const grain = texture(look.bump, w1).depth(layer).xy.sub(0.5), rough3 = normalize(N.add(turn(q, select(nn.y.greaterThan(max(nn.x, nn.z)), vec3(grain.x, 0, grain.y), select(nn.x.greaterThan(nn.z), vec3(0, grain.y, grain.x), vec3(grain.x, grain.y, 0)))).mul(1.5))); const dirt = nz(w1.mul(0.5)).x;
      const heat = clamp(k1, 0, 1).mul(select(riding, float(1), float(0))), seam = smoothstep(0.12, -0.3, local.y).mul(heat);
      let albedo: Sh, rough: Sh; if (k === 4) { const map = texture(models.carMaps[0] as THREE.Texture, uv()).rgb; albedo = map.mul(mix(vec3(0.9, 0.12, 0.1), vec3(0.6, 0.65, 0.7), step(0.5, tint))).mul(dirt.mul(0.7).add(0.35)); rough = float(0.3); } else { albedo = mix(con.mul(mix(vec3(0.46, 0.44, 0.42), vec3(0.62, 0.54, 0.47), tone)).mul(dirt.mul(0.7).add(0.42)), vec3(0.2, 0.12, 0.085), steel); rough = mix(float(0.7), float(0.4), steel); }
      const ember = vec3(3.2, 0.72, 0.12).mul(seam.mul(seam)).mul(U.glow.x.mul(0.2).add(0.1)).mul(nz(vec2(f.y.mul(7), U.time.mul(0.24).add(f.y))).x.add(0.25)); const col = lit({ albedo, n: rough3, p, rough, wet: 0.8, ao: smoothstep(-0.4, 0.25, local.y).mul(0.5).add(0.5), own: select(riding, mix(float(1), float(0.06), k1), float(1)) }).add(ember);
      this.root.add(solid(m.geo, pos.add(turn(q, positionGeometry.mul(size))), finish(col, p))); for (let i = 0; i < m.n; i++) this.write(k, i);
    }
  }
  private write(k: number, i: number): void {
    const p = this.rubble.pieces[(this.rubble.start[k] as number) + i] as Piece, m = this.sets[k] as Many, ride = p.mode === 1 || p.mode === 3, o = i * m.size, d = m.data;
    d[o] = p.from.x; d[o + 1] = p.from.y; d[o + 2] = p.from.z; d[o + 3] = p.t0; d[o + 4] = p.q0.x; d[o + 5] = p.q0.y; d[o + 6] = p.q0.z; d[o + 7] = p.q0.w;
    if (ride) { d[o + 8] = p.at.x; d[o + 9] = p.at.y; d[o + 10] = p.at.z; d[o + 11] = p.bone; d[o + 12] = p.qb.x; d[o + 13] = p.qb.y; d[o + 14] = p.qb.z; d[o + 15] = p.qb.w; } else { d[o + 8] = p.vel.x; d[o + 9] = p.vel.y; d[o + 10] = p.vel.z; d[o + 11] = 0; d[o + 12] = p.spin.x; d[o + 13] = p.spin.y; d[o + 14] = p.spin.z; d[o + 15] = p.rest; }
    d[o + 16] = p.size0; d[o + 17] = p.size1; d[o + 18] = p.mode; d[o + 19] = p.dur; d[o + 20] = p.tint; d[o + 21] = (i * 0.6180339) % 1; d[o + 22] = p.vel.x; d[o + 23] = p.land; p.dirty = false;
  }
  private readonly ids = new Int32Array(512); private readonly rest = new Map<Piece, { t: number; x: number; y: number; z: number }>();
  /** Pieces that lie still are drawn only where the camera looks; those that move or belong to the body always. */
  update(now: number, v: Sight, body: boolean, pose: Pose): void {
    this.sets.forEach((m, k) => { const s = this.rubble.start[k] as number; let c = 0; for (let i = 0; i < m.n; i++) { const p = this.rubble.pieces[s + i] as Piece; if (p.dirty) this.write(k, i); if (p.mode === 0) continue; if (p.mode === 2) { if (now > p.t0 + p.land + 1.4) { let r = this.rest.get(p); if (!r || r.t !== p.t0) { const w = this.rubble.where(s + i, now, pose).p; r = { t: p.t0, x: w.x, y: w.y, z: w.z }; this.rest.set(p, r); } if (v.far(r.x, r.y, r.z) > 260 || !v.both(r.x, r.y, r.z, p.size0)) continue; } } else if (!body && now > p.t0 + p.dur) continue; this.ids[c++] = i; } m.show(this.ids, c); });
  }
  sent(): void { for (const m of this.sets) m.sent(); }
}
