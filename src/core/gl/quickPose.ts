import * as THREE from 'three';

/**
 * The skeleton of one figure, worked out in one pass over plain numbers. three.js walks the 52 bones three times for every picture and for every
 * figure, seen or not: once for their places, once for the skin, once more looking for something to draw. With eight people that was a third of a game's own work for a
 * picture. Here the skin is kept relative to `root`:
 * - somebody who only moves or turns as a whole costs one matrix, and nothing is sent to the graphics chip;
 * - only bones that turned since the last picture (and what hangs on them) are worked out;
 * - a bone that stands as it stood when the skin was put on (the fingers in most clips) takes its skin from the bone before it;
 * - who is not on the picture costs nothing.
 * The picture is the same to the last digits (`__tests__/quickPose.test.ts`).
 *
 * What changes for others: `matrixWorld` of a BONE is no longer kept up to date by itself. `getWorldPosition` and `updateWorldMatrix(true, false)` work it out
 * when asked, as always. Things may be hung on bones or taken off at any time.
 */
export interface QuickPose {
  /** For tests: how many bones were worked out in the last picture. */
  readonly worked: number;
}

interface Skin { mesh: THREE.SkinnedMesh; own: THREE.Matrix4; back: THREE.Matrix4 }
interface Prop { bone: number; parent: THREE.Object3D; thing: THREE.Object3D }

/** Roughly where a standing person is, in the mesh's own metres: only used to sort. three.js would move every point of the mesh by its bones to find out. */
const ABOUT = new THREE.Vector3(0, 0.95, 0);
export function roughSphere(mesh: THREE.SkinnedMesh): void {
  mesh.boundingSphere ??= new THREE.Sphere(ABOUT.clone(), 1.6);
}

const inverse = new THREE.Matrix4();

/** The same for a copy of a figure from a file (`SkeletonUtils.clone`): it gives every mesh a skeleton of its own over the same bones; one is enough. */
export function quickFigure(root: THREE.Object3D): QuickPose | null {
  const all: THREE.SkinnedMesh[] = [];
  root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) all.push(o as THREE.SkinnedMesh); });
  const [lead] = all;
  if (!lead) return null;
  for (const m of all) if (m.skeleton !== lead.skeleton && m.skeleton.bones.length === lead.skeleton.bones.length && m.skeleton.bones.every((b, i) => b === lead.skeleton.bones[i] && m.skeleton.boneInverses[i]!.equals(lead.skeleton.boneInverses[i]!))) m.skeleton = lead.skeleton;
  return quickPose(root, lead);
}

