import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';

import { thinIndex } from '../../../kit/stage/thin';

import type { Coat } from '../skins';


/** What the body does; everything is a target, the bones follow softly. */
export interface Pose {
  /** Beats of the wings a second, and how far they go (1 = full). */
  beat: number; reach: number;
  /** Jaw 0..1. */
  jaw: number;
  /** Neck and head: down is positive, to its own left is positive (radians, over the whole neck). */
  nod: number; turn: number;
  /** Tail: sideways curl (radians over the whole tail), and how far it hangs down. */
  curl: number; hang: number;
  /** Length of the tail, 1 = as made. */
  long: number;
}
export const REST_POSE: Pose = { beat: 0.9, reach: 1, jaw: 0.1, nod: 0, turn: 0, curl: 0, hang: 0, long: 1 };

export interface DragonModel { root: THREE.Object3D; picture: THREE.Texture; dye: THREE.Texture }

/** Hide, wings and belly take their colour from the dye picture; lava lights the figure from below and the wings let light through. */
function hide(m: DragonModel, coat: Coat): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ map: m.picture, side: THREE.DoubleSide });
  const u = { uDye: { value: m.dye }, uHide: { value: new THREE.Color(coat.hide) }, uWing: { value: new THREE.Color(coat.wing) }, uBelly: { value: new THREE.Color(coat.belly) }, uRim: { value: new THREE.Color(coat.rim) }, uHeat: { value: 0 } };
  mat.userData.u = u;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uDye; uniform vec3 uHide; uniform vec3 uWing; uniform vec3 uBelly; uniform vec3 uRim; uniform float uHeat;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 dye = texture2D(uDye, vMapUv).rgb;
        vec3 own = diffuseColor.rgb;
        // the picture holds the light of the scales; bright ones turn a little warmer
        vec3 lit = uHide * (own.r * 1.25) + vec3(0.10, 0.05, 0.0) * own.r * own.r;
        diffuseColor.rgb = own * max(0.0, 1.0 - dye.r - dye.g - dye.b) + lit * dye.r + uWing * (own.r * 1.2) * dye.g + uBelly * (own.r * 1.12) * dye.b;`)
      .replace('#include <opaque_fragment>', `vec3 eye = normalize(vViewPosition);
        vec3 nn = normalize(normal);
        float edge = pow(1.0 - abs(dot(nn, eye)), 2.6);
        float below = max(0.0, -(vec4(nn, 0.0) * viewMatrix).y);
        outgoingLight += uRim * edge * 0.55;
        outgoingLight += diffuseColor.rgb * vec3(1.0, 0.42, 0.12) * below * 0.9;
        // skin of the wings: the glow of the crater shines through
        outgoingLight += uWing * vec3(1.1, 0.7, 0.45) * dye.g * (0.16 + 0.3 * own.r);
        outgoingLight += vec3(1.0, 0.45, 0.1) * uHeat * dye.b * 0.8;
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'dragon-hide';
  return mat;
}

export interface Dragon {
  /** Place, direction and size are set from outside. */
  root: THREE.Group;
  /** Where the fire leaves the mouth, and which way, in the world. */
  mouth: THREE.Vector3; aim: THREE.Vector3;
  update(dt: number, p: Pose): void;
  /** 0..1: fire rises in the throat. */
  heat(on: number): void;
  coat(c: Coat): void;
  dispose(): void;
}

const NECK = ['neck1', 'neck2', 'neck3', 'head'] as const; // i18n-ignore: bone names
const TAIL = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6'] as const; // i18n-ignore: bone names

