import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';

import { quickFigure } from '@/core/gl/quickPose';

import { loadClips, loadModel, loadPicture, packed } from '../../../kit/stage/assets';
import { createMover, type Mover } from '../../../kit/stage/mover';
import { Turner, gait } from '../../../kit/stage/soft';

import { PACE } from './pace';
import { BEAMS, torchCode, type Shared } from './school';

/** The game's files travel in one pack (tools/packs.mjs). */
const FILES = {
  girl: { model: packed('hideseek', 'girl.glb'), low: packed('hideseek', 'girl_low.glb'), skin: packed('hideseek', 'girl.jpg'), clips: packed('hideseek', 'girl_clips.glb') },
  boy: { model: packed('hideseek', 'boy.glb'), low: packed('hideseek', 'boy_low.glb'), skin: packed('hideseek', 'boy.jpg'), clips: packed('hideseek', 'boy_clips.glb') },
};
export type Kind = keyof typeof FILES;
export type Loop = 'Idle' | 'Alert' | 'Dizzy' | 'Count' | 'Cheer' | 'Sad' | 'Dance1' | 'Dance2' | 'Dance3'; // i18n-ignore: clip names
export type Shot = 'Touch' | 'Strike' | 'Caught'; // i18n-ignore: clip names
/** How fast each short movement is shown and for how long, seconds. A touch moves the arms only: the legs run on. */
const SHOTS: Readonly<Record<Shot, { rate: number; hold: number }>> = { Touch: { rate: 1.45, hold: 0.55 }, Strike: { rate: 1.8, hold: 0.74 }, Caught: { rate: 1.05, hold: 9 } }; // i18n-ignore: clip names

interface Body { root: THREE.Object3D; low: THREE.Object3D; skin: THREE.Texture; clips: Map<string, THREE.AnimationClip> }
export interface Figure {
  root: THREE.Group;
  kind: Kind;
  /** `loop` is what it does where it stands; the feet follow `speed` and take over by degrees. */
  update(loop: Loop, speed: number, dt: number): void;
  /** Where it stands and looks; it turns softly and leans into bends. `true` = it has not been seen before. */
  place(x: number, z: number, r: number, speed: number, dt: number, fresh: boolean): void;
  shot(kind: Shot): void;
  /** Ends a movement that stays (`Caught`). */
  up(): void;
  light(color: THREE.Color): void;
  fade(alpha: number): void;
}
export interface People {
  make(kind: Kind, phase: number): Figure;
  /** A figure of plain red that is seen through walls (radar). */
  ghost(kind: Kind, phase: number): Figure;
  dispose(): void;
}

async function body(kind: Kind, low: boolean): Promise<Body> {
  const f = FILES[kind];
  const [light, skin, list] = await Promise.all([loadModel(f.low), loadPicture(f.skin), loadClips(f.clips)]);
  return { root: low ? light : await loadModel(f.model), low: light, skin, clips: new Map(list.map((c) => [c.name, c])) };
}

export async function loadPeople(low: boolean, shared: Shared): Promise<People> {
  const [girl, boy] = await Promise.all([body('girl', low), body('boy', low)]);
  const bodies = { girl, boy };
  const made: { mover: Mover; root: THREE.Object3D; mat: THREE.Material }[] = [];

  const build = (kind: Kind, phase: number, model: THREE.Object3D, mat: THREE.MeshLambertMaterial | THREE.MeshBasicMaterial, here?: THREE.Color): Figure => {
    const b = bodies[kind];
    const inner = clone(model);
    const root = new THREE.Group();
    root.add(inner);
    inner.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isMesh) { m.frustumCulled = false; m.material = mat; } });
    quickFigure(root);
    const pace = PACE[kind];
    const mover = createMover(inner, (n) => b.clips.get(n) ?? null, pace, phase);
    made.push({ mover, root, mat });
    mover.feet({ Idle: 1 }, 0); // i18n-ignore: clip name
    const turn = new Turner();
    let left = 0;
    return {
      root, kind,
      update(loop, speed, dt) {
        const g = gait(speed, pace.Walk, pace.Run);
        mover.feet({ [loop]: g.idle, Walk: g.walk, Run: g.run }, speed);
        if (left > 0 && (left -= dt) <= 0) mover.body(null, { fade: 0.26 });
        mover.update(dt);
      },
      place(x, z, r, speed, dt, fresh) {
        if (fresh) turn.reset();
        turn.step(r, speed, dt);
        root.position.set(x, 0, z);
        root.rotation.set(turn.pitch, turn.yaw, turn.lean, 'YXZ'); // i18n-ignore: order of the axes
      },
      shot(k) {
        if (k === 'Touch') { mover.arms(k, { rate: SHOTS[k].rate, last: SHOTS[k].hold }); return; } // i18n-ignore: clip name
        mover.body(null); mover.body(k, { once: true, rate: SHOTS[k].rate, fade: 0.12 });
        left = SHOTS[k].hold;
      },
      up() { if (mover.playing() === 'Caught') { left = 0; mover.body(null, { fade: 0.3 }); } }, // i18n-ignore: clip name
      light(color) { here?.copy(color); },
      fade(alpha) { mat.opacity = alpha; root.visible = alpha > 0.02; },
    };
  };
  return {
    make(kind, phase) {
      const m = new THREE.MeshLambertMaterial({ map: bodies[kind].skin, transparent: true });
      m.forceSinglePass = true;
      // no lamps in the scene: the light of the place where they stand, and the torches
      const here = new THREE.Color(0.3, 0.3, 0.35);
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, shared, { here: { value: here } });
        s.fragmentShader = s.fragmentShader
          .replace('void main() {', /* i18n-ignore: shader code */ `uniform vec3 here; ${torchCode(low ? 2 : BEAMS)}\nvoid main() {`)
          .replace('#include <opaque_fragment>', `vec3 wn = normalize((vec4(normalize(vNormal), 0.0) * viewMatrix).xyz); vec3 wp = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
          float edge = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0);
          outgoingLight = eye(diffuseColor.rgb * (here * (0.8 + 0.35 * wn.y) + fill * 1.6 + torches(wp, wn)) + (here * 0.18 + vec3(0.012, 0.02, 0.036)) * edge, wp);
          #include <opaque_fragment>`);
      };
      m.customProgramCacheKey = () => 'hideseek-people';
      return build(kind, phase, bodies[kind].root, m, here);
    },
    ghost(kind, phase) {
      const m = new THREE.MeshBasicMaterial({ color: '#FF2A2A', transparent: true, opacity: 0.75, depthTest: false, depthWrite: false, toneMapped: false });
      const f = build(kind, phase, bodies[kind].low, m);
      f.root.traverse((o) => { o.renderOrder = 40; });
      return f;
    },
    dispose() {
      for (const m of made) { m.mover.dispose(); m.root.traverse((o) => { const s = o as THREE.SkinnedMesh; if (s.isSkinnedMesh) s.skeleton.dispose(); }); m.mat.dispose(); }
      for (const b of Object.values(bodies)) { b.skin.dispose(); for (const r of [b.root, b.low]) r.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); }
    },
  };
}
