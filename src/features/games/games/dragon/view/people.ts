import * as THREE from 'three';

import { createRigFor, type CreatorAvatarRig } from '@/features/avatar';
import type { AvatarCreatorConfig } from '@/features/avatar/public';

import { loadClips, loadModel, packed } from '../../../kit/stage/assets';
import { clipsFor, createMover, type Mover } from '../../../kit/stage/mover';
import { Turner, ease, gait } from '../../../kit/stage/soft';
import { thinFigure } from '../../../kit/stage/thin';
import { SEAT_COLORS } from '../skins';

import { PACE } from './pace';

const CLIPS = packed('dragon', 'clips.glb');

export interface Shown {
  /** Stands close to the camera: every triangle is drawn. */
  full: boolean;
  x: number; y: number; z: number; r: number;
  /** Metres a second, for the feet. */
  speed: number;
  /** In the air; falling into the crater; thrown by a push, the tail or fire; pushes right now; black from the fire (0..1). */
  air: boolean; lost: boolean; flung: boolean; push: boolean; burnt: number;
  /** Nothing can happen to it: it flickers. */
  safe: boolean;
  clip?: string;
}
interface Man {
  rig: CreatorAvatarRig | null; mover: Mover | null; thin: ReturnType<typeof thinFigure> | null; config: AvatarCreatorConfig;
  /** Materials of the figure with their own colours: the light of the place is laid over them. */ paint: Map<THREE.MeshStandardMaterial, THREE.Color>;
  stand: THREE.Mesh; ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; rest: number; tone: THREE.Color;
  turn: Turner; pace: Record<string, number>; hips: number;
  /** Seconds in the air, of the landing that is left; height of a throw; seconds lost; how far it lies on its back (0..1); how far it leans into a push. */
  up: number; land: number; hop: number; down: number; back: number; shove: number; pushed: boolean; thrown: boolean;
}

const pivot = new THREE.Vector3();
const swung = new THREE.Vector3();

/**
 * Everybody on the bridge: the players' own avatars, moved by the clips of `tools/games/dragon/build_clips.py` (`kit/stage/mover.ts`): a leap that opens
 * into a glide, arms that push while the legs run on, a throw backwards, a long fall on the back. Standing and dancing are the avatars' own clips.
 */
