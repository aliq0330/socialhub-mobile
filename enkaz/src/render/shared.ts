/** What every picture element shares: the clock, the light of the night, the haze, and the helpers that put many things into one draw call. */
import * as THREE from 'three/webgpu';
import { type Arg, type Sh, Fn, abs, atan, attribute, cameraPosition, clamp, cross, dot, exp, float, fract, length, max, min, mix, normalize, pow, reflect, sin, smoothstep, sqrt, texture, uniform, vec2, vec3, vec4 } from './tsl.ts';

export type Quality = 'verylow' | 'low' | 'medium' | 'high';
export type Tier = { dpr: number; mirror: number; msaa: number; bloom: boolean; dust: number; sparks: number; ash: number; rain: number; people: number };
export const TIERS: Record<Quality, Tier> = {
  verylow: { dpr: 0.75, mirror: 0, msaa: 0, bloom: false, dust: 0.25, sparks: 0.3, ash: 500, rain: 600, people: 4 },
  low: { dpr: 1, mirror: 0, msaa: 0, bloom: true, dust: 0.45, sparks: 0.5, ash: 1500, rain: 1500, people: 6 },
  medium: { dpr: 1.5, mirror: 0.32, msaa: 0, bloom: true, dust: 0.75, sparks: 0.8, ash: 5000, rain: 3200, people: 12 },
  high: { dpr: 2, mirror: 0.5, msaa: 4, bloom: true, dust: 1, sparks: 1, ash: 12000, rain: 6000, people: 12 },
};

export const U = {
  time: uniform(0), glowAt: uniform(new THREE.Vector3(0, 30, 0)), glow: uniform(new THREE.Vector3(0, 0, 0)), glowR: uniform(20), flash: uniform(0),
  beamA: uniform(new THREE.Vector3()), beamB: uniform(new THREE.Vector3()), beam: uniform(0), monster: uniform(new THREE.Vector4(0, 0, 0, 13)), haze: uniform(0.0036), feet: uniform(new THREE.Vector4()), storm: uniform(0.4), power: uniform(1),
};

// ---- textures made on the spot --------------------------------------------------------------------------------------------------------------
const rnd = (seed: number): (() => number) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/** Tiling noise: r = clouds, g = cracks between plates (0 on the crack), b = fine grain, a = second clouds. */
function noisePicture(n = 256): THREE.DataTexture {
  const r = rnd(5), lat = (m: number): Float32Array => Float32Array.from({ length: m * m }, () => r());
  const smoothNoise = (g: Float32Array, m: number, x: number, y: number): number => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, w = y - j; u = u * u * (3 - 2 * u); w = w * w * (3 - 2 * w); const a = (p: number, q: number): number => g[((q % m) + m) % m * m + (((p % m) + m) % m)] as number; return (a(i, j) * (1 - u) + a(i + 1, j) * u) * (1 - w) + (a(i, j + 1) * (1 - u) + a(i + 1, j + 1) * u) * w; };
  const L = [4, 8, 16, 32, 64].map((m) => [lat(m), lat(m), m] as const); const C = 9, pts = Array.from({ length: C * C }, () => [r(), r()] as const); const C2 = 23, pts2 = Array.from({ length: C2 * C2 }, () => [r(), r()] as const);
  const crack = (x: number, y: number, c: number, p: readonly (readonly [number, number])[]): number => { const i = Math.floor(x * c), j = Math.floor(y * c); let a = 9, b = 9; for (let q = -1; q < 2; q++) for (let s = -1; s < 2; s++) { const o = p[(((j + q) % c) + c) % c * c + ((((i + s) % c) + c) % c)] as readonly [number, number]; const d = Math.hypot(i + s + o[0] - x * c, j + q + o[1] - y * c); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; };
  const out = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let f = 0, g = 0, amp = 0.5, sum = 0; for (const [a, b, m] of L) { f += smoothNoise(a, m, (x / n) * m, (y / n) * m) * amp; g += smoothNoise(b, m, (x / n) * m, (y / n) * m) * amp; sum += amp; amp *= 0.5; }
    const wx = x / n + (f / sum - 0.5) * 0.09, wy = y / n + (g / sum - 0.5) * 0.09; const k = Math.min(1, Math.min(crack(wx, wy, C, pts) * 1.5, crack(wx, wy, C2, pts2) * 1.4 + 0.22)); const o = (y * n + x) * 4;
    out[o] = (f / sum) * 255; out[o + 1] = k * 255; out[o + 2] = r() * 255; out[o + 3] = (g / sum) * 255;
  }
  const t = new THREE.DataTexture(out, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
export const noise = noisePicture();
export const nz = (p: Arg): Sh => texture(noise, p);

export async function picture(url: string, srgb = true): Promise<THREE.Texture> {
  const t = await new THREE.TextureLoader().loadAsync(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; return t;
}
/** Several pictures of one size as layers of one texture. */
export async function layers(urls: string[], size: number, srgb: boolean): Promise<THREE.DataArrayTexture> {
  const data = new Uint8Array(size * size * 4 * urls.length); const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  const imgs = await Promise.all(urls.map((u) => new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error(u)); i.src = u; })));
  imgs.forEach((i, n) => { g.drawImage(i, 0, 0, size, size); data.set(g.getImageData(0, 0, size, size).data, n * size * size * 4); });
  const t = new THREE.DataArrayTexture(data, size, size, urls.length); t.format = THREE.RGBAFormat; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// ---- light from the street: a small map of the city from above (rgb = colour on the ground, a = how open the place is) ------------------------
