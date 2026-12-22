import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { loadPicture } from '../../../kit/stage/assets';
import { createConfetti } from '../../../kit/stage/confetti';
import { drawn, skyPicture } from '../../../kit/stage/pictures';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { createShadows, disposeScene, lightStudio, spotTexture } from '../../../kit/stage/studio';
import { BALL, GLASS, HAND_Y, RING, RING_Y, launch, placeOf, ringX, step, type Aid, type Bang, type Flight, type Spot, type Throw } from '../engine/physics';

/* eslint-disable @typescript-eslint/no-require-imports */
const PARQUET = require('../../../../../../assets/games/textures/parquet.jpg') as number;
const FELT = require('../../../../../../assets/games/textures/felt.jpg') as number;

interface Court { top: string; low: string; floor: string; wood: boolean; key: string; line: string; glow: number; power: number; light: string; rim: string; frame: string; place: 'hall' | 'street' | 'neon' }
const COURTS: Readonly<Record<string, Court>> = {
  arena: { top: '#07080F', low: '#1E1B33', floor: '#E3A86A', wood: true, key: '#8E1F12', line: '#FFFFFF', glow: 0.42, power: 2.1, light: '#FFF3DD', rim: '#FF8A4C', frame: '#1C2030', place: 'hall' },
  street: { top: '#3A4C9A', low: '#FF9E6B', floor: '#5C6C7C', wood: false, key: '#2D6A8E', line: '#F5F1E4', glow: 0.35, power: 2.1, light: '#FFC58F', rim: '#8FB4FF', frame: '#3D454F', place: 'street' },
  neon: { top: '#05030F', low: '#2A0F4F', floor: '#181332', wood: false, key: '#23104A', line: '#33F0FF', glow: 0.3, power: 1.5, light: '#C9B8FF', rim: '#FF3DD0', frame: '#120C28', place: 'neon' },
};
const SKINS: Readonly<Record<string, readonly [string, string]>> = { classic: ['#D9662B', '#1B120C'], tricolor: ['#F4F1EA', '#1B2A5A'], neon: ['#2BF0A8', '#0B2A44'] };
const GOLD = '#FFC93A';
const FANS = ['#E4572E', '#F3A712', '#29A19C', '#3C6FD8', '#C94F9B', '#E9E4D8', '#7CB518'];

export interface HoopsStyle { court: string; ball: string; net: string; motion: boolean; trail: boolean; guide: boolean; colors: readonly string[]; me: number }
export interface HoopsScene extends StageScene {
  rack(spot: Spot, moving: boolean, aid: Aid): void;
  /** A throw leaves a hand. `late` = seconds that are already over; `gold`, `fire`: how it looks. */
  shoot(who: number, ball: number, w: Throw, late: number, gold: boolean, fire: boolean): void;
  /** Balls left on my rack; null = I only watch. `fire`: the next one burns. */
  hold(left: number | null, fire: boolean): void;
  flying(who?: number): boolean;
  cheer(strong: boolean): void;
}

interface Ghost { who: number; ball: number; mesh: THREE.Mesh; f: Flight | null; w: Throw | null; clock: number; heard: number; done: boolean; fire: boolean; fade: number }

