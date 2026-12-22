/** Streets, buildings, signs, lamps and cars. Rooms behind the windows are not modelled: every pixel looks into a small box that the shader works out. */
import { CELL, FLOOR, HALF, toCell } from '../sim/city.ts';
import { Rng } from '../sim/math.ts';
import type { World } from '../sim/world.ts';
import { GROUPS } from '../sim/world.ts';
import { type Car, loadCars } from './models.ts';
import { Many, type Sight, STREET, STREET_M, THREE, U, box, env, finish, hash1, layers, lit, merge, nz, picture, solid, street, streetAt, streetData, turn, ofMatch } from './shared.ts';
import { type Sh, abs, attribute, cameraPosition, clamp, dot, exp, float, floor, fract, length, max, min, mix, mod, normalGeometry, normalize, positionGeometry, positionWorld, pow, reflect, select, sign, sin, smoothstep, step, texture, uniformArray, uv, varying, vec2, vec3, vec4 } from './tsl.ts';

const part = (g: THREE.BufferGeometry, x: number, y = 0): THREE.BufferGeometry => { const a = g.getAttribute('uv'); for (let i = 0; i < a.count; i++) a.setXY(i, x, y); return g; };
export type Models = { cars: Car[]; carMaps: THREE.Texture[] };
export type CityLook = { wall: THREE.DataArrayTexture; bump: THREE.DataArrayTexture };
export const NEON = [[1.0, 0.16, 0.42], [0.1, 0.85, 1.0], [1.0, 0.55, 0.12], [0.62, 0.3, 1.0], [0.2, 1.0, 0.55], [1.0, 0.9, 0.45]] as const;

