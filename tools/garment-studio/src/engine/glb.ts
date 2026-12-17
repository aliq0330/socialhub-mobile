/**
 * glTF binary (GLB) reading and writing, without three.js (runs in the worker and under `node --test`).
 * Reading covers what Meshy and the avatar build write: float positions/normals/UVs, 8/16/32-bit indices, 8/16-bit joints,
 * float or normalised weights, node matrices or TRS, interleaved buffer views.
 */
export interface GltfDoc {
  asset: { version: string; generator?: string };
  scene?: number;
  scenes?: Array<{ nodes?: number[] }>;
  nodes: Array<GltfNode>;
  meshes?: Array<{ name?: string; primitives: GltfPrimitive[]; extras?: unknown }>;
  accessors?: GltfAccessor[];
  bufferViews?: Array<{ buffer: number; byteOffset?: number; byteLength: number; byteStride?: number; target?: number }>;
  buffers?: Array<{ byteLength: number }>;
  materials?: Array<GltfMaterial>;
  textures?: Array<{ source?: number; sampler?: number }>;
  images?: Array<{ bufferView?: number; mimeType?: string; uri?: string; name?: string }>;
  samplers?: unknown[];
  skins?: Array<{ joints: number[]; inverseBindMatrices?: number; skeleton?: number; name?: string }>;
  animations?: unknown[];
  extensionsUsed?: string[];
}
export interface GltfNode {
  name?: string;
  mesh?: number;
  skin?: number;
  children?: number[];
  matrix?: number[];
  translation?: number[];
  rotation?: number[];
  scale?: number[];
}
export interface GltfPrimitive {
  attributes: Record<string, number>;
  indices?: number;
  material?: number;
  mode?: number;
}
export interface GltfAccessor {
  bufferView?: number;
  byteOffset?: number;
  componentType: number;
  normalized?: boolean;
  count: number;
  type: string;
  min?: number[];
  max?: number[];
}
export interface GltfMaterial {
  name?: string;
  doubleSided?: boolean;
  pbrMetallicRoughness?: {
    baseColorFactor?: number[];
    baseColorTexture?: { index: number };
    metallicFactor?: number;
    roughnessFactor?: number;
    metallicRoughnessTexture?: { index: number };
  };
  normalTexture?: { index: number };
}

export interface Glb {
  doc: GltfDoc;
  bin: Uint8Array;
}

const COMPONENTS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const BYTES: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

export function readGlb(bytes: Uint8Array): Glb {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB file');
  let offset = 12;
  let doc: GltfDoc | null = null;
  let bin: Uint8Array = new Uint8Array(0);
  while (offset + 8 <= bytes.byteLength) {
    const length = dv.getUint32(offset, true);
    const type = dv.getUint32(offset + 4, true);
    const body = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 0x4e4f534a) doc = JSON.parse(new TextDecoder().decode(body)) as GltfDoc;
    else if (type === 0x004e4942) bin = body;
    offset += 8 + length;
  }
  if (!doc) throw new Error('GLB without JSON');
  if (doc.extensionsUsed?.some((e) => /draco|meshopt_compression/i.test(e))) throw new Error(`compressed GLB (${doc.extensionsUsed.join(', ')}) is not supported`);
  return { doc, bin };
}

export function viewBytes(glb: Glb, view: number): Uint8Array {
  const v = glb.doc.bufferViews?.[view];
  if (!v) throw new Error(`no buffer view ${view}`);
  return glb.bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
}

