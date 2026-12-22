/**
 * Reader for the venue GLB files (written by tools/venues): glTF 2.0 binary with quantised attributes (KHR_mesh_quantization) and no pictures inside.
 * Pure and small on purpose: it runs on Hermes and in Node, and hands the numbers over without three.js in between.
 */
export interface GlbPrimitive {
  /** Name of the material: `solid` / `cut` / `glass` in a prop, the surface's key in a building. */
  material: string;
  extras: Record<string, unknown>;
  position: Float32Array;
  normal: Int8Array;
  /** 0..1 as unsigned 16-bit numbers in props, metres as floats in buildings. */
  uv: Uint16Array | Float32Array;
  uv2: Uint16Array | null;
  color: Uint8Array | null;
  index: Uint16Array | Uint32Array;
}

export interface GlbFile {
  /** One list of primitives per mesh: the levels of detail, best first. */
  meshes: GlbPrimitive[][];
  extras: Record<string, unknown>;
}

interface Accessor {
  bufferView: number;
  byteOffset?: number;
  componentType: number;
  count: number;
  type: 'SCALAR' | 'VEC2' | 'VEC3' | 'VEC4';
}
interface Json {
  accessors: Accessor[];
  bufferViews: { byteOffset?: number; byteLength: number; byteStride?: number }[];
  meshes: { primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[];
  nodes: { mesh: number; translation?: number[]; scale?: number[] }[];
  materials: { name: string; extras?: Record<string, unknown> }[];
  scenes: { extras?: Record<string, unknown> }[];
}

const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 } as const;
const ARRAY = { 5120: Int8Array, 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array } as const;
type Numbers = Int8Array | Uint8Array | Uint16Array | Uint32Array | Float32Array;

/** UTF-8 without TextDecoder (Hermes has it only in newer versions). */
function utf8(b: Uint8Array): string {
  let out = '';
  for (let i = 0; i < b.length; ) {
    const c = b[i++]!;
    let code = c;
    if (c >= 0xf0) code = ((c & 7) << 18) | ((b[i++]! & 63) << 12) | ((b[i++]! & 63) << 6) | (b[i++]! & 63);
    else if (c >= 0xe0) code = ((c & 15) << 12) | ((b[i++]! & 63) << 6) | (b[i++]! & 63);
    else if (c >= 0xc0) code = ((c & 31) << 6) | (b[i++]! & 63);
    out += String.fromCodePoint(code);
  }
  return out;
}

export function parseGlb(data: ArrayBuffer): GlbFile {
  const dv = new DataView(data);
  if (data.byteLength < 28 || dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB file');
  const jsonLength = dv.getUint32(12, true);
  const json = JSON.parse(utf8(new Uint8Array(data, 20, jsonLength))) as Json;
  const bin = 28 + jsonLength;

  const read = (index: number): Numbers => {
    const a = json.accessors[index]!;
    const v = json.bufferViews[a.bufferView]!;
    const Kind = ARRAY[a.componentType as keyof typeof ARRAY];
    const width = SIZE[a.type];
    const start = bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const bytes = Kind.BYTES_PER_ELEMENT;
    const stride = v.byteStride ?? width * bytes;
    if (stride === width * bytes) return new Kind(data.slice(start, start + a.count * width * bytes));
    const src = new Kind(data.slice(start, start + a.count * stride));
    const out = new Kind(a.count * width);
    const step = stride / bytes;
    for (let i = 0; i < a.count; i++) for (let c = 0; c < width; c++) out[i * width + c] = src[i * step + c]!;
    return out;
  };

  // the levels of detail share their vertices: read every accessor once
  const cache = new Map<string, Numbers>();
  const once = (index: number, key = `${index}`, map: (n: Numbers) => Numbers = (n) => n): Numbers => {
    let got = cache.get(key);
    if (!got) {
      got = map(read(index));
      cache.set(key, got);
    }
    return got;
  };

  const meshes = json.nodes.map((node) => {
    const t = node.translation ?? [0, 0, 0];
    const s = node.scale ?? [1, 1, 1];
    return json.meshes[node.mesh]!.primitives.map((p): GlbPrimitive => {
      const a = p.attributes;
      const mat = json.materials[p.material]!;
      const place = (n: Numbers): Numbers => {
        const k = n instanceof Uint16Array ? 1 / 65535 : 1;
        const out = new Float32Array(n.length);
        for (let i = 0; i < n.length; i++) out[i] = n[i]! * k * s[i % 3]! + t[i % 3]!;
        return out;
      };
      return {
        material: mat.name,
        extras: mat.extras ?? {},
        position: once(a.POSITION!, `p${a.POSITION}`, place) as Float32Array,
        normal: once(a.NORMAL!) as Int8Array,
        uv: once(a.TEXCOORD_0!) as Uint16Array | Float32Array,
        uv2: a.TEXCOORD_1 === undefined ? null : (once(a.TEXCOORD_1) as Uint16Array),
        color: a.COLOR_0 === undefined ? null : (once(a.COLOR_0) as Uint8Array),
        index: read(p.indices) as Uint16Array | Uint32Array,
      };
    });
  });
  return { meshes, extras: json.scenes[0]?.extras ?? {} };
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Bytes from base64 (Hermes has no Buffer). */
export function bytesOf(text: string): Uint8Array {
  const clean = text.replace(/=+$/, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let bits = 0;
  let have = 0;
  let n = 0;
  for (let i = 0; i < clean.length; i++) {
    bits = (bits << 6) | B64.indexOf(clean[i]!);
    have += 6;
    if (have >= 8) {
      have -= 8;
      out[n++] = (bits >> have) & 255;
    }
  }
  return out;
}
