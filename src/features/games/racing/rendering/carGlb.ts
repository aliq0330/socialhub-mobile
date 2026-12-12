/**
 * Reader for the car GLBs baked by `tools/racing/bake_cars.py` (Kenney Car Kit, CC0). Pure TypeScript with no three.js and no
 * browser objects (no TextDecoder, no image decoding), so it runs the same in Hermes, a browser and `node --test`.
 *
 * It reads only what the bake writes: nodes with a translation, primitives with POSITION (float32), NORMAL (int8 normalised,
 * any stride), COLOR_0 (uint8 normalised RGBA) and uint16 indices. Anything else is refused with an error, so the caller can fall
 * back to the procedural car.
 */

export type Vec3 = [number, number, number];

export interface CarPrimitive {
  /** `base`, `paint`, `head` or `tail` (see the bake script). */
  material: string;
  position: Float32Array;
  normal: Float32Array;
  /** Linear RGB, 3 per vertex, 0..1. */
  color: Float32Array;
  index: Uint16Array;
}

export interface CarPart {
  name: string;
  translation: Vec3;
  /** Index into `CarMeshData.meshes` (front and back wheels share one). */
  mesh: number;
}

export interface CarMeshData {
  parts: CarPart[];
  meshes: CarPrimitive[][];
  /** Bounds of the whole car (parts placed) in model units. */
  min: Vec3;
  max: Vec3;
  triangles: number;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_INDEX = (() => {
  const t = new Int16Array(128).fill(-1);
  for (let i = 0; i < B64.length; i++) t[B64.charCodeAt(i)] = i;
  return t;
})();

export function decodeBase64(text: string): Uint8Array {
  const clean = text.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let bits = 0,
    n = 0,
    o = 0;
  for (let i = 0; i < clean.length; i++) {
    const v = B64_INDEX[clean.charCodeAt(i)]!;
    bits = (bits << 6) | v;
    n += 6;
    if (n >= 8) {
      n -= 8;
      out[o++] = (bits >> n) & 0xff;
    }
  }
  return out.subarray(0, o);
}

interface Accessor {
  bufferView: number;
  byteOffset?: number;
  componentType: number;
  count: number;
  type: string;
  normalized?: boolean;
}
interface BufferView {
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
}
interface Gltf {
  nodes: { name: string; mesh: number; translation?: number[] }[];
  meshes: { primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[];
  materials: { name: string }[];
  accessors: Accessor[];
  bufferViews: BufferView[];
}

const WIDTH: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const FLOAT = 5126,
  BYTE = 5120,
  UBYTE = 5121,
  USHORT = 5123;

function ascii(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 4096) s += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return s;
}

/** Reads one accessor as plain numbers (normalised integers scaled to -1..1 / 0..1), `width` values per element. */
function read(gltf: Gltf, bin: DataView, i: number, expect: { type: string; components: number[] }): Float32Array | Uint16Array {
  const a = gltf.accessors[i];
  if (!a) throw new Error(`car glb: accessor ${i} missing`);
  if (a.type !== expect.type || !expect.components.includes(a.componentType)) throw new Error(`car glb: unexpected accessor ${i}`);
  const view = gltf.bufferViews[a.bufferView];
  if (!view) throw new Error(`car glb: buffer view ${a.bufferView} missing`);
  const width = WIDTH[a.type]!;
  const size = a.componentType === FLOAT ? 4 : a.componentType === USHORT ? 2 : 1;
  const stride = view.byteStride ?? size * width;
  const start = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
  if (start + stride * (a.count - 1) + size * width > bin.byteLength) throw new Error(`car glb: accessor ${i} out of range`);
  const out = a.componentType === USHORT ? new Uint16Array(a.count * width) : new Float32Array(a.count * width);
  for (let k = 0; k < a.count; k++) {
    for (let c = 0; c < width; c++) {
      const at = start + k * stride + c * size;
      let v: number;
      if (a.componentType === FLOAT) v = bin.getFloat32(at, true);
      else if (a.componentType === USHORT) v = bin.getUint16(at, true);
      else if (a.componentType === UBYTE) v = a.normalized ? bin.getUint8(at) / 255 : bin.getUint8(at);
      else v = a.normalized ? Math.max(-1, bin.getInt8(at) / 127) : bin.getInt8(at);
      out[k * width + c] = v;
    }
  }
  return out;
}

export function readCarGlb(bytes: Uint8Array): CarMeshData {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 28 || dv.getUint32(0, true) !== 0x46546c67) throw new Error('car glb: not a GLB file');
  const jsonLen = dv.getUint32(12, true);
  if (dv.getUint32(16, true) !== 0x4e4f534a) throw new Error('car glb: first chunk is not JSON');
  const gltf = JSON.parse(ascii(bytes.subarray(20, 20 + jsonLen))) as Gltf;
  const binAt = 20 + jsonLen;
  const binLen = dv.getUint32(binAt, true);
  if (dv.getUint32(binAt + 4, true) !== 0x004e4942) throw new Error('car glb: second chunk is not BIN');
  const bin = new DataView(bytes.buffer, bytes.byteOffset + binAt + 8, binLen);

  const meshes: CarPrimitive[][] = gltf.meshes.map((m) =>
    m.primitives.map((p) => {
      const position = read(gltf, bin, p.attributes.POSITION!, { type: 'VEC3', components: [FLOAT] }) as Float32Array;
      const normal = read(gltf, bin, p.attributes.NORMAL!, { type: 'VEC3', components: [FLOAT, BYTE] }) as Float32Array;
      const rgba = read(gltf, bin, p.attributes.COLOR_0!, { type: 'VEC4', components: [UBYTE] }) as Float32Array;
      const index = read(gltf, bin, p.indices, { type: 'SCALAR', components: [USHORT] }) as Uint16Array;
      const n = position.length / 3;
      if (normal.length !== n * 3 || rgba.length !== n * 4) throw new Error('car glb: attribute counts differ');
      for (const v of index) if (v >= n) throw new Error('car glb: index out of range');
      const color = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) {
        color[k * 3] = rgba[k * 4]!;
        color[k * 3 + 1] = rgba[k * 4 + 1]!;
        color[k * 3 + 2] = rgba[k * 4 + 2]!;
      }
      return { material: gltf.materials[p.material]?.name ?? 'base', position, normal, color, index };
    }),
  );

  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  const parts: CarPart[] = gltf.nodes.map((node) => {
    const t = node.translation ?? [0, 0, 0];
    const translation: Vec3 = [t[0] ?? 0, t[1] ?? 0, t[2] ?? 0];
    const prims = meshes[node.mesh];
    if (!prims) throw new Error(`car glb: node ${node.name} has no mesh`);
    for (const p of prims) {
      for (let k = 0; k < p.position.length; k += 3) {
        for (let c = 0; c < 3; c++) {
          const v = p.position[k + c]! + translation[c]!;
          if (v < min[c]!) min[c] = v;
          if (v > max[c]!) max[c] = v;
        }
      }
    }
    return { name: node.name, translation, mesh: node.mesh };
  });
  // Shared meshes count once per use in the triangle total (they are drawn once per wheel).
  const uses = new Map<number, number>();
  for (const p of parts) uses.set(p.mesh, (uses.get(p.mesh) ?? 0) + 1);
  let triangles = 0;
  meshes.forEach((m, i) => m.forEach((p) => (triangles += (p.index.length / 3) * (uses.get(i) ?? 0))));
  return { parts, meshes, min, max, triangles };
}
