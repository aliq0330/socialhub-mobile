#!/usr/bin/env node
/**
 * Adds one Mixamo-rig FBX animation (or a single-frame pose) to the avatar animation files (`assets/avatar-creator/<sex>/anims.glb`)
 * and to their `manifest.json` clip list.
 *
 *   node tools/avatar-creator/fbx_to_clip.mjs --fbx <file.fbx> --name "Clip name" [--hold 2] [--sexes male,female] [--check] [--target dances.glb --fps 20 --no-manifest --in-place]
 *
 * Why a retarget and not a bone-name copy: the names match (`mixamorig:LeftArm` = `LeftArm`), but the rest pose does not (the Mixamo
 * rig stands in a T pose, ours in an A pose) and the bones' local axes differ, so local rotations cannot be copied. Instead the
 * source is posed, then every target bone is aimed in WORLD space at the same direction its source bone points (bone -> main child),
 * with a second vector fixing the roll where the bone has descendants to measure it (hips, spine, forearm, hand). Hips height and
 * travel are scaled by the hips' rest heights. Only rotations and the hips translation are written, like the existing clips.
 *
 * A clip with one key (a pose) is written as a hold of `--hold` seconds. Bones the source does not have (jaw, eyes, WeaponR and what a
 * trimmed rig leaves out) keep their rest rotation. Idempotent: a clip with the same name is replaced.
 *
 * Needs `npm ci` (three). Licence of the input is the caller's job: record it in assets/avatar-creator/THIRD_PARTY.md.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

const here = path.dirname(fileURLToPath(import.meta.url));

// ---------- args
const args = new Map();
for (let i = 2; i < process.argv.length; i += 1) {
  const a = process.argv[i];
  if (!a.startsWith('--')) throw new Error(`unexpected argument ${a}`);
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith('--')) args.set(a.slice(2), true);
  else {
    args.set(a.slice(2), next);
    i += 1;
  }
}
const fbxPath = args.get('fbx');
const clipName = args.get('name');
if (typeof fbxPath !== 'string' || typeof clipName !== 'string') {
  console.error('usage: fbx_to_clip.mjs --fbx <file.fbx> --name "Clip name" [--hold 2] [--sexes male,female] [--assets <dir>] [--check]');
  process.exit(2);
}
const hold = Number(args.get('hold') ?? 2);
const sexes = String(args.get('sexes') ?? 'male,female').split(',');
const assetsDir = path.resolve(String(args.get('assets') ?? path.join(here, '..', '..', 'assets', 'avatar-creator')));
const checkOnly = args.get('check') === true;
/** Key rate of a retargeted clip (frames per second). Dances use 20: the player interpolates, the files stay small. */
const FPS = Number(args.get('fps') ?? 30);
/** The animation file the clip goes into (next to anims.glb; the skeleton is always read from anims.glb). */
const targetName = String(args.get('target') ?? 'anims.glb');
/** `--no-manifest`: the clip is not added to manifest.json (dances live in their own file and in the app's dance list). */
const skipManifest = args.get('no-manifest') === true;
/** `--in-place`: the hips keep their rest position sideways and forwards (only the height moves), so a dance that roams stays in frame. */
const inPlace = args.get('in-place') === true;

// ---------- GLB io (dense float accessors only: that is all anims.glb holds)
function readGlb(file) {
  const b = fs.readFileSync(file);
  const jl = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
  const off = 20 + jl;
  const bin = b.subarray(off + 8, off + 8 + b.readUInt32LE(off));
  return { json, bin };
}

function accessor(g, i) {
  const a = g.json.accessors[i];
  if (a.componentType !== 5126 || a.sparse) throw new Error('only dense float accessors are supported');
  const bv = g.json.bufferViews[a.bufferView];
  const n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
  const out = new Float32Array(a.count * n);
  const off = (bv.byteOffset ?? 0) + (a.byteOffset ?? 0);
  for (let k = 0; k < out.length; k += 1) out[k] = g.bin.readFloatLE(off + k * 4);
  return out;
}