/** Neon signs are drawn here: made-up names, no real brand. */
function signPicture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d') as CanvasRenderingContext2D; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const tube = (draw: () => void, w: number): void => { for (const [k, a] of [[w * 5, 0.10], [w * 2.6, 0.22], [w * 1.2, 0.9]] as const) { g.lineWidth = k; g.strokeStyle = `rgba(255,255,255,${a})`; draw(); } };
  const up = ['OTEL', 'SİNEMA', 'RADYO', 'PLAK', 'KAHVE', 'GECE', 'LİMAN', 'NOVA'], wide = ['PALAS', 'YILDIZ BAR', '24 SAAT', 'METRO', 'ÇORBA', 'ARCADE', 'TERAS', 'MAVİ'];
  up.forEach((w, i) => { const x = i * 128; g.font = '900 78px Arial, sans-serif'; tube(() => g.strokeRect(x + 12, 12, 104, 488), 5); const s = 460 / w.length; [...w].forEach((l, k) => tube(() => g.strokeText(l, x + 64, 26 + s * (k + 0.5)), 5)); });
  wide.forEach((w, i) => { const x = (i % 4) * 256, y = 512 + Math.floor(i / 4) * 128; g.font = `900 ${Math.min(74, 330 / w.length)}px Arial, sans-serif`; tube(() => g.strokeText(w, x + 128, y + 64), 4); if (i % 2) tube(() => g.strokeRect(x + 10, y + 12, 236, 104), 4); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return ofMatch(t);
}

export class CityView {
  readonly root = new THREE.Group(); private readonly world: World; private readonly chunks: Many; private readonly plain: Many; private readonly bare: Uint8Array; private readonly boxes: { x0: number; z0: number; x1: number; z1: number; top: number }[] = []; private readonly idsA: Int32Array; private readonly idsB: Int32Array; private sign = ''; private dirty = true; private readonly fallT = Array.from({ length: GROUPS }, () => new THREE.Vector4()); private readonly fallQ = Array.from({ length: GROUPS }, () => new THREE.Vector4(0, 0, 0, 1));
  private readonly signs: Many; private readonly signOf = new Map<number, number[]>(); private readonly roofs: { many: Many; of: Map<number, number[]> }[] = []; private readonly props: { many: Many; far?: Many; index: Map<number, number>; cone?: Many; reach: number }[] = []; private gone = 0; private relight = 0; private stale = true;
  readonly small = new THREE.Group();

  constructor(world: World, look: CityLook, models: Models) {
    this.world = world; const c = world.city, n = c.ci.length;
    // ---- buildings
    const body = part(box(CELL, FLOOR, CELL), 0); const trims: THREE.BufferGeometry[] = [body]; for (const y of [-FLOOR / 2 + 0.16, 0.16]) trims.push(part(box(CELL + 0.5, 0.34, CELL + 0.5, 0, y, 0), 1));
    for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) trims.push(part(box(0.55, FLOOR, 0.55, x * (CELL / 2 - 0.12), 0, z * (CELL / 2 - 0.12)), 1));
    this.chunks = new Many(merge(trims), n, 2, true); const m = this.chunks; this.plain = new Many(body, n, 2, true, m); this.bare = new Uint8Array(n); this.idsA = new Int32Array(n); this.idsB = new Int32Array(n); for (let i = 0; i < n; i++) this.bare[i] = c.open(i) ? 1 : 0; for (const b of c.buildings) this.boxes.push({ x0: (b.i - 26.5) * CELL - 1, z0: (b.k - 26.5) * CELL - 1, x1: (b.i + b.w - 26.5) * CELL + 1, z1: (b.k + b.d - 26.5) * CELL + 1, top: b.levels * FLOOR + 1 });
    for (let i = 0; i < n; i++) { const p = c.centre(i), b = c.buildings[c.cb[i] as number]; if (b) m.put(i, p.x, p.y, p.z, b.style + b.tint * 0.98, c.open(i), -1, 1, (b.id * 7.13) % 1); }
    const a0 = m.at(0), a1 = m.at(1), T = uniformArray(this.fallT, 'vec4'), Q = uniformArray(this.fallQ, 'vec4');
    const home = a0.xyz.add(positionGeometry.mul(a1.z)); const g = a1.y.max(0).toInt(), q = Q.element(g), falling = a1.y.greaterThan(-0.5);
    const at = select(falling, turn(q, home).add(T.element(g).xyz), home), nn = select(falling, turn(q, normalGeometry), normalGeometry);
    const wall = facade(look, varying(home), varying(normalGeometry), positionWorld, normalize(varying(nn)), a0.w, a1.x, varying(a1.y), a1.w); this.root.add(solid(m.geo, at, wall), solid(this.plain.geo, at, wall));
    this.root.add(this.ground(look));
    this.root.add(this.skyline());
    // ---- signs
    const art = signPicture(); const sg = new THREE.PlaneGeometry(1, 1), S = new Many(sg, Math.max(1, c.signs.length), 3); this.signs = S;
    c.signs.forEach((s, i) => { const up = s.h > s.w; const k = NEON[s.color] as readonly number[]; S.put(i, s.p.x, s.p.y, s.p.z, s.yaw, s.w, s.h, up ? s.art / 8 : (s.art % 4) / 4, up ? 0 : 0.5 + Math.floor(s.art / 4) / 8, k[0] as number, k[1] as number, k[2] as number, up ? 1 : 0); const l = this.signOf.get(s.chunk) ?? []; l.push(i); this.signOf.set(s.chunk, l); });
    { const s0 = S.at(0), s1 = S.at(1), s2 = S.at(2), cs = s0.w.cos(), sn = s0.w.sin(), x = positionGeometry.x.mul(s1.x); const p = vec3(s0.x.add(cs.mul(x)), s0.y.add(positionGeometry.y.mul(s1.y)), s0.z.sub(sn.mul(x))); const t = uv(); const cell = vec2(s1.z.add(t.x.mul(select(s2.w.greaterThan(0.5), float(1 / 8), float(1 / 4)))), float(1).sub(s1.w.add(float(1).sub(t.y).mul(select(s2.w.greaterThan(0.5), float(0.5), float(1 / 8))))));
      const seed = fract(s0.x.mul(0.37).add(s0.z.mul(0.71))); const flick = mix(float(1), step(0.45, nz(vec2(U.time.mul(0.9).add(seed.mul(9)), seed)).x), step(0.8, seed)); const ink = texture(art, cell).r; const col = mix(s2.xyz, vec3(1), ink.pow(6).mul(0.55)).mul(ink).mul(3.4).mul(flick).mul(U.power).add(vec3(0.012, 0.014, 0.02));
      this.root.add(solid(S.geo, p, finish(col, positionWorld), { side: THREE.DoubleSide })); }
    this.roofThings(look); this.streetThings(look, models); this.root.add(this.small); this.light();
  }

  // ---- what stands on the roofs -------------------------------------------------------------------------------------------------------------
  private roofThings(look: CityLook): void {
    const r = new Rng(77), c = this.world.city; const cyl = (r0: number, r1: number, h: number, x: number, y: number, z: number, s = 10): THREE.BufferGeometry => { const g = new THREE.CylinderGeometry(r0, r1, h, s); g.translate(x, y, z); return part(g, 0); };
    const kinds = [
      merge([part(box(2.6, 1.5, 1.8, -1.6, 0.95, 0.4), 0), part(box(1.5, 1.9, 1.5, 1.5, 1.15, -1), 0), part(box(0.5, 0.5, 5, 0.1, 0.5, 0.4), 0), cyl(0.6, 0.6, 0.35, 1.5, 2.25, -1), cyl(0.7, 0.7, 0.3, -2.1, 1.85, 0.4), cyl(0.7, 0.7, 0.3, -0.9, 1.85, 0.4)]),
      merge([cyl(1.9, 2, 3.4, 0, 5.2, 0, 14), cyl(0.05, 2.15, 1.3, 0, 7.5, 0, 14), ...[[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, z]) => cyl(0.11, 0.14, 3.6, (x as number) * 1.35, 1.8, (z as number) * 1.35, 5)), part(box(3, 0.15, 0.12, 0, 1.9, 1.35), 0), part(box(3, 0.15, 0.12, 0, 1.9, -1.35), 0)]),
      merge([cyl(0.09, 0.28, 13, 0, 6.5, 0, 6), part(box(1.6, 0.08, 0.08, 0, 9.5, 0), 0), part(box(0.08, 0.08, 1.2, 0, 11, 0), 0), part(new THREE.SphereGeometry(0.34, 8, 6).translate(0, 13.1, 0), 1)]),
    ];
    kinds.forEach((geo, k) => {
      const list: [number, number, number, number, number][] = []; for (const b of c.buildings) { if (b.style === 5) continue; const top = b.chunks.filter((x) => c.cl[x] === b.levels - 1); const want = k === 0 ? 2 : k === 1 ? (r.next() < 0.3 ? 1 : 0) : r.next() < 0.45 || b.levels > 17 ? 1 : 0; for (let i = 0; i < want && top.length; i++) { const x = top.splice(Math.floor(r.next() * top.length), 1)[0] as number, p = c.centre(x); list.push([x, p.x + r.range(-1, 1), p.y + FLOOR / 2, p.z + r.range(-1, 1), r.int(0, 3) * 1.5708 + r.range(-0.1, 0.1)]); } }
      const m = new Many(geo, Math.max(1, list.length), 2, true), of = new Map<number, number[]>(); list.forEach(([x, a, b, d, y], i) => { m.put(i, a, b, d, y, 1, r.next(), 0, 0); of.set(x, [...(of.get(x) ?? []), i]); });
      const i0 = m.at(0), i1 = m.at(1), cs = i0.w.cos(), sn = i0.w.sin(); const spin = (v: Sh): Sh => vec3(v.x.mul(cs).add(v.z.mul(sn)), v.y, v.z.mul(cs).sub(v.x.mul(sn))); const p = positionWorld, N = normalize(varying(spin(normalGeometry))); const grit = texture(look.wall, p.xy.add(p.zy).mul(0.3)).depth(4).rgb;
      const blink = pow(max(sin(U.time.mul(2.6).add(i1.y.mul(6.28))), 0), 8); const col = lit({ albedo: grit.mul(k === 1 ? vec3(0.55, 0.36, 0.25) : vec3(0.5, 0.54, 0.6)), n: N, p, rough: 0.45, wet: 1 }).add(vec3(7, 0.35, 0.2).mul(uv().x).mul(blink.mul(1.2).add(0.05)));
      this.root.add(solid(m.geo, i0.xyz.add(spin(positionGeometry).mul(i1.x)), finish(col, p))); this.roofs.push({ many: m, of });
    });
  }

  // ---- what stands in the street ---------------------------------------------------------------------------------------------------------------
  private streetThings(look: CityLook, models: Models): void {
    const c = this.world.city; const add = (kind: string, variant: number, geo: THREE.BufferGeometry, paint: (p: Sh, n: Sh, tint: Sh) => Sh, where: THREE.Group, far?: THREE.BufferGeometry, reach = 1e4): void => {
      const l = c.props.filter((p) => p.kind === kind && p.variant === variant); const m = new Many(geo, Math.max(1, l.length), 2, true), index = new Map<number, number>(); l.forEach((p, i) => { m.put(i, p.p.x, p.p.y, p.p.z, p.yaw, 1, p.tint, 0, 0); index.set(p.id, i); }); if (!l.length) m.put(0, 0, -99, 0, 0, 0, 0, 0, 0);
      const i0 = m.at(0), i1 = m.at(1), cs = i0.w.cos(), sn = i0.w.sin(); const spin = (v: Sh): Sh => vec3(v.x.mul(cs).add(v.z.mul(sn)), v.y, v.z.mul(cs).sub(v.x.mul(sn))); const pos = i0.xyz.add(spin(positionGeometry).mul(i1.x)), look_ = finish(paint(positionWorld, normalize(varying(spin(normalGeometry))), i1.y), positionWorld); where.add(solid(m.geo, pos, look_)); const e: (typeof this.props)[number] = { many: m, index, reach }; if (far) { e.far = new Many(far, m.n, 2, true, m); where.add(solid(e.far.geo, pos, look_)); } this.props.push(e);
      if (kind === 'lamp') { const cone = new THREE.CylinderGeometry(0.35, 4.6, 8.4, 18, 1, true); cone.translate(0, 4.2, 3.0); const k = new Many(cone, m.n, 2, true, m); const b0 = k.at(0), b1 = k.at(1), c2 = b0.w.cos(), s2 = b0.w.sin(), v = positionGeometry; const h = v.y.div(8.4); const rain = nz(vec2(uv().x.mul(3), v.y.mul(0.06).add(U.time.mul(0.9)))).b.mul(0.5).add(0.6);
        const nl = vec3(normalGeometry.x.mul(c2).add(normalGeometry.z.mul(s2)), normalGeometry.y, normalGeometry.z.mul(c2).sub(normalGeometry.x.mul(s2))); const soft = abs(dot(normalize(varying(nl)), normalize(cameraPosition.sub(positionWorld)))).pow(2.2); const fall = smoothstep(0, 1, h).mul(h.mul(0.6).add(0.4)).mul(soft).mul(0.2).mul(rain).mul(U.power).mul(clamp(length(positionWorld.sub(cameraPosition)).div(8).sub(0.4), 0, 1)).mul(clamp(float(1.4).sub(length(positionWorld.sub(cameraPosition)).div(130)), 0, 1)); const mesh = solid(k.geo, b0.xyz.add(vec3(v.x.mul(c2).add(v.z.mul(s2)), v.y, v.z.mul(c2).sub(v.x.mul(s2))).mul(b1.x)), vec4(vec3(1.0, 0.78, 0.5).mul(fall), 1), { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); mesh.renderOrder = 6; this.small.add(mesh); e.cone = k; }
    };
    const paints = [vec3(0.75, 0.08, 0.07), vec3(0.75, 0.78, 0.82), vec3(0.08, 0.2, 0.45), vec3(0.85, 0.55, 0.05), vec3(0.05, 0.055, 0.065)];
    models.cars.forEach((car, v) => add('car', v, car.near, (p, n, tint) => { const map = texture(models.carMaps[v] as THREE.Texture, uv()).rgb; const k = tint.mul(5); let body: Sh = paints[0] as Sh; paints.forEach((x, i) => { if (i) body = mix(body, x, step(i, k)); }); const grey = dot(map, vec3(0.33)); const isBody = smoothstep(0.12, 0.3, grey); const flag = attribute('lamp', 'float'); return lit({ albedo: mix(map.mul(0.7), body.mul(grey.mul(1.1).add(0.12)), isBody), n, p, rough: 0.12, wet: 1.6 }).add(select(flag.greaterThan(0.5), vec3(3.4, 3.1, 2.6), vec3(4, 0.12, 0.08)).mul(step(0.25, abs(flag))).mul(U.power)); }, this.small, car.far, 210));
    const pole = merge([part(new THREE.CylinderGeometry(0.09, 0.16, 8.4, 7).translate(0, 4.2, 0), 0), part(box(0.12, 0.12, 3.1, 0, 8.4, 1.5), 0), part(box(0.42, 0.14, 1.1, 0, 8.34, 3.0), 0), part(box(0.34, 0.06, 0.95, 0, 8.24, 3.0), 1)]); const metal = (p: Sh): Sh => texture(look.wall, p.xy.add(p.zy).mul(0.35)).depth(4).rgb;
    add('lamp', 0, pole, (p, n) => lit({ albedo: vec3(0.12, 0.13, 0.15), n, p, rough: 0.35, wet: 1 }).add(vec3(7, 5.2, 3.2).mul(uv().x).mul(U.power)), this.small, undefined, 190);
    const rail = merge([part(box(9, 0.9, 16, 0, -1.2, 0), 0), part(box(0.5, 1.4, 16, 4.4, -0.6, 0), 0), part(box(0.5, 1.4, 16, -4.4, -0.6, 0), 0), ...[-2.6, -1.1, 1.1, 2.6].map((x) => part(box(0.14, 0.18, 16, x, -0.66, 0), 0.5)), part(box(1.5, 9.4, 1.5, 0, -5.8, 0), 0), part(box(7.4, 1, 1.9, 0, -2, 0), 0)]); rail.translate(0, 10.5, 0);
    add('rail', 0, rail, (p, n) => lit({ albedo: metal(p).mul(mix(vec3(0.42, 0.44, 0.46), vec3(0.9, 0.95, 1), uv().x)), n, p, rough: 0.5, wet: 1 }), this.root as unknown as THREE.Group);
  }

  // ---- the ground: asphalt, paint, pavements, puddles; what it mirrors comes from `stage.ts` ------------------------------------------------------
  mirror: Sh | null = null; readonly groundLook: { material: THREE.MeshBasicNodeMaterial | null; look: CityLook | null } = { material: null, look: null };
  private ground(look: CityLook): THREE.Mesh { const g = new THREE.PlaneGeometry(1400, 1400); g.rotateX(-Math.PI / 2); const mesh = solid(g, positionGeometry, vec4(0, 0, 0, 1)); this.groundLook.material = mesh.material as THREE.MeshBasicNodeMaterial; this.groundLook.look = look; this.paintGround(null); return mesh; }
  /** `mirror` samples the mirrored picture at a disturbed place; without it the sky colours stand in. */
  paintGround(mirror: ((offset: Sh, blur: Sh) => Sh) | null): void {
    const look = this.groundLook.look as CityLook, p = positionWorld, xz = p.xz; const cell = xz.div(CELL).add(26.5), m10 = mod(floor(cell), 10); const inX = step(m10.x, 2.5), inZ = step(m10.y, 2.5), road = max(inX, inZ), cross = inX.mul(inZ);
    // metres across the street, measured from its middle line
    const mid = (v: Sh): Sh => mod(v.add(HALF), CELL * 10).sub(CELL * 1.5); const ax = mid(xz.x), az = mid(xz.y); const w = 8.6; const side = max(step(abs(ax), w), step(abs(az), w)); const pave = float(1).sub(side); const curb = min(abs(abs(ax).sub(w)).add(step(abs(az), w).mul(9)), abs(abs(az).sub(w)).add(step(abs(ax), w).mul(9)));
    const as = texture(look.wall, xz.mul(0.16)).depth(2).rgb, co = texture(look.wall, xz.mul(0.25)).depth(0).rgb; const slab = min(abs(fract(xz.x.mul(0.5)).sub(0.5)), abs(fract(xz.y.mul(0.5)).sub(0.5))); let a: Sh = mix(as.mul(0.42), co.mul(0.36).mul(smoothstep(0.0, 0.02, slab).mul(0.4).add(0.6)), pave); a = mix(a, vec3(0.3), smoothstep(0.22, 0.1, curb).mul(0.6));
    const worn = smoothstep(0.32, 0.55, nz(xz.mul(0.11)).x); const dash = (u: Sh, v: Sh): Sh => smoothstep(0.13, 0.07, abs(u)).mul(step(0.45, fract(v.div(7)))).mul(step(12, abs(mid(v)))); const line = max(dash(ax, xz.y).mul(inX), dash(az, xz.x).mul(inZ)); const zebra = (u: Sh, v: Sh): Sh => step(abs(u), 7.4).mul(step(0.5, fract(u.div(1.3)))).mul(smoothstep(1.7, 1.6, abs(abs(mid(v)).sub(11.6)))); const paint = max(line, max(zebra(ax, xz.y), zebra(az, xz.x))).mul(worn).mul(road).mul(float(1).sub(cross.mul(step(abs(ax), w)).mul(step(abs(az), w)))); a = mix(a, vec3(0.5, 0.5, 0.46), paint.mul(0.85)); a = mix(a, vec3(0.42, 0.3, 0.05), smoothstep(0.1, 0.05, abs(abs(ax).sub(0.35))).mul(0));
    // water: deep in the hollows of the noise; rings where drops land
    const big = nz(xz.mul(0.017)).x, small = nz(xz.mul(0.09).add(0.3)).a; const pool = smoothstep(0.5, 0.6, big.mul(0.62).add(small.mul(0.42)).add(smoothstep(1.2, 0.2, curb).mul(0.09))); const wet = pool.mul(0.72).add(0.28);
    const ring = (s: number, o: number): Sh => { const q = xz.mul(s).add(o), i = floor(q), f = fract(q).sub(0.5); const r = hash1(vec3(i, o)), t = fract(U.time.mul(1.15).add(r.mul(7))); const d = f.add(vec2(r.sub(0.5), fract(r.mul(17)).sub(0.5)).mul(0.5)); const l = length(d); const k = smoothstep(0.055, 0.0, abs(l.sub(t.mul(0.36)))).mul(float(1).sub(t)); return d.div(max(l, 0.01)).mul(k); };
    const near = smoothstep(46, 6, length(p.sub(cameraPosition))); const rip = ring(1.1, 0.2).add(ring(1.7, 3.7)).add(ring(0.7, 9.1)).mul(near).mul(0.5); const wave = vec2(nz(xz.mul(0.21).add(U.time.mul(0.02))).x.sub(0.5), nz(xz.mul(0.21).sub(U.time.mul(0.017))).a.sub(0.5)); const grain = texture(look.bump, xz.mul(0.16)).depth(2).xy.sub(0.5);
    const n = normalize(vec3(rip.x.mul(pool).add(wave.x.mul(0.06)).add(grain.x.mul(float(1).sub(pool)).mul(0.9)), 1, rip.y.mul(pool).add(wave.y.mul(0.06)).add(grain.y.mul(float(1).sub(pool)).mul(0.9)))); const V = normalize(cameraPosition.sub(p)); const fr = pow(float(1).sub(max(dot(V, vec3(0, 1, 0)), 0)), 4).mul(0.86).add(0.07);
    const open = streetAt(xz).a; const f = U.feet; const foot = min(length(xz.sub(f.xy)), length(xz.sub(f.zw))).div(U.monster.w.mul(0.075).add(0.5)); const under = smoothstep(0.55, 1.6, foot).mul(0.75).add(0.25); const ao = smoothstep(0.0, 0.75, open).mul(0.75).add(0.25).mul(under);
    const base = lit({ albedo: vec3(a).mul(mix(float(1), float(0.55), wet)), n, p, rough: mix(float(0.62), float(0.12), pool), wet: 0, ao }); const image = mirror ? mirror(n.xz, mix(float(3.2), float(0.6), pool)) : env(reflect(V.negate(), n)).add(streetAt(xz.add(V.xz.mul(-9))).rgb.mul(0.8));
    const m = this.groundLook.material as THREE.MeshBasicNodeMaterial; m.colorNode = finish(base.add(image.mul(fr).mul(wet).mul(mix(float(0.7), float(1), pool))), p) as unknown as THREE.Node<'vec4'>; m.needsUpdate = true;
  }

  /** Towers around the playing field: scenery that nobody can reach. */
  private skyline(): THREE.Mesh {
    const r = new Rng(5), n = 330, m = new Many(new THREE.BoxGeometry(1, 1, 1), n, 2); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832 * 3 + r.range(-0.03, 0.03), ring = i % 3, d = [262, 340, 450][ring] as number; const s = 1 / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a))); const w = r.range(20, 44), h = r.range(38, 95) + ring * 28 + (r.next() < 0.12 ? 70 : 0); m.put(i, Math.sin(a) * d * Math.min(s, 1.25), h / 2 - 2, Math.cos(a) * d * Math.min(s, 1.25), r.next(), w, h, r.range(20, 44), Math.floor(r.next() * 3)); }
    const i0 = m.at(0), i1 = m.at(1); const p = positionWorld, N = varying(normalGeometry); const u = select(abs(N.x).greaterThan(0.5), p.z, p.x), cell = vec2(u.div(2.6), p.y.div(3.4)), id = floor(cell), f = fract(cell); const on = step(0.66, hash1(vec3(id, i0.w.mul(91)))); const win = smoothstep(0.1, 0.16, f.x).mul(smoothstep(0.9, 0.84, f.x)).mul(smoothstep(0.25, 0.3, f.y)).mul(smoothstep(0.85, 0.8, f.y)).mul(step(abs(N.y), 0.5)); const tone = mix(vec3(1.0, 0.72, 0.4), vec3(0.55, 0.8, 1.0), step(0.6, hash1(vec3(id.x, id.y, 3)))); const top = step(1.5, i1.w).mul(smoothstep(5, 3.5, abs(p.y.sub(i0.y.add(i1.y.mul(0.5)).sub(7)))));
    const col = lit({ albedo: vec3(0.09, 0.1, 0.12), n: normalize(N), p, rough: 0.5, wet: 0.7 }).add(tone.mul(on).mul(win).mul(0.75)).add(mix(vec3(0.1, 0.8, 1), vec3(1, 0.2, 0.4), step(0.5, i0.w)).mul(top).mul(step(abs(N.y), 0.5)).mul(0.9)); return solid(m.geo, i0.xyz.add(positionGeometry.mul(i1.xyz)), finish(col, p));
  }

  /** Adds up all lamps, signs and shop windows into the small map that lights the streets. */
  private light(): void {
    const c = this.world.city, n = STREET, k = n / STREET_M, f = new Float32Array(n * n * 3); const splat = (x: number, z: number, r: number, col: readonly number[], s: number): void => { const cx = (x + STREET_M / 2) * k, cz = (z + STREET_M / 2) * k, R = r * k; for (let j = Math.max(0, Math.floor(cz - R)); j <= Math.min(n - 1, cz + R); j++) for (let i = Math.max(0, Math.floor(cx - R)); i <= Math.min(n - 1, cx + R); i++) { const d = ((i + 0.5 - cx) ** 2 + (j + 0.5 - cz) ** 2) / (R * R); if (d >= 1) continue; const w = (1 - d) * (1 - d) * s, o = (j * n + i) * 3; f[o] = (f[o] as number) + (col[0] as number) * w; f[o + 1] = (f[o + 1] as number) + (col[1] as number) * w; f[o + 2] = (f[o + 2] as number) + (col[2] as number) * w; } };
    for (const p of c.props) if (p.alive && p.kind === 'lamp') splat(p.p.x + Math.sin(p.yaw) * 3, p.p.z + Math.cos(p.yaw) * 3, 15, [1, 0.72, 0.42], 0.5);
    for (const s of c.signs) if (c.alive[s.chunk]) { const o = s.h > s.w ? 0 : 5; splat(s.p.x + Math.sin(s.yaw) * o, s.p.z + Math.cos(s.yaw) * o, s.h > s.w ? 19 : 17, NEON[s.color] as readonly number[], 0.62); }
    for (const b of c.buildings) for (const x of b.chunks) if (c.cl[x] === 0 && c.alive[x] && (x * 7) % 3 === 0) { const p = c.centre(x), o = c.open(x) & 15; if (!o) continue; const dx = o & 1 ? 1 : o & 2 ? -1 : 0, dz = o & 4 ? 1 : o & 8 ? -1 : 0; splat(p.x + dx * 6, p.z + dz * 6, 9, x % 2 ? [1, 0.75, 0.5] : [0.6, 0.85, 1], 0.24); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * n + i, x = ((i + 0.5) / n - 0.5) * STREET_M, z = ((j + 0.5) / n - 0.5) * STREET_M; let open = 0; for (const [a, b] of [[0, 0], [3.4, 0], [-3.4, 0], [0, 3.4], [0, -3.4]] as const) if (c.chunkAt(toCell(x + a), toCell(z + b), 0) < 0) open += 0.2; for (let q = 0; q < 3; q++) streetData[o * 4 + q] = Math.min(255, 255 * (1 - Math.exp(-1.15 * (f[o * 3 + q] as number)))); streetData[o * 4 + 3] = open * 255; }
    street.needsUpdate = true;
  }

  update(dt: number): void {
    const w = this.world, c = w.city, m = this.chunks;
    for (const x of w.changed) { const g = w.fallen.get(x), o = x * m.size; m.data[o + 5] = g ?? -1; m.data[o + 6] = c.alive[x] || g !== undefined ? 1 : 0; this.dirty = this.stale = true; for (const [i, k, l] of [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) { const y = c.chunkAt((c.ci[x] as number) + i, (c.ck[x] as number) + k, (c.cl[x] as number) + l); if (y >= 0) this.bare[y] = 1; } this.bare[x] = 1; for (const s of this.signOf.get(x) ?? []) { this.signs.data[s * this.signs.size + 4] = 0; this.signs.data[s * this.signs.size + 5] = 0; this.signs.touch(s); } for (const r of this.roofs) for (const i of r.of.get(x) ?? []) { r.many.data[i * r.many.size + 4] = 0; r.many.touch(i); } }
    w.changed.length = 0;
    for (; this.gone < w.props.gone.length; this.gone++) { const id = w.props.gone[this.gone] as number; for (const p of this.props) { const i = p.index.get(id); if (i === undefined) continue; p.many.data[i * p.many.size + 4] = 0; } this.stale = true; }
    w.falls.forEach((f, i) => { (this.fallT[i] as THREE.Vector4).set(f.t.x, f.t.y, f.t.z, 0); (this.fallQ[i] as THREE.Vector4).set(f.q.x, f.q.y, f.q.z, f.q.w); });
    this.relight -= dt; if (this.stale && this.relight <= 0) { this.relight = 1.5; this.stale = false; this.light(); }
  }
  /** Hands over only what can be seen: buildings by their box, parts that something still hides never, far parts without their relief. */
  pick(v: Sight): void {
    const c = this.world.city, d = this.chunks.data, s = this.chunks.size; let sign = ''; const seen: number[] = []; this.boxes.forEach((b, i) => { if (!v.box(b.x0, b.z0, b.x1, b.z1, b.top)) return; const dx = Math.max(b.x0 - v.eye.x, 0, v.eye.x - b.x1), dz = Math.max(b.z0 - v.eye.z, 0, v.eye.z - b.z1), far = Math.hypot(dx, dz) > 85; seen.push(far ? ~i : i); sign += far ? `,${i}` : `;${i}`; });
    if (sign !== this.sign || this.dirty || this.world.fallen.size) { this.sign = sign; this.dirty = false; let a = 0, b = 0; for (const e of seen) { const far = e < 0; for (const x of (c.buildings[far ? ~e : e] as { chunks: number[] }).chunks) { if (this.bare[x] && d[x * s + 6]) { if (far) this.idsB[b++] = x; else this.idsA[a++] = x; } } } for (const [x] of this.world.fallen) if (!seen.includes(c.cb[x] as number) && !seen.includes(~(c.cb[x] as number))) this.idsB[b++] = x; this.chunks.show(this.idsA, a); this.plain.show(this.idsB, b); }
    for (const p of this.props) { let a = 0, b = 0; const q = p.many.data; for (let i = 0; i < p.index.size; i++) { const o = i * 8; if (!q[o + 4]) continue; const x = q[o] as number, z = q[o + 2] as number, r = v.far(x, 0, z); if (r > p.reach || !v.both(x, 4, z, 11)) continue; if (p.far && r > 42) this.idsB[b++] = i; else this.idsA[a++] = i; } p.many.show(this.idsA, a); p.far?.show(this.idsB, b); p.cone?.show(this.idsA, a); }
    for (const p of this.roofs) { let a = 0; const q = p.many.data; for (let i = 0; i < p.many.n; i++) { const o = i * 8; if (q[o + 4] && v.both(q[o] as number, (q[o + 1] as number) + 5, q[o + 2] as number, 9)) this.idsA[a++] = i; } p.many.show(this.idsA, a); }
  }
  sent(): void { this.chunks.sent(); this.plain.sent(); this.signs.sent(); for (const r of this.roofs) r.many.sent(); for (const p of this.props) { p.many.sent(); p.far?.sent(); p.cone?.sent(); } }
}

