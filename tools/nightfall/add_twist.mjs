#!/usr/bin/env node
/**
 * Gives every forearm of the NIGHTFALL soldiers and first-person arms two extra bones, `<Side>ForeArmTwist1` and `<Side>ForeArmTwist2`.
 *
 *   node tools/nightfall/add_twist.mjs assets/nightfall/models/soldiers        (after build_soldiers.mjs; a file that has them is left alone)
 *
 * A hand turns by rolling the whole forearm. With one forearm bone all of that turn happens in the few millimetres where the skin goes over
 * from forearm to hand, and the wrist is wrung out thin like a sweet paper. The skin of the forearm is shared out along its length over
 * forearm -> Twist1 -> Twist2; `limbs.ts` turns them by half and by all of what the hand turns, so the wrist itself is not twisted at all.
 */
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
if (!dir) {
  console.error('usage: node tools/nightfall/add_twist.mjs <folder with the soldiers>');
  process.exit(1);
}
const pad = (b, fill = 0) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, fill)]);
const clamp = (x) => Math.min(1, Math.max(0, x));

for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.glb') && f !== 'clips.glb')) {
  const d = fs.readFileSync(path.join(dir, file));
  const n = d.readUInt32LE(12);
  const json = JSON.parse(d.subarray(20, 20 + n).toString('utf8'));
  let bin = Buffer.from(d.subarray(28 + n));
  if (json.nodes.some((x) => /ForeArmTwist/.test(x.name))) {
    console.log(file, 'has them already');
    continue;
  }
  const view = (i, T, size) => {
    const a = json.accessors[i];
    const v = json.bufferViews[a.bufferView];
    return { a, at: (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride: v.byteStride ?? T.BYTES_PER_ELEMENT * size };
  };
  const skin = json.skins[0];
  const inv = view(skin.inverseBindMatrices, Float32Array, 16);
  const matrices = Array.from({ length: inv.a.count }, (_, i) => Array.from({ length: 16 }, (_, k) => bin.readFloatLE(inv.at + i * 64 + k * 4)));
  const attr = json.meshes[0].primitives[0].attributes;
  if (json.meshes.some((m) => m.primitives[0].attributes.POSITION !== attr.POSITION)) throw new Error(`${file}: the meshes do not share their vertices`);
  const P = view(attr.POSITION, Float32Array, 3);
  const J = view(attr.JOINTS_0, Uint8Array, 4);
  const W = view(attr.WEIGHTS_0, Uint8Array, 4);
  let moved = 0;
  for (const side of ['Left', 'Right']) {
    const nodeOf = (name) => json.nodes.findIndex((x) => x.name === name);
    const fore = nodeOf(`${side}ForeArm`);
    const axis = json.nodes[nodeOf(`${side}Hand`)].translation;
    const len = Math.hypot(...axis);
    const joint = skin.joints.indexOf(fore);
    const m = matrices[joint];
    const made = [1, 2].map((k) => {
      json.nodes.push({ name: `${side}ForeArmTwist${k}`, translation: [0, 0, 0], rotation: [0, 0, 0, 1] });
      json.nodes[fore].children.push(json.nodes.length - 1);
      skin.joints.push(json.nodes.length - 1);
      // They sit exactly on the forearm bone and only roll around it.
      matrices.push([...m]);
      return skin.joints.length - 1;
    });
    for (let i = 0; i < P.a.count; i++) {
      const j = [0, 1, 2, 3].map((k) => bin[J.at + i * J.stride + k]);
      const w = [0, 1, 2, 3].map((k) => bin[W.at + i * W.stride + k]);
      const own = j.reduce((s, x, k) => s + (x === joint ? w[k] : 0), 0);
      if (!own) continue;
      const p = [0, 1, 2].map((k) => bin.readFloatLE(P.at + i * P.stride + k * 4));
      // Place along the bone: 0 at the elbow .. 1 at the wrist.
      const local = [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
      const t = clamp((local.reduce((s, x, k) => s + x * axis[k], 0) / (len * len) - 0.12) / 0.7) * 2;
      const share = new Map();
      const give = (b, x) => x > 0 && share.set(b, (share.get(b) ?? 0) + x);
      j.forEach((b, k) => b !== joint && give(b, w[k]));
      give(joint, own * clamp(1 - t));
      give(made[0], own * (1 - Math.abs(1 - t)));
      give(made[1], own * clamp(t - 1));
      const top = [...share].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const sum = top.reduce((s, x) => s + x[1], 0);
      const out = top.map(([, x]) => Math.round((x / sum) * 255));
      out[0] += 255 - out.reduce((s, x) => s + x, 0);
      for (let k = 0; k < 4; k++) {
        bin[J.at + i * J.stride + k] = top[k]?.[0] ?? 0;
        bin[W.at + i * W.stride + k] = out[k] ?? 0;
      }
      moved++;
    }
  }
  bin = pad(bin.subarray(0, json.buffers[0].byteLength));
  const extra = Buffer.from(Float32Array.from(matrices.flat()).buffer);
  json.bufferViews.push({ buffer: 0, byteOffset: bin.length, byteLength: extra.length });
  json.accessors.push({ bufferView: json.bufferViews.length - 1, componentType: 5126, count: matrices.length, type: 'MAT4' });
  skin.inverseBindMatrices = json.accessors.length - 1;
  bin = Buffer.concat([bin, extra]);
  json.buffers[0].byteLength = bin.length;
  const text = pad(Buffer.from(JSON.stringify(json)), 32);
  const head = Buffer.alloc(20);
  head.write('glTF', 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + text.length + bin.length, 8);
  head.writeUInt32LE(text.length, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  const mid = Buffer.alloc(8);
  mid.writeUInt32LE(bin.length, 0);
  mid.writeUInt32LE(0x004e4942, 4);
  fs.writeFileSync(path.join(dir, file), Buffer.concat([head, text, mid, bin]));
  console.log(file, 'joints', skin.joints.length, 'vertices shared out', moved);
}