export function createDragon(model: DragonModel, coat: Coat, detail: number): Dragon {
  const inner = clone(model.root);
  const root = new THREE.Group();
  root.add(inner);
  const mat = hide(model, coat);
  const bones = new Map<string, THREE.Object3D>();
  const own: THREE.BufferGeometry[] = [];
  let skeleton: THREE.Skeleton | null = null;
  inner.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones.set(o.name, o);
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    mesh.material = mat;
    mesh.frustumCulled = false;
    skeleton = mesh.skeleton;
    if (detail < 1) {
      const g = mesh.geometry.clone();
      g.setIndex(new THREE.BufferAttribute(thinIndex(g.attributes.position as THREE.BufferAttribute, undefined, g.index!.array, detail < 0.7 ? 0.08 : 0.055), 1));
      mesh.geometry = g;
      own.push(g);
    }
  });
  const b = (n: string): THREE.Object3D => bones.get(n) ?? inner;
  const rest = new Map([...bones].map(([n, o]) => [n, o.position.clone()]));
  const now: Pose = { ...REST_POSE };
  let wing = Math.random() * 6;
  let time = 0;
  const mouth = new THREE.Vector3();
  const aim = new THREE.Vector3(0, 0, 1);
  const tip = new THREE.Vector3();
  return {
    root, mouth, aim,
    update(dt, p) {
      time += dt;
      const soft = 1 - Math.exp(-dt * 6);
      for (const k of Object.keys(now) as (keyof Pose)[]) now[k] += (p[k] - now[k]) * (k === 'jaw' ? 1 - Math.exp(-dt * 11) : soft);
      wing += dt * now.beat * 6.283;
      // down quickly with a wide wing, up with a folded one; elbow and hand follow a little later
      const s = Math.sin(wing);
      const up = Math.sin(wing - 0.75);
      const last = Math.sin(wing - 1.5);
      const fold = Math.max(0, Math.cos(wing));
      for (const [side, d] of [['L', 1], ['R', -1]] as const) {
        b(`wing${side}1`).rotation.set(-0.1 * now.reach, d * fold * 0.16 * now.reach, d * (0.16 + s * 0.55 * now.reach));
        b(`wing${side}2`).rotation.set(0, -d * fold * 0.34 * now.reach, d * (-0.06 + up * 0.36 * now.reach));
        b(`wing${side}3`).rotation.set(0, d * fold * 0.42 * now.reach, d * (-0.05 + last * 0.34 * now.reach));
        b(`leg${side}`).rotation.x = 0.12 + Math.sin(wing + d) * 0.05;
        b(`foot${side}`).rotation.x = 0.1 + Math.sin(wing - 0.6 + d) * 0.09;
        b(`arm${side}`).rotation.x = 0.1 + Math.sin(wing + 0.8 * d) * 0.06;
        b(`hand${side}`).rotation.x = 0.06 + Math.sin(wing - 0.4) * 0.08;
      }
      // the body rises with every beat
      b('root').position.y = rest.get('root')!.y - Math.cos(wing + 0.3) * 0.13 * now.reach;
      b('chest').rotation.x = -s * 0.03;
      b('hips').rotation.x = s * 0.05;
      NECK.forEach((n, i) => {
        const o = b(n);
        const w = [0.24, 0.26, 0.26, 0.24][i]!;
        o.rotation.set(now.nod * w + Math.sin(time * 1.5 + i * 0.7) * 0.035 + s * 0.02, now.turn * w + Math.sin(time * 0.9 + i * 0.6) * 0.03, 0);
      });
      b('jaw').rotation.x = 0.04 + now.jaw * 0.62;
      TAIL.forEach((n, i) => {
        const o = b(n);
        const w = [0.24, 0.24, 0.2, 0.14, 0.1, 0.08][i]!;
        o.rotation.set(now.hang * w + Math.sin(wing * 0.5 - i * 0.65) * 0.05, now.curl * w + Math.sin(time * 1.7 - i * 0.7) * (0.05 + i * 0.012), 0);
        o.position.copy(rest.get(n)!);
        if (i > 0) o.position.z *= now.long;
      });
      root.updateMatrixWorld(true);
      const head = b('head');
      mouth.set(0, -0.12, 1.35).applyMatrix4(head.matrixWorld);
      aim.copy(mouth).sub(tip.set(0, -0.02, 0.2).applyMatrix4(head.matrixWorld)).normalize();
    },
    heat(on) { (mat.userData.u as { uHeat: { value: number } }).uHeat.value = on; },
    coat(c) { const u = mat.userData.u as Record<'uHide' | 'uWing' | 'uBelly' | 'uRim', { value: THREE.Color }>; u.uHide.value.set(c.hide); u.uWing.value.set(c.wing); u.uBelly.value.set(c.belly); u.uRim.value.set(c.rim); },
    dispose() { skeleton?.dispose(); mat.dispose(); for (const g of own) g.dispose(); },
  };
}