// ---- walls and windows ----------------------------------------------------------------------------------------------------------------------------
const V4 = (l: number[][]): THREE.Vector4[] => l.map((v) => new THREE.Vector4(...v));
/** Per style: width of a bay, share of glass across and up, chance that a window is lit | layer of the wall picture, scale, glassiness, brightness. */
const STYLE_A = V4([[2.0, 0.6, 0.55, 0.36], [2.0, 0.5, 0.56, 0.42], [1.6, 0.93, 0.9, 0.3], [4.0, 0.9, 0.5, 0.4], [2.6667, 0.68, 0.62, 0.55], [8.0, 0.92, 0.88, 0.0]]);
const STYLE_B = V4([[0, 0.25, 0.3, 0.52], [1, 0.36, 0.25, 0.62], [3, 0.3, 1, 0.3], [3, 0.3, 0.5, 0.5], [0, 0.22, 0.4, 0.4], [0, 0.25, 0, 0.5]]);
function facade(look: CityLook, home: Sh, n0: Sh, p: Sh, N: Sh, kind: Sh, mask: Sh, group: Sh, seed: Sh): Sh {
  const style = floor(kind).toInt(), tint = fract(kind), A = uniformArray(STYLE_A, 'vec4').element(style), B = uniformArray(STYLE_B, 'vec4').element(style); const sideX = step(0.5, abs(n0.x)), wall = step(abs(n0.y), 0.5);
  // was this side of the block outside from the start? If not, the building has been torn open here
  const bit = select(n0.x.greaterThan(0.5), float(1), select(n0.x.lessThan(-0.5), float(2), select(n0.z.greaterThan(0.5), float(4), select(n0.z.lessThan(-0.5), float(8), select(n0.y.greaterThan(0), float(16), float(32)))))); const outside = mod(floor(mask.add(0.5).div(bit)), 2), torn = float(1).sub(outside);
  const u = mix(home.x, home.z, sideX), v = home.y, view = normalize(p.sub(cameraPosition)); const du = mix(view.x, view.z, sideX), dv = view.y, into = max(dot(view, n0).negate(), 0.04);
  const shop = step(v, 3.2).mul(outside), bay = mix(mix(A.x, float(4), shop), float(4), torn), gw = mix(mix(A.y, float(0.9), shop), float(0.86), torn), gh = mix(mix(A.z, float(0.78), shop), float(0.8), torn);
  const far = clamp(u.div(bay).fwidth().max(v.div(3.2).fwidth()).mul(1.6).sub(0.25), 0, 1); const deep = float(0.24); const u1 = u.add(du.div(into).mul(deep)), v1 = v.add(dv.div(into).mul(deep));
  const hole = (a: Sh, b: Sh): Sh => { const fa = fract(a.div(bay)), fb = fract(b.div(3.2)); const ea = fa.sub(0.5).abs().sub(gw.mul(0.5)).negate(), eb = fb.sub(0.54).abs().sub(gh.mul(0.5)).negate(); return clamp(ea.mul(bay).div(0.05), 0, 1).mul(clamp(eb.mul(3.2).div(0.05), 0, 1)); }; const front = hole(u, v), back = hole(u1, v1); const mean = gw.mul(gh); const glass = mix(front.mul(back), mean, far).mul(wall), jamb = front.mul(float(1).sub(back)).mul(float(1).sub(far)).mul(wall);
  // the room behind the glass
  const id = vec3(floor(u1.div(bay)), floor(v1.div(3.2)), dot(n0, vec3(3, 5, 7)).add(floor(home.x.add(home.z).mul(0.004)))), h1 = hash1(id.add(seed)), h2 = hash1(id.add(17.3)), h3 = hash1(id.add(41.9)); const px = fract(u1.div(bay)).mul(bay), py = fract(v1.div(3.2)).mul(3.2); const D = 4.4;
  const sx = sign(du), sy = sign(dv); const tx = select(sx.greaterThan(0), bay.sub(px), px).div(max(abs(du), 1e-3)), ty = select(sy.greaterThan(0), float(3.2).sub(py), py).div(max(abs(dv), 1e-3)), tz = float(D).div(into), t = min(tx, min(ty, tz)); const hx = px.add(du.mul(t)), hy = py.add(dv.mul(t)), hz = into.mul(t);
  const paper = mix(vec3(0.75, 0.6, 0.45), mix(vec3(0.42, 0.55, 0.62), vec3(0.7, 0.42, 0.4), h3), h2); const onZ = step(tz, min(tx, ty)), onY = step(ty, min(tx, tz)).mul(float(1).sub(onZ)); const frame = smoothstep(0.62, 0.58, max(abs(hx.sub(bay.mul(h3.mul(0.5).add(0.25)))).mul(1.1), abs(hy.sub(1.75)).mul(1.4))).mul(onZ); const desk = onZ.mul(step(hy, 0.95)).mul(step(0.35, h2)); const lamp = onY.mul(step(0, sy)).mul(smoothstep(0.55, 0.4, abs(hx.sub(bay.mul(0.5))))).mul(smoothstep(1.3, 1.1, abs(hz.sub(2))));
  let room: Sh = mix(paper, vec3(0.26, 0.18, 0.13), onY.mul(step(sy, 0))); room = mix(room, vec3(0.8), onY.mul(step(0, sy)).mul(0.7)); room = mix(room, vec3(0.12, 0.2, 0.26), frame.mul(0.8)); room = mix(room, vec3(0.12, 0.08, 0.06), desk); const depth = exp(hz.mul(-0.22)).mul(hy.div(3.2).mul(0.6).add(0.5)); const warm = mix(vec3(1.0, 0.62, 0.3), vec3(0.62, 0.82, 1.0), step(0.68, h2)); const tv = step(0.93, h3).mul(nz(vec2(U.time.mul(0.6), h1)).x);
  const blind = step(h3, 0.24).mul(float(1).sub(torn)); const slat = smoothstep(0.2, 0.5, abs(fract(py.mul(6)).sub(0.5))).mul(0.4).add(0.35); const falling = step(-0.5, group); const flick = mix(float(1), step(0.4, nz(vec2(U.time.mul(2.1), h1)).x), clamp(smoothstep(U.monster.w.mul(1.3).add(14), U.monster.w.mul(0.6), length(p.xz.sub(U.monster.xz))).add(falling), 0, 1).mul(0.85));
  const on = step(h1, mix(mix(A.w, float(0.82), shop), float(0.16), torn)); const shine = mix(room.mul(depth).add(lamp.mul(2.6)), vec3(slat), blind).mul(warm).mul(on).mul(flick).mul(mix(float(1), float(1.9), shop)).mul(U.power); const dark = room.mul(0.02).mul(depth); const inside = mix(shine.add(dark).add(vec3(0.3, 0.5, 1).mul(tv).mul(0.5)), warm.mul(on).mul(0.42).mul(flick), far);
  // the wall itself
  const layer = B.x.toInt(), q = vec2(u, v).mul(B.y); const flatQ = home.xz.mul(0.2); const tex = mix(texture(look.wall, flatQ).depth(0).rgb, texture(look.wall, q).depth(layer).rgb, wall), bump = texture(look.bump, q).depth(layer).xy.sub(0.5).mul(wall); const drip = nz(vec2(u.mul(0.16), v.mul(0.013).add(tint))).x, grime = smoothstep(0.35, 0.75, drip); const hue = mix(vec3(0.95, 0.9, 0.84), mix(vec3(0.72, 0.8, 0.86), vec3(0.98, 0.76, 0.62), fract(tint.mul(7.7))), 0.75);
  let albedo: Sh = tex.mul(hue).mul(B.w.mul(1.35)).mul(mix(float(1), float(0.45), grime)); const rust = nz(home.xy.add(home.zy).mul(0.07)).x; albedo = mix(albedo, vec3(0.3, 0.27, 0.24).mul(rust.add(0.35)), torn); albedo = mix(albedo, vec3(0.05, 0.055, 0.065).mul(rust.add(0.6)), float(1).sub(wall).mul(outside).mul(step(uv().x, 0.5))); const structure = step(0.5, uv().x); const T = vec3(float(1).sub(sideX), 0, sideX); const n = normalize(N.add(T.mul(bump.x).add(vec3(0, bump.y, 0)).mul(1.1)));
  const g = glass.mul(float(1).sub(structure)), wallLight = lit({ albedo: albedo.mul(mix(float(1), float(0.4), jamb)), n, p, rough: mix(float(0.55), float(0.3), grime), wet: 0.7, ao: smoothstep(0, 5, v).mul(0.4).add(0.6) }); const V = view.negate(), R = reflect(view, normalize(N.add(vec3(nz(vec2(u, v).mul(0.05)).x.sub(0.5), nz(vec2(u, v).mul(0.05)).a.sub(0.5), 0).mul(0.05)))); const fr = pow(float(1).sub(clamp(dot(N, V), 0, 1)), 3).mul(0.8).add(0.08).add(B.z.mul(0.14)); const gl = U.glowAt.sub(p), gd = length(gl), spark = pow(max(dot(R, gl.div(gd)), 0), 60).mul(2.5); const mirror = env(R).add(U.glow.mul(spark).div(float(1).add(gd.mul(gd).div(U.glowR.mul(U.glowR))))).mul(fr).mul(float(1).sub(torn));
  const neon = step(3.5, kind).mul(step(kind, 4.99)).mul(smoothstep(0.1, 0.04, abs(fract(v.div(FLOOR)).sub(0.03)))).mul(structure).mul(wall).mul(mix(vec3(0.1, 0.85, 1), vec3(1, 0.18, 0.5), step(0.5, tint))).mul(2.2).mul(U.power).mul(flick);
  return finish(mix(wallLight, inside.add(mirror).add(lit({ albedo: vec3(0.02), n: N, p, rough: 0.9, wet: 0 })), g).add(neon), p);
}
export async function loadCity(base: string): Promise<{ look: CityLook; models: Models }> {
  const t = ['concrete', 'brick', 'asphalt', 'panel', 'plate']; const [wall, bump] = await Promise.all([layers(t.map((x) => `${base}tex/${x}_c.jpg`), 512, true), layers(t.map((x) => `${base}tex/${x}_n.jpg`), 512, false)]);
  const names = ['falcon_s', 'nomad_x', 'pulse_e']; const [cars, ...carMaps] = await Promise.all([loadCars(`${base}cars.bin`), ...names.map((x) => picture(`${base}tex/${x}.jpg`))]); for (const m of carMaps) m.flipY = false;
  return { look: { wall, bump }, models: { cars, carMaps } };
}

