import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { createRigFor, type CreatorAvatarRig } from '@/features/avatar';
import type { AvatarCreatorConfig } from '@/features/avatar/public';

import { loadClips, loadModel, packed } from '../../../kit/stage/assets';
import type { Fx } from '../../../kit/stage/fx';
import { putColor, putMatrix } from '../../../kit/stage/instances';
import { clipsFor, createMover, type Mover } from '../../../kit/stage/mover';
import { Turner, ease } from '../../../kit/stage/soft';
import { createFigure, edgeOf, figureOf, type Figure } from '../../../kit/stage/figure';
import { FLAG } from '../engine/sim';
import { TEAMS, type BalloonLook } from '../skins';

import type { Balloons } from './balloons';
import { PACE } from './pace';

const CLIPS = packed('balloons', 'clips.glb');
/** The middle of a body: flights turn round it. */
const MID = 0.95;

export interface Shown {
  x: number; y: number; z: number; r: number; vx: number; vy: number; vz: number;
  flags: number;
  /** Balloons on the back. */
  n: number;
  team: number;
  /** A clip that is played instead of the movement (dances, waiting). */
  clip?: string;
  light: THREE.Color;
}
export interface PlayerStyle { mine: BalloonLook; gun: readonly [string, string, string]; trail: readonly string[] | null; trails: boolean; motion: boolean }
interface Man {
  rig: CreatorAvatarRig | null; mover: Mover | null; thin: Figure | null; config: AvatarCreatorConfig; paint: Map<THREE.MeshStandardMaterial, THREE.Color>;
  back: THREE.Object3D | null; hand: THREE.Object3D | null; elbow: THREE.Object3D | null;
  pack: THREE.Object3D; gun: THREE.Object3D; doll: THREE.Mesh; turn: Turner; tilt: THREE.Vector3; far: number; rest: number; was: number; flash: number; kick: number; start: number; tone: THREE.Color; dressed: number;
}

/** The balloon gun, drawn from a few round shapes: a fat barrel, a tank with a balloon in it, a grip. It points along +z. */
export function gunModel(colors: readonly [string, string, string], fine = true): THREE.Group {
  const parts: THREE.BufferGeometry[] = [];
  const add = (geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number) => {
    const q = geo.index ? geo.toNonIndexed() : geo; q.deleteAttribute('uv'); q.translate(x, y, z);
    const c = new THREE.Color(color); const many = q.getAttribute('position').count;
    q.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: many * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]!), 3)); parts.push(q);
  };
  const [body, trim, tank] = colors;
  const dark = '#2B2F45';
  // those of the others are seen from afar
  const n = (many: number) => (fine ? many : Math.max(4, Math.round(many * 0.42)));
  const round = (r: number, w: number) => new THREE.TorusGeometry(r, w, n(8), n(22));
  // the round body with bands, a wide mouth with a soft lip
  add(new THREE.CapsuleGeometry(0.052, 0.17, n(6), n(18)).rotateX(Math.PI / 2), body, 0, 0.03, 0.06);
  for (const z of [0.0, 0.13]) add(round(0.052, 0.009), trim, 0, 0.03, z);
  add(new THREE.CylinderGeometry(0.034, 0.045, 0.09, n(18)).rotateX(Math.PI / 2), trim, 0, 0.03, 0.2);
  add(new THREE.CylinderGeometry(0.056, 0.036, 0.05, n(20), 1, true).rotateX(Math.PI / 2), body, 0, 0.03, 0.262);
  add(round(0.055, 0.012), trim, 0, 0.03, 0.288); add(new THREE.CircleGeometry(0.05, n(18)), dark, 0, 0.03, 0.272);
  // the tank with its cap, the small wheel at the back
  add(new THREE.SphereGeometry(0.062, n(18), n(14)), tank, 0, 0.122, 0.05); add(round(0.046, 0.009).rotateX(Math.PI / 2), trim, 0, 0.083, 0.05); add(new THREE.CylinderGeometry(0.016, 0.022, 0.026, n(12)), trim, 0, 0.19, 0.05);
  add(round(0.026, 0.008), trim, 0, 0.03, -0.098); add(new THREE.SphereGeometry(0.012, n(8), n(6)), body, 0, 0.03, -0.1);
  // the handle, the trigger and its guard, two small fins
  add(new THREE.CapsuleGeometry(0.024, 0.075, n(5), n(12)).scale(0.9, 1, 1.25).rotateX(0.28), trim, 0, -0.06, -0.01);
  add(round(0.03, 0.007).rotateY(Math.PI / 2), trim, 0, -0.026, 0.062); add(new THREE.CapsuleGeometry(0.006, 0.022, n(3), n(6)).rotateX(-0.3), dark, 0, -0.02, 0.055);
  for (const k of [-1, 1]) add(new THREE.SphereGeometry(0.034, n(10), n(8)).scale(0.2, 0.6, 1.5).rotateZ(-k * 0.5), trim, k * 0.056, 0.05, -0.03);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(mergeGeometries(parts), new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: '#8A8A92' })));
  return g;
}
/** The straps' knot on the back, where the strings begin: the cushion in the colour of the team and its trimmings, each one drawing for everybody. */
function createPacks(many: number, fine: boolean) {
  const painted = (geo: THREE.BufferGeometry, color: string) => { const c = new THREE.Color(color); geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: geo.getAttribute('position').count * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]!), 3)); return geo; };
  const trim = mergeGeometries([painted(new THREE.TorusGeometry(0.13, 0.024, fine ? 8 : 4, fine ? 22 : 12).scale(1.05, 1.15, 1), '#FFFFFF'), painted(new THREE.CylinderGeometry(0.032, 0.045, 0.08, fine ? 12 : 6).translate(0, 0.16, -0.02), '#E9B23C')]);
  const shells = new THREE.InstancedMesh(new THREE.SphereGeometry(0.135, fine ? 18 : 10, fine ? 14 : 7).scale(1.05, 1.15, 0.62), new THREE.MeshLambertMaterial(), many);
  return { shells, trims: new THREE.InstancedMesh(trim, new THREE.MeshLambertMaterial({ vertexColors: true }), many) };
}

