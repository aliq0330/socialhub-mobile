import * as THREE from 'three';

import { createRigFor, type CreatorAvatarRig } from '@/features/avatar';
import { landmarksFor, type AvatarCreatorConfig } from '@/features/avatar/public';

import { loadClips, loadModel, packed } from '../../../kit/stage/assets';
import { CASTS } from '../../../kit/stage/castShadow';
import { clipsFor, createMover, type Mover } from '../../../kit/stage/mover';
import { Turner, ease, gait, soft } from '../../../kit/stage/soft';
import { thinFigure } from '../../../kit/stage/thin';
import { M, TIME, type Move } from '../engine/sim';
import { SIDES, type Worn } from '../skins';

import type { Fine } from './fine';
import { PACE } from './pace';
import { beanieShape, capShape, dye, hang, inUniform, masked, policeWord, pressed, sackShape, type Cloth } from './wear';

const CLIPS = packed('copsrobbers', 'clips.glb');
/** How far a body sinks into the drain. */
const DEEP = 2.1;

export interface Shown {
  x: number; y: number; z: number; r: number;
  /** Metres a second, for the feet. */
  speed: number;
  m: Move; cop: boolean;
  /** Pieces of gold in the sack; the jewel is in it. */
  bag: number;
  /** Behind bars; opens the cage right now; nothing can happen to it (it flickers). */
  jail: boolean; opens: boolean; safe: boolean;
  /** The light where it stands. */
  tone: THREE.Color;
  /** 0 = not on the picture, 1 = small or far, 2 = near. */
  seen: 0 | 1 | 2;
  /** Drawn with every triangle: the closest of the others, and everybody on the podium. */
  full?: boolean;
  /** For the finale and the waiting: a clip of the avatar itself. */
  clip?: string;
}
interface Man {
  rig: CreatorAvatarRig | null; mover: Mover | null; thin: ReturnType<typeof thinFigure> | null; config: AvatarCreatorConfig; worn: Worn;
  paint: Map<THREE.MeshStandardMaterial, THREE.Color>; cloths: Cloth[]; mask: ((on: boolean) => void) | null;
  cap: THREE.Object3D | null; beanie: THREE.Object3D | null; sack: THREE.Group | null; load: number;
  stand: THREE.Mesh; rest: number; turn: Turner; pace: Record<string, number>; hips: number; cop: boolean | null; hung: string;
  up: number; land: number; hole: number; sunk: number; last: Move; lie: number; tone: THREE.Color;
}

const pivot = new THREE.Vector3();
const swung = new THREE.Vector3();

/**
 * Thieves and policemen: the players' own avatars in the clothes of the game (`wear.ts`), moved by the clips of `tools/games/copsrobbers/build_clips.py`
 * (`kit/stage/mover.ts`). Eight figures for the whole match: when the sides change, their colours, hats and masks do.
 */