/** An accessor as numbers (float32 for float or normalised data, uint32 for integers), tightly packed. */
export function readAccessor(glb: Glb, index: number): { data: Float32Array | Uint32Array; size: number; count: number } {
  const a = glb.doc.accessors?.[index];
  if (!a) throw new Error(`no accessor ${index}`);
  const size = COMPONENTS[a.type] ?? 1;
  const isFloat = a.componentType === 5126 || a.normalized === true;
  const out = isFloat ? new Float32Array(a.count * size) : new Uint32Array(a.count * size);
  if (a.bufferView === undefined) return { data: out, size, count: a.count };
  const v = glb.doc.bufferViews![a.bufferView]!;
  const cb = BYTES[a.componentType] ?? 4;
  const stride = v.byteStride ?? cb * size;
  const base = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const dv = new DataView(glb.bin.buffer, glb.bin.byteOffset, glb.bin.byteLength);
  for (let i = 0; i < a.count; i += 1) {
    for (let k = 0; k < size; k += 1) {
      const o = base + i * stride + k * cb;
      let x: number;
      switch (a.componentType) {
        case 5126: x = dv.getFloat32(o, true); break;
        case 5125: x = dv.getUint32(o, true); break;
        case 5123: x = dv.getUint16(o, true); if (a.normalized) x /= 65535; break;
        case 5122: x = dv.getInt16(o, true); if (a.normalized) x = Math.max(x / 32767, -1); break;
        case 5121: x = dv.getUint8(o); if (a.normalized) x /= 255; break;
        case 5120: x = dv.getInt8(o); if (a.normalized) x = Math.max(x / 127, -1); break;
        default: throw new Error(`component type ${a.componentType}`);
      }
      out[i * size + k] = x;
    }
  }
  return { data: out, size, count: a.count };
}

/** Column-major 4x4 matrices (glTF order). */
export type Mat4 = Float64Array;

