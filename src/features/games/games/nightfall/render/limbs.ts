import * as THREE from 'three';

/**
 * Arms, legs and hands of the four soldiers and of the first-person arms (Mixamo-style bone names): a two-bone reach, a hand that is
 * turned by "fingers point there, palm faces there", and fingers that close around what is held. No allocation while playing.
 */
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const q3 = new THREE.Quaternion();
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();
const dir = new THREE.Vector3();
const bend = new THREE.Vector3();
const want = new THREE.Vector3();
const m = new THREE.Matrix4();
const ax = new THREE.Vector3();

/*
 * World matrices are kept up to date by hand here: `refresh` recomputes one node from its parent. The three.js helpers (`getWorldQuaternion`,
 * `updateMatrixWorld(true)`) walk the whole skeleton up or down every time they are asked; with ten turns a soldier that was more than half
 * of the frame on a phone. Every function below expects the matrices of the bones it is given to be current, and leaves them current; what
 * hangs below them (fingers) is refreshed by whoever draws the skeleton.
 */

/** Recomputes this node's own matrices from its position, turn and scale; the parent must be current. */
export function refresh(o: THREE.Object3D): void {
  o.updateMatrix();
  if (o.parent) o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix);
  else o.matrixWorld.copy(o.matrix);
}

/** `refresh` for every node from below `top` down to `bone`. */
export function refreshDown(top: THREE.Object3D, bone: THREE.Object3D): void {
  if (bone === top) return;
  if (bone.parent) refreshDown(top, bone.parent);
  refresh(bone);
}

