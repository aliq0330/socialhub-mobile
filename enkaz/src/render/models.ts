/** Reads the files that `tools/` made: the monster, the cars, the people. */
import type { BoneDef, SlotDef } from '../sim/skeleton.ts';
import { THREE } from './shared.ts';

class Reader {
  private o: number; readonly b: ArrayBuffer; constructor(b: ArrayBuffer, o: number) { this.b = b; this.o = o; }
  take<T extends Float32Array | Uint8Array | Int8Array | Uint16Array | Int16Array>(K: { new (b: ArrayBuffer): T; BYTES_PER_ELEMENT: number }, n: number): T { const l = n * K.BYTES_PER_ELEMENT, a = new K(this.b.slice(this.o, this.o + l)); this.o += Math.ceil(l / 4) * 4; return a; }
}
async function open<H>(url: string): Promise<{ head: H; data: Reader }> { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true); return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as H, data: new Reader(b, 4 + n) }; }
const floats = (a: ArrayLike<number>, k = 1): Float32Array => Float32Array.from(a, (x) => x * k);

export type MonsterFile = { geo: THREE.BufferGeometry; bones: BoneDef[]; slots: SlotDef[] };
export async function loadMonster(url: string): Promise<MonsterFile> {
  const { head: h, data: d } = await open<{ verts: number; tris: number; min: number[]; max: number[]; bones: BoneDef[]; slots: SlotDef[] }>(url); const q = d.take(Uint16Array, h.verts * 4), n = d.take(Int8Array, h.verts * 4), j = d.take(Uint8Array, h.verts * 4), w = d.take(Uint8Array, h.verts * 4), a = d.take(Uint8Array, h.verts * 4), ix = d.take(Uint16Array, h.tris * 3);
  const P = new Float32Array(h.verts * 3), N = new Float32Array(h.verts * 3), M = new Float32Array(h.verts * 2); for (let i = 0; i < h.verts; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = (h.min[k] as number) + ((h.max[k] as number) - (h.min[k] as number)) * (q[i * 4 + k] as number) / 65535; N[i * 3 + k] = (n[i * 4 + k] as number) / 127; } M[i * 2] = (a[i * 4] as number) / 255; M[i * 2 + 1] = (a[i * 4 + 1] as number) / 255; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(M, 2)); g.setAttribute('bones', new THREE.BufferAttribute(floats(j), 4)); g.setAttribute('share', new THREE.BufferAttribute(floats(w, 1 / 255), 4)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return { geo: g, bones: h.bones, slots: h.slots };
}

type CarHead = { name: string; corners: number; far: number; wheels: number[][]; min: number[]; max: number[] };
export type Car = { near: THREE.BufferGeometry; far: THREE.BufferGeometry };
let carFile: Promise<Car[]> | null = null;
export const loadCars = (url: string): Promise<Car[]> => (carFile ??= (async () => {
  const { head, data } = await open<CarHead[]>(url);
  const one = (h: CarHead, corners: number, round: number): THREE.BufferGeometry => {
    const p = [...data.take(Float32Array, corners * 3)], n = [...data.take(Float32Array, corners * 3)], u = [...data.take(Float32Array, corners * 2)], lamp = new Array<number>(corners).fill(0); const [z0, z1, x1, y0, y1] = [h.min[2], h.max[2], h.max[0], h.min[1], h.max[1]] as [number, number, number, number, number];
    for (let t = 0; t < corners; t += 3) { let x = 0, y = 0, z = 0; for (let q = 0; q < 3; q++) { x += (p[(t + q) * 3] as number) / 3; y += (p[(t + q) * 3 + 1] as number) / 3; z += (p[(t + q) * 3 + 2] as number) / 3; } const hy = (y - y0) / (y1 - y0); const k = Math.abs(x) > x1 * 0.52 && hy > 0.34 && hy < 0.62 ? (z > z1 - 0.32 ? 1 : z < z0 + 0.22 ? -1 : 0) : 0; if (k) for (let q = 0; q < 3; q++) lamp[t + q] = k; }
    for (const [x, y, z, r] of h.wheels as [number, number, number, number][]) for (const s of [1, -1]) { const c = new THREE.CylinderGeometry(r, r, 0.3, round).toNonIndexed(); c.rotateZ(Math.PI / 2); c.translate(x * s, y, z); p.push(...(c.getAttribute('position').array as Float32Array)); n.push(...(c.getAttribute('normal').array as Float32Array)); for (let i = 0; i < c.getAttribute('position').count; i++) { u.push(0.002, 0.002); lamp.push(0); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('lamp', new THREE.Float32BufferAttribute(lamp, 1)); return g;
  };
  return head.map((h) => ({ near: one(h, h.corners, 12), far: one(h, h.far, 7) }));
})());

export type Joint = { name: string; parent: number; p: [number, number, number]; q: [number, number, number, number] };
export type PeopleFile = { geo: THREE.BufferGeometry; far: THREE.BufferGeometry; joints: Joint[]; clips: Record<string, { n: number; rot: Float32Array; hips: Float32Array }>; fps: number; floor: number; height: number };
export async function loadPeople(url: string): Promise<PeopleFile> {
  const { head: h, data: d } = await open<{ verts: number; tris: number; far: number; height: number; floor: number; joints: Joint[]; clips: { name: string; frames: number }[]; fps: number }>(url); const p = d.take(Float32Array, h.verts * 4), n = d.take(Int8Array, h.verts * 4), u = d.take(Float32Array, h.verts * 2), j = d.take(Uint8Array, h.verts * 4), w = d.take(Uint8Array, h.verts * 4), ix = d.take(Uint16Array, h.tris * 3), ixFar = d.take(Uint16Array, h.far * 3);
  const P = new Float32Array(h.verts * 3), N = new Float32Array(h.verts * 3), glove = new Float32Array(h.verts); for (let i = 0; i < h.verts; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = p[i * 4 + k] as number; N[i * 3 + k] = (n[i * 4 + k] as number) / 127; } glove[i] = p[i * 4 + 3] as number; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setAttribute('bones', new THREE.BufferAttribute(floats(j), 4)); g.setAttribute('share', new THREE.BufferAttribute(floats(w, 1 / 255), 4)); g.setAttribute('glove', new THREE.BufferAttribute(glove, 1)); g.setIndex(new THREE.BufferAttribute(ix, 1));
  const clips: PeopleFile['clips'] = {}; for (const c of h.clips) { const r = d.take(Int16Array, c.frames * h.joints.length * 4), t = d.take(Float32Array, c.frames * 3); clips[c.name] = { n: c.frames, rot: floats(r, 1 / 32767), hips: t }; } const far = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) far.setAttribute(k, a); far.setIndex(new THREE.BufferAttribute(ixFar, 1)); return { geo: g, far, joints: h.joints, clips, fps: h.fps, floor: h.floor, height: h.height };
}
