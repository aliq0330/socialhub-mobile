import * as THREE from 'three';

/**
 * How the man holds himself. The clips were recorded from somebody who lets his shoulders hang, holds the right one forward and looks at the floor;
 * the woman has clips of her own for standing and walking. Degrees; `back`: that shoulder goes back, `up`: both rise, `chin`: he looks up, `arms`: the
 * arms come nearer to the body. Only clips in which the arms hang are listed.
 */
interface Stance {
  backLeft: number;
  backRight: number;
  up: number;
  chin: number;
  arms: number;
}
const STANCE: Readonly<Record<string, Stance>> = {
  Idle: { backLeft: 2, backRight: 13, up: 3, chin: 8, arms: 3 }, // i18n-ignore: clip name inside the GLB file
  Relaxed: { backLeft: 0, backRight: 0, up: 3, chin: -6, arms: 0 }, // i18n-ignore: clip name inside the GLB file
  Walk: { backLeft: 3, backRight: 3, up: 3, chin: 0, arms: 2 }, // i18n-ignore: clip name inside the GLB file
  Run: { backLeft: 0, backRight: 0, up: 3, chin: 0, arms: 0 }, // i18n-ignore: clip name inside the GLB file
  Sit: { backLeft: 3, backRight: 3, up: 3, chin: 3, arms: 0 }, // i18n-ignore: clip name inside the GLB file
};

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const rad = THREE.MathUtils.degToRad;
const turn = (axis: THREE.Vector3, degrees: number) => new THREE.Quaternion().setFromAxisAngle(axis, rad(degrees));

/** Turns every key of a bone by `by`, given in the axes of the room as the figure stands in its rest pose. */
function turnBone(clip: THREE.AnimationClip, bone: THREE.Object3D, by: THREE.Quaternion): void {
  const track = clip.tracks.find((t) => t.name === `${bone.name}.quaternion`);
  if (!track || !bone.parent) return;
  const parent = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  const own = parent.clone().invert().multiply(by).multiply(parent);
  const q = new THREE.Quaternion();
  const values = track.values.slice();
  for (let i = 0; i < values.length; i += 4) q.fromArray(values, i).premultiply(own).toArray(values, i);
  track.values = values;
}

export function straighten(scene: THREE.Object3D, clips: ReadonlyMap<string, THREE.AnimationClip>): void {
  scene.updateWorldMatrix(true, true);
  const bones = new Map<string, THREE.Object3D>();
  scene.traverse((o) => {
    const name = /(Left|Right)?(Shoulder|Arm|Neck|Head)$/.exec(o.name);
    if (name && !/ForeArm$/.test(o.name)) bones.set(name[0], o);
  });
  const get = (n: string) => bones.get(n);
  for (const [name, s] of Object.entries(STANCE)) {
    const clip = clips.get(name);
    if (!clip) continue;
    for (const side of ['Left', 'Right'] as const) {
      const [shoulder, arm] = [get(`${side}Shoulder`), get(`${side}Arm`)];
      if (!shoulder || !arm) continue;
      const out = side === 'Left' ? 1 : -1;
      const back = side === 'Left' ? s.backLeft : s.backRight;
      const move = turn(Y, out * back).multiply(turn(Z, out * s.up));
      turnBone(clip, shoulder, move);
      // the arm keeps hanging as it hung, a little nearer to the body
      const stay = turn(Z, -out * (s.up + s.arms)).multiply(turn(Y, -out * back * 0.6));
      turnBone(clip, arm, stay);
    }
    const [neck, head] = [get('Neck'), get('Head')];
    if (neck && s.chin) turnBone(clip, neck, turn(X, -s.chin * 0.35));
    if (head && s.chin) turnBone(clip, head, turn(X, -s.chin * 0.65));
  }
}