export const STREET = 212, STREET_M = 424;
export const streetData = new Uint8Array(STREET * STREET * 4);
/** What only this match needs on the graphics chip; `Stage.clear` gives it back, or a phone runs out of memory after a few matches. */
const used: { dispose(): void }[] = []; export const ofMatch = <T extends { dispose(): void }>(x: T): T => { used.push(x); return x; }; export const giveBack = (): void => { for (const x of used) x.dispose(); used.length = 0; };
export const street = new THREE.DataTexture(streetData, STREET, STREET, THREE.RGBAFormat); street.magFilter = street.minFilter = THREE.LinearFilter; street.needsUpdate = true;
export const streetAt = (xz: Sh): Sh => texture(street, xz.div(STREET_M).add(0.5));

// ---- light ------------------------------------------------------------------------------------------------------------------------------------
export const hash1 = Fn(([p]) => { const q = fract((p as Sh).xyz.mul(0.1031)).toVar(); q.addAssign(dot(q, q.zyx.add(31.32))); return fract(q.x.add(q.y).mul(q.z)); });
/** The city as seen in a reflection: dark clouds above, a band of lit fog at the horizon. */
export const env = Fn(([r]) => {
  const d = r as Sh; const up = d.y; const az = sin(d.x.mul(4.1).add(d.z.mul(2.3))).mul(0.5).add(0.5);
  const band = exp(abs(up.sub(0.04)).mul(-5.5)); const tint = mix(vec3(0.10, 0.34, 0.46), vec3(0.62, 0.16, 0.34), az.mul(az));
  const col = mix(vec3(0.035, 0.05, 0.085), vec3(0.055, 0.085, 0.13), smoothstep(0.0, 0.9, up)).add(tint.mul(band).mul(0.55)); return col.add(vec3(0.7, 0.8, 1.0).mul(U.flash).mul(smoothstep(-0.1, 0.7, up)));
});
export type Look = { albedo: Arg; n: Sh; p: Sh; rough?: Arg; wet?: Arg; ao?: Arg; metal?: Arg; own?: Arg };
/** All light that falls on a point: sky, street and neon from below, the glowing monster, its beam, lightning, and what the wet surface mirrors. */
export const lit = ({ albedo, n, p, rough = 0.6, wet = 0.6, ao = 1, metal = 0, own = 1 }: Look): Sh => {
  const V = normalize(cameraPosition.sub(p)), A = vec3(albedo as Sh);
  const sky = mix(vec3(0.018, 0.022, 0.032), vec3(0.075, 0.105, 0.16), n.y.mul(0.5).add(0.5));
  const st = streetAt(p.xz.add(n.xz.mul(5))); const low = exp(max(p.y, 0).div(-15)); const near = st.rgb.mul(low).mul(float(1.25).sub(n.y.mul(0.45))).mul(1.5).add(st.rgb.mul(exp(max(p.y, 0).div(-55))).mul(0.12)); const far = vec3(0.03, 0.035, 0.05).mul(exp(max(p.y, 0).div(-60)));
  const moon = max(dot(n, normalize(vec3(-0.45, 0.62, -0.55))), 0).mul(vec3(0.17, 0.24, 0.36)); const bolt = max(dot(n, normalize(vec3(0.3, 0.8, 0.45))), 0).mul(U.flash).mul(vec3(1.5, 1.8, 2.3));
  const g = U.glowAt.sub(p), gd = length(g), gl = g.div(gd), ga = U.glow.mul(own as Sh).div(float(1).add(gd.mul(gd).div(U.glowR.mul(U.glowR)))); const glow = ga.mul(max(dot(n, gl).mul(0.75).add(0.25), 0));
  const ab = U.beamB.sub(U.beamA), t = clamp(dot(p.sub(U.beamA), ab).div(max(dot(ab, ab), 0.01)), 0, 1), bv = U.beamA.add(ab.mul(t)).sub(p), bd = length(bv); const beam = vec3(3.6, 1.35, 0.4).mul(U.beam).div(float(1).add(bd.mul(bd).mul(0.012))).mul(max(dot(n, bv.div(bd)).mul(0.6).add(0.4), 0));
  const diffuse = A.mul(float(1).sub(float(metal as Sh).mul(0.8))).mul(sky.add(near).add(far).mul(ao).add(moon).add(bolt).add(glow).add(beam));
  const R = reflect(V.negate(), n), fr = pow(float(1).sub(clamp(dot(n, V), 0, 1)), 4).mul(0.9).add(mix(float(0.045), float(0.5), metal)); const gloss = float(1).sub(rough as Sh), shine = mix(float(12), float(220), gloss.mul(gloss));
  const H = normalize(gl.add(V)), spec = pow(max(dot(n, H), 0), shine).mul(gloss.mul(2.2).add(0.1)).mul(ga); const mirror = env(R).add(st.rgb.mul(low).mul(0.5)).mul(fr).mul(gloss.mul(1.5).add(0.15)).mul(float(wet as Sh).mul(0.8).add(0.2)).mul(ao);
  return diffuse.add(mirror.mul(mix(vec3(1), A.mul(1.6), metal))).add(spec);
};
/** Haze between the eye and a point, lit by the monster from inside. */
export const haze = Fn(([c, w]) => {
  const col = c as Sh, p = w as Sh; const d = p.sub(cameraPosition), l = max(length(d), 0.01), v = d.div(l); const mean = max(p.y.add(cameraPosition.y).mul(0.5), 0); const thick = U.haze.mul(exp(mean.div(-48)).mul(1.6).add(0.35)); const f = float(1).sub(exp(l.mul(thick).negate()));
  const base = mix(vec3(0.05, 0.075, 0.115), vec3(0.13, 0.10, 0.15), exp(mean.div(-26))).add(vec3(0.35, 0.42, 0.55).mul(U.flash).mul(0.5));
  const q = cameraPosition.sub(U.glowAt), b = dot(q, v), h = sqrt(max(dot(q, q).sub(b.mul(b)), 0).add(U.glowR.mul(U.glowR).mul(0.12))); const inner = atan(l.add(b).div(h)).sub(atan(b.div(h))).div(h); const air = U.glow.mul(inner).mul(U.glowR).mul(0.017);
  return mix(col, base, f).add(air);
});
export const finish = (c: Sh, p: Sh): Sh => vec4(haze(c, p), 1);

