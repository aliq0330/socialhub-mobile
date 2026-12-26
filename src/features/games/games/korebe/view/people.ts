import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';

import { quickFigure } from '@/core/gl/quickPose';

import { loadClips, loadModel, loadPicture, packed } from '../../../kit/stage/assets';
import { Turner, ease, over, soft } from '../../../kit/stage/soft';
import { FLAG, SPEED, type SeenMan } from '../engine/sim';

import { PACE } from './pace';
import { BANDS } from '../skins';

const FILES = {
  girl: { model: packed('korebe', 'girl.glb'), low: packed('korebe', 'girl_low.glb'), skin: packed('korebe', 'girl.jpg'), dye: packed('korebe', 'girl_dye.jpg'), clips: packed('korebe', 'girl_clips.glb') },
  boy: { model: packed('korebe', 'boy.glb'), low: packed('korebe', 'boy_low.glb'), skin: packed('korebe', 'boy.jpg'), dye: packed('korebe', 'boy_dye.jpg'), clips: packed('korebe', 'boy_clips.glb') },
};
type Kind = keyof typeof FILES;
/** Each seat's colour: its clothes, its ring on the floor, its name. Seven that stay apart from each other, also in the evening light. */
export const SEAT_COLORS = ['#D8344A', '#3F7BFF', '#12B5A6', '#F08A1D', '#A45BE8', '#63B53A', '#F26FB2'] as const;

const ARMS = /(Shoulder|Arm|ForeArm|Hand)/;
const LOOPS = ['Idle', 'Alert', 'Walk', 'Run', 'Sneak', 'Crouch', 'Laugh', 'Cheer', 'Shock', 'Shame', 'BlindIdle', 'BlindWalk', 'BlindRun', 'Listen', 'Dance1', 'Dance2', 'Dance3'] as const; // i18n-ignore: clip names
export type Loop = (typeof LOOPS)[number];
export type Shot = 'Clap' | 'Reach' | 'Lunge' | 'Stumble'; // i18n-ignore: clip names

/** Clips that hold more than one double step (`tools/games/korebe/build_clips.py`). */
const STEPS: Readonly<Record<string, number>> = { BlindWalk: 3, BlindRun: 2 }; // i18n-ignore: clip names

interface Body { root: THREE.Object3D; skin: THREE.Texture; dye: THREE.Texture; clips: Map<string, THREE.AnimationClip> }
export interface People { make(kind: Kind, seat: number): Figure; dispose(): void }
export interface Figure {
  root: THREE.Group;
  kind: Kind;
  /** Moves the body: `speed` is what the feet should show, `loop` overrides what the state would choose. */
  update(m: Pick<SeenMan, 'm' | 'f'>, speed: number, blind: boolean, dt: number, loop?: Loop): void;
  /** Where it stands and looks: it turns softly and leans into bends. */
  place(x: number, z: number, r: number, speed: number, dt: number): void;
  shot(kind: Shot): void;
  /** 0..1: the cloth is tied round the eyes. */
  bind(on: number): void;
  light(color: THREE.Color): void;
  fade(alpha: number): void;
}

async function body(kind: Kind, low: boolean): Promise<Body> {
  const f = FILES[kind];
  const [root, skin, dye, list] = await Promise.all([loadModel(low ? f.low : f.model), loadPicture(f.skin), loadPicture(f.dye, { color: false }), loadClips(f.clips)]);
  const clips = new Map<string, THREE.AnimationClip>();
  for (const c of list) {
    clips.set(c.name, c);
    // claps and touches move the arms only, so that the feet go on walking
    if (c.name === 'Clap' || c.name === 'Reach') clips.set(`${c.name}.arms`, new THREE.AnimationClip(`${c.name}.arms`, c.duration, c.tracks.filter((t) => ARMS.test(t.name)))); // i18n-ignore: clip names
  }
  return { root, skin, dye, clips };
}