function writeGlb(file, doc, clips) {
  const chunks = [];
  let size = 0;
  const accessors = [];
  const bufferViews = [];
  const add = (data, type, minmax) => {
    const buf = Buffer.alloc(data.length * 4);
    data.forEach((v, k) => buf.writeFloatLE(v, k * 4));
    bufferViews.push({ buffer: 0, byteOffset: size, byteLength: buf.length });
    chunks.push(buf);
    size += buf.length;
    const n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[type];
    const acc = { bufferView: bufferViews.length - 1, componentType: 5126, count: data.length / n, type };
    if (minmax) {
      const min = new Array(n).fill(Infinity);
      const max = new Array(n).fill(-Infinity);
      for (let k = 0; k < data.length; k += 1) {
        min[k % n] = Math.min(min[k % n], data[k]);
        max[k % n] = Math.max(max[k % n], data[k]);
      }
      acc.min = min;
      acc.max = max;
    }
    accessors.push(acc);
    return accessors.length - 1;
  };
  const animations = clips.map((c) => {
    const samplers = [];
    const channels = [];
    for (const ch of c.channels) {
      samplers.push({ input: add(ch.times, 'SCALAR', true), output: add(ch.values, ch.path === 'rotation' ? 'VEC4' : 'VEC3', false), interpolation: 'LINEAR' });
      channels.push({ sampler: samplers.length - 1, target: { node: ch.node, path: ch.path } });
    }
    return { name: c.name, samplers, channels };
  });
  const out = { ...doc, animations, accessors, bufferViews, buffers: [{ byteLength: size }] };
  let body = Buffer.concat(chunks);
  body = Buffer.concat([body, Buffer.alloc((4 - (body.length % 4)) % 4)]);
  out.buffers[0].byteLength = body.length;
  let js = Buffer.from(JSON.stringify(out));
  js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + js.length + 8 + body.length, 8);
  head.writeUInt32LE(js.length, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  const binHead = Buffer.alloc(8);
  binHead.writeUInt32LE(body.length, 0);
  binHead.writeUInt32LE(0x004e4942, 4);
  fs.writeFileSync(file, Buffer.concat([head, js, binHead, body]));
}

/** A channel whose value never changes (a still finger, a spine that is not used) is stored as two keys instead of one per frame. */
function collapseConstant(ch, width) {
  const n = ch.times.length;
  if (n <= 2) return ch;
  for (let f = 1; f < n; f += 1) for (let k = 0; k < width; k += 1) if (Math.abs(ch.values[f * width + k] - ch.values[k]) > 1e-4) return ch;
  return { ...ch, times: Float32Array.of(ch.times[0], ch.times[n - 1]), values: Float32Array.from([...ch.values.slice(0, width), ...ch.values.slice(0, width)]) };
}

// ---------- source
function loadSource(file) {
  const buf = fs.readFileSync(file);
  const group = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
  if (group.animations.length < 1) throw new Error('the FBX holds no animation');
  const clip = group.animations[0];
  const bones = new Map();
  group.traverse((o) => {
    if (o.isBone || o.type === 'Bone') bones.set(o.name.replace(/^mixamorig:?/, ''), o);
  });
  group.updateMatrixWorld(true);
  const rest = new Map();
  for (const [n, b] of bones) rest.set(n, b.getWorldPosition(new THREE.Vector3()));
  const mixer = new THREE.AnimationMixer(group);
  mixer.clipAction(clip).play();
  const keys = Math.max(...clip.tracks.map((t) => t.times.length));
  return {
    bones,
    rest,
    keys,
    duration: clip.duration,
    pose(t) {
      mixer.setTime(t);
      group.updateMatrixWorld(true);
    },
    pos(name) {
      return bones.get(name)?.getWorldPosition(new THREE.Vector3()) ?? null;
    },
  };
}

// ---------- target skeleton (the anims.glb node tree)
function buildTarget(g) {
  const nodes = g.json.nodes.map((n) => {
    const o = new THREE.Object3D();
    o.name = n.name;
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  g.json.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => nodes[i].add(nodes[c])));
  const root = nodes[g.json.scenes[0].nodes[0]];
  root.updateMatrixWorld(true);
  return { nodes, root, byName: new Map(nodes.map((o, i) => [o.name, { o, i }])) };
}

/** The bone each bone is aimed at (its main child). */
const MAIN_CHILD = { Hips: 'Spine', Spine: 'Spine1', Spine1: 'Spine2', Spine2: 'Neck', Neck: 'Head', Head: 'HeadTop_End' };
for (const side of ['Left', 'Right']) {
  Object.assign(MAIN_CHILD, {
    [`${side}Shoulder`]: `${side}Arm`,
    [`${side}Arm`]: `${side}ForeArm`,
    [`${side}ForeArm`]: `${side}Hand`,
    [`${side}Hand`]: `${side}HandMiddle1`,
    [`${side}UpLeg`]: `${side}Leg`,
    [`${side}Leg`]: `${side}Foot`,
    [`${side}Foot`]: `${side}ToeBase`,
    [`${side}ToeBase`]: `${side}Toe_End`,
  });
  for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) for (let k = 1; k < 4; k += 1) MAIN_CHILD[`${side}Hand${f}${k}`] = `${side}Hand${f}${k + 1}`;
}

