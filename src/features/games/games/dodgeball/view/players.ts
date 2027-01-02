import * as THREE from 'three';

import { createRigFor, type CreatorAvatarRig } from '@/features/avatar';
import type { AvatarCreatorConfig } from '@/features/avatar/public';

import { loadClips, loadModel, packed } from '../../../kit/stage/assets';
import { over, soft } from '../../../kit/stage/soft';
import { createFigure, figureOf, type Figure } from '../../../kit/stage/figure';
import { FLAG, wrap, type Move } from '../engine/sim';
import { TEAMS } from '../skins';

import { PACE } from './pace';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const CLIPS = packed('dodgeball', 'clips.glb');

export type Loop = 'Ready' | 'Hold' | 'Run' | 'Back' | 'Left' | 'Right' | 'Idle' | 'Clap' | 'Cheer' | 'Excited' | 'Sad' | 'Shame' | 'Dance1' | 'Dance2' | 'Dance3' | 'Dance4'; // i18n-ignore: clip names
type Whole = 'Jump' | 'Slide' | 'Flip' | 'Fly' | 'Up'; // i18n-ignore: clip names
type Arms = 'Throw' | 'Pass' | 'Catch' | 'Hold'; // i18n-ignore: clip names
const ARMS: readonly Arms[] = ['Throw', 'Pass', 'Catch', 'Hold']; // i18n-ignore: clip names
const UPPER = /(Spine|Neck|Head|Shoulder|Arm|Hand)/;
/** Seconds into the throwing clip: the arm is drawn back; the ball leaves the hand. */
const COCKED = 0.3;
const RELEASE = 0.5;

export interface Doing { m: Move; f: number; h: number; vx: number; vz: number; r: number; y: number }
export interface Player {
  root: THREE.Group;
  /** The ball in the hands, in the world; false while the figure is not there yet. */
  hand(out: THREE.Vector3, throwing: boolean): boolean;
  update(d: Doing, dt: number, time: number, loop: Loop | null): void;
  /** The ball was caught: the arms close around it. */
  caught(): void;
  /** The ball leaves the hand now. */
  thrown(pass: boolean): void;
  /** Close to the camera: the whole figure. */
  whole(on: boolean): void;
  fade(on: number): void;
  /** Colour of number and stripes of the shirt. */
  ink(tone: string): void;
}

/** The kit of the teams: garments of the avatar's own wardrobe, coloured below. Hair and face stay the player's. */
export function inKit(config: AvatarCreatorConfig): AvatarCreatorConfig {
  const girl = config.sex === 'female';
  return { ...config, wings: undefined, top: girl ? 'female_top_pink_tee' : 'male_top_white_tee', bottom: girl ? 'female_bottom_black_leggings' : 'male_bottom_navy_shorts', shoes: girl ? 'female_shoes_white_sneakers' : 'male_shoes_white_sneakers' };
}