/** Everybody in the sky: the players' own avatars in their own clothes, with balloons, a pack in the colour of the team and the balloon gun. */
export async function createPlayers(scene: THREE.Scene, configs: readonly AvatarCreatorConfig[], mine: number, quality: { detail: number }, balloons: Balloons, style: PlayerStyle) {
  const [list, bones] = await Promise.all([loadClips(CLIPS), loadModel(CLIPS)]);
  let from = 1;
  bones.traverse((o) => { if (/Hips$/.test(o.name) && o.position.y > 0) from = o.position.y; });
  let closed = false;
  const dollGeo = new THREE.CapsuleGeometry(0.3, 1.05, 3, 10).translate(0, 0.85, 0);
  const men: Man[] = configs.map((config, i) => {
    // everybody's pack and the guns of the others are only places: the lists below draw them
    const pack = new THREE.Object3D(); const gun = i === mine ? gunModel(style.gun, quality.detail >= 0.7) : new THREE.Object3D();
    const doll = new THREE.Mesh(dollGeo, new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.8 }));
    gun.name = `gun${i}`; // i18n-ignore: name for the store's photographs
    pack.visible = false;
    for (const o of i === mine ? [gun, doll] : [doll]) { o.visible = false; o.traverse((q) => { q.frustumCulled = false; }); scene.add(o); }
    return { rig: null, mover: null, thin: null, config, paint: new Map(), back: null, hand: null, elbow: null, pack, gun, doll, turn: new Turner(), tilt: new THREE.Vector3(0, 1, 0), far: 0, rest: 0, was: 0, flash: 0, kick: 0, start: 0, tone: new THREE.Color(1, 1, 1), dressed: -1 };
  });
  const packs = createPacks(men.length, quality.detail >= 0.7);
  const gunPart = gunModel(['#F6EFE2', '#8C93A8', '#CFE9F5'], false).children[0] as THREE.Mesh;
  const guns = new THREE.InstancedMesh(gunPart.geometry, gunPart.material, men.length);
  const nowhere = new THREE.Matrix4().makeScale(0, 0, 0);
  for (const o of [packs.shells, packs.trims, guns]) { o.frustumCulled = false; for (let i = 0; i < men.length; i += 1) o.setMatrixAt(i, nowhere); scene.add(o); }
  const teams = TEAMS.map((c) => new THREE.Color(c));
  for (let i = 0; i < men.length; i += 1) packs.shells.setColorAt(i, teams[0]!);
  /** The packs and guns go where their people are; only what moved is sent. */
  const lay = () => men.forEach((m, i) => {
    if (m.pack.visible) m.pack.updateMatrix();
    for (const o of [packs.shells, packs.trims]) putMatrix(o, i, m.pack.visible ? m.pack.matrix : nowhere);
    if (i === mine) return;
    if (m.gun.visible) m.gun.updateMatrix();
    putMatrix(guns, i, m.gun.visible ? m.gun.matrix : nowhere);
  });
  const build = async (i: number): Promise<void> => {
    const m = men[i]!;
    // wings and balloons on one back would be too much
    const rig = await createRigFor({ ...m.config, wings: undefined }).catch(() => null);
    if (!rig) return;
    if (closed) { rig.dispose(); return; }
    rig.root.visible = false;
    rig.root.name = `crew${i}`; // i18n-ignore: name for the store's photographs
    let hips = from;
    rig.root.traverse((o) => {
      const name = o.name.replace(/^mixamorig:?/, '');
      if (name === 'Hips') hips = o.position.y || from; // i18n-ignore: names of bones
      if (name === 'Spine2') m.back = o; // i18n-ignore: names of bones
      if (name === 'RightHand') m.hand = o; // i18n-ignore: names of bones
      if (name === 'RightForeArm') m.elbow = o; // i18n-ignore: names of bones
      const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
      mesh.frustumCulled = false;
      const mat = mesh.material as THREE.MeshStandardMaterial; if (mat.color && !m.paint.has(mat)) m.paint.set(mat, mat.color.clone());
    });
    scene.add(rig.root);
    rig.root.updateMatrixWorld(true);
    m.thin = createFigure(rig, figureOf(quality.detail, i === mine));
    if (m.thin.material) m.paint.set(m.thin.material, new THREE.Color(1, 1, 1));
    const set = clipsFor(list, from, hips, m.config.sex === 'female');
    m.mover = createMover(rig.root, (n) => set.get(n) ?? null, PACE, i);
    m.mover.feet({ Idle: 1 }, 0); // i18n-ignore: clip name
    m.mover.update(0.01);
    m.rig = rig;
  };
  const own = mine >= 0 ? mine : 0;
  const first = build(own);
  const all = (async () => { await first; for (let i = 0; i < configs.length && !closed; i += 1) if (i !== own) { await build(i); await new Promise((r) => setTimeout(r, 16)); } })();

  const [va, vb, vc, side, front, up] = Array.from({ length: 6 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  const basis = new THREE.Matrix4();
  const goal = new THREE.Vector3();
  const knot = new THREE.Vector3();
  let near = false;
  const sight = new THREE.Frustum(); const eyes = new THREE.Matrix4(); const ball = new THREE.Sphere(new THREE.Vector3(), 3);
  let picture = 0;
  const WHITE = new THREE.Color(1.6, 1.6, 1.7);
  return {
    first, all,
    /** The winners stand close to the camera: whole figures. */
    close(on: boolean) { near = on; },
    /** The muzzle of somebody's gun; false = their figure is not there. */
    muzzle(i: number, out: THREE.Vector3): boolean { const m = men[i]!; if (!m.gun.visible) return false; m.gun.updateWorldMatrix(true, false); out.set(0, 0.03, 0.36).applyMatrix4(m.gun.matrixWorld); return true; },
    hand(i: number, out: THREE.Vector3): boolean { const m = men[i]!; if (!m.hand || !m.rig?.root.visible) return false; m.hand.updateWorldMatrix(true, false); out.setFromMatrixPosition(m.hand.matrixWorld); return true; },
    fired(i: number) { const m = men[i]!; m.kick = 1; m.mover?.arms('Aim', { last: 0.62 }); }, // i18n-ignore: clip name
    lobbed(i: number) { men[i]!.mover?.arms('Lob', { at: 0.22, rate: 1.15, last: 0.6 }); }, // i18n-ignore: clip name
    pushed(i: number) { men[i]!.mover?.arms('Pull', { at: 2.55, rate: 2.2, last: 0.42 }); }, // i18n-ignore: clip name
    struck(i: number) { men[i]!.flash = 1; },
    /** A balloon burst right behind the head: the arms fly out and the back bends, whatever the legs do. */
    startled(i: number) { const m = men[i]!; m.start = 1; m.mover?.arms('Pop', { last: 0.92 }); }, // i18n-ignore: clip name
    update(dt: number, time: number, people: readonly (Shown | null)[], camera: THREE.Camera, wind: THREE.Vector3, fx: Fx | null) {
      picture += 1;
      sight.setFromProjectionMatrix(eyes.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      men.forEach((m, i) => {
        const p = people[i] ?? null;
        // a friend between the camera and the player is left out
        const s = p && (i === mine || near || Math.hypot(p.x - camera.position.x, p.y + 1 - camera.position.y, p.z - camera.position.z) > 2.6) ? p : null;
        const rig = m.rig;
        if (rig) rig.root.visible = !!s;
        m.doll.visible = !!s && !rig;
        m.pack.visible = m.gun.visible = false;
        if (!s) { m.turn.reset(); m.was = -1; balloons.hang(i, null, 0, dt, wind, time, false); return; }
        if (m.dressed !== s.team) {
          m.dressed = s.team; balloons.dress(i, s.team, i === mine ? style.mine : { pattern: 0, second: '#FFFFFF', skin: 0 });
          const c = teams[s.team === 1 ? 1 : 0]!; putColor(packs.shells, i, c); (m.doll.material as THREE.MeshLambertMaterial).color.copy(c);
        }
        const has = (f: number) => (s.flags & f) !== 0;
        const speed = Math.hypot(s.vx, s.vz);
        const air = !has(FLAG.ground) && !s.clip;
        const thrown = has(FLAG.stun) && air;
        const falling = has(FLAG.fall);
        const roped = has(FLAG.rope);
        const turn = m.turn.step(s.r, air ? 0 : speed, dt, air ? 9 : 14);
        /* how the whole body leans: in the air it hangs from its balloons and swings with its way */
        goal.set(0, 1, 0);
        if (air && !roped) goal.set(s.vx * (s.n > 0 ? 0.03 : 0.012), 1, s.vz * (s.n > 0 ? 0.03 : 0.012));
        if (has(FLAG.dash)) goal.set(s.vx * 0.045, 1, s.vz * 0.045);
        goal.normalize(); m.tilt.lerp(goal, 1 - Math.exp(-dt * 7)).normalize(); up.copy(m.tilt);
        front.set(Math.sin(turn.yaw), 0, Math.cos(turn.yaw)); side.crossVectors(up, front).normalize(); front.crossVectors(side, up).normalize();
        basis.makeBasis(side, up, front);
        const root: THREE.Object3D = rig ? rig.root : m.doll;
        root.quaternion.setFromRotationMatrix(basis);
        if (!air) { root.rotateX(turn.pitch); root.rotateZ(turn.lean); }
        // the burst throws the whole body forward for a moment
        m.start = Math.max(0, m.start - dt * 1.8);
        if (m.start > 0 && style.motion && !s.clip) { const k = Math.sin(m.start * Math.PI) * m.start; root.rotateX(k * 0.32); root.rotateZ(Math.sin(m.start * 19) * k * 0.12); }
        root.position.set(s.x, s.y + MID, s.z).addScaledVector(up, -MID);
        m.far = camera.position.distanceTo(root.position);
        m.rest = Math.min(0.2, m.rest + dt);
        ball.center.set(s.x, s.y + 1.4, s.z);
        const seen = sight.intersectsSphere(ball);

        if (rig && m.mover) {
          m.thin?.show(!near || quality.detail < 0.7);
          if (s.clip) { m.mover.body(null, { fade: 0.25 }); m.mover.feet({ [s.clip]: 1 }, 0); } else if (thrown) m.mover.body('Thrown', { once: true, fade: 0.1, rate: 1.25 }); // i18n-ignore: clip name
          else if (roped) m.mover.body('Hang', { fade: 0.2 }); // i18n-ignore: clip name
          else if (falling || (air && s.n === 0 && s.vy < -9)) m.mover.body(falling ? 'Flail' : 'Drop', { fade: 0.25, rate: falling ? 1.7 : 1 }); // i18n-ignore: clip names
          else if (air && s.vy > 3.5 && s.n === 0) m.mover.body('Jump', { once: true, fade: 0.1 }); // i18n-ignore: clip name
          else if (air) m.mover.body(s.vy > 5 && m.was === 0 ? 'Jump' : 'Float', { fade: 0.24, rate: 1.1 }); // i18n-ignore: clip names
          else if (has(FLAG.save)) m.mover.body('Pull', { at: 2.2, fade: 0.18, rate: 1.3 }); // i18n-ignore: clip name
          else {
            m.mover.body(null, { fade: 0.16 });
            // seen from where the body looks
            const a = speed > 0.3 ? Math.atan2(s.vx, s.vz) - turn.yaw : 0; const [f, q] = [Math.cos(a), Math.sin(a)]; const go = Math.min(1, speed / 1.1);
            // a stick pushed a little walks, further it runs
            const fast = Math.max(0, Math.min(1, (speed - 1.9) / 1.7)); const ahead = Math.max(0, Math.abs(f) - 0.15) * go;
            m.mover.feet(speed < 0.35 ? { Idle: 1 } : { Idle: 1 - go, ...(f > -0.25 ? { Walk: ahead * (1 - fast), Run: ahead * fast } : { Back: ahead }), [q > 0 ? 'Left' : 'Right']: Math.max(0, Math.abs(q) - 0.4) * go }, speed); // i18n-ignore: clip names
          }
          m.was = air ? 1 : 0;
          if (i !== mine && !near && !s.clip && (!seen || (m.far > (quality.detail < 0.7 ? 11 : 34) && (picture + i) % 2 === 0))) { /* its bones wait */ } else { m.mover.update(m.rest); m.rest = 0; }
          m.flash = Math.max(0, m.flash - dt * 4);
          m.tone.copy(s.light);
          if (m.flash > 0) m.tone.lerp(WHITE, m.flash * 0.8);
          // a balloon just burst: nothing can happen to them for a moment, and they blink
          else if (has(FLAG.safe) && style.motion) m.tone.multiplyScalar(1.12 + 0.28 * Math.sin(time * 22));
          if (i !== mine && m.thin) edgeOf(m.thin.edge, teams[s.team === 1 ? 1 : 0]!, m.far, 30);
          for (const [mat, base] of m.paint) mat.color.copy(base).multiply(m.tone);
        }

        /* the pack on the back, and the strings from it */
        if (rig && m.back) { m.back.updateWorldMatrix(true, false); knot.setFromMatrixPosition(m.back.matrixWorld); va.setFromMatrixColumn(m.back.matrixWorld, 1).normalize(); vb.setFromMatrixColumn(m.back.matrixWorld, 2).normalize(); knot.addScaledVector(vb, -0.17).addScaledVector(va, 0.06); } else { knot.copy(root.position).addScaledVector(up, 1.35).addScaledVector(front, -0.25); va.copy(up); vb.copy(front); }
        m.pack.visible = true; m.pack.position.copy(knot); vc.crossVectors(va, vb).normalize(); basis.makeBasis(vc, va, vb); m.pack.quaternion.setFromRotationMatrix(basis);
        knot.addScaledVector(va, 0.17);
        balloons.hang(i, knot, s.n, dt, wind, time, has(FLAG.glide), camera.position);
        /* the gun lies in the right hand and points where the arm points */
        if (rig && m.hand && m.elbow && !s.clip && !roped && !thrown && !has(FLAG.save) && m.far < 70) {
          m.hand.updateWorldMatrix(true, false); va.setFromMatrixPosition(m.hand.matrixWorld); vb.setFromMatrixPosition(m.elbow.matrixWorld); vb.subVectors(va, vb).normalize();
          if (has(FLAG.aim)) vb.lerp(front, 0.75).normalize();
          vc.set(0, 1, 0); if (Math.abs(vb.y) > 0.9) vc.copy(front); side.crossVectors(vc, vb).normalize(); vc.crossVectors(vb, side).normalize(); basis.makeBasis(side, vc, vb);
          m.kick = ease(m.kick, 0, 14, dt);
          m.gun.visible = true; m.gun.quaternion.setFromRotationMatrix(basis); m.gun.position.copy(va).addScaledVector(vb, 0.07 - m.kick * 0.09).addScaledVector(vc, 0.02); m.gun.rotateX(-m.kick * 0.5); m.gun.scale.setScalar(1.25);
        }
        /* what they leave behind in the air */
        if (fx && style.trails && air && !roped && seen) {
          const flight = Math.hypot(s.vx, s.vy, s.vz);
          if (thrown && Math.random() < dt * 40) fx.bit(s.x + (Math.random() - 0.5) * 0.5, s.y + 1, s.z + (Math.random() - 0.5) * 0.5, 0, 0.4, 0, '#FFFFFF', 0.55, 0.6, { solid: 0.5, grow: 0.9, bright: 0.8 });
          if (i === mine && style.trail && flight > 3 && Math.random() < dt * 30) fx.bit(s.x + (Math.random() - 0.5) * 0.4, s.y + 0.5 + Math.random() * 0.6, s.z + (Math.random() - 0.5) * 0.4, 0, -0.3, 0, style.trail[Math.floor(time * 9) % style.trail.length]!, 0.34, 0.9, { grow: -0.2, bright: 1.1, solid: 0.35 });
        }
      });
      lay();
      balloons.send();
    },
    dispose() { closed = true; for (const m of men) { m.mover?.dispose(); m.thin?.dispose(); m.rig?.dispose(); } },
  };
}
export type Players = Awaited<ReturnType<typeof createPlayers>>;