/** Second vector per bone, [from, to], fixing the roll around the aim. Both ends must be descendants of the bone. */
const ROLL = { Hips: ['RightUpLeg', 'LeftUpLeg'], Spine: ['RightArm', 'LeftArm'], Spine1: ['RightArm', 'LeftArm'], Spine2: ['RightArm', 'LeftArm'] };
for (const side of ['Left', 'Right']) {
  ROLL[`${side}ForeArm`] = [`${side}HandIndex1`, `${side}HandPinky1`];
  ROLL[`${side}Hand`] = [`${side}HandIndex1`, `${side}HandPinky1`];
}

// ---------- retarget one pose
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

function projectOff(v, axis) {
  return v.clone().addScaledVector(axis, -v.dot(axis));
}

function retargetPose(src, tgt, ratio, stats) {
  const { nodes, root, byName } = tgt;
  // rest state
  for (const o of nodes) o.quaternion.copy(o.userData.restQ);
  for (const o of nodes) o.position.copy(o.userData.restP);
  root.updateMatrixWorld(true);
  const order = [];
  root.traverse((o) => order.push(o));
  for (const B of order) {
    if (B === root) continue;
    B.parent.updateWorldMatrix(true, false);
    const parentW = B.parent.getWorldQuaternion(new THREE.Quaternion());
    let Wb = parentW.clone().multiply(B.userData.restQ);
    const childName = MAIN_CHILD[B.name];
    const C = childName ? byName.get(childName)?.o : null;
    const sB = src.pos(B.name);
    const sC = childName ? src.pos(childName) : null;
    if (C && sB && sC) {
      const dT = C.userData.restP.clone().applyQuaternion(Wb).normalize();
      const dS = sC.clone().sub(sB).normalize();
      Wb = new THREE.Quaternion().setFromUnitVectors(dT, dS).multiply(Wb);
      const roll = ROLL[B.name];
      if (roll) {
        const t1 = byName.get(roll[0])?.o;
        const t2 = byName.get(roll[1])?.o;
        const s1 = src.pos(roll[0]);
        const s2 = src.pos(roll[1]);
        if (t1 && t2 && s1 && s2) {
          // the roll vector, in the bone's own frame, from the rest pose
          const vLocal = t2.userData.restW.clone().sub(t1.userData.restW).applyQuaternion(B.userData.restWQ.clone().invert());
          const pT = projectOff(vLocal.applyQuaternion(Wb), dS);
          const pS = projectOff(s2.clone().sub(s1), dS);
          if (pT.lengthSq() > 1e-12 && pS.lengthSq() > 1e-12) {
            pT.normalize();
            pS.normalize();
            const ang = Math.atan2(_a.crossVectors(pT, pS).dot(dS), pT.dot(pS));
            Wb = new THREE.Quaternion().setFromAxisAngle(dS, ang).multiply(Wb);
          }
        }
      }
    }
    B.quaternion.copy(parentW.clone().invert().multiply(Wb));
    B.updateMatrixWorld(true);
  }
  // hips: height and travel, scaled by the rest heights
  const hips = byName.get('Hips').o;
  const sH = src.pos('Hips');
  const sR = src.rest.get('Hips');
  hips.position.set(inPlace ? hips.userData.restP.x : ratio * (sH.x - sR.x) + hips.userData.restP.x, ratio * sH.y, inPlace ? hips.userData.restP.z : ratio * (sH.z - sR.z) + hips.userData.restP.z);
  root.updateMatrixWorld(true);
  // how well do the aimed bones now point where the source points
  for (const B of order) {
    const childName = MAIN_CHILD[B.name];
    const C = childName ? byName.get(childName)?.o : null;
    const sB = src.pos(B.name);
    const sC = childName ? src.pos(childName) : null;
    if (!C || !sB || !sC) continue;
    const d = C.getWorldPosition(_a).sub(B.getWorldPosition(_b)).normalize();
    const err = (Math.acos(Math.min(1, Math.max(-1, d.dot(sC.clone().sub(sB).normalize())))) * 180) / Math.PI;
    const s = stats.get(B.name) ?? { max: 0 };
    s.max = Math.max(s.max, err);
    stats.set(B.name, s);
  }
}

// ---------- main
const src = loadSource(fbxPath);
const isPose = src.keys <= 1 || src.duration < 1 / 15;
const times = [];
if (isPose) times.push(0);
else for (let k = 0; k <= Math.round(src.duration * FPS); k += 1) times.push(Math.min(k / FPS, src.duration));
console.log(`${path.basename(fbxPath)}: ${src.bones.size} source bones, ${isPose ? 'single pose' : `${times.length} frames over ${src.duration.toFixed(2)} s`}`);