export function createPeople(scene: THREE.Scene, configs: readonly AvatarCreatorConfig[], worn: readonly Worn[], mine: number, quality: { detail: number }, finest: Promise<Fine | null> | null = null) {
  let fine: Fine | null = null;
  let closed = false;
  const word = policeWord();
  const n = quality.detail < 0.7 ? 12 : 20;
  const simple = quality.detail < 1;
  const moves = Promise.all([loadClips(CLIPS), loadModel(CLIPS)]).then(([list, bones]) => {
    let from = 1;
    bones.traverse((o) => { if (/Hips$/.test(o.name) && o.position.y > 0) from = o.position.y; });
    return { list, from };
  });
  const books = new Map<string, Map<string, THREE.AnimationClip>>();
  // stands in until the avatar is here
  const body = new THREE.LatheGeometry([[0.02, 0.03], [0.17, 0.05], [0.2, 0.5], [0.27, 0.95], [0.25, 1.28], [0.1, 1.42], [0.17, 1.54], [0.18, 1.7], [0.02, 1.86]].map(([x, y]) => new THREE.Vector2(x, y)), 16);
  const extra: { dispose(): void }[] = [word, body];
  const men: Man[] = configs.map((config, i) => {
    const stand = new THREE.Mesh(body, new THREE.MeshLambertMaterial({ color: SIDES[0] }));
    stand.visible = false; scene.add(stand);
    return { rig: null, mover: null, thin: null, config: inUniform(config), worn: worn[i]!, paint: new Map(), cloths: [], mask: null, cap: null, beanie: null, sack: null, load: 0, stand, rest: 0, turn: new Turner(), pace: {}, hips: 1, cop: null, hung: '', up: 0, land: 0, hole: 0, sunk: 0, last: 0, lie: 0, tone: new THREE.Color(1, 1, 1) };
  });

  const build = async (i: number): Promise<void> => {
    const m = men[i]!;
    const [rig, { list, from }] = await Promise.all([createRigFor(m.config).catch(() => null), moves]);
    if (!rig) return;
    fine = await finest;
    if (closed) { rig.dispose(); return; }
    const girl = rig.sex === 'female';
    rig.root.visible = false;
    rig.root.name = `man${i}`; // i18n-ignore: name for the store's photographs
    const eye = landmarksFor(rig.sex, m.config.faceId).head.eyeY;
    rig.root.traverse((o) => {
      if (/Hips$/.test(o.name)) m.hips = o.position.y;
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      const old = mesh.material as THREE.MeshStandardMaterial;
      const what = /^Garment:\w+?_(top|bottom|shoes)_/.exec(mesh.name)?.[1] as 'top' | 'bottom' | 'shoes' | undefined;
      if (what) { const c = dye(old, what, m.worn, girl, word, simple && i !== mine); mesh.material = c.material; m.cloths.push(c); extra.push(c.material); }
      else if (mesh.name.startsWith('Head')) m.mask = masked(old, eye);
      else if (simple && i !== mine && old.map) { const plain = new THREE.MeshLambertMaterial({ map: old.map, alphaMap: old.alphaMap, alphaTest: old.alphaTest, side: old.side, vertexColors: old.vertexColors }); mesh.material = plain; extra.push(plain); }
      if (/^(Garment|Under):\w+?_hair_/.test(mesh.name)) pressed(mesh.material as THREE.Material);
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat.color && !m.paint.has(mat)) m.paint.set(mat, mat.color.clone());
    });
    // hats and sack: one material a man, so that the light of the place colours them too
    const felt = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    m.paint.set(felt as unknown as THREE.MeshStandardMaterial, new THREE.Color(1, 1, 1)); extra.push(felt);
    const prop = (g: THREE.BufferGeometry, bone: RegExp): THREE.Group => { const group = new THREE.Group(); const x = new THREE.Mesh(g, felt); x.frustumCulled = false; group.add(x); hang(rig.root, bone, group); extra.push(g); return group; };
    m.cap = prop(capShape(m.worn.cap, n), /Head$/);
    m.beanie = prop(beanieShape(m.worn.jersey[0], n), /Head$/);
    m.sack = prop(sackShape(m.worn.sack, n - 2), /Spine2$/);
    if (fine) for (const mat of m.paint.keys()) fine.body(mat, m.tone);
    scene.add(rig.root);
    rig.root.updateMatrixWorld(true);
    // the player's own back is always the closest thing on the picture
    m.thin = i === mine ? thinFigure(rig.root, 0.018, 0.009) : quality.detail < 0.7 ? thinFigure(rig.root, 0.032, 0.015) : thinFigure(rig.root, 0.024, 0.011);
    // the light one throws the shadow for both
    if (fine) rig.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.layers.enable(CASTS); });
    const book = books.get(rig.sex) ?? clipsFor(list, from, m.hips, girl);
    books.set(rig.sex, book);
    const tall = rig.height() / 1.9;
    m.pace = { Walk: PACE[rig.sex].Walk * tall, Run: PACE[rig.sex].Run * tall, Sprint: PACE.male.Sprint * tall };
    m.hips *= tall;
    m.mover = createMover(rig.root, (k) => book.get(k) ?? rig.clip(k), m.pace, i);
    m.mover.feet({ Idle: 1 }, 0); // i18n-ignore: clip name
    m.mover.update(0.01);
    m.cop = null;
    m.rig = rig;
    m.hung = wornNow(m);
  };
  const wornNow = (m: Man): string => JSON.stringify([m.worn.jersey, m.worn.cap, m.worn.sack]);
  /** Somebody's look came in after the figure was made (or changed since). */
  const dress = (m: Man): void => {
    const now = wornNow(m);
    if (!m.rig || now === m.hung) return;
    m.hung = now;
    for (const c of m.cloths) c.wear(m.worn);
    for (const [group, g] of [[m.cap, () => capShape(m.worn.cap, n)], [m.beanie, () => beanieShape(m.worn.jersey[0], n)], [m.sack, () => sackShape(m.worn.sack, n - 2)]] as const) {
      const x = group?.children[0] as THREE.Mesh | undefined;
      if (x) { x.geometry.dispose(); x.geometry = g(); extra.push(x.geometry); }
    }
  };
  const first = build(mine >= 0 ? mine : 0);
  const all = (async () => {
    await first;
    for (let i = 0; i < configs.length && !closed; i += 1) if (i !== (mine >= 0 ? mine : 0)) { await build(i); await new Promise((r) => setTimeout(r, 16)); }
  })();

  const side = (m: Man, cop: boolean) => {
    if (m.cop === cop) return;
    m.cop = cop;
    for (const c of m.cloths) c.side(cop);
    m.mask?.(!cop);
    if (m.cap) m.cap.visible = cop;
    if (m.beanie) m.beanie.visible = !cop;
  };

  /** What the whole body does; the feet have it for the rest of the time. */
  const act = (m: Man, s: Shown, dt: number) => {
    const mover = m.mover!;
    const was = mover.playing();
    const fresh = s.m !== m.last;
    m.last = s.m;
    if (s.clip !== undefined) { mover.body(null, { fade: 0.35 }); m.up = m.land = 0; return; }
    if (s.m !== M.air && s.m !== M.land && s.m !== M.hole) { if (m.up > 0.16 && (s.m === M.run || s.m === M.stand) && was !== 'Land') { const runs = s.speed > 2; mover.body('Land', { once: true, fade: 0.09, share: runs ? 0.4 : 0.85 }); m.land = runs ? 0.13 : 0.3; } m.up = 0; } // i18n-ignore
    switch (s.m) {
      case M.dive: if (fresh || was !== 'Dive') mover.body('Dive', { once: true, fade: 0.06, rate: 0.434 / (TIME.dive / 30) }); return; // i18n-ignore
      case M.down: if (was !== 'Rise') mover.body('Rise', { once: true, fade: 0.14, rate: 1.62 / (TIME.down / 30) }); m.land = 0.05; return; // i18n-ignore
      case M.slide: if (fresh || was !== 'Slide') mover.body('Slide', { once: true, fade: 0.08, rate: 0.8 / (TIME.slide / 30) }); m.land = 0.05; return; // i18n-ignore
      case M.wire: if (was !== 'Hang') mover.body('Hang', { fade: 0.12 }); return; // i18n-ignore
      case M.take: if (was !== 'Take') mover.body('Take', { fade: 0.16, rate: 2.1, at: 0.4 }); m.land = 0.02; return; // i18n-ignore
      case M.held: if (was !== 'Caught') { mover.body(null, { fade: 0.12 }); if (fresh) mover.arms('Caught', { at: 0.1, rate: 1.5, last: TIME.held / 30 + 0.1 }); } return; // i18n-ignore
      case M.hole: if (was !== 'Fall') mover.body('Fall', { fade: 0.12 }); return; // i18n-ignore
      case M.land: if (was !== 'Land') mover.body('Land', { once: true, fade: 0.07 }); m.land = 0.35; return; // i18n-ignore
      case M.air:
        m.up += dt;
        if (was !== 'Leap' && was !== 'Fall') mover.body(s.speed > 1.8 ? 'Leap' : 'Fall', { once: s.speed > 1.8, fade: 0.09, rate: 0.95 }); // i18n-ignore
        else if (was === 'Leap' && m.up > 0.62) mover.body('Fall', { fade: 0.28 }); // i18n-ignore
        return;
      default:
        if (s.opens) { if (was !== 'Free') mover.body('Free', { fade: 0.18, rate: 1.9, at: 0.5 }); m.land = 0.02; return; } // i18n-ignore
        if (was) { m.land -= dt; if (m.land <= 0) mover.body(null, { fade: was === 'Rise' || was === 'Land' ? 0.24 : 0.18 }); }
    }
  };
  const feet = (m: Man, s: Shown): Record<string, number> => {
    if (s.clip !== undefined) return { [s.clip]: 1 };
    const g = gait(s.speed, m.pace.Walk!, m.pace.Run!);
    const fast = soft((s.speed - m.pace.Run! * 1.02) / (m.pace.Sprint! - m.pace.Run!) * 1.3) * g.run;
    return s.jail ? { Nervous: g.idle, Walk: g.walk, Run: g.run } : { Idle: g.idle, Walk: g.walk, Run: g.run - fast, Sprint: fast };
  };
  let picture = 0;
  return {
    /** The player's own avatar can be drawn; everybody is there. */
    first, all,
    ready: () => men.filter((m) => m.rig).length,
    /** A hand goes up: whistle at the mouth, a smoke bomb to the ground. */
    hand(i: number, what: 'Whistle' | 'Throw') { const m = men[i]?.mover; if (what === 'Whistle') m?.arms('Whistle', { rate: 1.25, last: 0.95 }); else m?.arms('Throw', { rate: 1.6, last: 0.55 }); }, // i18n-ignore: clip names
    /** What a seat wears; only what changed is made again. */
    wear(i: number, w: Worn) { const m = men[i]; if (m && m.worn !== w) { m.worn = w; dress(m); } },
    /** The place of a head, for a name over it. */
    top(i: number, out: THREE.Vector3): THREE.Vector3 { const m = men[i]!; const o = m.rig?.root ?? m.stand; return out.copy(o.position).setY(o.position.y + (m.last === M.down || m.last === M.dive ? 1.1 : 2.12)); },
    update(dt: number, time: number, list: readonly (Shown | null)[]) {
      picture += 1;
      men.forEach((m, i) => {
        const s = list[i] ?? null;
        const { rig } = m;
        const there = !!s && s.seen > 0;
        m.stand.visible = there && !rig;
        if (rig) rig.root.visible = there;
        if (!s) { m.turn.reset(); m.up = 0; m.mover?.body(null); return; }
        // into the drain and out of it
        m.hole = s.m === M.hole ? m.hole + dt : 0;
        m.sunk = s.m === M.hole ? Math.min(1, m.hole / 0.26) : Math.max(0, m.sunk - dt / 0.2);
        if (!rig) { m.stand.position.set(s.x, s.y - m.sunk * DEEP, s.z); m.stand.rotation.y = s.r; (m.stand.material as THREE.MeshLambertMaterial).color.set(SIDES[s.cop ? 1 : 0]).multiply(s.tone); return; }
        side(m, s.cop);
        m.load = ease(m.load, s.bag > 0 ? 0.66 + Math.min(3, s.bag) * 0.14 : 0, 9, dt);
        if (m.sack) { m.sack.visible = m.load > 0.05; const x = m.sack.children[0]!; x.scale.setScalar(m.load); x.position.set(0.04 * (1 - m.load), 1.38 * (1 - m.load), -0.12 * (1 - m.load)); }
        m.rest = Math.min(0.2, m.rest + dt);
        act(m, s, dt);
        // whoever is not on the picture does not move its bones; on a weak phone the others' move with every second picture
        if (s.seen > 0 && (i === mine || (quality.detail >= 1 && s.seen === 2) || (picture + i) % 2 === 0)) {
          m.thin?.show(quality.detail < 0.7 || (i !== mine && !(s.full && quality.detail >= 1)));
          m.mover!.feet(feet(m, s), s.speed);
          m.mover!.update(m.rest);
          rig.update(m.rest, time);
          m.rest = 0;
        }
        const flat = s.m === M.dive ? 1 : 0;
        m.lie = ease(m.lie, flat, flat ? 16 : 9, dt);
        m.turn.step(s.r, s.m === M.air || flat ? 0 : s.speed, dt, s.m === M.dive || s.m === M.slide ? 26 : 14);
        rig.root.rotation.set(m.turn.pitch - m.lie * 0.32, m.turn.yaw, m.turn.lean, 'YXZ'); // i18n-ignore: order of the axes
        rig.root.position.set(s.x, s.y - m.sunk * DEEP, s.z);
        if (m.lie > 0.01) rig.root.position.add(pivot.set(0, m.hips, 0)).sub(swung.copy(pivot).applyEuler(rig.root.rotation)).setY(s.y + m.lie * 0.05);
        // the light of the place; the policeman's whistle and the jail say more in the marks above the heads
        m.tone.lerp(s.tone, 1 - Math.exp(-7 * dt));
        const k = s.safe ? 1.12 + Math.sin(time * 13) * 0.3 : 1;
        for (const [mat, own] of m.paint) { mat.color.copy(own); if (!fine) mat.color.multiply(m.tone); mat.color.multiplyScalar(k); }
      });
    },
    dispose() { closed = true; for (const x of extra) x.dispose(); for (const m of men) { m.thin?.dispose(); m.mover?.dispose(); m.rig?.dispose(); (m.stand.material as THREE.Material).dispose(); } },
  };
}
export type People = ReturnType<typeof createPeople>;
