import * as THREE from 'three';

import type { AvatarBust } from '@/features/avatar';

import { BOOTS, EYES, HAIR, FLESH, HAT, SHIRT, SHORTS } from '../skins';
import { HEAD, KICK, NECK, headSize, type Man } from '../engine/sim';

import { rigidFigure, type Finish } from '../../../kit/stage/rigid';
import { ease } from '../../../kit/stage/soft';

import { mouthAt, mouthPlace, type MouthPlace } from './face';

export const RIVAL_SHIRT = 'blue';
export interface Outfit { head: string; skin: string; shirt: string }
/** The sculpted pieces (assets/games/headball, made by tools/games/headball/sculpt.py). */
export interface FigureModels { head: THREE.Object3D; body: THREE.Object3D; /** The head of the player's own avatar; the sculpted one is then left out. */ bust?: AvatarBust | null }
/** How high an avatar's head (chin to crown) is beside the sculpted ones, and where its joint lies over the collar. */
const BUST = { size: 1.1, x: 0, y: -0.38, /** Turned a little more to the camera than a sculpted face: painted eyes look where the head looks. */ turn: 0.22 } as const;
const FACE = {
  glad: { smile: 1, open: 0.8, brows: 0.6, worry: 0, lids: 0.1 }, sad: { smile: -0.9, open: 0.1, brows: -0.1, worry: 1, lids: 0.3 }, cold: { smile: -0.5, open: 0.5, brows: 0.8, worry: 0.8, lids: 0 },
  angry: { smile: -0.25, open: 0.55, brows: -0.7, worry: -1, lids: 0.12 }, air: { smile: 0.3, open: 0.4, brows: 0.5, worry: 0, lids: 0 }, calm: { smile: 0.6, open: 0, brows: 0.1, worry: -0.1, lids: 0 },
} as const;
interface HeadMarks { eye: [number, number, number]; eyeR: number; brow: [number, number, number]; angry: number; lash: number; mouth: number }

const HIP = 0.3;
const SHOULDER = 0.545;
/** How far the face turns to the camera (0 = pure profile). */
const TURN = 0.98;