for (const sex of sexes) {
  const file = path.join(assetsDir, sex, targetName);
  const skeletonFile = path.join(assetsDir, sex, 'anims.glb');
  const g = readGlb(skeletonFile);
  // a new target file starts empty: the skeleton of anims.glb without its clips
  const known = fs.existsSync(file) ? readGlb(file) : { json: { ...g.json, animations: [] }, bin: g.bin };
  const tgt = buildTarget(g);
  tgt.root.traverse((o) => {
    o.userData.restQ = o.quaternion.clone();
    o.userData.restP = o.position.clone();
  });
  tgt.root.updateMatrixWorld(true);
  tgt.root.traverse((o) => {
    o.userData.restW = o.getWorldPosition(new THREE.Vector3());
    o.userData.restWQ = o.getWorldQuaternion(new THREE.Quaternion());
  });
  // same handedness and facing: left side on the same side of the body in both
  const lx = (tgt.byName.get('LeftArm').o.userData.restW.x - tgt.byName.get('RightArm').o.userData.restW.x) * (src.rest.get('LeftArm').x - src.rest.get('RightArm').x);
  if (lx <= 0) throw new Error('source and target face opposite ways: the retarget would mirror the pose');
  const ratio = tgt.byName.get('Hips').o.userData.restW.y / src.rest.get('Hips').y;

  const stats = new Map();
  const frames = times.map((t) => {
    src.pose(t);
    retargetPose(src, tgt, ratio, stats);
    return tgt.nodes.map((o) => ({ q: o.quaternion.clone(), p: o.position.clone() }));
  });
  const worst = [...stats.entries()].sort((a, b) => b[1].max - a[1].max).slice(0, 5);
  console.log(`${sex}: worst aim errors (degrees): ${worst.map(([n, s]) => `${n} ${s.max.toFixed(2)}`).join(', ')}; hips ratio ${ratio.toFixed(5)}`);
  if (checkOnly) continue;

  const outTimes = isPose ? [0, hold] : times;
  const channels = [];
  tgt.nodes.forEach((o, i) => {
    if (o === tgt.root) return;
    const vals = [];
    let prev = null;
    for (let f = 0; f < outTimes.length; f += 1) {
      const q = frames[isPose ? 0 : f][i].q.clone().normalize();
      if (prev && prev.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      vals.push(q.x, q.y, q.z, q.w);
      prev = q;
    }
    channels.push(collapseConstant({ node: i, path: 'rotation', times: Float32Array.from(outTimes), values: Float32Array.from(vals) }, 4));
  });
  const hipsIndex = tgt.byName.get('Hips').i;
  channels.push({
    node: hipsIndex,
    path: 'translation',
    times: Float32Array.from(outTimes),
    values: Float32Array.from(outTimes.flatMap((_, f) => frames[isPose ? 0 : f][hipsIndex].p.toArray())),
  });

  // keep every existing clip as it is, replace one of the same name
  const existing = known.json.animations
    .filter((a) => a.name !== clipName)
    .map((a) => ({
      name: a.name,
      channels: a.channels.map((ch) => {
        const s = a.samplers[ch.sampler];
        return { node: ch.target.node, path: ch.target.path, times: accessor(known, s.input), values: accessor(known, s.output) };
      }),
    }));
  const doc = { ...g.json };
  delete doc.animations;
  delete doc.accessors;
  delete doc.bufferViews;
  delete doc.buffers;
  writeGlb(file, doc, [...existing, { name: clipName, channels }]);

  if (skipManifest) {
    console.log(`${sex}: wrote "${clipName}" (${outTimes.length} keys, ${channels.length} channels) to ${path.relative(process.cwd(), file)}`);
    continue;
  }
  const mfile = path.join(assetsDir, sex, 'manifest.json');
  // patched as text so the rest of the baked manifest stays byte for byte as it was
  const text = fs.readFileSync(mfile, 'utf8');
  const m = /"clips":(\[[^\]]*\])/.exec(text);
  if (!m) throw new Error('manifest has no clips list');
  const list = JSON.parse(m[1]);
  if (!list.includes(clipName)) {
    list.push(clipName);
    fs.writeFileSync(mfile, text.replace(m[0], `"clips":${JSON.stringify(list)}`));
  }
  console.log(`${sex}: wrote "${clipName}" (${outTimes.length} keys, ${channels.length} channels) to ${path.relative(process.cwd(), file)}`);
}
