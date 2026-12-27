#!/usr/bin/env node
/**
 * node tools/venues/turn.mjs <id> ...: turns finished models (assets/venues/models/<id>.glb) half around their middle axis, for a model whose front was at the back.
 * Everything else (corners, pictures, light, levels of detail) stays as it is, so no venue has to be baked again. Write `"yaw": 180` into models.json with it, so the next import gives the same.
 */
import fs from 'node:fs';
import path from 'node:path';

for (const id of process.argv.slice(2)) {
  const file = path.join(import.meta.dirname, '../../assets/venues/models', `${id}.glb`);
  const b = fs.readFileSync(file);
  const n = b.readUInt32LE(12);
  const json = JSON.parse(b.toString('utf8', 20, 20 + n));
  const bin = Buffer.from(b.subarray(28 + n));
  const done = new Set();
  for (const p of json.meshes.flatMap((m) => m.primitives)) for (const kind of ['POSITION', 'NORMAL']) {
    const at = p.attributes[kind];
    if (done.has(at)) continue;
    done.add(at);
    const a = json.accessors[at];
    const v = json.bufferViews[a.bufferView];
    const start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    for (let i = 0; i < a.count; i++) for (const c of [0, 2]) {
      if (kind === 'POSITION') { const o = start + i * v.byteStride + c * 2; bin.writeUInt16LE(65535 - bin.readUInt16LE(o), o); }
      else { const o = start + i * v.byteStride + c; bin.writeInt8(Math.min(127, -bin.readInt8(o)), o); }
    }
    if (kind === 'POSITION') for (const c of [0, 2]) [a.min[c], a.max[c]] = [1 - a.max[c], 1 - a.min[c]];
  }
  for (const node of json.nodes) for (const c of [0, 2]) node.translation[c] = -(node.translation[c] + node.scale[c]);
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]);
  const head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + bin.length, 8); head.writeUInt32LE(text.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  const mid = Buffer.alloc(8);
  mid.writeUInt32LE(bin.length, 0); mid.writeUInt32LE(0x004e4942, 4);
  fs.writeFileSync(file, Buffer.concat([head, text, mid, bin]));
  console.log(id, 'turned');
}