export function identity(): Mat4 {
  const m = new Float64Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

export function multiply(a: Mat4, b: Mat4): Mat4 {
  const o = new Float64Array(16);
  for (let c = 0; c < 4; c += 1) for (let r = 0; r < 4; r += 1) {
    let s = 0;
    for (let k = 0; k < 4; k += 1) s += a[k * 4 + r]! * b[c * 4 + k]!;
    o[c * 4 + r] = s;
  }
  return o;
}

export function invert(m: Mat4): Mat4 {
  const inv = new Float64Array(16);
  const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = Array.from(m) as number[] as [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number];
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return identity();
  const d = 1 / det;
  inv[0] = (a11 * b11 - a12 * b10 + a13 * b09) * d; inv[1] = (a02 * b10 - a01 * b11 - a03 * b09) * d;
  inv[2] = (a31 * b05 - a32 * b04 + a33 * b03) * d; inv[3] = (a22 * b04 - a21 * b05 - a23 * b03) * d;
  inv[4] = (a12 * b08 - a10 * b11 - a13 * b07) * d; inv[5] = (a00 * b11 - a02 * b08 + a03 * b07) * d;
  inv[6] = (a32 * b02 - a30 * b05 - a33 * b01) * d; inv[7] = (a20 * b05 - a22 * b02 + a23 * b01) * d;
  inv[8] = (a10 * b10 - a11 * b08 + a13 * b06) * d; inv[9] = (a01 * b08 - a00 * b10 - a03 * b06) * d;
  inv[10] = (a30 * b04 - a31 * b02 + a33 * b00) * d; inv[11] = (a21 * b02 - a20 * b04 - a23 * b00) * d;
  inv[12] = (a11 * b07 - a10 * b09 - a12 * b06) * d; inv[13] = (a00 * b09 - a01 * b07 + a02 * b06) * d;
  inv[14] = (a31 * b01 - a30 * b03 - a32 * b00) * d; inv[15] = (a20 * b03 - a21 * b01 + a22 * b00) * d;
  return inv;
}

function nodeMatrix(n: GltfNode): Mat4 {
  if (n.matrix && n.matrix.length === 16) return Float64Array.from(n.matrix);
  const [tx, ty, tz] = n.translation ?? [0, 0, 0];
  const [qx, qy, qz, qw] = n.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale ?? [1, 1, 1];
  const x = qx!, y = qy!, z = qz!, w = qw!;
  const m = new Float64Array(16);
  m[0] = (1 - 2 * (y * y + z * z)) * sx!; m[1] = 2 * (x * y + z * w) * sx!; m[2] = 2 * (x * z - y * w) * sx!;
  m[4] = 2 * (x * y - z * w) * sy!; m[5] = (1 - 2 * (x * x + z * z)) * sy!; m[6] = 2 * (y * z + x * w) * sy!;
  m[8] = 2 * (x * z + y * w) * sz!; m[9] = 2 * (y * z - x * w) * sz!; m[10] = (1 - 2 * (x * x + y * y)) * sz!;
  m[12] = tx!; m[13] = ty!; m[14] = tz!; m[15] = 1;
  return m;
}

/** World matrix of every node (scene roots, or every parentless node when there is no scene). */
export function worldMatrices(doc: GltfDoc): Mat4[] {
  const out: Mat4[] = doc.nodes.map(() => identity());
  const hasParent = new Set<number>();
  doc.nodes.forEach((n) => n.children?.forEach((c) => hasParent.add(c)));
  const roots = doc.scenes?.[doc.scene ?? 0]?.nodes ?? doc.nodes.map((_, i) => i).filter((i) => !hasParent.has(i));
  const visit = (i: number, parent: Mat4) => {
    const n = doc.nodes[i];
    if (!n) return;
    out[i] = multiply(parent, nodeMatrix(n));
    n.children?.forEach((c) => visit(c, out[i]!));
  };
  roots.forEach((r) => visit(r, identity()));
  return out;
}

export interface SourceImage {
  bytes: Uint8Array;
  mime: string;
}

/** A garment file as one triangle mesh in its own space: positions, UVs (or null) and its base colour picture (or null). */
export interface SourceMesh {
  pos: Float32Array;
  uv: Float32Array | null;
  idx: Uint32Array;
  image: SourceImage | null;
  normalImage: SourceImage | null;
  /** The base colour factor of the material (multiplies the picture). */
  colour: [number, number, number];
}

function imageOf(glb: Glb, textureIndex: number | undefined): SourceImage | null {
  if (textureIndex === undefined) return null;
  const tex = glb.doc.textures?.[textureIndex];
  const img = tex?.source !== undefined ? glb.doc.images?.[tex.source] : undefined;
  if (!img || img.bufferView === undefined) return null;
  return { bytes: viewBytes(glb, img.bufferView).slice(), mime: img.mimeType ?? 'image/png' };
}

/** Every triangle primitive of the scene, merged and moved by its node's world matrix. Skins and animations are ignored. */
export function readSourceMesh(bytes: Uint8Array): SourceMesh {
  const glb = readGlb(bytes);
  const { doc } = glb;
  const world = worldMatrices(doc);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let anyUv = false;
  let material: number | undefined;
  doc.nodes.forEach((node, ni) => {
    if (node.mesh === undefined) return;
    const m = world[ni]!;
    for (const prim of doc.meshes?.[node.mesh]?.primitives ?? []) {
      if ((prim.mode ?? 4) !== 4 || prim.attributes.POSITION === undefined) continue;
      if (material === undefined) material = prim.material;
      const p = readAccessor(glb, prim.attributes.POSITION).data;
      const t = prim.attributes.TEXCOORD_0 !== undefined ? readAccessor(glb, prim.attributes.TEXCOORD_0).data : null;
      if (t) anyUv = true;
      const base = pos.length / 3;
      const n = p.length / 3;
      for (let i = 0; i < n; i += 1) {
        const x = p[i * 3]!, y = p[i * 3 + 1]!, z = p[i * 3 + 2]!;
        pos.push(m[0]! * x + m[4]! * y + m[8]! * z + m[12]!, m[1]! * x + m[5]! * y + m[9]! * z + m[13]!, m[2]! * x + m[6]! * y + m[10]! * z + m[14]!);
        uv.push(t ? t[i * 2]! : 0, t ? t[i * 2 + 1]! : 0);
      }
      if (prim.indices !== undefined) {
        const ind = readAccessor(glb, prim.indices).data;
        for (let i = 0; i < ind.length; i += 1) idx.push(base + ind[i]!);
      } else for (let i = 0; i < n; i += 1) idx.push(base + i);
      // a mirroring matrix turns the winding round
      const det = m[0]! * (m[5]! * m[10]! - m[9]! * m[6]!) - m[4]! * (m[1]! * m[10]! - m[9]! * m[2]!) + m[8]! * (m[1]! * m[6]! - m[5]! * m[2]!);
      if (det < 0) for (let i = idx.length - (prim.indices !== undefined ? readAccessor(glb, prim.indices).count : n); i < idx.length; i += 3) {
        const a = idx[i + 1]!;
        idx[i + 1] = idx[i + 2]!;
        idx[i + 2] = a;
      }
    }
  });
  if (!idx.length) throw new Error('the file has no triangles');
  const mat = material !== undefined ? doc.materials?.[material] : doc.materials?.[0];
  const f = mat?.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1, 1];
  return {
    pos: Float32Array.from(pos),
    uv: anyUv ? Float32Array.from(uv) : null,
    idx: Uint32Array.from(idx),
    image: imageOf(glb, mat?.pbrMetallicRoughness?.baseColorTexture?.index) ?? (doc.images?.[0]?.bufferView !== undefined ? { bytes: viewBytes(glb, doc.images[0].bufferView).slice(), mime: doc.images[0].mimeType ?? 'image/png' } : null),
    normalImage: imageOf(glb, mat?.normalTexture?.index),
    colour: [f[0] ?? 1, f[1] ?? 1, f[2] ?? 1],
  };
}

