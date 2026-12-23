import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { createConfetti } from '../../../kit/stage/confetti';
import { drawn, skyPicture } from '../../../kit/stage/pictures';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { joinStill, swarm } from '../../../kit/stage/still';
import { createShadows, disposeScene, lightStudio, spotTexture } from '../../../kit/stage/studio';
import { ALL, BALL, LANE, PIN, SPOTS, STEP, X_MAX, count, launch, resultOf, slopeOf, step, type Bang, type Oil, type Result, type Roll, type Throw } from '../engine/physics';
import { BALLS, HALLS, PINS } from '../skins';

import { readSwipe, type Trace } from './swipe';

export interface BowlingStyle { hall: string; ball: string; pins: string; motion: boolean; guide: boolean; follow: boolean; slow: boolean; /** Spin from the bend of the swipe (or from the buttons). */ bend: boolean; colors: readonly string[]; oil: Oil; rails: boolean }
export interface BowlingScene extends StageScene {
  /** The pins of a lane as they stand now (0 = mine). */
  deck(lane: number, mask: number): void;
  /** A new frame: every lane that lies still gets ten pins; the others when their ball is done. */
  frame(): void;
  roll(lane: number, w: Throw, mask: number, next: number, late: number): void;
  busy(lane: number): boolean;
  /** I may bowl now. */
  ready(on: boolean): void;
  spin(value: number): void;
  party(big: boolean): void;
}
interface Hooks { bang(b: Bang, mine: boolean): void; end(lane: number, r: Result): void; bowl(w: Throw): void; aim(power: number | null): void; machine(): void }

/** The lane is drawn shorter than it is, so the pins are not tiny on a phone. */
const SHORT = 0.62;
const NEAR = LANE.head + 0.7;
const far = (z: number): number => (z > NEAR ? z * SHORT : z - NEAR + NEAR * SHORT);
const HEAD = far(LANE.head);
const PITCH = 1.94;
/** Lanes of the players: mine in the middle, the others right and left of it. */
export const laneX = (lane: number): number => (lane % 2 ? 1 : -1) * Math.ceil(lane / 2) * PITCH;
const SWEEP = 1.5;

/** Outline of a pin: height, radius (USBC). */
const OUTLINE: readonly (readonly [number, number])[] = [[0, 0.0258], [0.004, 0.0275], [0.019, 0.036], [0.057, 0.0497], [0.086, 0.0573], [0.114, 0.0605], [0.149, 0.058], [0.184, 0.047], [0.219, 0.0314], [0.238, 0.025], [0.254, 0.0228], [0.276, 0.0237], [0.298, 0.0266], [0.321, 0.0306], [0.343, 0.0323], [0.362, 0.0272], [0.374, 0.0165], [0.381, 0]];
const smooth = (x: number): number => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

interface PinState { x: number; y: number; z: number; q: THREE.Quaternion; shown: boolean }
interface Lane { /** Something of it moved: write it again. */ stale: boolean; x: number; roll: Roll | null; mask: number; next: number; clock: number; heard: number; told: boolean; machine: number; pins: PinState[]; up: boolean[]; ball: THREE.Mesh; ghost: THREE.Mesh | null; fresh: boolean; late: number }