/** Digits of the shirt numbers, 5 x 7 points each, drawn into one small picture. */
function digits(): THREE.DataTexture {
  const ROWS = ['01110 10001 10011 10101 11001 10001 01110', '00100 01100 00100 00100 00100 00100 01110', '01110 10001 00001 00110 01000 10000 11111', '11110 00001 00001 01110 00001 00001 11110', '00010 00110 01010 10010 11111 00010 00010', '11111 10000 11110 00001 00001 10001 01110', '00110 01000 10000 11110 10001 10001 01110', '11111 00001 00010 00100 01000 01000 01000', '01110 10001 10001 01110 10001 10001 01110', '01110 10001 10001 01111 00001 00010 01100'].map((d) => d.split(' '));
  const [W, H, K] = [10 * 8, 9, 6];
  const data = new Uint8Array(W * K * H * K * 4);
  const at = (x: number, y: number): number => { const d = ROWS[Math.floor(x / 8)]; const [cx, cy] = [(x % 8) - 1, y - 1]; return d && cy >= 0 && cy < 7 && cx >= 0 && cx < 5 && d[cy]![cx] === '1' ? 1 : 0; };
  for (let y = 0; y < H * K; y += 1) for (let x = 0; x < W * K; x += 1) {
    // softened corners: the four nearest points mixed, then cut
    const [u, v] = [(x + 0.5) / K - 0.5, (y + 0.5) / K - 0.5];
    const [a, b] = [Math.floor(u), Math.floor(v)];
    const [p, q] = [u - a, v - b];
    const mix = (at(a, b) * (1 - p) + at(a + 1, b) * p) * (1 - q) + (at(a, b + 1) * (1 - p) + at(a + 1, b + 1) * p) * q;
    const i = (y * W * K + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = 255;
    data[i + 3] = Math.round(255 * Math.max(0, Math.min(1, (mix - 0.32) * 5)));
  }
  const t = new THREE.DataTexture(data, W * K, H * K);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

/** One garment in the colour of the team: only its folds are kept of its own picture. The shirt has a number, a collar line and stripes. */
function kitCloth(old: THREE.MeshStandardMaterial, what: 'top' | 'bottom' | 'shoes', team: number, girl: boolean, number: number, font: THREE.Texture, simple: boolean): THREE.Material {
  const m = simple ? new THREE.MeshLambertMaterial({ map: old.map, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ map: old.map, normalMap: old.normalMap, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.82, side: THREE.DoubleSide });
  const tone = new THREE.Color(TEAMS[team === 1 ? 1 : 0]);
  const main = what === 'top' ? tone.clone() : what === 'bottom' ? (girl ? new THREE.Color('#171B2E') : tone.clone().multiplyScalar(0.34)) : new THREE.Color('#F4F6FF');
  const u = { uFont: { value: font }, uTone: { value: main }, uTrim: { value: what === 'shoes' ? tone : new THREE.Color('#FFFFFF') }, uDigit: { value: number }, uKind: { value: what === 'top' ? 0 : what === 'bottom' ? 1 : 2 }, uBright: { value: what === 'bottom' ? (girl ? 5 : 4) : 1.12 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying vec3 vRestN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vRestN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying vec3 vRestN; uniform sampler2D uFont; uniform vec3 uTone; uniform vec3 uTrim; uniform float uDigit; uniform float uKind; uniform float uBright;')
      .replace('#include <map_fragment>', `vec4 sampledDiffuseColor = texture2D( map, vMapUv );
        float fold = clamp( dot( sampledDiffuseColor.rgb, vec3( 0.3, 0.55, 0.15 ) ) * uBright, 0.0, 1.15 );
        vec3 dye = uTone * ( 0.42 + 0.66 * fold );
        if ( uKind < 0.5 ) {
          float back = step( vRestN.z, 0.0 );
          float big = mix( 0.115, 0.2, back );
          vec2 q = vec2( ( back > 0.5 ? -vRest.x : vRest.x - 0.0 ) / big, ( mix( 1.42, 1.44, back ) - vRest.y ) / ( big * 1.3 ) ) + vec2( 0.5, 0.0 );
          if ( abs( vRestN.z ) > 0.25 && q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0 ) dye = mix( dye, uTrim, texture2D( uFont, vec2( ( uDigit + 0.06 + q.x * 0.62 ) / 10.0, q.y ) ).a );
          float hem = smoothstep( 0.004, 0.0, abs( vRest.y - 1.0 ) - 0.012 );
          dye = mix( dye, uTrim, hem * 0.9 * step( abs( vRest.x ), 0.3 ) );
        } else if ( uKind < 1.5 ) {
          float side = smoothstep( 0.55, 0.75, vRestN.x * sign( vRest.x ) ) * smoothstep( 0.05, 0.03, abs( vRest.z ) );
          dye = mix( dye, uTrim, side * 0.9 );
        } else dye = mix( dye, uTrim * ( 0.5 + 0.5 * fold ), smoothstep( 0.06, 0.045, vRest.y ) );
        diffuseColor.rgb = dye;`);
  };
  m.userData.trim = what === 'shoes' ? null : u.uTrim.value;
  m.customProgramCacheKey = () => 'avatar-dodgeball-kit';
  return m;
}

export interface Players { make(i: number, config: AvatarCreatorConfig, team: number, number: number, mine: boolean): Player; /** The own avatar; everybody. */ first: Promise<void>; all: Promise<void>; ready(): number; start(): void; dispose(): void }

export async function loadPlayers(quality: { detail: number }): Promise<Players> {
  const [list, bones] = await Promise.all([loadClips(CLIPS), loadModel(CLIPS)]);
  let from = 1;
  bones.traverse((o) => { if (/Hips$/.test(o.name) && o.position.y > 0) from = o.position.y; });
  const font = digits();
  const weak = quality.detail < 1;
  let closed = false;
  let count = 0;
  const jobs: { mine: boolean; run(): Promise<void> }[] = [];
  const made: (() => void)[] = [];
  let release: () => void = () => {};
  const first = new Promise<void>((r) => { release = r; });
  let complete: () => void = () => {};
  const all = new Promise<void>((r) => { complete = r; });
  /** The clips of a body: the woman's hips are lower; arms alone for what is done while running. */
  const sets = new Map<number, Map<string, THREE.AnimationClip>>();
  const clipsOf = (hips: number): Map<string, THREE.AnimationClip> => {
    const k = Math.round(hips * 1000);
    const known = sets.get(k);
    if (known) return known;
    const set = new Map<string, THREE.AnimationClip>();
    for (const c of list) {
      const clip = c.clone();
      const ratio = hips / from;
      for (const t of clip.tracks) if (/Hips\.position$/.test(t.name)) t.values = t.values.map((v) => v * ratio);
      set.set(c.name, clip);
      if ((ARMS as readonly string[]).includes(c.name)) set.set(`${c.name}.arms`, new THREE.AnimationClip(`${c.name}.arms`, clip.duration, clip.tracks.filter((t) => UPPER.test(t.name))));
    }
    sets.set(k, set);
    return set;
  };

  return {
    first, all,
    ready: () => count,
    /** One avatar after the other, one's own first. */
    start() {
      void (async () => {
        jobs.sort((a, b) => Number(b.mine) - Number(a.mine));
        for (const [i, j] of jobs.entries()) { if (closed) break; await j.run().catch(() => undefined); if (i === 0) release(); await new Promise((r) => setTimeout(r, 16)); }
        release(); complete();
      })();
    },
    make(i, config, team, number, mine) {
      const root = new THREE.Group();
      root.name = `player${i}`; // i18n-ignore: name for the store's photographs
      // until the avatar is there, a pawn in the team's colour stands for it
      const pawn = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.95, 4, 12).translate(0, 0.78, 0), new THREE.MeshLambertMaterial({ color: TEAMS[team === 1 ? 1 : 0] }));
      root.add(pawn);
      let rig: CreatorAvatarRig | null = null;
      let mixer: THREE.AnimationMixer | null = null;
      let set: Map<string, THREE.AnimationClip> | null = null;
      let thin: Figure | null = null;
      let hands: [THREE.Object3D, THREE.Object3D] | null = null;
      const extra: THREE.Material[] = [];
      let inked = '#FFFFFF';
      jobs.push({ mine, run: async () => {
        const r = await createRigFor(inKit(config));
        if (closed) { r.dispose(); return; }
        let hips: THREE.Object3D | null = null;
        const palm: Partial<Record<'L' | 'R', THREE.Object3D>> = {};
        r.root.traverse((o) => {
          if (!hips && /Hips$/.test(o.name)) hips = o;
          if (/LeftHand$/.test(o.name)) palm.L = o;
          if (/RightHand$/.test(o.name)) palm.R = o;
          const mesh = o as THREE.SkinnedMesh;
          if (!mesh.isSkinnedMesh) return;
          const what = /^Garment:\w+?_(top|bottom|shoes)_/.exec(mesh.name)?.[1] as 'top' | 'bottom' | 'shoes' | undefined;
          const old = mesh.material as THREE.MeshStandardMaterial;
          if (what) { mesh.material = kitCloth(old, what, team, config.sex === 'female', number, font, weak); extra.push(mesh.material as THREE.Material); }
        });
        r.root.updateMatrixWorld(true);
        thin = createFigure(r, figureOf(quality.detail, mine));
        thin.show(!mine || weak);
        set = clipsOf((hips as THREE.Object3D | null)?.position.y ?? from);
        mixer = new THREE.AnimationMixer(r.root);
        hands = palm.L && palm.R ? [palm.L, palm.R] : null;
        rig = r;
        pawn.visible = false;
        root.add(r.root);
        count += 1;
      } });
      made.push(() => { mixer?.stopAllAction(); thin?.dispose(); pawn.geometry.dispose(); (pawn.material as THREE.Material).dispose(); for (const m of extra) m.dispose(); rig?.dispose(); });

      const acts = new Map<string, THREE.AnimationAction>();
      const action = (name: string): THREE.AnimationAction | null => {
        let a = acts.get(name) ?? null;
        const c = set?.get(name);
        if (!a && c && mixer) { a = mixer.clipAction(c); acts.set(name, a); }
        return a;
      };
      const base = new Map<Loop, number>();
      let whole: { name: Whole; a: THREE.AnimationAction; w: number; left: number } | null = null;
      /** Movements that give way to the next one. */
      let going: { a: THREE.AnimationAction; w: number }[] = [];
      const arm: Record<Arms, number> = { Throw: 0, Pass: 0, Catch: 0, Hold: 0 }; // i18n-ignore: clip names
      let throwing = 0;
      let passing = 0;
      let closing = 0;
      let was: Move = 0;
      let lying = 0;
      const start = (name: Whole, at: number, rate: number, left: number) => {
        const a = action(name);
        if (!a) return;
        if (whole && whole.name !== name) going.push({ a: whole.a, w: whole.w });
        going = going.filter((g) => g.a !== a);
        a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.time = at; a.timeScale = rate; a.play();
        whole = { name, a, w: whole && whole.name === name ? whole.w : 0, left };
      };
      const palms = [new THREE.Vector3(), new THREE.Vector3()] as const;
      return {
        root,
        hand(out, one) {
          if (!hands || !rig) return false;
          hands[1].getWorldPosition(palms[1]);
          if (one) { out.copy(palms[1]); out.y += 0.1; return true; }
          hands[0].getWorldPosition(palms[0]);
          out.addVectors(palms[0], palms[1]).multiplyScalar(0.5);
          out.x += Math.sin(root.rotation.y) * 0.09; out.z += Math.cos(root.rotation.y) * 0.09;
          return true;
        },
        caught() { closing = 0.5; },
        thrown(pass) { if (pass) passing = Math.max(passing, 0.42); else throwing = Math.max(throwing, 0.44); },
        whole(on) { thin?.show(!on); },
        ink(tone) { if (tone !== inked && rig) { inked = tone; for (const m of extra) (m.userData.trim as THREE.Color | null | undefined)?.set(tone); } },
        fade(on) { if (rig) rig.root.visible = on > 0.02; },
        update(d, dt, time, loop) {
          if (!rig || !mixer) return;
          // ---- the whole body: a jump, a slide, being hit
          if (d.m !== was) {
            if (d.m === 2) start('Jump', 0, 0.72, 9); // i18n-ignore: clip name
            else if (d.m === 3) start('Slide', 0.04, 1.25, 9); // i18n-ignore: clip name
            else if (d.m === 4) { lying = 0; start((i + Math.round(time)) % 2 ? 'Flip' : 'Fly', 0, (i + Math.round(time)) % 2 ? 1 : 1.15, 9); } // i18n-ignore: clip names
            else if (whole && was !== 4) (whole as { left: number }).left = 0.16;
            else if (whole) (whole as { left: number }).left = 0.3;
            was = d.m;
          }
          if (d.m === 4) { lying += dt; const w = whole as { name: Whole } | null; if (lying > 1.72 && w && w.name !== 'Up') start('Up', 0, 1.15, 9); } // i18n-ignore: clip name
          if (whole) {
            const w = whole as { a: THREE.AnimationAction; w: number; left: number };
            w.left -= dt;
            const up = w.left > 0.15 ? 1 : 0;
            w.w += Math.max(-dt * 6.5, Math.min(dt * (d.m === 4 ? 14 : 9), up - w.w));
            if (w.left <= 0.15 && w.w <= 0) { w.a.stop(); whole = null; }
          }
          going = going.filter((g) => { g.w -= dt * 8; if (g.w <= 0) g.a.stop(); return g.w > 0; });
          // what is seen of them grows and goes evenly: no picture in which the body is suddenly somewhere else
          const layers = whole ? [whole as { a: THREE.AnimationAction; w: number }, ...going] : going;
          const all = layers.reduce((n, l) => n + soft(l.w), 0);
          for (const l of layers) l.a.setEffectiveWeight(Math.max(1e-4, (over(Math.min(1, all)) * soft(l.w)) / Math.max(1e-4, all)));
          // ---- the feet: by where the body goes, seen from where it looks
          const speed = Math.hypot(d.vx, d.vz);
          const a = speed > 0.3 ? wrap(Math.atan2(d.vx, d.vz) - d.r) : 0;
          const goal: Partial<Record<Loop, number>> = {};
          if (loop && speed < 0.4) goal[loop] = 1;
          else if (speed < 0.35 || d.m >= 2) goal.Ready = 1; // i18n-ignore: clip name
          else {
            const [f, s] = [Math.cos(a), Math.sin(a)];
            const go = Math.min(1, speed / 1.6);
            goal[f > -0.2 ? 'Run' : 'Back'] = Math.max(0, Math.abs(f) - 0.12) * go; // i18n-ignore: clip names
            goal[s > 0 ? 'Left' : 'Right'] = Math.max(0, Math.abs(s) - 0.12) * go; // i18n-ignore: clip names
            goal.Ready = 1 - go; // i18n-ignore: clip name
          }
          let sum = 0;
          for (const n of Object.keys(goal) as Loop[]) if (!base.has(n)) base.set(n, 0);
          for (const [n, w] of base) {
            const next = w + ((goal[n] ?? 0) - w) * Math.min(1, dt * 11);
            const act = action(n);
            if (!act) continue;
            if (next < 0.01 && !goal[n]) { act.stop(); base.delete(n); continue; }
            base.set(n, next);
            if (!act.isRunning()) { act.reset(); act.play(); if (loop) act.time = (i * 0.61) % act.getClip().duration; }
            const pace = (PACE as Record<string, number>)[n];
            act.timeScale = pace ? Math.max(0.6, Math.min(1.7, speed / (pace * 0.93))) : 1;
            sum += next;
          }
          for (const [n, w] of base) action(n)?.setEffectiveWeight(w / Math.max(1e-3, sum));
          // ---- the arms
          const charge = (d.f & FLAG.charge) !== 0;
          if (d.f & FLAG.wind && throwing === 0 && passing === 0) { if (d.f & FLAG.pass) passing = 0.55; else throwing = 0.62; }
          throwing = Math.max(0, throwing - dt);
          passing = Math.max(0, passing - dt);
          closing = Math.max(0, closing - dt);
          const brace = (d.f & FLAG.brace) !== 0;
          const free = d.m < 4 && !loop;
          const want: Record<Arms, number> = { Throw: free && (charge || throwing > 0.12) ? 1 : 0, Pass: free && passing > 0.12 ? 1 : 0, Catch: free && (brace || closing > 0.1) ? 1 : 0, Hold: free && d.h >= 0 && !charge && throwing === 0 && passing === 0 && closing === 0 ? 1 : 0 }; // i18n-ignore: clip names
          for (const n of ARMS) {
            const act = action(`${n}.arms`);
            if (!act) continue;
            const w0 = arm[n];
            if (w0 === 0 && want[n] === 0) continue;
            if (w0 === 0) { act.reset(); act.setLoop(n === 'Hold' ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); act.clampWhenFinished = true; act.time = n === 'Throw' ? 0.16 : n === 'Pass' ? 0.3 : n === 'Catch' ? 0.1 : 0; act.play(); } // i18n-ignore: clip names
            // the arm waits drawn back while the throw is charged, then whips forward so that the ball leaves with it
            if (n === 'Throw') act.timeScale = charge ? (act.time < COCKED ? 1.4 : 0) : act.time < RELEASE ? 1.25 : 1; // i18n-ignore: clip name
            else if (n === 'Catch') act.timeScale = brace && act.time > 0.36 ? 0 : 1.5; // i18n-ignore: clip name
            else act.timeScale = n === 'Pass' ? 1.5 : 1; // i18n-ignore: clip name
            const w1 = Math.max(0, Math.min(1, w0 + (want[n] ? dt * 14 : -dt * 7)));
            arm[n] = w1;
            act.setEffectiveWeight(Math.max(1e-4, Math.min(n === 'Hold' ? 26 : 60, over(soft(w1))))); // i18n-ignore: clip name
            if (w1 === 0) act.stop();
          }
          mixer.update(dt);
          rig.update(dt, time);
        },
      };
    },
    dispose() { closed = true; release(); complete(); for (const f of made) f(); font.dispose(); },
  };
}