/** Builds a GLB from a document and binary chunks (each chunk becomes a buffer view, 4-byte aligned). */
export class GlbWriter {
  private chunks: Uint8Array[] = [];
  private length = 0;
  readonly views: NonNullable<GltfDoc['bufferViews']> = [];
  readonly accessors: GltfAccessor[] = [];

  view(bytes: Uint8Array, target?: number): number {
    const pad = (4 - (this.length % 4)) % 4;
    if (pad) {
      this.chunks.push(new Uint8Array(pad));
      this.length += pad;
    }
    this.views.push({ buffer: 0, byteOffset: this.length, byteLength: bytes.byteLength, ...(target ? { target } : {}) });
    this.chunks.push(bytes);
    this.length += bytes.byteLength;
    return this.views.length - 1;
  }

  accessor(data: Float32Array | Uint32Array | Uint16Array | Uint8Array, componentType: number, type: string, target?: number, minmax = false): number {
    const size = COMPONENTS[type] ?? 1;
    const view = this.view(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), target);
    const a: GltfAccessor = { bufferView: view, componentType, count: data.length / size, type };
    if (minmax) {
      const min = new Array<number>(size).fill(Infinity);
      const max = new Array<number>(size).fill(-Infinity);
      for (let i = 0; i < data.length; i += 1) {
        const k = i % size;
        min[k] = Math.min(min[k]!, data[i]!);
        max[k] = Math.max(max[k]!, data[i]!);
      }
      a.min = min;
      a.max = max;
    }
    this.accessors.push(a);
    return this.accessors.length - 1;
  }

  glb(doc: GltfDoc): Uint8Array {
    const pad = (4 - (this.length % 4)) % 4;
    if (pad) {
      this.chunks.push(new Uint8Array(pad));
      this.length += pad;
    }
    const full: GltfDoc = { ...doc, bufferViews: this.views, accessors: this.accessors, buffers: [{ byteLength: this.length }] };
    let json = new TextEncoder().encode(JSON.stringify(full));
    const jpad = (4 - (json.byteLength % 4)) % 4;
    if (jpad) {
      const j = new Uint8Array(json.byteLength + jpad);
      j.set(json);
      j.fill(0x20, json.byteLength);
      json = j;
    }
    const total = 12 + 8 + json.byteLength + 8 + this.length;
    const out = new Uint8Array(total);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, 0x46546c67, true);
    dv.setUint32(4, 2, true);
    dv.setUint32(8, total, true);
    dv.setUint32(12, json.byteLength, true);
    dv.setUint32(16, 0x4e4f534a, true);
    out.set(json, 20);
    let o = 20 + json.byteLength;
    dv.setUint32(o, this.length, true);
    dv.setUint32(o + 4, 0x004e4942, true);
    o += 8;
    for (const c of this.chunks) {
      out.set(c, o);
      o += c.byteLength;
    }
    return out;
  }
}