export async function buildBowling(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: BowlingStyle, on: Hooks): Promise<BowlingScene> {
  const hall = HALLS[style.hall] ?? HALLS.neon!;
  const rich = quality.detail >= 1;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 60);
  const freeLight = lightStudio(renderer, scene, { background: hall.top, key: hall.light, rim: hall.neon2, sky: hall.light, ground: hall.wood[1], glow: hall.glow, keyPower: hall.power }, quality.reflections);
  const heaven = skyPicture(hall.top, hall.low);
  scene.background = heaven;
  const mirror = new THREE.Group();
  mirror.scale.y = -1;
  if (rich) scene.add(mirror);
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D = scene): THREE.Mesh => { const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); to.add(mesh); return mesh; };
  /** Drawn in the room and once more upside down under the polished floor. */
  const both = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh[] => (rich ? [add(g, m, x, y, z), add(g, m, x, y, z, mirror)] : [add(g, m, x, y, z)]);
  const flat = (color: string) => new THREE.MeshBasicMaterial({ color });

  /* ------------------------------------------------ lanes */
  const LANES = rich ? 7 : 5;
  const [w1, w2] = hall.wood.map((h) => new THREE.Color(h).convertLinearToSRGB()) as [THREE.Color, THREE.Color];
  const boards = drawn(156, 128, (x, y) => {
    const b = Math.floor(x / 4);
    const joint = (y + b * 37) % 128;
    const tone = ((b * 7919) % 11) / 11 * 0.7 + (((b + Math.floor((y + b * 37) / 128)) * 104729) % 7) / 7 * 0.3;
    const grain = 1 + Math.sin(y * 0.35 + b * 2.1 + Math.sin(y * 0.07) * 3) * 0.025 + Math.sin(x * 3.1 + y * 1.7) * 0.012;
    const k = (x % 4 === 0 ? 0.82 : 1) * (joint === 0 ? 0.86 : 1) * grain;
    return [Math.min(255, (w1.r * tone + w2.r * (1 - tone)) * 255 * k), Math.min(255, (w1.g * tone + w2.g * (1 - tone)) * 255 * k), Math.min(255, (w1.b * tone + w2.b * (1 - tone)) * 255 * k), 255];
  });
  boards.anisotropy = 8;
  const end = far(LANE.deck);
  const long = -end;
  boards.repeat.set(1, 5);
  // Clear varnish over the boards: what stands on it shines through from below.
  const wood = new THREE.MeshStandardMaterial({ map: boards, roughness: 0.16, metalness: 0, envMapIntensity: 0.85, transparent: rich, opacity: rich ? 0.8 : 1 });
  const channel = new THREE.MeshStandardMaterial({ color: hall.gutter, roughness: 0.35, metalness: 0.4, envMapIntensity: 0.8 });
  const cap = new THREE.MeshStandardMaterial({ color: hall.gutter, roughness: 0.25, metalness: 0.2, envMapIntensity: 1 });
  const strip = flat(hall.neon);
  const strip2 = flat(hall.neon2);
  const top = new THREE.PlaneGeometry(LANE.half * 2, long).rotateX(-Math.PI / 2);
  const trough = new THREE.CylinderGeometry(LANE.gutter / 2, LANE.gutter / 2, long, 12, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2);
  channel.side = THREE.DoubleSide;
  const ridge = PITCH - LANE.half * 2 - LANE.gutter * 2;
  const ridgeShape = new RoundedBoxGeometry(ridge, 0.12, long, 2, 0.03);
  const tape = new THREE.BoxGeometry(0.022, 0.02, long);
  const lanesAt = Array.from({ length: LANES }, (_, i) => laneX(i));
  for (const x of lanesAt) {
    add(top, wood, x, 0, -long / 2).renderOrder = 2;
    for (const s of [-1, 1]) add(trough, channel, x + s * (LANE.half + LANE.gutter / 2), 0, -long / 2);
  }
  const edges = [...new Set(lanesAt.flatMap((x) => [x - PITCH / 2, x + PITCH / 2]).map((x) => Math.round(x * 1000) / 1000))];
  for (const [i, x] of edges.entries()) { add(ridgeShape, cap, x, 0.0, -long / 2); add(tape, i % 2 ? strip2 : strip, x, 0.066, -long / 2); }
  // The rails keep the ball in, when the room wants them.
  if (style.rails) { const rail = new THREE.MeshStandardMaterial({ color: hall.neon2, roughness: 0.4, metalness: 0.2, emissive: hall.neon2, emissiveIntensity: 0.25 }); for (const x of lanesAt) for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.035, 0.035, long - 0.4, 10).rotateX(Math.PI / 2), rail, x + s * (LANE.half + 0.15), 0.09, -long / 2); }
  // Dots and arrows to aim with.
  const ink = new THREE.MeshBasicMaterial({ color: '#2A120A', transparent: true, opacity: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const arrow = new THREE.BufferGeometry();
  arrow.setAttribute('position', new THREE.Float32BufferAttribute([-0.022, 0, 0.07, 0.022, 0, 0.07, 0, 0, -0.09], 3));
  const marks = new THREE.InstancedMesh(arrow, ink, LANES * 7);
  const dotsOn = new THREE.InstancedMesh(new THREE.CircleGeometry(0.011, 10).rotateX(-Math.PI / 2), ink, LANES * 10);
  const o = new THREE.Object3D();
  lanesAt.forEach((x, l) => {
    for (let i = -3; i <= 3; i += 1) { o.position.set(x + i * 0.133, 0.003, far(-4.9 + Math.abs(i) * 0.42)); o.updateMatrix(); marks.setMatrixAt(l * 7 + i + 3, o.matrix); }
    for (let i = 0; i < 10; i += 1) { o.position.set(x + (i < 5 ? -1 : 1) * (0.08 + (i % 5) * 0.08), 0.003, far(-2.1)); o.updateMatrix(); dotsOn.setMatrixAt(l * 10 + i, o.matrix); }
  });
  marks.renderOrder = 3; dotsOn.renderOrder = 3;
  marks.frustumCulled = false; dotsOn.frustumCulled = false;
  scene.add(marks, dotsOn);
  // The approach in front of the line.
  const floor = new THREE.MeshStandardMaterial({ color: hall.approach, map: boards.clone(), roughness: 0.2, envMapIntensity: 0.8, transparent: rich, opacity: rich ? 0.88 : 1 });
  floor.map!.repeat.set(9, 2); floor.map!.needsUpdate = true;
  const wide = LANES * PITCH + 6;
  add(new THREE.PlaneGeometry(wide, 7).rotateX(-Math.PI / 2), floor, 0, 0.012, 3.5).renderOrder = 2;
  add(new THREE.BoxGeometry(wide, 0.03, 0.05), flat(hall.neon2), 0, 0.012, 0.0);

  /* ------------------------------------------------ the far end: deck lights, curtain, panel */
  const black = new THREE.MeshStandardMaterial({ color: '#07060C', roughness: 0.95 });
  const pit = far(LANE.pit);
  add(new THREE.PlaneGeometry(wide, 2.2), black, 0, 0.3, pit - 0.05);
  add(new THREE.PlaneGeometry(wide, 1.2).rotateX(-Math.PI / 2), black, 0, LANE.sink, (pit + end) / 2);
  const side = new THREE.MeshStandardMaterial({ color: hall.gutter, roughness: 0.6 });
  for (const x of edges) add(new THREE.BoxGeometry(ridge, 0.72, 2.2), side, x, 0.36, HEAD - 0.75);
  const [sa, sb, sc] = [hall.sign, hall.neon, hall.neon2].map((h) => new THREE.Color(h).convertLinearToSRGB()) as [THREE.Color, THREE.Color, THREE.Color];
  const picture = drawn(256, 128, (x, y) => {
    const [u, v] = [(x / 256) * 2 - 1, y / 128];
    let [r, g, b] = [sa.r * (0.35 + v * 0.75), sa.g * (0.35 + v * 0.75), sa.b * (0.35 + v * 0.75)];
    const over = (c: THREE.Color, k: number) => { r += (c.r - r) * k; g += (c.g - g) * k; b += (c.b - b) * k; };
    const a = Math.atan2(v - 0.12, u);
    if (hall.art === 'sun') { const d = Math.hypot(u, (v - 0.2) * 1.0); if (d < 0.55 && v > 0.2 && Math.floor(v * 26) % 3 !== 0) over(sc, 0.95); if (v < 0.2) { const k = Math.abs(((u / (0.32 - v)) * 4) % 1); if (k < 0.12 || Math.floor((0.2 / (0.24 - v)) * 3) % 2 === 0 && v > 0.12) over(sb, 0.7); } }
    if (hall.art === 'stripes') { const k = Math.floor(((a / Math.PI) * 14)); if (k % 2 === 0) over(sb, 0.8); if (Math.hypot(u, v - 0.12) < 0.24) over(sc, 1); }
    if (hall.art === 'stars' || hall.art === 'crown') { const cell = 16; const [cx, cy] = [Math.floor(x / cell), Math.floor(y / cell)]; const h = ((cx * 92821 + cy * 68917) % 97) / 97; const [px, py] = [(cx + 0.2 + h * 0.6) * cell, (cy + 0.2 + ((h * 7) % 1) * 0.6) * cell]; const d = Math.abs(x - px) * Math.abs(y - py); if (h > 0.35 && d < 1.6 && Math.abs(x - px) + Math.abs(y - py) < 6) over(h > 0.7 ? sb : sc, 1); const s = Math.sin(u * 5 + v * 6) * 0.5 + 0.5; over(sc, s * s * 0.28); }
    if (hall.art === 'candy') { const s = Math.sin(Math.hypot(u, v - 0.5) * 22 + a * 3); if (s > 0) over(sc, 0.6); if (Math.hypot(((u * 4 + 8) % 1) - 0.5, ((v * 2 + Math.floor(u * 4 + 8) * 0.5) % 1) - 0.5) < 0.14) over(new THREE.Color('#FFFFFF'), 0.9); }
    if (hall.art === 'crown') { const [cx, cy] = [Math.abs(u), v]; const top1 = 0.48 + (cx < 0.12 ? 0.3 - cx * 1.6 : cx < 0.32 ? Math.abs(cx - 0.2) * 1.9 - 0.02 : 0); if (cx < 0.34 && cy > 0.26 && cy < top1) over(sb, 1); if (cx < 0.34 && cy > 0.3 && cy < 0.34) over(sa, 0.8); }
    return [Math.min(255, r * 255), Math.min(255, g * 255), Math.min(255, b * 255), 255];
  }, false);
  const panel = new THREE.MeshBasicMaterial({ map: picture });
  for (const x of lanesAt) {
    both(new THREE.PlaneGeometry(PITCH - 0.06, 0.98), panel, x, 1.16, HEAD + 0.36);
    add(new THREE.BoxGeometry(PITCH, 1.1, 0.1), black, x, 1.16, HEAD + 0.3);
  }
  both(new THREE.BoxGeometry(LANES * PITCH, 0.04, 0.05), strip, 0, 0.655, HEAD + 0.38);
  both(new THREE.BoxGeometry(LANES * PITCH, 0.04, 0.05), strip2, 0, 1.67, HEAD + 0.38);
  const lamp = spotTexture(64, 1.3);
  const beam = new THREE.MeshBasicMaterial({ map: lamp, color: hall.light, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const x of lanesAt) { const m = add(new THREE.PlaneGeometry(1.7, 2.1).rotateX(-Math.PI / 2), beam, x, 0.006, HEAD - 0.35); m.renderOrder = 4; add(new THREE.PlaneGeometry(1.9, 1.1), beam, x, 0.3, pit); }
  // The room: ceiling beams with light, side walls.
  const roof = new THREE.MeshStandardMaterial({ color: hall.low, roughness: 0.9, envMapIntensity: 0.25 });
  add(new THREE.PlaneGeometry(wide, 22).rotateX(Math.PI / 2), roof, 0, 3.7, -6);
  add(new THREE.PlaneGeometry(wide, 2.3), roof, 0, 2.7, HEAD + 0.25);
  for (let i = 0; i < 6; i += 1) both(new THREE.BoxGeometry(wide * 0.8, 0.05, 0.09), i % 2 ? strip2 : strip, 0, 3.62, 1 - i * 2.2);
  for (const s of [-1, 1]) {
    add(new THREE.PlaneGeometry(22, 4).rotateY(-s * Math.PI / 2), roof, s * (LANES * PITCH / 2 + 0.6), 1.8, -6);
    for (const y of [0.9, 1.5, 2.1]) both(new THREE.BoxGeometry(0.03, 0.04, 15), y === 1.5 ? strip2 : strip, s * (LANES * PITCH / 2 + 0.56), y, -5);
  }

  /* ------------------------------------------------ pins and balls */
  const ps = PINS[style.pins] ?? PINS.classic!;
  const [pa, pb, pc] = [ps.body, ps.band, ps.neck].map((h) => new THREE.Color(h).convertLinearToSRGB()) as [THREE.Color, THREE.Color, THREE.Color];
  const skin = drawn(4, 256, (_, y) => { const h = (y / 255) * PIN.tall; const c = (h > 0.236 && h < 0.249) || (h > 0.263 && h < 0.276) ? pb : h > 0.24 ? pc : pa; const k = h < 0.006 ? 0.55 : 1; return [c.r * 255 * k, c.g * 255 * k, c.b * 255 * k, 255]; }, false);
  const curve = new THREE.CatmullRomCurve3(OUTLINE.map(([h, r]) => new THREE.Vector3(r, h, 0)), false, 'centripetal');
  const pinShape = new THREE.LatheGeometry(curve.getPoints(rich ? 26 : 17).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), rich ? 20 : 12);
  { const [p, uv] = [pinShape.attributes.position!, pinShape.attributes.uv!]; for (let i = 0; i < p.count; i += 1) uv.setY(i, p.getY(i) / PIN.tall); pinShape.translate(0, -PIN.middle, 0); pinShape.computeVertexNormals(); }
  const pinPaint = new THREE.MeshPhysicalMaterial({ map: skin, roughness: ps.metal ? 0.22 : 0.3, metalness: ps.metal ?? 0, clearcoat: rich ? 0.7 : 0, clearcoatRoughness: 0.12, envMapIntensity: 1, emissive: ps.glow ?? '#000000' });
  const pinMesh = new THREE.InstancedMesh(pinShape, pinPaint, LANES * 10);
  pinMesh.frustumCulled = false;
  scene.add(pinMesh);
  if (rich) { const m = new THREE.InstancedMesh(pinShape, pinPaint, LANES * 10); m.instanceMatrix = pinMesh.instanceMatrix; m.frustumCulled = false; mirror.add(m); }

  const ballPicture = (id: string, tone?: string): THREE.DataTexture => {
    const k = BALLS[id] ?? BALLS.ocean!;
    const [a, b, c] = (tone ? [tone, tone, '#FFFFFF'] : [k.a, k.b, k.c]).map((h) => new THREE.Color(h).convertLinearToSRGB()) as [THREE.Color, THREE.Color, THREE.Color];
    const dark = new THREE.Color('#08060C');
    const m = new THREE.Color();
    return drawn(256, 128, (x, y) => {
      const [u, v] = [(x / 256) * Math.PI * 2, (y / 128) * Math.PI];
      const [px, py, pz] = [Math.cos(u) * Math.sin(v), Math.cos(v), Math.sin(u) * Math.sin(v)];
      const n = Math.sin(px * 4 + Math.sin(py * 5 + pz * 3) * 1.6) * 0.5 + Math.sin(pz * 7 + Math.sin(px * 6) * 1.3 + py * 4) * 0.3 + Math.sin((px + py) * 13 + pz * 9) * 0.2;
      if (tone) m.copy(a).multiplyScalar(0.75 + n * 0.3);
      else if (k.art === 'swirl') { m.copy(a).lerp(b, Math.min(1, Math.max(0, n * 0.8 + 0.45))); m.lerp(c, Math.max(0, 1 - Math.abs(n - 0.15) * 14) * 0.75); }
      else if (k.art === 'plain') m.copy(a).lerp(b, 0.5 + n * 0.25);
      else if (k.art === 'planet') { const s = Math.sin(py * 13 + n * 1.4); m.copy(a).lerp(b, s * 0.5 + 0.5); if (Math.hypot((px - 0.55) * 1, (py - 0.15) * 2, pz - 0.7) < 0.32) m.copy(c); }
      else if (k.art === 'melon') { const s = Math.sin(u * 8 + Math.sin(v * 9) * 0.5 + n * 0.8); m.copy(s > 0.15 ? a : b); if (Math.abs(s - 0.15) < 0.12) m.lerp(c, 0.5); }
      else if (k.art === 'lava') { const s = Math.abs(n); m.copy(a); if (s < 0.14) m.copy(b).lerp(c, 1 - s / 0.14); }
      else { m.copy(a).lerp(b, Math.max(0, n) * 1.1); m.lerp(c, Math.max(0, n - 0.45) * 1.4); const h = (((x * 7919) ^ (y * 104729)) >>> 0) % 173; if (h === 0) m.set('#FFFFFF'); }
      // Three holes for the fingers.
      for (const [hx, hy, hz, r] of [[0.1, 0.9, 0.42, 0.085], [-0.13, 0.9, 0.42, 0.085], [0, 0.74, 0.67, 0.1]] as const) { const d = Math.hypot(px - hx, py - hy, pz - hz); if (d < r) m.copy(dark); else if (d < r + 0.03) m.lerp(dark, 0.45); }
      return [m.r * 255, m.g * 255, m.b * 255, 255];
    });
  };
  const ballShape = new THREE.SphereGeometry(BALL, rich ? 40 : 22, rich ? 28 : 16);
  const mk = BALLS[style.ball] ?? BALLS.ocean!;
  const mine = new THREE.MeshPhysicalMaterial({ map: ballPicture(style.ball), roughness: mk.metal ? 0.16 : 0.12, metalness: mk.metal ?? 0, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.25, emissive: mk.glow ?? '#000000' });
  const lanes: Lane[] = lanesAt.map((x, i) => {
    const paint = i === 0 ? mine : new THREE.MeshStandardMaterial({ map: style.colors[i] ? ballPicture('ocean', style.colors[i]) : null, color: style.colors[i] ? '#FFFFFF' : '#666666', roughness: 0.18, envMapIntensity: 1 });
    const ball = add(ballShape, paint, x, BALL, 0);
    ball.visible = false;
    const ghost = rich ? add(ballShape, paint, x, BALL, 0, mirror) : null;
    if (ghost) ghost.visible = false;
    if (i === 0) ball.name = 'my-ball';
    return { stale: true, x, roll: null, mask: ALL, next: ALL, clock: 0, heard: 0, told: true, machine: 0, up: [], fresh: false, late: 0, ball, ghost, pins: SPOTS.map(([px, pz]) => ({ x: px, y: PIN.middle, z: pz, q: new THREE.Quaternion(), shown: true })) };
  });
  // The arm that clears the deck.
  const armPaint = new THREE.MeshStandardMaterial({ color: '#E8ECF4', roughness: 0.35, metalness: 0.4, envMapIntensity: 1 });
  const arms = lanes.map((l) => { const m = add(new RoundedBoxGeometry(LANE.half * 2 + LANE.gutter * 2 - 0.03, 0.22, 0.06, 2, 0.02), armPaint, l.x, 1, HEAD + 0.3); add(new THREE.BoxGeometry(1.2, 0.05, 0.065), strip2, 0, 0.02, 0.003, m); m.visible = false; return m; });
  const shadows = createShadows(LANES * 11, 0.5);
  shadows.mesh.renderOrder = 5;
  scene.add(shadows.mesh);

  /* ------------------------------------------------ light that moves */
  const MANY = 80;
  const none = new THREE.Matrix4().makeScale(0, 0, 0);
  const tint = new THREE.Color();
  const sparks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: lamp, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), MANY);
  sparks.frustumCulled = false; sparks.renderOrder = 6;
  scene.add(sparks);
  const glints: { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number; tone: string }[] = [];
  const wave = add(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: hall.neon, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 0, 0.02, HEAD - 0.3);
  wave.renderOrder = 6; wave.visible = false;
  const confetti = createConfetti([hall.neon, hall.neon2, '#FFFFFF', '#FFD23F', '#7CFFB2']);
  scene.add(confetti.mesh);
  const DOTS = 22;
  const line = new THREE.InstancedMesh(new THREE.CircleGeometry(0.024, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: hall.neon, transparent: true, opacity: 0.95, depthWrite: false }), DOTS);
  line.frustumCulled = false; line.renderOrder = 6; line.visible = false;
  scene.add(line);
  const halo = add(new THREE.RingGeometry(BALL * 1.35, BALL * 1.62, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: hall.neon, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0.02, 0.25);
  halo.renderOrder = 5; halo.visible = false;

  const sparkle = swarm(sparks, camera);
  joinStill(mirror, [strip, strip2, ...lanes.map((l) => l.ghost)]);
  joinStill(scene, [strip, strip2, mirror, wave, halo, ...arms, ...lanes.map((l) => l.ball)]);

  /* ------------------------------------------------ play */
  let dirty = true;
  let fresh = true;
  let aspect = 0.6;
  let time = 0;
  let can = false;
  let place = 0;
  let turnBy = 0;
  let rollIn = 0;
  let pulse = 0;
  let trace: Trace | null = null;
  let shot: Throw | null = null;
  let hold = 0;
  const eye = new THREE.Vector3(0, 1.5, 2.6);
  const goal = new THREE.Vector3();
  const look = new THREE.Vector3(0, 0.3, -6);
  const aimAt = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const lift = new THREE.Vector3(0, 0, 0);

  const reset = (l: Lane, mask: number) => { l.stale = true; l.mask = mask; l.pins.forEach((p, i) => { p.x = SPOTS[i]![0]; p.y = PIN.middle; p.z = SPOTS[i]![1]; p.q.identity(); p.shown = (mask & (1 << i)) !== 0; }); };
  const glint = (x: number, y: number, z: number, n: number, tone: string, force: number) => { if (!style.motion) return; for (let i = 0; i < n; i += 1) { if (glints.length >= MANY) glints.shift(); glints.push({ x, y, z, vx: (Math.random() - 0.5) * force, vy: Math.random() * force * 0.7, vz: (Math.random() - 0.2) * force, age: 0, life: 0.3 + Math.random() * 0.35, size: 0.05 + Math.random() * 0.09, tone }); } };
  const read = (): Throw | null => (trace ? readSwipe(trace, place, style.bend ? null : turnBy) : null);

  return {
    scene, camera,
    resize(w, h) { aspect = w / Math.max(1, h); fresh = true; },
    deck(i, mask) { const l = lanes[i]; if (l && !l.roll && l.machine === 0) { reset(l, mask); dirty = true; } },
    frame() { for (const l of lanes) { if (l.roll || l.machine > 0) l.next = ALL; else reset(l, ALL); } dirty = true; },
    roll(i, w, mask, next, late) {
      const l = lanes[i];
      if (!l) return;
      reset(l, mask);
      Object.assign(l, { roll: launch(w, mask, style.oil, style.rails), next, clock: Math.max(0, late), heard: 0, told: false, machine: 0 });
      l.ball.quaternion.identity();
      dirty = true;
    },
    busy: (i) => { const l = lanes[i]; return !!l && (l.roll !== null || l.machine > 0); },
    ready(yes) { if (yes && !can) rollIn = 0; can = yes; if (!yes) { trace = null; shot = null; } dirty = true; },
    spin(v) { turnBy = v; dirty = true; },
    party(big) { pulse = big ? 2.2 : 1; if (style.motion) { if (big) confetti.burst(0, 1.2, HEAD + 0.9, 0.05, 3.4); wave.visible = true; wave.scale.setScalar(0.1); } dirty = true; },
    grab: {
      start(at) { if (!can || lanes[0]!.roll || lanes[0]!.machine > 0) return false; trace = { points: [{ x: at.x, y: at.y, t: performance.now() }], place, aspect }; dirty = true; return true; },
      move(at) {
        if (!trace) return;
        trace.points.push({ x: at.x, y: at.y, t: performance.now() });
        if (trace.points.length > 90) trace.points.splice(1, 1);
        const first = trace.points[0]!;
        // Sideways along the line: the ball moves with the finger. Upwards: the throw begins.
        if (at.y - first.y < 0.14) { place = Math.max(-1000, Math.min(1000, Math.round(trace.place + ((at.x - first.x) * 1000) / 0.75))); shot = null; on.aim(null); } else { shot = read(); on.aim(shot?.power ?? null); }
        dirty = true;
      },
      end(at) {
        if (!trace) return;
        trace.points.push({ x: at.x, y: at.y, t: performance.now() });
        const w = at.y - trace.points[0]!.y > 0.2 ? read() : null;
        trace = null; shot = null;
        on.aim(null);
        dirty = true;
        if (w && can) on.bowl(w);
      },
    },
    update(dt) {
      time += dt;
      let more = dirty;
      dirty = false;
      lanes.forEach((l, i) => {
        const my = i === 0;
        const r = l.roll;
        if (r || l.machine > 0) l.stale = true;
        if (r) {
          more = true;
          // The moment the ball meets the pins is worth a second look.
          const b = r.ball;
          const slow = my && style.slow && style.motion && b.z < LANE.head + 0.5 && b.z > LANE.head - 0.9 && !b.over && b.gutter === 0 && r.pins.length > 0 ? 0.38 : 1;
          l.clock += dt * slow;
          let alive = true;
          while (alive && r.t + STEP <= l.clock) alive = step(r);
          for (; l.heard < r.bangs.length; l.heard += 1) { const x = r.bangs[l.heard]!; on.bang(x, my); if (my && x.kind === 'pin') glint(l.x + x.x, 0.2, HEAD - 0.1 + Math.random() * -0.4, Math.round(3 + x.power * 7), hall.neon, 2.4); }
          for (const p of r.pins) { const s = l.pins[p.id]!; s.x = p.x; s.y = p.y; s.z = p.z; s.q.set(p.qx, p.qy, p.qz, p.qw); }
          l.ball.visible = !b.over && b.z > LANE.pit + 0.2;
          l.ball.position.set(l.x + b.x, b.y, far(b.z));
          l.ball.quaternion.set(b.qx, b.qy, b.qz, b.qw);
          // The result is clear as soon as only lying pins still roll.
          if (!l.told && (!alive || r.done)) { l.told = true; const res = resultOf(r, l.mask); on.end(i, res); l.roll = null; l.machine = 0.0001; l.up = l.pins.map((_, k) => (res.left & (1 << k)) !== 0); if (my) { on.machine(); hold = 0.9; } }
        } else if (l.machine > 0) {
          // Arm down, standing pins up, sweep, pins down again (or ten new ones), arm up.
          more = true;
          l.machine += dt / SWEEP;
          const m = l.machine;
          const arm = arms[i]!;
          arm.visible = true;
          const down = smooth(m / 0.16) * (1 - smooth((m - 0.86) / 0.14));
          const back = smooth((m - 0.3) / 0.2) - smooth((m - 0.54) / 0.16);
          arm.position.set(l.x, 0.75 - down * 0.62, HEAD + 0.26 - back * 1.36);
          const high = smooth((m - 0.14) / 0.16);
          const low = smooth((m - 0.66) / 0.2);
          if (m < 0.6) l.pins.forEach((p, k) => {
            if (!p.shown) return;
            if (l.up[k]) p.y = PIN.middle + high * 0.75;
            else if (far(p.z) > arm.position.z - 0.1) { p.z += arm.position.z - 0.1 - far(p.z); p.y = Math.max(p.y - dt * 0.6, far(p.z) < end ? LANE.sink + 0.06 : p.y); }
          });
          else {
            if (l.fresh === false) { reset(l, l.next); l.fresh = true; }
            for (const p of l.pins) p.y = PIN.middle + (1 - low) * 0.75;
          }
          if (m >= 1) { l.machine = 0; l.fresh = false; arm.visible = false; reset(l, l.next); }
        }
        if (l.ghost) { l.ghost.visible = l.ball.visible && l.ball.position.y > BALL - 0.01; l.ghost.position.copy(l.ball.position); l.ghost.quaternion.copy(l.ball.quaternion); }
      });

      // My ball waits at the line.
      const l0 = lanes[0]!;
      const waits = can && !l0.roll && l0.machine === 0;
      halo.visible = waits;
      if (waits) {
        if (style.motion) more = true;
        rollIn = Math.min(1, rollIn + dt * 1.9);
        const k = smooth(rollIn);
        const x = (place / 1000) * X_MAX;
        const breathe = style.motion ? Math.sin(time * 3.2) * 0.5 + 0.5 : 0.5;
        l0.ball.visible = true;
        l0.ball.position.set(x, BALL + 0.012, 0.25 + (1 - k) * 2.2);
        l0.ball.quaternion.setFromAxisAngle(lift.set(1, 0, 0), (1 - k) * -16 + 0.75);
        if (l0.ghost) { l0.ghost.visible = true; l0.ghost.position.copy(l0.ball.position); l0.ghost.quaternion.copy(l0.ball.quaternion); }
        halo.position.set(x, 0.02, 0.25);
        halo.scale.setScalar(1 + breathe * 0.14);
        (halo.material as THREE.MeshBasicMaterial).opacity = k * (0.45 + breathe * 0.4);
      } else if (!l0.roll) l0.ball.visible = false;
      // Where it would go.
      line.visible = waits && style.guide;
      if (line.visible) {
        const w = shot ?? { x: place, aim: 0, power: 550, spin: 0 };
        const r = launch(w, 0, style.oil, true);
        for (let i = 0; i < DOTS; i += 1) {
          const until = -0.5 - i * (shot ? 0.62 : 0.3);
          let guard = 0;
          while (r.ball.z > until && guard < 400) { step(r); guard += 1; }
          o.position.set(r.ball.x, 0.012, far(r.ball.z)); o.rotation.set(0, 0, 0); o.scale.setScalar(1.15 - (i / DOTS) * 0.5 + (style.motion ? Math.max(0, Math.sin(time * 6 - i * 0.55)) * 0.3 : 0)); o.updateMatrix(); line.setMatrixAt(i, o.matrix);
        }
        line.instanceMatrix.needsUpdate = true;
      }

      lanes.forEach((l, i) => {
        if (l.stale) l.pins.forEach((p, k) => {
          const n = i * 10 + k;
          if (!p.shown) { pinMesh.setMatrixAt(n, none); shadows.hide(i * 11 + k); return; }
          o.position.set(l.x + p.x, p.y, far(p.z)); o.quaternion.copy(p.q); o.scale.setScalar(1); o.updateMatrix(); pinMesh.setMatrixAt(n, o.matrix);
          if (p.y > 0 && p.y < 0.6 && p.z > LANE.deck) shadows.set(i * 11 + k, l.x + p.x, 0.007, far(p.z), 0.085, Math.max(0, p.y - PIN.middle) * 2); else shadows.hide(i * 11 + k);
        });
        const b = l.ball;
        if (b.visible && b.position.y > 0.05) shadows.set(i * 11 + 10, b.position.x, 0.008, b.position.z, BALL * 1.5); else shadows.hide(i * 11 + 10);
      });
      if (lanes.some((l) => l.stale)) { pinMesh.instanceMatrix.needsUpdate = true; for (const l of lanes) l.stale = false; }

      // Lights: a wave over the lane and glowing splinters.
      if (pulse > 0) {
        more = true;
        pulse = Math.max(0, pulse - dt);
        const beat = 0.65 + Math.abs(Math.sin(pulse * 9)) * 1.2;
        strip.color.set(hall.neon).multiplyScalar(style.motion ? beat : 1);
        strip2.color.set(hall.neon2).multiplyScalar(style.motion ? 1.85 - beat * 0.7 : 1);
        if (pulse === 0) { strip.color.set(hall.neon); strip2.color.set(hall.neon2); }
      }
      if (wave.visible) { more = true; const s = wave.scale.x + dt * 3.4; wave.scale.setScalar(s); (wave.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 - s / 3); if (s > 3) wave.visible = false; }
      sparkle.begin();
      for (let i = 0; i < MANY; i += 1) {
        const g = glints[i];
        if (!g || g.age > g.life) continue;
        more = true;
        g.age += dt; g.vy -= 5 * dt; g.x += g.vx * dt; g.y = Math.max(0.02, g.y + g.vy * dt); g.z += g.vz * dt;
        const k = Math.max(0, 1 - g.age / g.life);
        tint.set(g.tone).multiplyScalar(1.6 * k);
        sparkle.add(g.x, g.y, g.z, g.size * k * 1.8, tint.r, tint.g, tint.b);
      }
      while (glints.length && glints[0]!.age > glints[0]!.life) glints.shift();
      sparkle.end();
      more = confetti.step(dt, 5) || more;

      // The camera stands behind the line, runs after the ball and waits in front of the pins.
      const flying = l0.roll !== null;
      hold = Math.max(0, hold - dt);
      if (flying || hold > 0 || (l0.machine > 0 && l0.machine < 0.55)) {
        const z = flying && l0.roll!.ball.gutter === 0 ? far(l0.roll!.ball.z) : flying ? far(Math.max(LANE.head, l0.roll!.ball.z)) : HEAD;
        if (style.follow) { const near1 = Math.max(HEAD + (aspect > 0.75 ? 2.2 : 2.75), z + 2.3); goal.set(l0.ball.position.x * 0.25 * (flying ? 1 : 0), 0.98 - smooth((HEAD + 5 - z) / 4) * 0.14, near1); aimAt.set(l0.ball.position.x * 0.3 * (flying ? 1 : 0), 0.16 + smooth((HEAD + 5 - z) / 4) * 0.12, Math.max(Math.min(z - 2.6, near1 - 3), HEAD - 0.5)); } else { goal.set(0, 1.5, 0.6); aimAt.set(0, 0.2, HEAD + 2); }
        more = true;
      } else { const x = (place / 1000) * X_MAX; goal.set(x * 0.5, aspect > 0.75 ? 1.25 : 1.42, aspect > 0.75 ? 2.5 : 2.75); aimAt.set(x * 0.3, 0.12, -3.4); }
      const k = fresh || !style.motion ? 1 : 1 - Math.exp(-dt * (flying ? 7 : 3.4));
      if (eye.distanceTo(goal) > 0.004 || look.distanceTo(aimAt) > 0.004) more = true;
      eye.lerp(goal, k);
      look.lerp(aimAt, k);
      camera.fov = aspect > 0.75 ? 40 : 48;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      camera.position.copy(eye);
      camera.up.copy(up);
      camera.lookAt(look);
      fresh = false;
      return more;
    },
    dispose() { freeLight(); shadows.dispose(); heaven.dispose(); lamp.dispose(); boards.dispose(); disposeScene(scene); },
  };
}
export { count, slopeOf };
