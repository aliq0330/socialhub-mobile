/** Small binary helpers of the venue tools: read numpy .npz (stored, not compressed), write a quantised GLB. No packages. */
import fs from 'node:fs';

export function readNpz(buf) {
  const out = {};
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  // central directory: sizes in the local headers may be missing
  let e = buf.length - 22;
  while (view.getUint32(e, true) !== 0x06054b50) e--;
  let p = view.getUint32(e + 16, true);
  const n = view.getUint16(e + 10, true);
  for (let i = 0; i < n; i++) {
    const nameLen = view.getUint16(p + 28, true);
    const extra = view.getUint16(p + 30, true);
    const comment = view.getUint16(p + 32, true);
    const size = view.getUint32(p + 24, true);
    const local = view.getUint32(p + 42, true);
    const name = buf.toString('latin1', p + 46, p + 46 + nameLen).replace(/\.npy$/, '');
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    out[name] = readNpy(buf.subarray(start, start + size));
    p += 46 + nameLen + extra + comment;
  }
  return out;
}

function readNpy(b) {
  const len = b.readUInt16LE(8);
  const head = b.toString('latin1', 10, 10 + len);
  const type = /'descr': '([^']+)'/.exec(head)[1];
  const data = Uint8Array.from(b.subarray(10 + len));
  const Kind = { '<f4': Float32Array, '<i4': Int32Array, '<u4': Uint32Array, '<i8': BigInt64Array, '|u1': Uint8Array, '<f8': Float64Array }[type];
  if (!Kind) throw new Error(`npy type ${type}`);
  return new Kind(data.buffer);
}

/** The same format written: entries stored as they are, checksums left out (readNpz does not look at them). */
export function writeNpz(file, arrays) {
  const Descr = { Float32Array: '<f4', Int32Array: '<i4', Uint32Array: '<u4' };
  const parts = [];
  const dir = [];
  let at = 0;
  for (const [name, a] of Object.entries(arrays)) {
    const shape = `(${a.length},)`;
    let head = `{'descr': '${Descr[a.constructor.name]}', 'fortran_order': False, 'shape': ${shape}, }`;
    head = head.padEnd(Math.ceil((head.length + 11) / 64) * 64 - 11) + '\n';
    const h = Buffer.from(`\x93NUMPY\x01\x00\x00\x00${head}`, 'latin1');
    h.writeUInt16LE(head.length, 8);
    const body = Buffer.concat([h, Buffer.from(a.buffer, a.byteOffset, a.byteLength)]);
    const file_ = Buffer.from(`${name}.npy`);
    const l = Buffer.alloc(30);
    l.writeUInt32LE(0x04034b50, 0);
    l.writeUInt16LE(20, 4);
    l.writeUInt32LE(body.length, 18);
    l.writeUInt32LE(body.length, 22);
    l.writeUInt16LE(file_.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt32LE(body.length, 20);
    c.writeUInt32LE(body.length, 24);
    c.writeUInt16LE(file_.length, 28);
    c.writeUInt32LE(at, 42);
    dir.push(c, file_);
    parts.push(l, file_, body);
    at += 30 + file_.length + body.length;
  }
  const d = Buffer.concat(dir);
  const e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0);
  e.writeUInt16LE(dir.length / 2, 8);
  e.writeUInt16LE(dir.length / 2, 10);
  e.writeUInt32LE(d.length, 12);
  e.writeUInt32LE(at, 16);
  fs.writeFileSync(file, Buffer.concat([...parts, d, e]));
}

/**
 * groups: [{ name, pos (3), att (8: normal, uv, metal/light/shade) or null, uv/uv2..., lods: [Uint32Array, ...] }].
 * Every level of detail is one mesh ("lod0", "lod1"), every group one primitive of it with the material of that name.
 */