/** A piece in its own size, painted for this player: the tint of every corner times the colours it takes (skin, second, shirt, its own). */
function painted(model: THREE.Object3D, name: string, palette: readonly [THREE.Color, THREE.Color, THREE.Color], recolour?: (x: number, y: number, z: number, own: THREE.Color, cloth: number) => void): THREE.BufferGeometry | null {
  const mesh = model.getObjectByName(name) as THREE.Mesh | undefined;
  if (!mesh?.isMesh) return null;
  mesh.updateMatrix();
  const from = mesh.geometry;
  const [p, n, tint, part] = [from.attributes.position!, from.attributes.normal!, from.attributes.color!, from.attributes._part!];
  const place = new Float32Array(p.count * 3);
  const colour = new Float32Array(p.count * 3);
  const normal = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i += 1) {
    v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrix).toArray(place, i * 3);
    const w = [part.getX(i), part.getY(i), part.getZ(i), part.getW(i)] as const;
    c.setRGB(w[3], w[3], w[3]);
    palette.forEach((q, k) => { c.r += q.r * w[k]!; c.g += q.g * w[k]!; c.b += q.b * w[k]!; });
    recolour?.(v.x, v.y, v.z, c, w[2]);
    colour[i * 3] = c.r * tint.getX(i); colour[i * 3 + 1] = c.g * tint.getY(i); colour[i * 3 + 2] = c.b * tint.getZ(i);
    v.fromBufferAttribute(n, i).normalize().toArray(normal, i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(place, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  g.setIndex(from.index!.clone());
  g.computeBoundingSphere();
  return g;
}

/** An eyeball that looks along +x: white, a dark edge, the iris with its rays, the pupil. */
function eyeball(r: number, iris: THREE.Color, detail: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, detail < 1 ? 20 : 28, detail < 1 ? 18 : 28).rotateZ(-Math.PI / 2);
  const p = g.attributes.position!;
  const paint = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  const [white, dark, light] = [new THREE.Color('#F7F5EF'), iris.clone().multiplyScalar(0.28), iris.clone().lerp(new THREE.Color('#FFFFFF'), 0.25)];
  for (let i = 0; i < p.count; i += 1) {
    const a = Math.acos(Math.min(1, p.getX(i) / r));
    if (a < 0.3) c.setRGB(0.006, 0.006, 0.01);
    else if (a < 0.54) c.copy(iris).lerp(light, Math.max(0, -p.getY(i) / r) * 1.6);
    else if (a < 0.65) c.copy(dark);
    else c.copy(white).multiplyScalar(1 - 0.35 * Math.max(0, a - 0.9));
    c.toArray(paint, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(paint, 3));
  return g;
}

/** A player: a big sculpted head with a living face, a small body, big boots. It looks along +x (`side` 1) or -x; the camera sees it from +z. */
export function buildFigure(look: Outfit, side: 1 | -1, detail: number, models: FigureModels) {
  const root = new THREE.Group();
  const gold = look.shirt === 'gold';
  const { bust = null } = models;
  const tone = {
    skin: bust ? bust.skin.clone().multiplyScalar(1.4) : new THREE.Color(FLESH[look.skin] ?? FLESH.tan!), hair: new THREE.Color(HAIR[look.head] ?? HAIR.short!), shirt: new THREE.Color(SHIRT[look.shirt] ?? SHIRT.red!),
    shorts: new THREE.Color(SHORTS[look.shirt] ?? SHORTS.other!), boots: new THREE.Color(BOOTS[look.shirt] ?? BOOTS.other!),
  };
  // All pieces are one drawing (`rigid.ts`).
  const whole = rigidFigure();
  const skin: Finish = { rough: 0.52, shine: 0.55, glow: 1 };
  const hair: Finish = { rough: 0.58, shine: 0.6 };
  const cloth: Finish = gold ? { rough: 0.32, metal: 0.6, shine: 1.1 } : { rough: 0.72, shine: 0.4 };
  // Never golden: the hands hang on it.
  const sleeve: Finish = { rough: 0.66, shine: 0.45 };
  const boot: Finish = { rough: 0.34, shine: 0.8, glow: 2 };
  const add = (g: THREE.BufferGeometry | null, f: Finish, to: THREE.Object3D) => (g ? whole.add(g, f, to) : null);

  /* ------------------------------------------------ body */
  const dark = new THREE.Color('#15151F');
  const stripes = look.shirt === 'stripes' ? (_x: number, y: number, z: number, own: THREE.Color, isCloth: number) => { if (isCloth > 0.5 && y > 0.36 && Math.abs((((z + 0.6) / 0.1) % 1) - 0.5) < 0.25) own.copy(dark); } : undefined;
  const trunk = new THREE.Group();
  root.add(trunk);
  add(painted(models.body, 'trunk', [tone.skin, tone.shorts, tone.shirt], stripes), cloth, trunk);
  const legShape = painted(models.body, 'leg', [tone.skin, tone.boots, tone.shirt])!;
  const armShape = painted(models.body, 'arm', [tone.skin, tone.shorts, tone.shirt])!;
  // The leg nearer to the camera is the one that kicks.
  const legs = [1, -1].map((z) => { const g = new THREE.Group(); g.position.set(0, HIP, z * 0.118); add(legShape, boot, g)!.scale.set(1.14, 1, 1.12); trunk.add(g); return g; });
  const arms = [1, -1].map((z) => { const g = new THREE.Group(); g.position.set(0, SHOULDER, z * 0.215); const m = add(armShape, sleeve, g)!; m.scale.z = z; trunk.add(g); return g; });

  /* ------------------------------------------------ head */
  const head = new THREE.Group();
  head.position.y = NECK;
  root.add(head);
  const face = new THREE.Group();
  face.rotation.y = side === 1 ? -TURN : Math.PI + TURN;
  head.add(face);
  const marks = models.head.userData as HeadMarks;
  const of = (name: string) => painted(models.head, name, [tone.skin, tone.hair, tone.shirt]);
  const skinShape = of('skin')!;
  const add2 = bust ? () => null : add;
  const skinAtFirst = bust ? 0 : whole.add(skinShape, skin, face).from;
  add2(of('hair'), hair, face);
  add2(of('cloth'), look.head === 'crown' ? { rough: 0.2, shine: 1.2 } : cloth, face);
  add2(of('metal'), { rough: look.head === 'crown' ? 0.2 : 0.34, metal: 0.92, shine: look.head === 'crown' ? 1.5 : 1.25 }, face);
  add2(of('glow'), { rough: 1, glow: 3 }, face);

  const iris = new THREE.Color(EYES[look.head] ?? EYES.short!);
  const ballShape = eyeball(marks.eyeR, iris, detail);
  const wet: Finish = { rough: 0.12, shine: 0.9 };
  const lidShape = new THREE.SphereGeometry(marks.eyeR * 1.075, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const lidSkin: Finish = { rough: 0.55, shine: 0.4, color: tone.skin.clone().multiplyScalar(marks.lash ? 0.62 : 0.74), both: true };
  const lashes: Finish = { rough: 0.6, color: new THREE.Color('#120C10') };
  const spark: Finish = { rough: 1, glow: 3 };
  const browShape = of('brow')!;
  const eyes: THREE.Object3D[] = [];
  const lids: THREE.Object3D[] = [];
  const sparks: THREE.Object3D[] = [];
  const brows: THREE.Object3D[] = [];
  for (const s of bust ? [] : [1, -1]) {
    // Everything of the other side is the same thing in a mirror.
    const half = new THREE.Group();
    half.scale.z = s;
    face.add(half);
    const eye = add(ballShape, wet, half)!;
    eye.position.set(...marks.eye);
    eyes.push(eye);
    const lid = new THREE.Group();
    lid.position.set(...marks.eye);
    half.add(lid);
    add(lidShape, lidSkin, lid);
    if (marks.lash) add(new THREE.TorusGeometry(marks.eyeR * 1.09, 0.0125, 6, 22, Math.PI * 1.1).rotateX(Math.PI / 2).rotateY(Math.PI * 0.55), lashes, lid);
    lids.push(lid);
    const dot = add(new THREE.SphereGeometry(0.021, 10, 8), spark, half)!;
    dot.position.set(marks.eye[0] + marks.eyeR * 0.86, marks.eye[1] + marks.eyeR * 0.42, marks.eye[2] + marks.eyeR * 0.26 * s);
    sparks.push(dot);
    const brow = add(browShape, hair, half)!;
    brow.position.set(...marks.brow);
    brows.push(brow);
  }

  // The mouth: only its own corners move.
  const lips: { i: number; p: MouthPlace }[] = [];
  const skinAt = skinShape.attributes.position!;
  for (let i = 0; i < (bust ? 0 : skinAt.count); i += 1) { const p = mouthPlace(skinAt.getX(i), skinAt.getY(i), skinAt.getZ(i), marks.mouth); if (p) lips.push({ i: i + skinAtFirst, p }); }
  let corners: THREE.BufferAttribute | null = null;
  const [lipA, lipB] = [lips[0]?.i ?? 0, (lips[lips.length - 1]?.i ?? 0) + 1];
  let mouthNow = { open: 1, smile: 0 };
  const mouth = (open: number, smile: number) => {
    if (Math.abs(open - mouthNow.open) < 0.015 && Math.abs(smile - mouthNow.smile) < 0.015) return;
    if (!corners || bust) return;
    mouthNow = { open, smile };
    for (const { i, p } of lips) mouthAt(p, open, smile, corners.array as Float32Array, i * 3);
    // only the mouth's part of the figure is sent
    corners.clearUpdateRanges();
    corners.addUpdateRange(lipA * 3, (lipB - lipA) * 3);
    corners.needsUpdate = true;
  };

  /* ------------------------------------------------ ice, fire, the arrow of my own figure */
  const ice = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1).scale(0.86, 1.05, 0.8), new THREE.MeshPhysicalMaterial({ color: '#A9E4FF', transparent: true, opacity: 0.42, roughness: 0.08, clearcoat: 1, envMapIntensity: 1.6, depthWrite: false, flatShading: true }));
  ice.position.y = 0.84;
  ice.visible = false;
  root.add(ice);
  const arrow = whole.add(new THREE.ConeGeometry(0.13, 0.22, 4), { rough: 1, glow: 3, color: new THREE.Color(SHIRT[look.shirt] ?? '#FFFFFF') }, root);
  arrow.rotation.x = Math.PI;
  const top = (HAT[look.head] ?? 0) + 1.86;
  const warm = new THREE.Color('#FF5A10');
  let [stride, joy, grim, blink, grown, land, was] = [0, 0, 0, 2, 1, 0, 0];
  // What the body is doing, as shares that grow and fade: in the air, kicking, glad; and its own speed. Nothing jumps from one pose to another.
  let [fly, shot, low, glad, drift] = [0, 0, 0, 0, 0];
  /** The arm nearer to the camera holds something up. */
  let up = 0;
  let feel = { open: 0, smile: 0.2, angry: marks.angry, lift: 0 };
  trunk.rotation.y = side === 1 ? -0.18 : Math.PI + 0.18;

  if (bust) { bust.root.scale.setScalar(BUST.size); bust.root.position.set(BUST.x, BUST.y, 0); bust.root.rotation.order = 'YXZ'; bust.root.rotation.y = Math.PI / 2 - BUST.turn * side; face.add(bust.root); }
  const mesh = whole.build(root);
  corners = mesh.geometry.attributes.position as THREE.BufferAttribute;

  return {
    /** Where the figure stands, and everything of it that is drawn. */
    root, mesh,
    mood(happy: boolean) { if (happy) joy = 2.4; else grim = 2.4; },
    update(m: Man, x: number, y: number, vx: number, ball: { x: number; y: number }, dt: number, time: number, own: boolean, motion: boolean, holds = false) {
      root.position.set(x, y, 0);
      const air = y > 0.02;
      if (!air && was > 0.12) land = 1;
      was = y;
      land = Math.max(0, land - dt * 5);
      grown += (headSize(m) / HEAD - grown) * Math.min(1, dt * 8);
      drift = ease(drift, vx, 13, dt);
      fly = ease(fly, air ? 1 : 0, air ? 13 : 17, dt);
      glad = ease(glad, joy > 0 ? 1 : 0, 9, dt);
      const run = Math.min(1, Math.abs(drift) / 4);
      stride += dt * vx * side * 3.2;
      const bob = (1 - fly) * Math.abs(Math.sin(stride)) * 0.05 * run;
      const idle = motion ? Math.sin(time * 2.6 + side) * 0.012 : 0;
      // Squash on landing, stretch in the air.
      const soft = motion ? land * 0.09 * Math.sin(land * 3) : 0;
      head.scale.set(grown * (1 + soft), grown * (1 - soft), grown * (1 + soft));
      head.position.y = NECK + (grown - 1) * 0.45 + bob + idle - soft * 0.5 + (motion ? glad * Math.abs(Math.sin(time * 9)) * 0.1 : 0);
      if (m.kick > 0) low = ease(low, m.flat === 1 ? 1 : 0, 40, dt);
      const by = (high: number, flat: number) => high + (flat - high) * low;
      // the shot goes out at once and comes back in its own time
      const kicks = m.kick > 0 ? Math.sin(Math.min(1, m.kick / KICK) * Math.PI) : 0;
      shot = ease(shot, kicks, kicks > shot ? 45 : 16, dt);
      const kick = shot;
      head.rotation.z = -drift * 0.035 + fly * Math.sin(time * 9) * 0.03 + side * kick * by(0.14, -0.08);
      trunk.rotation.z = -drift * 0.03 + side * kick * by(0.22, 0.06);
      const swing = Math.sin(stride) * 0.85 * run;
      // The low shot sweeps along the grass, the high one lifts the whole leg.
      const stands = 1 - Math.min(1, kick * 1.6);
      legs[0]!.rotation.z = kick * by(1.75, 0.95) + stands * (swing * (1 - fly) + 0.55 * fly);
      legs[0]!.position.x = kick * by(0.12, 0.2);
      legs[1]!.rotation.z = -0.25 * kick + stands * (-swing * (1 - fly) - 0.4 * fly);
      arms.forEach((a, i) => {
        const s = i ? -1 : 1;
        a.rotation.z = s * -swing * 0.8 - kick * 0.5 * s;
        up = i === 0 ? ease(up, holds ? 1 : 0, 12, dt) : up;
        a.rotation.x = -s * (glad * (2.5 + (motion ? Math.sin(time * 14) * 0.25 : 0)) + (i === 0 ? up * 2.1 : 0) + (1 - glad) * (0.42 + fly * 0.75 + kick * 0.5));
      });

      // The eyes follow the ball.
      const ex = (ball.x - x) * side;
      const ey = ball.y - (y + NECK);
      const yaw = Math.max(-0.42, Math.min(0.5, ex < 0 ? -0.42 : 0.46 * Math.min(1, ex / 1.5)));
      const pitch = Math.max(-0.42, Math.min(0.42, Math.atan2(ey, Math.max(0.6, Math.abs(ex)))));
      eyes.forEach((e, i) => { e.rotation.set(0, yaw * side * (i ? -1 : 1), pitch); });
      blink -= dt;
      if (blink < 0) blink = 1.8 + Math.random() * 3;
      const angry = m.hot > 0 || m.kick > 0;
      const want = joy > 0 ? { open: 1.45, smile: 1, angry: -0.08, lift: 0.035 } : grim > 0 ? { open: 0.12, smile: -1, angry: -0.32, lift: 0.01 } : m.ice > 0 ? { open: 0.8, smile: -0.6, angry: -0.3, lift: 0.03 }
        : angry ? { open: 0.9, smile: -0.2, angry: marks.angry + 0.22, lift: -0.02 } : air ? { open: 0.55, smile: 0.1, angry: marks.angry * 0.5, lift: 0.015 } : { open: 0, smile: 0.75, angry: marks.angry, lift: 0 };
      if (bust) {
        // painted eyes do not turn: the head itself follows the ball
        bust.root.rotation.x = ease(bust.root.rotation.x, -pitch * 0.55, 10, dt);
        bust.root.rotation.y = ease(bust.root.rotation.y, Math.PI / 2 + (yaw * 0.35 - BUST.turn) * side, 10, dt);
        bust.mood(joy > 0 ? FACE.glad : grim > 0 ? FACE.sad : m.ice > 0 ? FACE.cold : angry ? FACE.angry : air ? FACE.air : FACE.calm);
        bust.update(dt, time);
      }
      const k = Math.min(1, dt * 14);
      feel = { open: feel.open + (want.open - feel.open) * k, smile: feel.smile + (want.smile - feel.smile) * k, angry: feel.angry + (want.angry - feel.angry) * k, lift: feel.lift + (want.lift - feel.lift) * k };
      mouth(feel.open, feel.smile);
      // 0 = the lid covers the upper half of the eye.
      const openLid = blink < 0.11 ? -0.55 : 0.5 + pitch * 0.45 + feel.lift * 5 - Math.max(0, feel.angry) * 0.8;
      for (const l of lids) l.rotation.set(feel.angry * -0.7, 0, openLid);
      for (const q of sparks) q.scale.setScalar(openLid > 0.36 ? 1 : 1e-4);
      for (const b of brows) { b.rotation.x = -feel.angry * 1.3; b.position.y = marks.brow[1] + feel.lift - Math.max(0, feel.angry) * 0.05; }
      joy = Math.max(0, joy - dt);
      grim = Math.max(0, grim - dt);
      ice.visible = m.ice > 0;
      if (ice.visible) ice.rotation.z = m.ice < 40 && motion ? Math.sin(time * 60) * 0.02 : 0;
      whole.hot[0].copy(warm).multiplyScalar(m.hot > 0 ? 0.2 + 0.12 * Math.sin(time * 12) : 0);
      bust?.glow(whole.hot[0]);
      whole.hot[1].copy(warm).multiplyScalar(m.hot > 0 ? 0.55 + 0.25 * Math.sin(time * 12) : 0);
      arrow.scale.setScalar(own ? 1 : 1e-4);
      arrow.position.y = top + (grown - 1) * 1.1 + (motion ? Math.sin(time * 4) * 0.05 : 0);
      arrow.rotation.y = time * 2;
    },
  };
}