/** Null when the figure is not built as expected (then three.js goes on as always). `lead`: a mesh that uses the skeleton. */
export function quickPose(root: THREE.Object3D, lead: THREE.SkinnedMesh): QuickPose | null {
  const { skeleton } = lead;
  const count = skeleton.bones.length;
  const numberOf = new Map<THREE.Object3D, number>(skeleton.bones.map((b, i) => [b, i]));
  // parents first
  const order: number[] = [];
  let top: THREE.Object3D | null = null;
  let odd = false;
  root.traverse((o) => {
    // two meshes with a skeleton of their own each over the same bones: this one would forget the other
    const other = (o as THREE.SkinnedMesh).isSkinnedMesh ? (o as THREE.SkinnedMesh).skeleton : skeleton;
    if (other !== skeleton && other.bones.some((b) => numberOf.has(b))) odd = true;
    const i = numberOf.get(o);
    if (i === undefined) return;
    order.push(i);
    if (!numberOf.has(o.parent!)) { if (top && top !== o.parent) odd = true; top = o.parent; }
  });
  if (odd || !top || order.length !== count) return null;
  const holder: THREE.Object3D = top;

  const parentOf = new Int16Array(count);
  skeleton.bones.forEach((b, i) => { parentOf[i] = numberOf.get(b.parent!) ?? -1; });
  /** Three rows of four numbers for a bone, relative to `root`; the last one is what the skeleton hangs on. */
  const at = new Float64Array((count + 1) * 12);
  const inv = new Float64Array(count * 12);
  const rows = (m: THREE.Matrix4, to: Float64Array, o: number) => {
    const e = m.elements;
    for (let r = 0; r < 3; r += 1) for (let c = 0; c < 4; c += 1) to[o + r * 4 + c] = e[c * 4 + r]!;
  };
  skeleton.boneInverses.forEach((m, i) => rows(m, inv, i * 12));
  /** Turn, place and size of every bone as they were worked out last. */
  const last = new Float64Array(count * 10).fill(NaN);
  const moved = new Uint8Array(count);
  /** The same ten numbers of a bone that carries the skin exactly as the bone before it does. NaN where there is no such pose. */
  const rest = new Float64Array(count * 10).fill(NaN);
  skeleton.bones.forEach((b, i) => {
    const parent = parentOf[i]!;
    if (parent < 0) return;
    if (b.matrixAutoUpdate) b.updateMatrix();
    // only when it stands so now: the numbers are then taken from the bone itself and compare exactly
    inverse.multiplyMatrices(b.matrix, skeleton.boneInverses[i]!);
    const [now, then] = [inverse.elements, skeleton.boneInverses[parent]!.elements];
    for (let k = 0; k < 16; k += 1) if (Math.abs(now[k]! - then[k]!) > 1e-5) return;
    rest.set([b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w, b.position.x, b.position.y, b.position.z, b.scale.x, b.scale.y, b.scale.z], i * 10);
  });
  /** Its place in `at` was left out. */
  const lazy = new Uint8Array(count);
  const carries = new Uint8Array(count);

  let skins: Skin[] = [];
  let props: Prop[] = [];
  let changed = true;
  let worked = 0;
  let fresh = true;

  const watch = (o: THREE.Object3D) => { o.addEventListener('childadded', onChild); o.addEventListener('childremoved', onChild); };
  const onChild = () => { changed = true; };
  root.traverse((o) => { if (!(o as THREE.SkinnedMesh).isSkinnedMesh) watch(o); });

  const relative = (o: THREE.Object3D, out: THREE.Matrix4): THREE.Matrix4 => {
    out.identity();
    for (let p: THREE.Object3D | null = o; p && p !== root; p = p.parent) { if (p.matrixAutoUpdate) p.updateMatrix(); out.premultiply(p.matrix); }
    return out;
  };
  /** Something was put on or taken off: which meshes wear the skeleton, what hangs on which bone, and which bones need nobody's look. */
  const scan = () => {
    changed = false;
    skins = []; props = [];
    root.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (mesh.isSkinnedMesh && mesh.skeleton === skeleton) {
        const own = relative(mesh, new THREE.Matrix4());
        roughSphere(mesh);
        skins.push({ mesh, own, back: own.clone().invert() });
      }
    });
    const wears = (o: THREE.Object3D): boolean => {
      let any = false;
      for (const c of o.children) if (numberOf.has(c)) any = wears(c) || any; else { any = true; props.push({ bone: numberOf.get(o)!, parent: o, thing: c }); }
      // three.js looks through everything that is visible for something to draw: a bone without anything on it is passed over
      o.visible = any;
      return any;
    };
    for (const c of holder.children) if (numberOf.has(c)) wears(c);
    carries.fill(0);
    for (const p of props) if (p.bone >= 0) carries[p.bone] = 1;
    // what stands beside the skeleton (wings hang on a mount of their own) goes its usual way
    const beside = (o: THREE.Object3D) => {
      for (const c of o.children) {
        if (numberOf.has(c) || skins.some((k) => k.mesh === c)) continue;
        if (holds(c)) beside(c); else props.push({ bone: -1, parent: o, thing: c });
      }
    };
    beside(root);
    rows(relative(holder, new THREE.Matrix4()), at, count * 12);
    last.fill(NaN);
  };
  /** Does the way from `root` to the skeleton lead through this one? */
  const holds = (o: THREE.Object3D): boolean => { for (let p: THREE.Object3D | null = holder; p && p !== root; p = p.parent) if (p === o) return true; return false; };

  /** Where bone `i` is, relative to `root`, from its ten numbers. */
  const locate = (i: number) => {
    const parent = parentOf[i]!;
    if (parent >= 0 && lazy[parent] === 1) locate(parent);
    lazy[i] = 0;
    const n = i * 10;
    const qx = last[n]!; const qy = last[n + 1]!; const qz = last[n + 2]!; const qw = last[n + 3]!;
    const sx = last[n + 7]!; const sy = last[n + 8]!; const sz = last[n + 9]!;
    const x2 = qx + qx; const y2 = qy + qy; const z2 = qz + qz;
    const xx = qx * x2; const xy = qx * y2; const xz = qx * z2; const yy = qy * y2; const yz = qy * z2; const zz = qz * z2; const wx = qw * x2; const wy = qw * y2; const wz = qw * z2;
    const l0 = (1 - (yy + zz)) * sx; const l1 = (xy - wz) * sy; const l2 = (xz + wy) * sz; const l3 = last[n + 4]!;
    const l4 = (xy + wz) * sx; const l5 = (1 - (xx + zz)) * sy; const l6 = (yz - wx) * sz; const l7 = last[n + 5]!;
    const l8 = (xz - wy) * sx; const l9 = (yz + wx) * sy; const l10 = (1 - (xx + yy)) * sz; const l11 = last[n + 6]!;
    const a = (parent < 0 ? count : parent) * 12;
    const o = i * 12;
    for (let r = 0; r < 12; r += 4) {
      const a0 = at[a + r]!; const a1 = at[a + r + 1]!; const a2 = at[a + r + 2]!;
      at[o + r] = a0 * l0 + a1 * l4 + a2 * l8;
      at[o + r + 1] = a0 * l1 + a1 * l5 + a2 * l9;
      at[o + r + 2] = a0 * l2 + a1 * l6 + a2 * l10;
      at[o + r + 3] = a0 * l3 + a1 * l7 + a2 * l11 + at[a + r + 3]!;
    }
  };
  const pose = () => {
    const out = skeleton.boneMatrices;
    worked = 0;
    for (let k = 0; k < count; k += 1) {
      const i = order[k]!;
      const b = skeleton.bones[i]!;
      const p = b.position; const q = b.quaternion; const s = b.scale;
      const n = i * 10;
      const parent = parentOf[i]!;
      const same = last[n] === q.x && last[n + 1] === q.y && last[n + 2] === q.z && last[n + 3] === q.w && last[n + 4] === p.x && last[n + 5] === p.y && last[n + 6] === p.z && last[n + 7] === s.x && last[n + 8] === s.y && last[n + 9] === s.z;
      if (same && (parent < 0 || moved[parent] === 0)) { moved[i] = 0; continue; }
      moved[i] = 1;
      worked += 1;
      if (!same) { last[n] = q.x; last[n + 1] = q.y; last[n + 2] = q.z; last[n + 3] = q.w; last[n + 4] = p.x; last[n + 5] = p.y; last[n + 6] = p.z; last[n + 7] = s.x; last[n + 8] = s.y; last[n + 9] = s.z; }
      const m = i * 16;
      if (rest[n] === last[n] && rest[n + 1] === last[n + 1] && rest[n + 2] === last[n + 2] && rest[n + 3] === last[n + 3] && rest[n + 4] === last[n + 4] && rest[n + 5] === last[n + 5] && rest[n + 6] === last[n + 6] && rest[n + 7] === last[n + 7] && rest[n + 8] === last[n + 8] && rest[n + 9] === last[n + 9]) {
        out.copyWithin(m, parent * 16, parent * 16 + 16);
        lazy[i] = 1;
        if (carries[i] === 1) locate(i);
        continue;
      }
      locate(i);
      // the skin: this bone times where it stood when the skin was put on
      const o = i * 12;
      for (let r = 0; r < 3; r += 1) {
        const w0 = at[o + r * 4]!; const w1 = at[o + r * 4 + 1]!; const w2 = at[o + r * 4 + 2]!;
        out[m + r] = w0 * inv[o]! + w1 * inv[o + 4]! + w2 * inv[o + 8]!;
        out[m + 4 + r] = w0 * inv[o + 1]! + w1 * inv[o + 5]! + w2 * inv[o + 9]!;
        out[m + 8 + r] = w0 * inv[o + 2]! + w1 * inv[o + 6]! + w2 * inv[o + 10]!;
        out[m + 12 + r] = w0 * inv[o + 3]! + w1 * inv[o + 7]! + w2 * inv[o + 11]! + at[o + r * 4 + 3]!;
      }
      out[m + 3] = 0; out[m + 7] = 0; out[m + 11] = 0; out[m + 15] = 1;
    }
    if (worked > 0) fresh = true;
  };

  root.updateMatrixWorld = () => {
    if (root.matrixAutoUpdate) root.updateMatrix();
    if (root.parent) root.matrixWorld.multiplyMatrices(root.parent.matrixWorld, root.matrix); else root.matrixWorld.copy(root.matrix);
    root.matrixWorldNeedsUpdate = false;
    if (!root.visible) return;
    if (changed) scan();
    pose();
    for (const s of skins) {
      if (!s.mesh.visible) continue;
      s.mesh.matrixWorld.multiplyMatrices(root.matrixWorld, s.own);
      s.mesh.bindMatrixInverse.copy(s.back);
    }
    for (const { bone, parent, thing } of props) {
      if (!thing.visible) continue;
      if (bone >= 0) {
        const o = bone * 12;
        parent.matrixWorld.set(at[o]!, at[o + 1]!, at[o + 2]!, at[o + 3]!, at[o + 4]!, at[o + 5]!, at[o + 6]!, at[o + 7]!, at[o + 8]!, at[o + 9]!, at[o + 10]!, at[o + 11]!, 0, 0, 0, 1).premultiply(root.matrixWorld);
      } else if (parent !== root) relative(parent, parent.matrixWorld).premultiply(root.matrixWorld);
      thing.updateMatrixWorld(true);
    }
  };
  skeleton.update = () => {
    if (!skeleton.boneTexture || !fresh) return;
    fresh = false;
    skeleton.boneTexture.needsUpdate = true;
  };
  return { get worked() { return worked; } };
}

/** Before `applyBoneTransform` is asked for a place in the world: the mesh as three.js would have it. */
export function asInTheWorld(mesh: THREE.SkinnedMesh): void {
  mesh.bindMatrixInverse.copy(inverse.copy(mesh.matrixWorld).invert());
}