export async function buildHoops(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: HoopsStyle, on: { clock(): number; bang(b: Bang, mine: boolean): void; end(who: number, ball: number): void; power(p: number | null, side: number): void; shoot(side: number, power: number): void }): Promise<HoopsScene> {
  const court = COURTS[style.court] ?? COURTS.arena!;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 90);
  const freeLight = lightStudio(renderer, scene, { background: court.low, key: court.light, rim: court.rim, sky: court.light, ground: court.floor, glow: court.glow, keyPower: court.power }, quality.reflections);
  const heaven = skyPicture(court.top, court.low);
  scene.background = heaven;
  scene.fog = new THREE.Fog(new THREE.Color(court.low), 18, 46);
  const [parquet, felt] = await Promise.all([loadPicture(PARQUET, { repeat: 9 }), loadPicture(FELT, { repeat: 14 })]);
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  const none = new THREE.Matrix4().makeScale(0, 0, 0);
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D = scene): THREE.Mesh => { const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); to.add(mesh); return mesh; };

  /* ------------------------------------------------ the court */
  const ground = new THREE.MeshStandardMaterial({ map: court.wood ? parquet : felt, color: court.floor, roughness: court.wood ? 0.32 : 0.9, envMapIntensity: court.wood ? 0.9 : 0.3 });
  add(new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2), ground, 0, 0, 6);
  const glowing = court.place === 'neon';
  const white = glowing ? new THREE.MeshBasicMaterial({ color: court.line }) : new THREE.MeshStandardMaterial({ color: court.line, roughness: 0.6, envMapIntensity: 0.4 });
  const flat = (w: number, d: number, x: number, z: number, m: THREE.Material = white, y = 0.006) => add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m, x, y, z);
  // Everything is measured from under the ring; the end line lies 1.2 m behind it.
  flat(4.9, 5.8, 0, 1.7, new THREE.MeshStandardMaterial({ color: court.key, roughness: 0.5, envMapIntensity: 0.6, transparent: true, opacity: 0.86 }), 0.004);
  for (const x of [-2.45, 2.45]) flat(0.06, 5.8, x, 1.7);
  flat(4.96, 0.06, 0, 4.6);
  flat(15, 0.08, 0, -1.2);
  for (const x of [-7.5, 7.5]) flat(0.08, 15, x, 6.3);
  add(new THREE.RingGeometry(1.77, 1.83, 48).rotateX(-Math.PI / 2), white, 0, 0.007, 4.6);
  add(new THREE.RingGeometry(1.22, 1.27, 40, 1, Math.PI, Math.PI).rotateX(-Math.PI / 2), white, 0, 0.007, 0);
  add(new THREE.RingGeometry(6.72, 6.79, 90, 1, Math.PI, Math.PI).rotateX(-Math.PI / 2), white, 0, 0.007, 0);
  if (glowing) for (const r of [2.6, 4.2, 9.2]) add(new THREE.RingGeometry(r, r + 0.03, 80, 1, Math.PI, Math.PI).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#FF3DD0', transparent: true, opacity: 0.55 }), 0, 0.006, 0);

  /* ------------------------------------------------ the hoop */
  const hoop = new THREE.Group();
  scene.add(hoop);
  const frame = new THREE.MeshStandardMaterial({ color: court.frame, roughness: 0.45, metalness: 0.5, envMapIntensity: 0.9 });
  const pad = new THREE.MeshStandardMaterial({ color: court.key, roughness: 0.7 });
  add(new RoundedBoxGeometry(0.34, 2.6, 0.34, 3, 0.08), pad, 0, 1.3, -1.75);
  add(new THREE.BoxGeometry(0.2, 1.1, 0.2), frame, 0, 3, -1.75);
  add(new RoundedBoxGeometry(1.3, 0.35, 1.5, 3, 0.08), frame, 0, 0.17, -2.1);
  // The arm belongs to the board, so a swinging hoop slides on a rail.
  add(new THREE.BoxGeometry(0.12, 0.12, 1.25), frame, 0, 3.42, -1.05, hoop).rotation.x = 0.12;
  add(new THREE.BoxGeometry(2.6, 0.1, 0.12), frame, 0, 3.5, -1.68);
  const glass = new THREE.MeshPhysicalMaterial({ color: '#DDEBFF', transparent: true, opacity: 0.24, roughness: 0.05, metalness: 0, envMapIntensity: 1.4, depthWrite: false });
  const [gw, gh, gy, gz] = [GLASS.w * 2, GLASS.y1 - GLASS.y0, (GLASS.y0 + GLASS.y1) / 2, GLASS.z - GLASS.thick / 2];
  add(new THREE.BoxGeometry(gw, gh, GLASS.thick), glass, 0, gy, gz, hoop);
  const edge = glowing ? new THREE.MeshBasicMaterial({ color: '#33F0FF' }) : new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.4 });
  for (const y of [GLASS.y0, GLASS.y1]) add(new THREE.BoxGeometry(gw + 0.05, 0.05, GLASS.thick + 0.02), edge, 0, y, gz, hoop);
  for (const x of [-GLASS.w, GLASS.w]) add(new THREE.BoxGeometry(0.05, gh, GLASS.thick + 0.02), edge, x, gy, gz, hoop);
  const mark = new THREE.MeshBasicMaterial({ color: glowing ? '#FF3DD0' : '#FF5A36' });
  for (const y of [3.13, 3.58]) add(new THREE.BoxGeometry(0.62, 0.045, 0.01), mark, 0, y, GLASS.z + 0.008, hoop);
  for (const x of [-0.29, 0.29]) add(new THREE.BoxGeometry(0.045, 0.45, 0.01), mark, x, 3.355, GLASS.z + 0.008, hoop);
  const iron = new THREE.MeshStandardMaterial({ color: '#FF5B22', roughness: 0.3, metalness: 0.35, emissive: '#FF4A10', emissiveIntensity: glowing ? 0.9 : 0.22 });
  const rim = add(new THREE.TorusGeometry(RING, 0.016, 10, 44).rotateX(Math.PI / 2), iron, 0, RING_Y, 0, hoop);
  add(new THREE.BoxGeometry(0.2, 0.03, 0.16), iron, 0, RING_Y - 0.01, GLASS.z + 0.08, hoop);
  // The net: a sleeve that narrows, with a net of cords drawn on it.
  const cords = drawn(64, 64, (x, y) => { const a = Math.min((x + y) % 32, 32 - ((x + y) % 32)); const b = Math.min((x - y + 64) % 32, 32 - ((x - y + 64) % 32)); const d = Math.min(a, b); return [255, 255, 255, d < 2.6 ? 255 : d < 4 ? 120 : 0]; });
  cords.repeat.set(5, 2);
  const NET: Readonly<Record<string, string>> = { white: '#FFFFFF', chain: '#C8D2DE', color: '#FF7A3D' };
  const netShape = new THREE.CylinderGeometry(RING, RING * 0.56, 0.44, 28, 8, true);
  const netRest = Float32Array.from(netShape.attributes.position!.array);
  const net = add(netShape, style.net === 'chain' ? new THREE.MeshStandardMaterial({ map: cords, color: NET.chain, metalness: 0.9, roughness: 0.25, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide }) : new THREE.MeshBasicMaterial({ map: cords, color: NET[style.net] ?? NET.white, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide }), 0, RING_Y - 0.225, 0, hoop);
  let swish = 0;
  let shake = 0;

  /* ------------------------------------------------ around it */
  let fans: THREE.InstancedMesh | null = null;
  let heads: THREE.InstancedMesh | null = null;
  const seats: { x: number; y: number; z: number; s: number; phase: number }[] = [];
  let seed = 11;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const spots: THREE.Mesh[] = [];
  const lamp = spotTexture(64, 1.2);
  if (court.place === 'hall') {
    const step1 = new THREE.MeshStandardMaterial({ color: '#23233A', roughness: 0.9 });
    const rows = quality.detail < 1 ? 4 : 6;
    for (let r = 0; r < rows; r += 1) {
      add(new THREE.BoxGeometry(26, 0.6 + r * 0.6, 1.2), step1, 0, (0.6 + r * 0.6) / 2, -5 - r * 1.2);
      for (const k of [-1, 1]) add(new THREE.BoxGeometry(1.2, 0.6 + r * 0.6, 18), step1, k * (10.5 + r * 1.2), (0.6 + r * 0.6) / 2, 4);
      for (let i = 0; i < 26; i += 1) if (rand() < 0.86) seats.push({ x: -12.5 + i + rand() * 0.3, y: 0.6 + r * 0.6, z: -5 - r * 1.2, s: 0.85 + rand() * 0.3, phase: rand() * 6.3 });
      for (const k of [-1, 1]) for (let i = 0; i < 13; i += 1) if (rand() < 0.8) seats.push({ x: k * (10.5 + r * 1.2), y: 0.6 + r * 0.6, z: -4 + i + rand() * 0.3, s: 0.85 + rand() * 0.3, phase: rand() * 6.3 });
    }
    fans = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.26, 0.4, 3, 8), new THREE.MeshStandardMaterial({ roughness: 0.85, envMapIntensity: 0.3 }), seats.length);
    heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 9, 7), new THREE.MeshStandardMaterial({ roughness: 0.8, envMapIntensity: 0.3 }), seats.length);
    seats.forEach((_, i) => { fans!.setColorAt(i, c.set(FANS[Math.floor(rand() * FANS.length)]!).multiplyScalar(0.42)); heads!.setColorAt(i, c.set(['#F0C8A0', '#C98D62', '#8D5A3B', '#E8B58A'][Math.floor(rand() * 4)]!).multiplyScalar(0.5)); });
    scene.add(fans, heads);
    // The board along the end line and the lamps under the roof.
    add(new THREE.BoxGeometry(14, 0.7, 0.12), new THREE.MeshBasicMaterial({ color: '#E8431F' }), 0, 0.42, -3.7);
    for (let i = 0; i < 9; i += 1) add(new THREE.BoxGeometry(0.9, 0.34, 0.02), new THREE.MeshBasicMaterial({ color: i % 2 ? '#FFD23F' : '#FFFFFF' }), -6 + i * 1.5, 0.42, -3.63);
    for (const x of [-7.5, -2.5, 2.5, 7.5]) { const m = add(new THREE.PlaneGeometry(4.2, 4.2), new THREE.MeshBasicMaterial({ map: lamp, color: '#FFE7BD', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), x, 9.4, -9); spots.push(m); }
  } else {
    // A town behind the fence, windows lit.
    const night = court.place === 'neon';
    const windows = drawn(32, 64, (x, y) => { const on1 = x % 8 > 1 && x % 8 < 6 && y % 8 > 2 && y % 8 < 7; const lit = on1 && ((Math.floor(x / 8) * 7 + Math.floor(y / 8) * 13) % 5) < (night ? 3 : 2); return lit ? (night ? [90, 240, 255, 255] : [255, 214, 140, 255]) : night ? [26, 18, 56, 255] : [78, 70, 104, 255]; });
    const wall = new THREE.MeshBasicMaterial({ map: windows });
    for (let i = 0; i < 16; i += 1) {
      const [w, h, z] = [2.2 + rand() * 2, 4 + rand() * 9, -13 - rand() * 7];
      const g = new THREE.BoxGeometry(w, h, 2);
      const uv = g.attributes.uv!;
      for (let k = 0; k < uv.count; k += 1) uv.setXY(k, uv.getX(k) * Math.round(w / 1.6), uv.getY(k) * Math.round(h / 3.4));
      add(g, wall, -17 + i * 2.3 + rand(), h / 2 - 0.3, z);
    }
    const mesh = drawn(32, 32, (x, y) => { const a = Math.min((x + y) % 16, 16 - ((x + y) % 16)); const b = Math.min((x - y + 32) % 16, 16 - ((x - y + 32) % 16)); return [255, 255, 255, Math.min(a, b) < 1.4 ? 190 : 0]; });
    mesh.repeat.set(60, 10);
    add(new THREE.PlaneGeometry(24, 4), new THREE.MeshBasicMaterial({ map: mesh, color: night ? '#7A4DFF' : '#8C97A5', transparent: true, depthWrite: false }), 0, 2, -4.4);
    for (let i = 0; i <= 8; i += 1) add(new THREE.CylinderGeometry(0.05, 0.05, 4.1, 8), night ? new THREE.MeshBasicMaterial({ color: '#FF3DD0' }) : frame, -12 + i * 3, 2.05, -4.4);
    for (const x of [-6.6, 6.6]) {
      add(new THREE.CylinderGeometry(0.07, 0.1, 6.6, 10), frame, x, 3.3, -3.9);
      add(new RoundedBoxGeometry(1, 0.16, 0.5, 2, 0.06), new THREE.MeshBasicMaterial({ color: night ? '#33F0FF' : '#FFE7B0' }), x, 6.6, -3.7);
      spots.push(add(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: lamp, color: night ? '#33F0FF' : '#FFD08A', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), x, 6.6, -3.4));
    }
  }

  /* ------------------------------------------------ balls */
  const skin = (base: string, seam: string, tri: boolean) => {
    const [a, b, r] = [new THREE.Color(base).convertLinearToSRGB(), new THREE.Color(seam).convertLinearToSRGB(), new THREE.Color('#D8322B').convertLinearToSRGB()];
    return drawn(192, 96, (x, y) => {
      const [u, v] = [(x / 192) * Math.PI * 2, (y / 96) * Math.PI];
      const [px, py, pz] = [Math.cos(u) * Math.sin(v), Math.cos(v), Math.sin(u) * Math.sin(v)];
      const curve = Math.abs(px) - (0.62 - 0.42 * pz * pz);
      const line = Math.min(Math.abs(py), Math.abs(pz), Math.abs(curve) * 0.9);
      const grain = 1 + (Math.sin(x * 2.1) * Math.sin(y * 2.3)) * 0.06;
      const q = line < 0.028 ? b : tri && curve > 0 ? r : tri && py > 0 ? b : a;
      return [Math.min(255, q.r * 255 * grain), Math.min(255, q.g * 255 * grain), Math.min(255, q.b * 255 * grain), 255];
    });
  };
  const [base, seam] = SKINS[style.ball] ?? SKINS.classic!;
  const shape = new THREE.SphereGeometry(BALL, quality.detail < 1 ? 20 : 32, quality.detail < 1 ? 14 : 22);
  const plain = new THREE.MeshStandardMaterial({ map: skin(base, seam, style.ball === 'tricolor'), roughness: 0.62, envMapIntensity: 0.6, emissive: style.ball === 'neon' ? '#0E7A58' : '#000000' });
  const gold = new THREE.MeshStandardMaterial({ map: skin(GOLD, '#6B4300', false), roughness: 0.25, metalness: 0.45, envMapIntensity: 1.3, emissive: '#7A4B00', emissiveIntensity: 0.35 });
  const others = style.colors.map((x) => new THREE.MeshStandardMaterial({ color: x, roughness: 0.5, transparent: true, opacity: 0.5, depthWrite: false }));
  const pool: Ghost[] = Array.from({ length: 16 }, () => { const mesh = new THREE.Mesh(shape, plain); mesh.visible = false; scene.add(mesh); return { who: 0, ball: 0, mesh, f: null, w: null, clock: 0, heard: 0, done: false, fire: false, fade: 0 }; });
  const hand = new THREE.Mesh(shape, plain);
  hand.visible = false;
  scene.add(hand);
  // The cart with the balls that are still to come.
  const cart = new THREE.Group();
  scene.add(cart);
  const chrome = new THREE.MeshStandardMaterial({ color: '#C7D0DC', metalness: 0.85, roughness: 0.25 });
  for (const y of [0.62, 0.95]) for (const z of [-0.1, 0.1]) { const bar = add(new THREE.CylinderGeometry(0.014, 0.014, 1.5, 8).rotateZ(Math.PI / 2), chrome, 0, y, z, cart); bar.castShadow = false; }
  for (const x of [-0.74, 0.74]) for (const z of [-0.12, 0.12]) add(new THREE.CylinderGeometry(0.018, 0.018, 1.02, 8), chrome, x, 0.5, z, cart);
  const waiting = Array.from({ length: 4 }, (_, i) => add(shape, plain, -0.52 + i * 0.34, 1.05, 0, cart));
  const shadows = createShadows(18, 0.5);
  scene.add(shadows.mesh);

  const MANY = 90;
  const sparks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: lamp, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), MANY);
  sparks.frustumCulled = false;
  scene.add(sparks);
  const trail: { x: number; y: number; z: number; age: number; hot: boolean; tone: string }[] = [];
  const DOTS = 14;
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.85 }), DOTS);
  dots.frustumCulled = false;
  dots.visible = false;
  scene.add(dots);
  const confetti = createConfetti(['#FF5B22', '#FFD23F', '#FFFFFF', '#33C6FF', '#FF3DD0']);
  scene.add(confetti.mesh);

  /* ------------------------------------------------ play */
  let spot: Spot | null = null;
  let moving = false;
  let aid: Aid = 'normal';
  let left: number | null = null;
  let hot = false;
  let aspect = 0.6;
  let time = 0;
  let clock = 0;
  let dirty = true;
  let excited = 0;
  let fresh = true;
  let handUp = 1;
  let drag: { x: number; y: number; power: number; side: number } | null = null;
  const eye = new THREE.Vector3(0, 3, 8);
  const goal = new THREE.Vector3();
  const look = new THREE.Vector3(0, 2.4, 0);
  const spin = new THREE.Quaternion();
  const axis = new THREE.Vector3();

  const aim = (at: THREE.Vector2) => {
    if (!drag) return;
    const [dx, dy] = [(at.x - drag.x) * aspect, at.y - drag.y];
    if (dy < 0.04) { drag.power = 0; drag.side = 0; on.power(null, 0); return; }
    // A finger's way of a quarter of the picture is just right.
    drag.power = Math.round(Math.min(1000, Math.max(1, (dy / 0.5) * 500)));
    const turn = Math.atan2(dx, dy);
    drag.side = Math.round(Math.max(-1000, Math.min(1000, (Math.sign(turn) * Math.max(0, Math.abs(turn) - 0.025) * 0.6 / 0.3) * 1000)));
    on.power(drag.power, drag.side);
  };

  return {
    scene, camera,
    resize(w, h) { aspect = w / Math.max(1, h); fresh = true; },
    rack(s, m, a) {
      spot = s; moving = m; aid = a;
      for (const g of pool) { g.f = null; g.mesh.visible = false; }
      trail.length = 0;
      dirty = true;
    },
    hold(n, fire) { if (n !== left) handUp = 0; left = n; hot = fire; dirty = true; },
    flying: (who) => pool.some((g) => g.f && !g.done && (who === undefined || g.who === who)),
    cheer(strong) { excited = Math.max(excited, strong ? 2.6 : 1.1); if (strong && style.motion) confetti.burst(0, 3.4, 0.6, 0.1, 5); dirty = true; },
    shoot(who, ball, w, late, isGold, fire) {
      if (!spot) return;
      const g = pool.find((x) => !x.f) ?? pool.reduce((a, x) => (x.clock > a.clock ? x : a));
      const mine = who === style.me;
      Object.assign(g, { who, ball, f: launch(spot, w, aid, moving), w, clock: Math.max(0, late), heard: 0, done: false, fire, fade: 0 });
      g.mesh.material = isGold && mine ? gold : mine ? plain : others[who]!;
      g.mesh.visible = true;
      dirty = true;
    },
    grab: {
      start(at) { if (left === null || left <= 0 || !spot) return false; drag = { x: at.x, y: at.y, power: 0, side: 0 }; dirty = true; return true; },
      move(at) { aim(at); dirty = true; },
      end(at) {
        aim(at);
        const d = drag;
        drag = null;
        on.power(null, 0);
        dirty = true;
        if (d && d.power > 60) on.shoot(d.side, d.power);
      },
    },
    update(dt) {
      if (!spot) return false;
      time += dt;
      let more = dirty;
      dirty = false;
      const real = on.clock() / 1000;
      clock += dt;
      if (Math.abs(real - clock) > 0.6) clock = real; else clock += (real - clock) * Math.min(1, dt * 2);
      const cx = ringX(moving, clock);
      if (Math.abs(hoop.position.x - cx) > 1e-5) { hoop.position.x = cx; more = true; }

      for (const g of pool) {
        if (!g.f || !g.w) continue;
        more = true;
        g.clock += dt;
        let alive = true;
        const mine = g.who === style.me;
        while (alive && g.f.t < g.clock) alive = step(g.f, g.w, moving);
        for (; g.heard < g.f.bangs.length; g.heard += 1) {
          const b = g.f.bangs[g.heard]!;
          on.bang(b, mine);
          if (b.kind === 'net') swish = 1;
          if (b.kind === 'rim' || b.kind === 'board') shake = Math.min(1, b.speed / 5);
        }
        if (!g.done && (g.f.in || g.f.floors > 0 || !alive)) { g.done = true; on.end(g.who, g.ball); }
        g.mesh.position.set(g.f.x, g.f.y, g.f.z);
        const v = Math.hypot(g.f.vx, g.f.vz);
        if (v > 0.05) { axis.set(-g.f.vz / v, 0, g.f.vx / v); g.mesh.quaternion.premultiply(spin.setFromAxisAngle(axis, -Math.min(9, 3 + v) * dt)); }
        if (g.f.floors > 1) g.fade += dt * 2.5;
        g.mesh.scale.setScalar(Math.max(0.001, 1 - g.fade));
        if (style.trail && !g.done && (mine || quality.detail >= 1)) { trail.push({ x: g.f.x, y: g.f.y, z: g.f.z, age: 0, hot: g.fire, tone: mine ? '#FFFFFF' : style.colors[g.who]! }); if (trail.length > MANY) trail.shift(); }
        if (!alive || g.fade >= 1) { g.f = null; g.mesh.visible = false; }
      }
      pool.forEach((g, i) => { if (g.f) shadows.set(i, g.f.x, 0.012, g.f.z, BALL * 1.8, Math.min(1.6, g.f.y * 0.35)); else shadows.hide(i); });

      // My ball and the cart.
      const p = placeOf(spot);
      const [fx, fz] = [p.x / spot.far, p.z / spot.far];
      cart.position.set(p.x - fx * 0.5 + fz * 0.95, 0, p.z - fz * 0.5 - fx * 0.95);
      cart.rotation.y = Math.atan2(fx, fz) + 0.5;
      waiting.forEach((m, i) => { m.visible = left === null || i < left - 1; m.material = i === 0 ? gold : plain; });
      shadows.set(16, cart.position.x, 0.011, cart.position.z, 0.9);
      hand.visible = left !== null && left > 0;
      if (hand.visible) {
        handUp = Math.min(1, handUp + dt * 5);
        hand.material = left === 1 ? gold : plain;
        const pull = drag ? Math.min(1, drag.power / 700) : 0;
        const breathe = style.motion ? Math.sin(time * 2.6) * 0.015 : 0;
        hand.position.set(p.x, HAND_Y - (1 - handUp) * 0.5 + breathe - pull * 0.12, p.z);
        hand.quaternion.setFromEuler(new THREE.Euler(0.4 + time * 0.25, 0.5, 0.2));
        if (style.motion) more = true;
        if (hot && style.motion && Math.random() < dt * 40) trail.push({ x: hand.position.x + (Math.random() - 0.5) * 0.16, y: hand.position.y + 0.08, z: hand.position.z + (Math.random() - 0.5) * 0.16, age: 0, hot: true, tone: '#FFFFFF' });
        shadows.set(17, p.x, 0.011, p.z, 0.22);
      } else shadows.hide(17);
      dots.visible = !!drag && drag.power > 0 && style.guide && hand.visible;
      if (dots.visible && drag) {
        const f = launch(spot, { side: drag.side, power: drag.power, t: Math.max(0, clock * 1000) }, aid, moving);
        for (let i = 0; i < DOTS; i += 1) { for (let k = 0; k < 9; k += 1) step(f, { side: 0, power: 0, t: 0 }, false); const s = 1 - (i / DOTS) * 0.6; o.position.set(f.x, f.y, f.z); o.rotation.set(0, 0, 0); o.scale.setScalar(s); o.updateMatrix(); dots.setMatrixAt(i, o.matrix); }
        dots.instanceMatrix.needsUpdate = true;
      }

      // The net swings when a ball goes through, the ring trembles when it is hit.
      if (swish > 0 || shake > 0) {
        more = true;
        const a = netShape.attributes.position!;
        for (let i = 0; i < a.count; i += 1) {
          const [x, y, z] = [netRest[i * 3]!, netRest[i * 3 + 1]!, netRest[i * 3 + 2]!];
          const deep = 0.5 - y / 0.44;
          const w = swish * deep;
          const wide = 1 + Math.sin(swish * 9 + deep * 4) * 0.32 * w;
          a.setXYZ(i, x * wide + Math.sin(time * 31) * 0.012 * shake * deep, y + Math.sin(swish * 12) * 0.11 * w, z * wide);
        }
        a.needsUpdate = true;
        rim.rotation.x = Math.sin(time * 60) * 0.03 * shake;
        swish = Math.max(0, swish - dt * 1.5);
        shake = Math.max(0, shake - dt * 3);
        if (swish === 0 && shake === 0) rim.rotation.x = 0;
      }
      void net;

      // Fans.
      if (fans && heads && (excited > 0 || fresh || style.motion)) {
        if (style.motion) more = true;
        excited = Math.max(0, excited - dt);
        const wild = Math.min(1, excited);
        for (let i = 0; i < seats.length; i += 1) {
          const q = seats[i]!;
          const up = Math.abs(Math.sin(time * (wild > 0 ? 8 : 1.6) + q.phase)) * (0.03 + wild * 0.32) * (style.motion ? 1 : 0);
          o.position.set(q.x, q.y + 0.42 * q.s + up, q.z); o.rotation.set(0, 0, Math.sin(time * 2 + q.phase) * 0.05); o.scale.setScalar(q.s); o.updateMatrix(); fans.setMatrixAt(i, o.matrix);
          o.position.y += 0.62 * q.s; o.updateMatrix(); heads.setMatrixAt(i, o.matrix);
        }
        fans.instanceMatrix.needsUpdate = true;
        heads.instanceMatrix.needsUpdate = true;
      }
      for (let i = 0; i < MANY; i += 1) {
        const q = trail[i];
        const span = q?.hot ? 0.55 : 0.35;
        if (!q || q.age > span) { sparks.setMatrixAt(i, none); continue; }
        q.age += dt;
        more = true;
        if (q.hot) q.y += dt * 0.5;
        const k = 1 - q.age / span;
        o.position.set(q.x, q.y, q.z); o.quaternion.copy(camera.quaternion); o.scale.setScalar((q.hot ? 0.42 : 0.2) * Math.max(0.01, k)); o.updateMatrix();
        sparks.setMatrixAt(i, o.matrix);
        sparks.setColorAt(i, q.hot ? c.setRGB(1, 0.35 + 0.4 * k, 0.05).multiplyScalar(0.9) : c.set(q.tone).multiplyScalar(0.35 * k));
      }
      while (trail.length && trail[0]!.age > 0.6) trail.shift();
      sparks.instanceMatrix.needsUpdate = true;
      if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
      more = confetti.step(dt, 7) || more;

      // The camera stands behind the thrower and walks over to the next rack.
      const back = 2.15;
      goal.set(p.x + fx * back, 3.02, p.z + fz * back);
      const k = fresh || !style.motion ? 1 : 1 - Math.exp(-dt * 3.2);
      const way = eye.distanceTo(goal);
      eye.lerp(goal, k);
      if (way > 0.004) more = true;
      camera.fov = aspect > 0.75 ? 52 : 62;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      camera.position.copy(eye);
      // The ring in the upper half, the ball in the lower.
      const d = Math.hypot(eye.x, eye.z);
      look.set(0, 3.02 - d * 0.16, 0);
      camera.up.set(0, 1, 0);
      camera.lookAt(look);
      for (const m of spots) m.quaternion.copy(camera.quaternion);
      fresh = false;
      return more;
    },
    dispose() { freeLight(); shadows.dispose(); heaven.dispose(); lamp.dispose(); cords.dispose(); shape.dispose(); disposeScene(scene); },
  };
}
