import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';

import { HIDESEEK_PACKS } from '@/core/packs';

import { loadClips, loadModel, loadPicture } from '../../../kit/stage/assets';

import { PACE } from './pace';

/** The game's files travel in one pack (tools/packs.mjs). */
const packed = (name: string) => ({ packs: HIDESEEK_PACKS, name });

const FILES = {
  girl: { model: packed('girl.glb'), low: packed('girl_low.glb'), skin: packed('girl.jpg'), clips: packed('girl_clips.glb') },
  boy: { model: packed('boy.glb'), low: packed('boy_low.glb'), skin: packed('boy.jpg'), clips: packed('boy_clips.glb') },
};
export type Kind = keyof typeof FILES;
export type Loop = 'Idle' | 'Alert' | 'Run' | 'Flee' | 'Dizzy' | 'Count' | 'Cheer' | 'Sad' | 'Dance1' | 'Dance2' | 'Dance3'; // i18n-ignore: clip names
export type Shot = 'Touch' | 'Strike' | 'Caught'; // i18n-ignore: clip names
/** How fast each short movement is shown and for how long, seconds. */
const SHOTS: Readonly<Record<Shot, { rate: number; hold: number; stay?: true }>> = { Touch: { rate: 1.55, hold: 0.4 }, Strike: { rate: 1.9, hold: 0.62 }, Caught: { rate: 1.15, hold: 9, stay: true } }; // i18n-ignore: clip names

interface Body { root: THREE.Object3D; low: THREE.Object3D; skin: THREE.Texture; clips: Map<string, THREE.AnimationClip> }
export interface Figure {
  root: THREE.Group;
  kind: Kind;
  update(loop: Loop, speed: number, dt: number): void;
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

export async function loadPeople(low: boolean): Promise<People> {
  const [girl, boy] = await Promise.all([body('girl', low), body('boy', low)]);
  const bodies = { girl, boy };
  const made: { mixer: THREE.AnimationMixer; root: THREE.Object3D; mat: THREE.Material }[] = [];

  const build = (kind: Kind, phase: number, model: THREE.Object3D, mat: THREE.MeshLambertMaterial | THREE.MeshBasicMaterial): Figure => {
    const b = bodies[kind];
    const inner = clone(model);
    const root = new THREE.Group();
    root.add(inner);
    inner.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isMesh) { m.frustumCulled = false; m.material = mat; } });
    const mixer = new THREE.AnimationMixer(inner);
    made.push({ mixer, root, mat });
    const acts = new Map<string, THREE.AnimationAction>();
    const action = (name: string): THREE.AnimationAction | null => {
      let a = acts.get(name) ?? null;
      const c = b.clips.get(name);
      if (!a && c) { a = mixer.clipAction(c); acts.set(name, a); }
      return a;
    };
    const weight = new Map<Loop, number>([['Idle', 1]]); // i18n-ignore: clip names
    const first = action('Idle'); // i18n-ignore: clip names
    if (first) { first.play(); first.time = phase % 4; }
    let one: { name: Shot; left: number; age: number } | null = null;
    return {
      root, kind,
      update(want, speed, dt) {
        const held = one ? Math.max(0.02, 1 - one.age * 12) : 1;
        let sum = 0;
        if (!weight.has(want)) weight.set(want, 0);
        for (const [name, w] of weight) {
          const next = Math.max(0, Math.min(1, w + (name === want ? 1 : -1) * dt * 7.5));
          const a = action(name)!;
          if (next <= 0) { a.stop(); weight.delete(name); continue; }
          weight.set(name, next);
          if (!a.isRunning()) a.play();
          sum += next;
          const pace = (PACE[kind] as Record<string, number>)[name];
          a.timeScale = pace ? Math.max(0.4, Math.min(name === 'Flee' ? 2 : 1.7, speed / pace)) : 1; // i18n-ignore: clip names
        }
        for (const [name, w] of weight) action(name)!.setEffectiveWeight((w / Math.max(1e-3, sum)) * held);
        if (one) {
          one.left -= dt; one.age += dt;
          const a = action(one.name)!;
          a.setEffectiveWeight(Math.min(1, one.age * 12, Math.max(0.001, one.left * 7)));
          if (one.left <= 0) { a.stop(); one = null; }
        }
        mixer.update(dt);
      },
      shot(k) {
        const a = action(k);
        if (!a) return;
        if (one && one.name !== k) action(one.name)?.stop();
        a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.timeScale = SHOTS[k].rate; a.play();
        one = { name: k, left: SHOTS[k].hold, age: 0 };
      },
      up() { if (one && SHOTS[one.name].stay) { action(one.name)?.stop(); one = null; } },
      light(color) { mat.color.copy(color); },
      fade(alpha) { mat.opacity = alpha; root.visible = alpha > 0.02; },
    };
  };
  return {
    make(kind, phase) {
      const m = new THREE.MeshLambertMaterial({ map: bodies[kind].skin, transparent: true });
      m.forceSinglePass = true;
      // a soft light along the edges lifts the figure off the floor
      m.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float edge = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0);
          outgoingLight += diffuseColor.rgb * edge * 0.5 + vec3(0.05, 0.05, 0.045) * edge;
          #include <opaque_fragment>`);
      };
      m.customProgramCacheKey = () => 'hideseek-people';
      return build(kind, phase, bodies[kind].root, m);
    },
    ghost(kind, phase) {
      const m = new THREE.MeshBasicMaterial({ color: '#FF2A2A', transparent: true, opacity: 0.75, depthTest: false, depthWrite: false, toneMapped: false });
      const f = build(kind, phase, bodies[kind].low, m);
      f.root.traverse((o) => { o.renderOrder = 40; });
      return f;
    },
    dispose() {
      for (const m of made) { m.mixer.stopAllAction(); m.mixer.uncacheRoot(m.root); m.root.traverse((o) => { const s = o as THREE.SkinnedMesh; if (s.isSkinnedMesh) s.skeleton.dispose(); }); m.mat.dispose(); }
      for (const b of Object.values(bodies)) { b.skin.dispose(); for (const r of [b.root, b.low]) r.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); }
    },
  };
}