export function createPeople(scene: THREE.Scene, configs: readonly AvatarCreatorConfig[], mine: number, quality: { detail: number }, ringColor: string | null) {
  let closed = false;
  // the movements are here before the first avatar is
  const moves = Promise.all([loadClips(CLIPS), loadModel(CLIPS)]).then(([list, bones]) => {
    let from = 1;
    bones.traverse((o) => { if (/Hips$/.test(o.name) && o.position.y > 0) from = o.position.y; });
    return { list, from };
  });
  const books = new Map<string, Map<string, THREE.AnimationClip>>();
  const ringGeo = new THREE.RingGeometry(0.37, 0.46, 44).rotateX(-Math.PI / 2);
  // stands in until the avatar is here: a spirit of glowing coal in the colour of the seat
  const body = new THREE.LatheGeometry([[0.02, 0.06], [0.2, 0.12], [0.28, 0.42], [0.31, 0.82], [0.25, 1.12], [0.12, 1.24], [0.2, 1.34], [0.24, 1.5], [0.19, 1.68], [0.02, 1.8]].map(([x, y]) => new THREE.Vector2(x, y)), 18);
  const spirit = (tone: string) => new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, tone: { value: new THREE.Color(tone) } },
    vertexShader: 'varying float rim; varying float y; void main() { vec4 p = modelMatrix * vec4(position, 1.0); y = position.y; rim = 1.0 - abs(dot(normalize(cameraPosition - p.xyz), normalize(mat3(modelMatrix) * normal))); gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: 'uniform float t; uniform vec3 tone; varying float rim; varying float y; void main() { float k = pow(rim, 1.5); gl_FragColor = vec4(tone * (0.16 + k * 1.2) + vec3(1.0, 0.4, 0.1) * smoothstep(0.7, 0.0, y) * 0.5, 1.0);\n#include <colorspace_fragment>\n}',
  });
  const men: Man[] = configs.map((config, i) => {
    const color = SEAT_COLORS[i % 8]!;
    const stand = new THREE.Mesh(body, spirit(color));
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: (i === mine ? ringColor : null) ?? color, transparent: true, depthWrite: false, toneMapped: false }));
    ring.renderOrder = 3;
    ring.name = `ring${i}`; // i18n-ignore: name for the store's photographs
    for (const o of [stand, ring]) { o.visible = false; scene.add(o); }
    return { rig: null, mover: null, thin: null, config, paint: new Map(), stand, ring, rest: 0, tone: new THREE.Color(), turn: new Turner(), pace: {}, hips: 1, up: 0, land: 0, hop: 0, down: 0, back: 0, shove: 0, pushed: false, thrown: false };
  });

  /** One avatar after the other, one's own first; on a weak phone only some, the others stay spirits. */
  const build = async (i: number): Promise<void> => {
    const m = men[i]!;
    const [rig, { list, from }] = await Promise.all([createRigFor(m.config).catch(() => null), moves]);
    if (!rig) return;
    if (closed) { rig.dispose(); return; }
    rig.root.visible = false;
    rig.root.name = `man${i}`; // i18n-ignore: name for the store's photographs
    rig.root.traverse((o) => {
      if (/Hips$/.test(o.name)) m.hips = o.position.y;
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat.color && !m.paint.has(mat)) m.paint.set(mat, mat.color.clone());
    });
    scene.add(rig.root);
    rig.root.updateMatrixWorld(true);
    // the player's own back is always the closest thing on the picture
    m.thin = i === mine ? thinFigure(rig.root, 0.018, 0.009) : thinFigure(rig.root, 0.026, 0.012);
    const book = books.get(rig.sex) ?? clipsFor(list, from, m.hips, rig.sex === 'female');
    books.set(rig.sex, book);
    const tall = rig.height() / 1.9;
    m.pace = { Walk: PACE[rig.sex].Walk * tall, Run: PACE[rig.sex].Run * tall };
    m.hips *= tall;
    m.mover = createMover(rig.root, (n) => book.get(n) ?? rig.clip(n), m.pace, i);
    m.mover.feet({ Idle: 1 }, 0); // i18n-ignore: clip name
    m.mover.update(0.01);
    m.rig = rig;
  };
  const first = build(mine >= 0 ? mine : 0);
  const all = (async () => {
    await first;
    const most = quality.detail < 1 ? 4 : configs.length;
    let n = 1;
    for (let i = 0; i < configs.length && n < most && !closed; i += 1) if (i !== (mine >= 0 ? mine : 0)) { await build(i); n += 1; await new Promise((r) => setTimeout(r, 16)); }
  })();

  /** What the whole body does: leap, glide, thrown, falling, landing. The feet have it for the rest of the time. */
  const act = (m: Man, s: Shown, dt: number) => {
    const { mover } = m;
    if (!mover) return;
    const was = mover.playing();
    if (s.clip !== undefined) { mover.body(null, { fade: 0.35 }); m.up = m.down = m.land = 0; m.thrown = false; return; }
    if (s.lost) {
      m.down += dt; m.up = 0; m.land = 0;
      if (s.flung && !m.thrown) { m.thrown = true; mover.body('Fling', { once: true, fade: 0.1, rate: 1.25 }); } // i18n-ignore: clip name
      else if (!m.thrown || m.down > 0.62) mover.body('Flail', { fade: m.thrown ? 0.5 : 0.28, rate: 1.15 }); // i18n-ignore: clip name
      return;
    }
    if (m.down > 0) { m.down = 0; m.thrown = false; m.land = 0.6; m.turn.reset(); mover.body('Drop', { once: true, fade: 0.01 }); return; } // i18n-ignore: clip name
    if (s.flung) {
      // a throw is over in a moment: once in the air it goes on until there is ground again
      if (!m.thrown) { m.thrown = true; m.up = 0; mover.body('Fling', { once: true, fade: 0.08, rate: 1.6 }); } // i18n-ignore: clip name
      m.up += dt;
    } else if (s.air) {
      m.up += dt;
      if (was !== 'Leap' && was !== 'Hop' && was !== 'Glide') mover.body(s.speed > 1.4 ? 'Leap' : 'Hop', { once: true, fade: 0.1 }); // i18n-ignore: clip names
      else if (was !== 'Glide' && m.up > 0.27) mover.body('Glide', { fade: 0.3 }); // i18n-ignore: clip name
    } else if (m.up > 0 || m.thrown) {
      // down again: after a throw deep into the knees, after a jump only as far as the run allows
      const runs = s.speed > 1.6;
      if (m.thrown) { mover.body('Drop', { once: true, fade: 0.13, rate: 1.15 }); m.land = 0.62; } // i18n-ignore: clip name
      else if (m.up > 0.2) { mover.body('Land', { once: true, fade: 0.1, share: runs ? 0.42 : 0.92 }); m.land = runs ? 0.14 : 0.3; } // i18n-ignore: clip name
      else mover.body(null, { fade: 0.16 });
      m.up = 0; m.thrown = false;
    } else if (was) { m.land -= dt; if (m.land <= 0 || (was === 'Drop' && m.land < 0.42 && s.speed > 1.6)) mover.body(null, { fade: 0.24 }); } // i18n-ignore: clip name
  };
  let picture = 0;
  return {
    /** The player's own avatar can be drawn. */
    first,
    /** Everybody this phone draws as a person is there (or could not be loaded). */
    all,
    ready: () => men.filter((m) => m.rig).length,
    update(dt: number, time: number, list: readonly (Shown | null)[], light: THREE.Color) {
      picture += 1;
      men.forEach((m, i) => {
        const s = list[i] ?? null;
        const { rig } = m;
        m.ring.visible = !!s && !s.lost && !s.air && s.clip === undefined;
        m.stand.visible = !!s && !rig;
        if (!s) { m.turn.reset(); m.up = m.down = m.land = 0; m.thrown = false; m.mover?.body(null); }
        if (rig) rig.root.visible = !!s;
        if (!s) return;
        if (m.ring.visible) { m.ring.position.set(s.x, 0.03, s.z); m.ring.scale.setScalar(i === mine ? 1.2 + Math.sin(time * 4) * 0.04 : 1); m.ring.material.opacity = i === mine ? 1 : 0.72; }
        if (!rig) {
          m.stand.position.set(s.x, s.y + (s.speed > 0.5 && !s.air ? Math.abs(Math.sin(time * 9 + i)) * 0.09 : 0), s.z);
          m.stand.rotation.set(Math.min(0.28, s.speed * 0.05) + (s.lost ? time * 5 : 0), s.r, 0, 'YXZ'); // i18n-ignore: order of the axes
          return;
        }
        // the bones first: on a weak phone the others' move with every second picture
        m.thin?.show(quality.detail < 0.7 ? !(s.full && i === mine) : !s.full && i !== mine);
        m.rest += dt;
        if (s.push && !m.pushed) { m.mover!.arms('Push', { rate: 1.75, last: 0.52 }); m.shove = 1; } // i18n-ignore: clip name
        m.pushed = s.push;
        act(m, s, dt);
        if (quality.detail >= 1 || i === mine || (picture + i) % 2 === 0) {
          if (s.clip !== undefined) m.mover!.feet({ [s.clip]: 1 }, 0);
          else { const g = gait(s.speed, m.pace.Walk!, m.pace.Run!); m.mover!.feet({ Idle: g.idle, Walk: g.walk, Run: g.run }, s.speed); }
          m.mover!.update(m.rest);
          rig.update(m.rest, time);
          m.rest = 0;
        }
        /* the body in the world: it looks round softly, leans into bends, and falls on its back, turned round its middle */
        m.shove = Math.max(0, m.shove - dt * 2.4);
        m.back = s.lost ? ease(m.back, m.thrown && m.down < 0.62 ? 0 : 1, 3.2, dt) : 0;
        if (s.lost) m.turn.lean = m.turn.pitch = 0; else m.turn.step(s.r, s.air ? s.speed * 1.3 : s.speed, dt, s.flung ? 22 : 13);
        const spin = s.lost ? m.down * (i % 2 ? 0.8 : -0.8) : 0;
        rig.root.rotation.set(m.turn.pitch + Math.sin(m.shove * Math.PI) * 0.16 + (s.air && !s.flung ? Math.min(0.14, m.up * 0.3) : 0) - m.back * 1.15, m.turn.yaw + spin, m.turn.lean + m.back * Math.sin(time * 3.1 + i) * 0.16, 'YXZ'); // i18n-ignore: order of the axes
        // who is pushed off the feet flies low over the glass, while the game lets the body slide
        m.hop = m.thrown && !s.lost ? Math.sin(Math.min(1, m.up / 0.5) * Math.PI) * 0.34 : ease(m.hop, 0, 9, dt);
        rig.root.position.set(s.x, s.y + m.hop, s.z);
        if (m.back > 0.01) rig.root.position.add(pivot.set(0, m.hips, 0)).sub(swung.copy(pivot).applyEuler(rig.root.rotation));
        // the lamps of the scene are white; the light of the place colours the figure, and the fire blackens it
        m.tone.copy(light).multiplyScalar(1 - s.burnt * 0.86);
        if (s.safe) m.tone.multiplyScalar(1.15 + Math.sin(time * 13) * 0.35);
        for (const [mat, own] of m.paint) mat.color.copy(own).multiply(m.tone);
      });
    },
    dispose() { closed = true; for (const m of men) { m.thin?.dispose(); m.mover?.dispose(); m.rig?.dispose(); } },
  };
}
export type People = ReturnType<typeof createPeople>;