/** The clothes take the player's colour where the dye picture says so; a soft light along the edges lifts the figure off the floor. */
function cloth(b: Body, seat: number): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ map: b.skin });
  const tint = { value: new THREE.Color(SEAT_COLORS[seat % 7]!) };
  const own = { value: seat % 7 === 0 ? 0 : 1 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uDye: { value: b.dye }, uTint: tint, uOwn: own });
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uDye; uniform vec3 uTint; uniform float uOwn;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float dyed = texture2D(uDye, vMapUv).r * uOwn;
        float depth = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
        diffuseColor.rgb = mix(diffuseColor.rgb, uTint * min(1.25, 0.16 + depth * 1.55), dyed);`)
      .replace('#include <opaque_fragment>', `float edge = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0);
        outgoingLight += diffuseColor.rgb * edge * 0.55 + vec3(0.05, 0.045, 0.035) * edge;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'korebe-cloth';
  return m;
}

export async function loadPeople(low: boolean, scarf: { color: string; glow: string } = BANDS.red!): Promise<People> {
  const [girl, boy] = await Promise.all([body('girl', low), body('boy', low)]);
  const bodies = { girl, boy };
  const made: { mixer: THREE.AnimationMixer; root: THREE.Object3D; mats: THREE.Material[] }[] = [];
  return {
    make(kind, seat) {
      const b = bodies[kind];
      const inner = clone(b.root);
      const root = new THREE.Group();
      root.add(inner);
      const skin = cloth(b, seat);
      const band = new THREE.MeshLambertMaterial({ color: scarf.color, emissive: scarf.glow, side: THREE.DoubleSide });
      // See-through from the start (they flicker when safe): switching it on later would need another shader in the middle of the game.
      for (const x of [skin, band]) { x.transparent = true; x.forceSinglePass = true; }
      let knot: THREE.Object3D | null = null;
      inner.traverse((o) => {
        const m = o as THREE.SkinnedMesh;
        if (!m.isMesh) return;
        m.frustumCulled = false;
        if (o.name === 'blindfold') { m.material = band; knot = o; } else m.material = skin;
      });
      quickFigure(root);
      const mixer = new THREE.AnimationMixer(inner);
      made.push({ mixer, root, mats: [skin, band] });
      const acts = new Map<string, THREE.AnimationAction>();
      const action = (name: string): THREE.AnimationAction | null => {
        let a = acts.get(name) ?? null;
        const c = b.clips.get(name);
        if (!a && c) { a = mixer.clipAction(c); acts.set(name, a); }
        return a;
      };
      const weight = new Map<Loop, number>([['Idle', 1]]); // i18n-ignore: clip names
      const first = action('Idle'); // i18n-ignore: clip names
      if (first) { first.play(); first.time = (seat * 0.7) % 4; }
      const turn = new Turner();
      let foot = (seat * 0.31) % 1;
      let whole: { name: Shot; left: number; w: number } | null = null;
      let part: { a: THREE.AnimationAction; left: number; length: number } | null = null;
      return {
        root, kind,
        update(m, speed, blind, dt, loop) {
          const walk = speed > 0.12;
          const want: Loop = loop ?? (blind ? (m.f & FLAG.listen ? 'Listen' : !walk ? 'BlindIdle' : speed > 2.6 ? 'BlindRun' : 'BlindWalk') : m.m === 4 ? 'Run' : !walk ? (m.m === 3 ? 'Crouch' : 'Idle') : m.m === 3 ? 'Sneak' : speed > (SPEED.walk + SPEED.run) / 2 ? 'Run' : 'Walk'); // i18n-ignore: clip names
          // the short movement and the feet share the body evenly while one takes over from the other
          if (whole) whole.w = Math.max(0, Math.min(1, whole.w + (whole.left > 0 ? dt * 9 : -dt * 5)));
          const held = whole ? Math.max(1e-3, 1 - soft(whole.w)) : 1;
          let [sum, walks, stride, long] = [0, 0, 0, 0];
          if (!weight.has(want)) { weight.set(want, 0); action(want)?.reset().play(); }
          for (const [name, w] of weight) {
            const next = ease(w, name === want ? 1 : 0, 9, dt);
            const a = action(name)!;
            if (next < 0.01 && name !== want) { a.stop(); weight.delete(name); continue; }
            weight.set(name, next);
            if (!a.isRunning() && !(name in PACE[kind])) a.play();
            sum += next;
            const pace = (PACE[kind] as Record<string, number>)[name];
            if (pace) { const d = a.getClip().duration / (STEPS[name] ?? 1); a.timeScale = 0; walks += next; long += next * d; stride += next * d * pace; }
          }
          // one pair of legs: sneaking, walking and running stand at the same share of a step (they begin with the same foot), so each can become the other
          if (walks > 0) foot = (foot + (dt * walks * Math.max(0.35, Math.min(2.2, (speed * long) / stride))) / long) % 6;
          for (const [name] of weight) if (name in PACE[kind]) { const a = action(name)!; const n = STEPS[name] ?? 1; a.time = ((foot % n) / n) * a.getClip().duration; }
          for (const [name, w] of weight) action(name)!.setEffectiveWeight((w / Math.max(1e-3, sum)) * held);
          if (whole) {
            whole.left -= dt;
            const a = action(whole.name)!;
            a.setEffectiveWeight(Math.max(0.001, soft(whole.w)));
            if (whole.left <= 0 && whole.w <= 0) { a.stop(); whole = null; }
          }
          if (part) {
            part.left -= dt;
            // heavier than the walk below it: the arms follow this movement almost alone
            part.a.setEffectiveWeight(Math.max(1e-4, Math.min(24, over(soft(Math.min(part.left, part.length - part.left) * 7)))));
            if (part.left <= 0) { part.a.stop(); part = null; }
          }
          mixer.update(dt);
        },
        place(x, z, r, speed, dt) {
          turn.step(r, speed, dt);
          root.position.set(x, 0, z);
          root.rotation.set(turn.pitch, turn.yaw, turn.lean, 'YXZ'); // i18n-ignore: order of the axes
        },
        shot(k) {
          if (k === 'Clap' || k === 'Reach') { // i18n-ignore: clip names
            const a = action(`${k}.arms`);
            if (!a) return;
            part?.a.stop();
            a.reset(); a.setLoop(k === 'Clap' ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = true; a.timeScale = k === 'Clap' ? 1.5 : 1.8; a.play(); // i18n-ignore: clip names
            const length = k === 'Clap' ? 0.85 : 0.6; // i18n-ignore: clip names
            part = { a, left: length, length };
            return;
          }
          const a = action(k);
          if (!a) return;
          if (whole && whole.name !== k) action(whole.name)?.stop();
          a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.timeScale = k === 'Lunge' ? 1.7 : 1.05; a.play(); // i18n-ignore: clip names
          whole = { name: k, left: k === 'Lunge' ? 0.42 : 0.8, w: whole?.name === k ? whole.w : 0 }; // i18n-ignore: clip names
        },
        bind(on) { if (knot) { knot.visible = on > 0.02; } },
        light(color) { skin.color.copy(color); band.color.set(scarf.color).multiply(color); },
        fade(alpha) { for (const x of [skin, band]) x.opacity = alpha; root.visible = alpha > 0.02; },
      } satisfies Figure;
    },
    dispose() {
      for (const m of made) { m.mixer.stopAllAction(); m.mixer.uncacheRoot(m.root); m.root.traverse((o) => { const s = o as THREE.SkinnedMesh; if (s.isSkinnedMesh) s.skeleton.dispose(); }); for (const x of m.mats) x.dispose(); }
      for (const b of Object.values(bodies)) { b.skin.dispose(); b.dye.dispose(); b.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); }
    },
  };
}