// ---- turning ------------------------------------------------------------------------------------------------------------------------------------
export const turn = (q: Sh, v: Arg): Sh => { const u = q.xyz, a = cross(u, v).mul(2); return (v as Sh).add(a.mul(q.w)).add(cross(u, a)); };
export const qmulS = (a: Sh, b: Sh): Sh => vec4(a.w.mul(b.xyz).add(b.w.mul(a.xyz)).add(cross(a.xyz, b.xyz)), a.w.mul(b.w).sub(dot(a.xyz, b.xyz)));
export const qaxisS = (ax: Sh, a: Arg): Sh => vec4(ax.mul(sin((a as Sh).mul(0.5))), (a as Sh).mul(0.5).cos());

// ---- many things in one draw call -----------------------------------------------------------------------------------------------------------------
export class Many {
  readonly geo: THREE.InstancedBufferGeometry; readonly data: Float32Array; readonly n: number; readonly size: number; private readonly buf: THREE.InstancedInterleavedBuffer; private all = true; private readonly out: Float32Array; readonly picked: boolean;
  /** With `of`, this is another shape of the same things: it shares their numbers and draws only those that `show` names. */
  constructor(base: THREE.BufferGeometry, n: number, vec4s: number, picked = false, of?: Many) {
    this.n = n; this.size = vec4s * 4; this.picked = picked; this.data = of?.data ?? new Float32Array(n * this.size); this.out = picked ? new Float32Array(n * this.size) : this.data; this.geo = new THREE.InstancedBufferGeometry(); this.geo.index = base.index; for (const [k, a] of Object.entries(base.attributes)) this.geo.setAttribute(k, a); this.geo.instanceCount = picked ? 0 : n;
    this.buf = new THREE.InstancedInterleavedBuffer(this.out, this.size, 1); this.buf.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < vec4s; i++) this.geo.setAttribute(`i${i}`, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4));
  }
  at(i: number): Sh { return attribute(`i${i}`, 'vec4'); }
  put(i: number, ...v: number[]): void { this.data.set(v, i * this.size); this.touch(i); }
  touch(i: number): void { if (this.picked) return; if (!this.all) this.buf.addUpdateRange(i * this.size, this.size); this.buf.needsUpdate = true; }
  /** Draws exactly these. */
  show(ids: ArrayLike<number>, count: number): void { const s = this.size, d = this.data, o = this.out; for (let k = 0; k < count; k++) { const a = (ids[k] as number) * s, b = k * s; for (let q = 0; q < s; q++) o[b + q] = d[a + q] as number; } this.geo.instanceCount = count; if (count) { this.buf.clearUpdateRanges(); if (!this.all) this.buf.addUpdateRange(0, count * s); this.buf.needsUpdate = true; } }
  /** Call once per picture, after the changes: from then on only changed places are sent. */
  sent(): void { this.all = false; }
}
/** What the camera sees, from the eye down into the mirror under the street: heights below the ground count as their reflection. */
export class Sight {
  private readonly f = new THREE.Frustum(); private readonly m = new THREE.Matrix4(); readonly eye = new THREE.Vector3(); private readonly b = new THREE.Box3(); private readonly s = new THREE.Sphere();
  set(c: THREE.PerspectiveCamera): void { this.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.f.setFromProjectionMatrix(this.m, c.coordinateSystem); this.eye.copy(c.position); }
  box(x0: number, z0: number, x1: number, z1: number, top: number): boolean { this.b.min.set(x0, -top, z0); this.b.max.set(x1, top, z1); return this.f.intersectsBox(this.b); }
  ball(x: number, y: number, z: number, r: number): boolean { this.s.center.set(x, y, z); this.s.radius = r; return this.f.intersectsSphere(this.s); }
  /** Seen itself or in the mirror. */
  both(x: number, y: number, z: number, r: number): boolean { return this.ball(x, y, z, r) || this.ball(x, -y, z, r); }
  far(x: number, y: number, z: number): number { return Math.hypot(x - this.eye.x, y - this.eye.y, z - this.eye.z); }
}
export function solid(geo: THREE.BufferGeometry, position: Sh, colour: Sh, o: Partial<THREE.MeshBasicNodeMaterialParameters> = {}): THREE.Mesh {
  const m = new THREE.MeshBasicNodeMaterial(o); m.positionNode = position as unknown as THREE.Node<'vec3'>; m.colorNode = colour as unknown as THREE.Node<'vec4'>; m.fog = false; m.toneMapped = false; const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; return mesh;
}
export function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const p: number[] = [], n: number[] = [], u: number[] = [], x: number[] = []; for (const g of list) { const o = p.length / 3; p.push(...(g.getAttribute('position').array as Float32Array)); n.push(...(g.getAttribute('normal').array as Float32Array)); const t = g.getAttribute('uv'); if (t) u.push(...(t.array as Float32Array)); else for (let i = 0; i < g.getAttribute('position').count * 2; i++) u.push(0); const ix = g.index; if (ix) for (let i = 0; i < ix.count; i++) x.push(ix.getX(i) + o); else for (let i = 0; i < g.getAttribute('position').count; i++) x.push(i + o); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(x); return g;
}
export const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0, r: [number, number, number] = [0, 0, 0]): THREE.BufferGeometry => { const g = new THREE.BoxGeometry(w, h, d); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(1, 1, 1))); return g; };
export { THREE, min, vec2, vec3, vec4 };