/** World turn of a node whose matrices are current. */
const turnOf = (o: THREE.Object3D, out: THREE.Quaternion): THREE.Quaternion => out.setFromRotationMatrix(m.extractRotation(o.matrixWorld));
/** World place of a node whose matrices are current. */
export const placeOf = (o: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 => out.setFromMatrixPosition(o.matrixWorld);

/** Turns `bone` so that the world direction `from` (now along the bone) becomes `to` (both unit length). */
export function aimBone(bone: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3): void {
  q1.setFromUnitVectors(from, to);
  setWorldQuaternion(bone, turnOf(bone, q2).premultiply(q1));
}

export function setWorldQuaternion(bone: THREE.Object3D, q: THREE.Quaternion): void {
  if (!bone.parent) return;
  turnOf(bone.parent, q3).invert();
  bone.quaternion.copy(q3).multiply(q);
  refresh(bone);
}

/** Rotates a bone around a world axis, keeping its place. Only the parent has to be current; `refresh` the bone when all its turns are done. */
export function turnBone(bone: THREE.Object3D, axis: THREE.Vector3, angle: number): void {
  if (!bone.parent || Math.abs(angle) < 1e-4) return;
  turnOf(bone.parent, q3);
  q1.setFromAxisAngle(axis, angle);
  bone.quaternion.premultiply(q3).premultiply(q1).premultiply(q3.invert());
}

/** Brings a bone's world turn toward `want` (0 = as it is .. 1 = exactly so). The parent has to be current; the bone is current afterwards. */
export function leanTo(bone: THREE.Object3D, want: THREE.Quaternion, share: number): void {
  refresh(bone);
  if (share > 1e-3) setWorldQuaternion(bone, turnOf(bone, q2).slerp(want, Math.min(1, share)));
}

/** Upper + lower + end bone reach `target`; the middle joint bends toward `pole` (a direction). */
export function reach(upper: THREE.Object3D, lower: THREE.Object3D, end: THREE.Object3D, target: THREE.Vector3, pole: THREE.Vector3): void {
  placeOf(upper, a);
  placeOf(lower, b);
  placeOf(end, c);
  const l1 = a.distanceTo(b);
  const l2 = b.distanceTo(c);
  dir.subVectors(target, a);
  const d = Math.min(Math.max(dir.length(), Math.abs(l1 - l2) + 0.02), l1 + l2 - 1e-3);
  dir.normalize();
  const k = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  bend.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
  want.copy(a).addScaledVector(dir, l1 * Math.cos(k)).addScaledVector(bend, l1 * Math.sin(k));
  aimBone(upper, b.sub(a).normalize(), want.sub(a).normalize());
  refreshDown(upper, end);
  placeOf(lower, b);
  placeOf(end, c);
  want.copy(a).addScaledVector(dir, d);
  aimBone(lower, c.sub(b).normalize(), want.sub(b).normalize());
  refreshDown(lower, end);
}

interface Finger {
  bone: THREE.Object3D;
  rest: THREE.Quaternion;
  axis: THREE.Vector3;
  kind: 'thumb' | 'index' | 'other';
  /** 0 knuckle, 1 middle joint, 2 last joint. */
  joint: number;
}

export interface Hand {
  bone: THREE.Object3D;
  /** Hand-local rotation of the (fingers, palm) frame. */
  frame: THREE.Quaternion;
  fingers: Finger[];
  /** Metres from the wrist to the middle knuckle. */
  length: number;
}

function frameOf(f: THREE.Vector3, p: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  const x = f.clone().normalize();
  const y = p.clone().addScaledVector(x, -p.dot(x)).normalize();
  return out.setFromRotationMatrix(m.makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
}

/** Reads a hand in the rest pose. `bones` by name; call once per skeleton, before anything moves. */
export function makeHand(bones: Record<string, THREE.Object3D | undefined>, side: 'Left' | 'Right'): Hand | null {
  const bone = bones[`${side}Hand`];
  const mid = bones[`${side}HandMiddle1`];
  const thumb = bones[`${side}HandThumb1`];
  if (!bone || !mid || !thumb) return null;
  const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  const wrist = at(bone);
  const f = at(mid).sub(wrist);
  const length = f.length();
  f.normalize();
  const t = at(thumb).sub(wrist);
  t.addScaledVector(f, -t.dot(f)).normalize();
  const palm = side === 'Left' ? new THREE.Vector3().crossVectors(f, t) : new THREE.Vector3().crossVectors(t, f);
  const frame = bone.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(frameOf(f, palm, new THREE.Quaternion()));
  const fingers: Finger[] = [];
  for (const name of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) // i18n-ignore: bone name
    for (let j = 0; j < 3; j++) {
      const fb = bones[`${side}Hand${name}${j + 1}`];
      const next = bones[`${side}Hand${name}${j + 2}`];
      if (!fb) continue;
      const along = next ? at(next).sub(at(fb)).normalize() : f;
      const w = (name === 'Thumb' ? new THREE.Vector3().crossVectors(along, palm) : new THREE.Vector3().crossVectors(f, palm)).normalize();
      fingers.push({ bone: fb, rest: fb.quaternion.clone(), axis: w.applyQuaternion(fb.getWorldQuaternion(new THREE.Quaternion()).invert()), kind: name === 'Thumb' ? 'thumb' : name === 'Index' ? 'index' : 'other', joint: j });
    }
  return { bone, frame, fingers, length };
}

/** Closes the fingers (0 flat .. 1 fist); the index finger can rest on the trigger. */
export function closeHand(h: Hand, grip: number, index: number, thumb: number): void {
  for (const f of h.fingers) {
    const k = f.kind === 'thumb' ? thumb * (f.joint === 2 ? 0.4 : 0.7) : (f.kind === 'index' ? index : grip) * (f.joint === 0 ? 1.15 : f.joint === 1 ? 1.35 : 0.8);
    f.bone.quaternion.copy(f.rest).multiply(q1.setFromAxisAngle(ax.copy(f.axis), k));
  }
}

const fq = new THREE.Quaternion();
const fi = new THREE.Quaternion();
/** Turns the hand: fingers toward `f`, palm toward `p` (world directions). */
export function turnHand(h: Hand, f: THREE.Vector3, p: THREE.Vector3): void {
  a.copy(f).normalize();
  b.copy(p).addScaledVector(a, -p.dot(a)).normalize();
  c.crossVectors(a, b);
  fq.setFromRotationMatrix(m.makeBasis(a, b, c));
  setWorldQuaternion(h.bone, fq.multiply(fi.copy(h.frame).invert()));
}

/**
 * Where the wrist has to be for the palm to lie on something: `out` comes in as the middle of what is held and leaves as the wrist's place.
 * Measured on this very hand (`length`), as the hands of the four soldiers differ in size. `half`: half the thickness of what is held.
 */
export function wristFor(h: Hand, out: THREE.Vector3, f: THREE.Vector3, p: THREE.Vector3, half: number): THREE.Vector3 {
  return out.addScaledVector(f, 0.014 - h.length).addScaledVector(p, -0.021 - half);
}

export interface Arm {
  upper: THREE.Object3D;
  fore: THREE.Object3D;
  hand: Hand;
  /** Roll of the forearm's skin along its length (tools/nightfall/add_twist.mjs). */
  twist: [THREE.Object3D, THREE.Object3D] | null;
  /** The forearm's own direction, in its own space. */
  axis: THREE.Vector3;
  /** Rest turns of the forearm on the upper arm and of the hand on the forearm. */
  foreRest: THREE.Quaternion;
  handRest: THREE.Quaternion;
}

/** Reads an arm in the rest pose, before anything moves. */
export function makeArm(bones: Record<string, THREE.Object3D | undefined>, side: 'Left' | 'Right'): Arm | null {
  const upper = bones[`${side}Arm`];
  const fore = bones[`${side}ForeArm`];
  const hand = makeHand(bones, side);
  if (!upper || !fore || !hand) return null;
  const t1 = bones[`${side}ForeArmTwist1`];
  const t2 = bones[`${side}ForeArmTwist2`];
  return { upper, fore, hand, twist: t1 && t2 ? [t1, t2] : null, axis: hand.bone.position.clone().normalize(), foreRest: fore.quaternion.clone(), handRest: hand.bone.quaternion.clone() };
}

/** The part of a turn that rolls around `axis`, -π..π. */
export function rollOf(q: THREE.Quaternion, axis: THREE.Vector3): number {
  const r = 2 * Math.atan2(q.x * axis.x + q.y * axis.y + q.z * axis.z, q.w);
  return r > Math.PI ? r - 2 * Math.PI : r < -Math.PI ? r + 2 * Math.PI : r;
}

const rel = new THREE.Quaternion();
/** What the elbow takes of the hand's roll; the rest is spread over the length of the forearm. */
const ELBOW = 0.4;

/**
 * The whole arm: the wrist goes to `target`, the elbow toward `pole`, the hand is turned like `turnHand`. The hand's roll is then shared out
 * over the forearm as in a real one; left at the wrist it would wring the skin there thin.
 */
export function poseArm(arm: Arm, target: THREE.Vector3, pole: THREE.Vector3, f: THREE.Vector3, p: THREE.Vector3): void {
  const { upper, fore, hand, axis } = arm;
  reach(upper, fore, hand.bone, target, pole);
  turnHand(hand, f, p);
  const elbow = rollOf(rel.copy(arm.foreRest).invert().multiply(fore.quaternion), axis);
  const wrist = rollOf(rel.copy(hand.bone.quaternion).multiply(q1.copy(arm.handRest).invert()), axis);
  const all = Math.atan2(Math.sin(elbow + wrist), Math.cos(elbow + wrist));
  const own = all * ELBOW - elbow;
  fore.quaternion.multiply(q1.setFromAxisAngle(axis, own));
  refresh(fore);
  turnHand(hand, f, p);
  if (!arm.twist) return;
  const left = all * (1 - ELBOW);
  arm.twist[0].quaternion.setFromAxisAngle(axis, left / 2);
  arm.twist[1].quaternion.setFromAxisAngle(axis, left);
}