export function writeGlb(groups, extras = {}, options = {}) {
  const chunks = [];
  let length = 0;
  const views = [];
  const accessors = [];
  const view = (arr, target) => {
    const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    const pad = (4 - (b.length % 4)) % 4;
    views.push({ buffer: 0, byteOffset: length, byteLength: b.length, ...(target ? { target } : {}) });
    chunks.push(b, Buffer.alloc(pad));
    length += b.length + pad;
    return views.length - 1;
  };
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const g of groups) for (let i = 0; i < g.pos.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3], g.pos[i]);
    hi[i % 3] = Math.max(hi[i % 3], g.pos[i]);
  }
  const span = Math.max(1e-6, hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const materials = [];
  const meshes = [];
  const attrs = groups.map((g) => {
    const n = g.pos.length / 3;
    const p = new Uint16Array(n * 4);
    const nn = new Int8Array(n * 4);
    const pmin = [65535, 65535, 65535];
    const pmax = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 3; c++) {
        const q = Math.round(((g.pos[i * 3 + c] - lo[c]) / span) * 65535);
        p[i * 4 + c] = q;
        pmin[c] = Math.min(pmin[c], q);
        pmax[c] = Math.max(pmax[c], q);
        nn[i * 4 + c] = Math.round(Math.max(-1, Math.min(1, g.nor ? g.nor[i * 3 + c] : g.att[i * 8 + c])) * 127);
      }
    }
    const at = {};
    accessors.push({ bufferView: view4(p, 8, 34962), componentType: 5123, normalized: true, count: n, type: 'VEC3', min: pmin.map((v) => v / 65535), max: pmax.map((v) => v / 65535) });
    at.POSITION = accessors.length - 1;
    accessors.push({ bufferView: view4(nn, 4, 34962), componentType: 5120, normalized: true, count: n, type: 'VEC3' });
    at.NORMAL = accessors.length - 1;
    const uv16 = (get) => {
      const u = new Uint16Array(n * 2);
      for (let i = 0; i < n; i++) {
        const [a, b] = get(i);
        u[i * 2] = Math.round(Math.max(0, Math.min(1, a)) * 65535);
        u[i * 2 + 1] = Math.round(Math.max(0, Math.min(1, b)) * 65535);
      }
      accessors.push({ bufferView: view(u, 34962), componentType: 5123, normalized: true, count: n, type: 'VEC2' });
      return accessors.length - 1;
    };
    if (g.att) {
      at.TEXCOORD_0 = uv16((i) => [g.att[i * 8 + 3], g.att[i * 8 + 4]]);
      const c = new Uint8Array(n * 4).fill(255);
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) c[i * 4 + k] = Math.round(Math.max(0, Math.min(1, g.att[i * 8 + 5 + k])) * 255);
      accessors.push({ bufferView: view(c, 34962), componentType: 5121, normalized: true, count: n, type: 'VEC4' });
      at.COLOR_0 = accessors.length - 1;
    } else {
      // building shell: texture coordinates in metres (float), light map coordinates (0..1), colour
      accessors.push({ bufferView: view(g.uv, 34962), componentType: 5126, count: n, type: 'VEC2' });
      at.TEXCOORD_0 = accessors.length - 1;
      at.TEXCOORD_1 = uv16((i) => [g.uv2[i * 2], g.uv2[i * 2 + 1]]);
      if (g.col) {
        accessors.push({ bufferView: view(g.col, 34962), componentType: 5121, normalized: true, count: n, type: 'VEC4' });
        at.COLOR_0 = accessors.length - 1;
      }
    }
    materials.push({ name: g.name, extras: g.extras });
    return at;
  });
  function view4(arr, stride, target) {
    const i = view(arr, target);
    views[i].byteStride = stride;
    return i;
  }
  const levels = groups[0]?.lods.length ?? 0;
  for (let l = 0; l < levels; l++) {
    meshes.push({
      name: `lod${l}`,
      primitives: groups.map((g, gi) => {
        const n = g.pos.length / 3;
        const idx = n > 65535 ? g.lods[l] : Uint16Array.from(g.lods[l]);
        accessors.push({ bufferView: view(idx, 34963), componentType: n > 65535 ? 5125 : 5123, count: idx.length, type: 'SCALAR' });
        return { attributes: attrs[gi], indices: accessors.length - 1, material: gi };
      }).filter((_, gi) => groups[gi].lods[l].length > 0),
    });
  }
  const gltf = {
    asset: { version: '2.0', generator: 'socialhub venues' },
    extensionsUsed: ['KHR_mesh_quantization'],
    extensionsRequired: ['KHR_mesh_quantization'],
    scene: 0,
    scenes: [{ nodes: [0], extras }],
    nodes: meshes.map((m, i) => ({ mesh: i, name: m.name, translation: lo, scale: [span, span, span] })),
    meshes,
    materials,
    accessors,
    bufferViews: views,
    buffers: [{ byteLength: length }],
    ...options.root,
  };
  const json = Buffer.from(JSON.stringify(gltf));
  const jpad = Buffer.alloc((4 - (json.length % 4)) % 4, 0x20);
  const head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + json.length + jpad.length + length, 8);
  head.writeUInt32LE(json.length + jpad.length, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  const bin = Buffer.alloc(8);
  bin.writeUInt32LE(length, 0);
  bin.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, json, jpad, bin, ...chunks]);
}
