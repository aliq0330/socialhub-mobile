import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import type { Frame } from '../../../kit/arena/useArena';
import type { Input } from '../../../kit/arena/types';
import { loadModel, meshGeometry } from '../../../kit/stage/assets';
import { createConfetti } from '../../../kit/stage/confetti';
import { eyeAt, fitDistance } from '../../../kit/stage/frame';
import { drawn, skyPicture } from '../../../kit/stage/pictures';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { createShadows, disposeScene, lightStudio, spotTexture } from '../../../kit/stage/studio';
import { GOAL, HALF, MALLET, PUCK, goalHalf, malletSize, type HockeyState } from '../engine/sim';

/* eslint-disable @typescript-eslint/no-require-imports */
const ARCADE = require('../../../../../../assets/games/hockey/arcade.glb') as number;

interface Mood { ice: string; ice2: string; lines: string; hole: string; body: string; rail: string; tube: string; far: string; top: string; low: string; carpet: readonly [string, string, string]; glow: number; power: number; key: string; rim: string; shine: number; stars: boolean; puck: string; gloss: number }
const MOODS: Readonly<Record<string, Mood>> = {
  neon: { ice: '#101B47', ice2: '#0B1236', lines: '#33F0FF', hole: '#27397F', body: '#151A33', rail: '#20284F', tube: '#1FE4FF', far: '#FF3D9A', top: '#02030C', low: '#1B1147', carpet: ['#120E30', '#FF3D9A', '#1FE4FF'], glow: 0.32, power: 1.7, key: '#C9D8FF', rim: '#FF5AC8', shine: 0.9, stars: false, puck: '#FF3D9A', gloss: 0.22 },
  ice: { ice: '#EAF4FF', ice2: '#DCEBFB', lines: '#E0364C', hole: '#B9CDE2', body: '#1D3F8F', rail: '#F4F7FB', tube: '#4AA8FF', far: '#E0364C', top: '#0B1A3A', low: '#3C5FA8', carpet: ['#20386E', '#F4C542', '#E0364C'], glow: 0.42, power: 2, key: '#FFF6E6', rim: '#9CC7FF', shine: 0.35, stars: false, puck: '#D21F3C', gloss: 0.16 },
  space: { ice: '#1A1036', ice2: '#120A2A', lines: '#B99BFF', hole: '#38246E', body: '#241545', rail: '#3A2370', tube: '#9A6BFF', far: '#FFB03A', top: '#010108', low: '#2A0F4F', carpet: ['#0C0820', '#9A6BFF', '#FFB03A'], glow: 0.34, power: 1.7, key: '#E3D6FF', rim: '#6BD6FF', shine: 0.8, stars: true, puck: '#FFB03A', gloss: 0.2 },
  retro: { ice: '#F6E7C8', ice2: '#EFD9AE', lines: '#C8402B', hole: '#CDB183', body: '#7A3B1D', rail: '#A65A2C', tube: '#FFB84A', far: '#2FA89A', top: '#1D0F0A', low: '#7A3A22', carpet: ['#4A2318', '#F0A53A', '#2FA89A'], glow: 0.4, power: 1.9, key: '#FFE3B8', rim: '#FF9A5C', shine: 0.35, stars: false, puck: '#1E6E66', gloss: 0.24 },
};
export const PAINT: Readonly<Record<string, string>> = { red: '#FF3B4E', orange: '#FF8A1E', green: '#2EE07A', pink: '#FF4FC3', gold: '#FFCE2E', blue: '#2E8BFF' };
/** What the other one plays with when nobody chose, or both chose the same. */
export const RIVAL = 'blue';
export const EXTRA_COLORS = ['#FFCE2E', '#B06BFF', '#3BE08A', '#FF6A2E'] as const;
const Y = 0.8;
const REACH: Readonly<Record<string, number>> = { near: 0.05, normal: 0.12, far: 0.21 };

export interface HockeyStyle { table: string; colors: readonly [string, string]; shapes: readonly [string, string]; reach: string; camera: string; trail: boolean; shake: boolean; motion: boolean }
export interface HockeyScene extends StageScene { goal(mine: boolean): void }

export async function buildHockey(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: HockeyStyle, on: { frame(dt: number, mine: Input): Frame<HockeyState>; events(f: Frame<HockeyState>): void }): Promise<HockeyScene> {
  const mood = MOODS[style.table] ?? MOODS.neon!;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 40);
  const freeLight = lightStudio(renderer, scene, { background: mood.low, key: mood.key, rim: mood.rim, sky: mood.key, ground: mood.carpet[0], glow: mood.glow, keyPower: mood.power }, quality.reflections);
  const heaven = skyPicture(mood.top, mood.low);
  scene.background = heaven;
  scene.fog = new THREE.Fog(new THREE.Color(mood.carpet[0]), 5, 15);
  const model = await loadModel(ARCADE);
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  const none = new THREE.Matrix4().makeScale(0, 0, 0);
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D = scene): THREE.Mesh => { const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); to.add(mesh); return mesh; };
  const rgb = (hex: string): [number, number, number] => { const q = new THREE.Color(hex).convertLinearToSRGB(); return [q.r * 255, q.g * 255, q.b * 255]; };

  /* ------------------------------------------------ the arcade around it */
  const [k0, k1, k2] = mood.carpet.map(rgb) as unknown as [number[], number[], number[]];
  const carpet = drawn(256, 256, (px, py) => {
    // Rings, triangles and bolts of an old arcade carpet, dimmed.
    const [x, y] = [px / 2, py / 2];
    const [u, v] = [x % 64, y % 64];
    const ring = Math.abs(Math.hypot(u - 18, v - 20) - 10) < 1.8;
    const bolt = Math.abs(((u - 40) * 1.5 + (v - 44)) % 24) < 2.2 && u > 36 && v > 30 && v < 58;
    const dot = Math.hypot(u - 52, v - 12) < 3.2;
    const q = ring ? k1 : bolt ? k2 : dot ? k1 : k0;
    const dim = ring || bolt || dot ? 0.34 : 1;
    return [q[0]! * dim, q[1]! * dim, q[2]! * dim, 255];
  });
  carpet.repeat.set(15, 15);
  add(new THREE.PlaneGeometry(16, 16).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: carpet, roughness: 0.95, envMapIntensity: 0.15 }), 0, 0, 0);
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#8C8FA0', roughness: 0.55, envMapIntensity: 0.6 });
  const glowMap = spotTexture(64, 1.3);
  const halo = (color: string, size: number, x: number, y: number, z: number, power = 1) => { const m = add(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: glowMap, color: c.set(color).multiplyScalar(power).clone(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), x, y, z); return m; };
  const halos: THREE.Mesh[] = [];
  const many = 5;
  const kinds = ['machine', 'pinball', 'machine', 'claw', 'machine', 'dance', 'vending'] as const;
  const shapes = new Map(['machine', 'pinball', 'claw', 'dance', 'vending', 'tickets', 'prizes'].map((n) => [n, meshGeometry(model, n)]));
  const place = (name: string, x: number, z: number, turn: number, size = 1.9) => { const m = add(shapes.get(name)!, paint, x, 0, z); m.rotation.y = turn; m.scale.setScalar(size); return m; };
  for (let i = 0; i < many; i += 1) {
    const x = (i - (many - 1) / 2) * 0.98;
    const name = kinds[i % kinds.length]!;
    place(name, x, -2.05 - Math.abs(x) * 0.08, -x * 0.12);
    halos.push(halo(i % 2 ? mood.tube : mood.far, 1.9, x, 1, -1.65, 0.14));
  }
  for (const side of [-1, 1]) for (let i = 0; i < 3; i += 1) {
    place(kinds[(i * 2 + (side > 0 ? 1 : 0)) % kinds.length]!, side * 2.5, -0.7 + i * 1.2, -side * Math.PI / 2);
    halos.push(halo(side > 0 ? mood.far : mood.tube, 2.2, side * 2, 1.1, -0.7 + i * 1.2, 0.14));
  }
  place('prizes', 2.55, -1.75, -0.7, 1.5);
  if (mood.stars) {
    const n = 260;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) { const a = i * 2.39996; p[i * 3] = Math.cos(a) * (3 + (i % 17) * 0.5); p[i * 3 + 1] = 2.4 + (i % 29) * 0.17; p[i * 3 + 2] = -5.2 - (i % 7) * 0.3; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#FFFFFF', size: 0.035, fog: false })));
  }

  /* ------------------------------------------------ the table */
  const [W, L, R] = [HALF.x, HALF.z, 0.085];
  const body = new THREE.MeshStandardMaterial({ color: mood.body, roughness: 0.35, metalness: 0.2, envMapIntensity: 0.9 });
  const rail = new THREE.MeshStandardMaterial({ color: mood.rail, roughness: 0.28, metalness: 0.25, envMapIntensity: 1.1 });
  add(new RoundedBoxGeometry((W + R) * 2, 0.3, (L + R) * 2, 4, 0.09), body, 0, Y - 0.18, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) { add(new RoundedBoxGeometry(0.17, 0.6, 0.17, 2, 0.04), body, x * (W - 0.02), 0.3, z * (L - 0.06)); add(new THREE.CylinderGeometry(0.11, 0.13, 0.06, 20), rail, x * (W - 0.02), 0.03, z * (L - 0.06)); }
  // The surface: air holes, lines, circles and the two creases.
  const [iceA, iceB, line, hole] = [rgb(mood.ice), rgb(mood.ice2), rgb(mood.lines), rgb(mood.hole)];
  const [own, his] = style.colors.map((x) => rgb(PAINT[x] ?? PAINT.red!)) as unknown as [number[], number[]];
  const [tw, th] = quality.detail < 1 ? [256, 460] : [512, 922];
  const top = drawn(tw, th, (px, py) => {
    const [x, z] = [((px + 0.5) / tw - 0.5) * 2 * W, ((py + 0.5) / th - 0.5) * 2 * L];
    const soft = 2 * W / tw;
    const cover = (d: number, wide: number) => Math.max(0, Math.min(1, (wide - d) / soft + 0.5));
    const mid = Math.hypot(x, z);
    const crease = Math.abs(Math.hypot(x, Math.abs(z) - L) - GOAL * 1.25);
    const l = Math.max(cover(Math.abs(z), 0.006), cover(Math.abs(mid - 0.17), 0.005), cover(mid, 0.022), cover(Math.abs(Math.abs(z) - 0.45), 0.003) * 0.7, cover(Math.abs(Math.hypot(Math.abs(x) - 0.28, Math.abs(z) - 0.45) - 0.09), 0.004) * 0.7);
    const near = Math.hypot(x, Math.abs(z) - L) < GOAL * 1.25 ? 0.2 : 0;
    const e = cover(crease, 0.006);
    const step = 0.05;
    const [hx, hz] = [((x + 5) % step) - step / 2, ((z + 5) % step) - step / 2];
    const h = cover(Math.hypot(hx, hz), 0.0042) * 0.8;
    const a = Math.min(1, Math.abs(z) / L);
    const tone = z > 0 ? own : his;
    return [0, 1, 2].map((i) => {
      let q = iceA[i]! * (1 - a) + iceB[i]! * a;
      q = q * (1 - h) + hole[i]! * h;
      q = q * (1 - near) + tone[i]! * near;
      q = q * (1 - e) + tone[i]! * e;
      return q * (1 - l) + line[i]! * l;
    }).concat(255) as unknown as [number, number, number, number];
  }, false);
  top.anisotropy = 4;
  const surface = new THREE.MeshStandardMaterial({ map: top, roughness: mood.gloss, metalness: 0, envMapIntensity: 0.55, emissiveMap: top, emissive: '#FFFFFF', emissiveIntensity: mood.shine > 0.5 ? 0.42 : 0.1 });
  const sheet = new THREE.PlaneGeometry(W * 2, L * 2).rotateX(-Math.PI / 2);
  // drawn() starts at the bottom row, the plane's v at its far edge.
  const uv = sheet.attributes.uv!;
  for (let i = 0; i < uv.count; i += 1) uv.setY(i, 1 - uv.getY(i));
  add(sheet, surface, 0, Y, 0);
  const lit = (color: string) => new THREE.MeshBasicMaterial({ color });
  const tubes: THREE.MeshBasicMaterial[] = [];
  const tube = (color: string) => { const m = lit(color); tubes.push(m); return m; };
  const h = 0.075;
  for (const s of [-1, 1]) {
    add(new RoundedBoxGeometry(R, h, (L + R) * 2, 3, 0.02), rail, s * (W + R / 2), Y + h / 2 - 0.005, 0);
    add(new THREE.BoxGeometry(0.012, 0.012, L * 2), tube(mood.tube), s * (W + 0.004), Y + 0.045, 0);
    add(new THREE.BoxGeometry(0.016, 0.02, (L + R) * 1.92), tube(s < 0 ? mood.tube : mood.far), s * (W + R + 0.004), Y - 0.12, 0);
    const wide = W - GOAL;
    for (const k of [-1, 1]) {
      add(new RoundedBoxGeometry(wide, h, R, 3, 0.02), rail, k * (GOAL + wide / 2), Y + h / 2 - 0.005, s * (L + R / 2));
      add(new THREE.BoxGeometry(wide, 0.012, 0.012), tube(mood.tube), k * (GOAL + wide / 2), Y + 0.045, s * (L + 0.004));
    }
  }
  // Goals: a dark slot, an arch in the side's colour, a flash when it is hit.
  const slot = new THREE.MeshBasicMaterial({ color: '#02030A' });
  const flashes: THREE.Mesh[] = [];
  const guards: THREE.Group[] = [];
  for (const [i, s] of [1, -1].entries()) {
    const tone = PAINT[style.colors[i]!] ?? PAINT.red!;
    add(new THREE.BoxGeometry(GOAL * 2, 0.02, R), slot, 0, Y + 0.002, s * (L + R / 2));
    add(new THREE.BoxGeometry(GOAL * 2, h, 0.01), slot, 0, Y + h / 2, s * (L + R));
    const arch = add(new THREE.TorusGeometry(GOAL + 0.012, 0.014, 10, 36, Math.PI), new THREE.MeshStandardMaterial({ color: tone, emissive: tone, emissiveIntensity: 0.75, roughness: 0.3 }), 0, Y + 0.01, s * (L + R * 0.55));
    arch.scale.y = 0.62;
    const flash = halo(tone, 1.1, 0, Y + 0.09, s * L, 1);
    flash.visible = false;
    flashes.push(flash);
    // The shield: two glass walls that close most of the goal.
    const guard = new THREE.Group();
    const glass = new THREE.MeshBasicMaterial({ color: '#3BE08A', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
    const gap = GOAL * 0.45;
    for (const k of [-1, 1]) add(new THREE.BoxGeometry(gap, 0.09, 0.02), glass, k * (GOAL - gap / 2), Y + 0.05, s * (L - 0.005), guard);
    guard.visible = false;
    scene.add(guard);
    guards.push(guard);
  }

  /* ------------------------------------------------ the scoreboard over the far end */
  const board = new THREE.Group();
  board.position.set(0, 1.2, -L - 0.34);
  scene.add(board);
  add(new RoundedBoxGeometry(1.02, 0.42, 0.09, 3, 0.04), body, 0, 0, 0, board);
  add(new THREE.BoxGeometry(0.92, 0.32, 0.01), slot, 0, 0, 0.046, board);
  add(new THREE.BoxGeometry(1.06, 0.018, 0.1), tube(mood.tube), 0, 0.215, 0, board);
  add(new THREE.BoxGeometry(1.06, 0.018, 0.1), tube(mood.far), 0, -0.215, 0, board);
  for (const x of [-0.38, 0.38]) add(new THREE.CylinderGeometry(0.018, 0.018, 1, 10), rail, x, -0.7, -0.05, board);
  for (const y of [-0.05, 0.05]) add(new THREE.BoxGeometry(0.024, 0.024, 0.01), lit('#FFFFFF'), 0, y, 0.054, board);
  const SEGMENTS: readonly (readonly [number, number, boolean])[] = [[0, 1, true], [1, 0.5, false], [1, -0.5, false], [0, -1, true], [-1, -0.5, false], [-1, 0.5, false], [0, 0, true]];
  const DIGITS = ['1111110', '0110000', '1101101', '1111001', '0110011', '1011011', '1011111', '1110000', '1111111', '1111011'];
  const digit = (x: number, color: string) => {
    const [m, off] = [lit(color), lit('#0E1530')];
    const parts = SEGMENTS.map(([sx, sy, flat]) => add(new THREE.BoxGeometry(flat ? 0.085 : 0.02, flat ? 0.02 : 0.095, 0.01), off, x + sx * 0.052, sy * 0.11, 0.054, board));
    return (n: number | null) => parts.forEach((p, i) => { p.material = n !== null && DIGITS[n]![i] === '1' ? m : off; });
  };
  const mine = PAINT[style.colors[0]] ?? PAINT.red!;
  const other = PAINT[style.colors[1]] ?? PAINT.blue!;
  const digits = [digit(-0.34, mine), digit(-0.18, mine), digit(0.18, other), digit(0.34, other)];
  let shownScore = '';

  /* ------------------------------------------------ mallets, pucks, tokens */
  const lathe = (pts: readonly (readonly [number, number])[], n = 40) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), quality.detail < 1 ? 26 : n);
  const M = MALLET;
  const PROFILES: Readonly<Record<string, readonly (readonly [number, number])[]>> = {
    classic: [[0, 0.004], [M * 0.94, 0.004], [M, 0.012], [M, 0.03], [M * 0.95, 0.038], [M * 0.8, 0.04], [M * 0.5, 0.036], [M * 0.4, 0.045], [M * 0.36, 0.072], [M * 0.42, 0.09], [M * 0.44, 0.1], [M * 0.38, 0.112], [M * 0.2, 0.118], [0, 0.119]],
    flat: [[0, 0.004], [M * 0.94, 0.004], [M, 0.012], [M, 0.036], [M * 0.94, 0.046], [M * 0.72, 0.046], [M * 0.66, 0.036], [M * 0.46, 0.036], [M * 0.42, 0.05], [M * 0.3, 0.056], [0, 0.057]],
    crown: [[0, 0.004], [M * 0.94, 0.004], [M, 0.012], [M, 0.028], [M * 0.92, 0.036], [M * 0.4, 0.04], [M * 0.3, 0.062], [M * 0.34, 0.082], [M * 0.5, 0.104], [M * 0.52, 0.112], [M * 0.44, 0.112], [M * 0.3, 0.09], [0, 0.088]],
  };
  const mallets = style.colors.map((name, i) => {
    const g = new THREE.Group();
    const tone = PAINT[name] ?? PAINT.red!;
    const shape = PROFILES[style.shapes[i]!] ? style.shapes[i]! : 'classic';
    add(lathe(PROFILES[shape]!), new THREE.MeshPhysicalMaterial({ color: tone, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1, emissive: tone, emissiveIntensity: 0.16 }), 0, 0, 0, g);
    add(new THREE.TorusGeometry(M * 0.985, 0.0042, 8, 44).rotateX(Math.PI / 2), lit('#FFFFFF'), 0, 0.021, 0, g);
    if (shape === 'crown') for (let k = 0; k < 6; k += 1) add(new THREE.SphereGeometry(0.0085, 12, 8), new THREE.MeshStandardMaterial({ color: '#FFF3C4', emissive: '#FFD23F', emissiveIntensity: 0.5, roughness: 0.2 }), Math.cos((k * Math.PI) / 3) * M * 0.48, 0.118, Math.sin((k * Math.PI) / 3) * M * 0.48, g);
    scene.add(g);
    return g;
  });
  const P = PUCK;
  const puckShape = lathe([[0, 0.003], [P * 0.94, 0.003], [P, 0.008], [P, 0.018], [P * 0.94, 0.023], [P * 0.78, 0.023], [P * 0.74, 0.02], [P * 0.4, 0.02], [P * 0.36, 0.023], [0, 0.023]]);
  const pucks = [mood.puck, '#B06BFF'].map((tone) => {
    const g = new THREE.Group();
    add(puckShape, new THREE.MeshStandardMaterial({ color: tone, roughness: 0.3, emissive: tone, emissiveIntensity: mood.shine > 0.5 ? 0.8 : 0.25, envMapIntensity: 0.8 }), 0, 0, 0, g);
    add(new THREE.TorusGeometry(P * 0.76, 0.0028, 6, 36).rotateX(Math.PI / 2), lit('#FFFFFF'), 0, 0.0225, 0, g);
    scene.add(g);
    return g;
  });
  const token = new THREE.Group();
  scene.add(token);
  const bubble = add(new THREE.SphereGeometry(0.075, 24, 16), new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.28, roughness: 0.05, clearcoat: 1, envMapIntensity: 1.5, depthWrite: false }), 0, 0.09, 0, token);
  const inside = [0, 1, 2, 3].map((k) => {
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: EXTRA_COLORS[k]!, emissive: EXTRA_COLORS[k]!, emissiveIntensity: 0.6, roughness: 0.3 });
    if (k === 0) { const q = add(lathe(PROFILES.classic!, 24), m, 0, -0.035, 0, g); q.scale.setScalar(0.62); }
    else if (k === 1) for (const x of [-0.022, 0.022]) add(new THREE.CylinderGeometry(0.024, 0.024, 0.014, 20), m, x, x, 0, g).rotation.x = 0.7;
    else if (k === 2) { const s = add(new THREE.CylinderGeometry(0.04, 0.012, 0.018, 6), m, 0, 0, 0, g); s.rotation.x = Math.PI / 2; }
    else { add(new THREE.ConeGeometry(0.018, 0.05, 16), m, 0, 0.022, 0, g); add(new THREE.CylinderGeometry(0.018, 0.018, 0.034, 16), lit('#FFFFFF'), 0, -0.018, 0, g); }
    g.position.y = 0.09;
    token.add(g);
    return g;
  });
  const shadows = createShadows(5, mood.shine > 0.5 ? 0.75 : 0.45);
  scene.add(shadows.mesh);

  const MANY = quality.detail < 1 ? 70 : 130;
  const sparks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowMap, transparent: true, blending: mood.shine > 0.5 ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false }), MANY);
  sparks.frustumCulled = false;
  scene.add(sparks);
  const dust = Array.from({ length: MANY }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, span: 1, size: 0.03, tone: '#FFFFFF' }));
  let next = 0;
  const speck = (x: number, y: number, z: number, vx: number, vy: number, vz: number, span: number, size: number, tone: string) => { Object.assign(dust[next]!, { x, y, z, vx, vy, vz, life: span, span, size, tone }); next = (next + 1) % MANY; };
  const confetti = createConfetti([mood.tube, mood.far, '#FFFFFF', '#FFCE2E', mine]);
  scene.add(confetti.mesh);

  /* ------------------------------------------------ play */
  const view = style.camera === 'top' ? { pitch: 1.42, fov: 34 } : { pitch: 0.84, fov: 40 };
  const corners = [-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [{ x: x * (W + R), y: Y + h, z: z * (L + R) }, { x: x * (W + R), y: Y - 0.1, z: z * (L + R) }]));
  const target = { x: 0, y: Y, z: 0 };
  const eye = new THREE.Vector3(0, 2, 2);
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(Y + 0.03));
  const hit = new THREE.Vector3();
  let hand: [number, number] = [0, 620];
  let flip: 1 | -1 = 1;
  let time = 0;
  let jolt = 0;
  let glow = [0, 0];
  let fresh = true;
  let lift = 0;
  let lastPuck: [number, number][] = [[0, 0], [0, 0]];
  const reachTo = (at: THREE.Vector2) => {
    ray.setFromCamera(at, camera);
    if (!ray.ray.intersectPlane(plane, hit)) return;
    // On my screen I always stand at the near end; the simulation knows only one table.
    hand = [Math.round(hit.x * flip * 1000), Math.round((hit.z - (REACH[style.reach] ?? 0.12)) * flip * 1000)];
  };

  return {
    scene, camera,
    resize(w, hh) {
      const aspect = w / Math.max(1, hh);
      camera.fov = view.fov;
      target.z = style.camera === 'top' ? 0 : 0.03;
      const d = fitDistance(corners, target, 0, view.pitch, view.fov, aspect, 0.015);
      const e = eyeAt(target, 0, view.pitch, d);
      eye.set(e.x, e.y, e.z);
      // A tall screen has room: the table moves down and the hall behind it comes into view.
      lift = style.camera === 'top' ? 0 : Math.max(0, Math.min(0.26, (0.72 - aspect) * 1.4));
      fresh = true;
    },
    grab: { start(at) { reachTo(at); return true; }, move(at) { reachTo(at); }, end() { /* the mallet stays where it is */ } },
    goal(won) { if (style.motion) { confetti.burst(0, Y + 0.25, won ? -L * 0.8 : L * 0.8, 0.028, won ? 2.6 : 1.2); if (style.shake) jolt = 1; } },
    update(dt) {
      time += dt;
      const f = on.frame(dt, hand);
      const s = f.s;
      const seat = f.seat === 1 ? 1 : 0;
      const before = flip;
      flip = seat === 1 ? -1 : 1;
      if (before !== flip) hand = [-hand[0], -hand[1]];
      on.events(f);
      const at = f.at.map((v) => v * flip);
      // I am always the near mallet.
      const [me, he] = seat === 1 ? [1, 0] as const : [0, 1] as const;
      for (const [i, n] of [me, he].entries()) {
        const g = mallets[i]!;
        g.position.set(at[n * 2]!, Y, at[n * 2 + 1]!);
        const want = malletSize(s, n) / MALLET;
        g.scale.setScalar(g.scale.x + (want - g.scale.x) * Math.min(1, dt * 9));
        shadows.set(i, g.position.x + 0.01, Y + 0.0015, g.position.z + 0.012, MALLET * 1.5 * g.scale.x);
        guards[i]!.visible = goalHalf(s, n) < GOAL && (s.shield[n] > 90 || Math.floor(time * 8) % 2 === 0);
        if (s.rocket[n] > 0 && style.motion && Math.random() < dt * 45) speck(g.position.x + (Math.random() - 0.5) * 0.1, Y + 0.03, g.position.z + (Math.random() - 0.5) * 0.1, 0, 0.25, 0, 0.45, 0.07, '#FF7A2E');
      }
      for (let i = 0; i < 2; i += 1) {
        const g = pucks[i]!;
        const there = i < s.pucks.length;
        g.visible = there;
        if (!there) { shadows.hide(2 + i); continue; }
        const [x, z] = [at[4 + i * 2]!, at[5 + i * 2]!];
        g.position.set(x, Y + 0.004, z);
        shadows.set(2 + i, x + 0.006, Y + 0.001, z + 0.008, PUCK * 1.5);
        const speed = Math.hypot(s.pucks[i]![2], s.pucks[i]![3]);
        const [ox, oz] = lastPuck[i]!;
        const way = Math.hypot(x - ox, z - oz);
        if (style.trail && speed > 0.5 && way < 0.3) {
          const hot = s.rocket[s.last] > 0;
          const steps = Math.min(4, Math.ceil(way / 0.02));
          for (let k = 0; k < steps; k += 1) speck(ox + ((x - ox) * k) / steps, Y + 0.012, oz + ((z - oz) * k) / steps, 0, hot ? 0.12 : 0, 0, hot ? 0.4 : 0.22, PUCK * (hot ? 2.6 : 1.9), hot ? '#FF7A2E' : i === 0 ? mood.puck : '#B06BFF');
        }
        lastPuck[i] = [x, z];
      }
      token.visible = s.token !== null;
      if (s.token) {
        const k = s.token[2] - 1;
        token.position.set(s.token[0] * flip, Y + (style.motion ? Math.sin(time * 3) * 0.008 : 0), s.token[1] * flip);
        inside.forEach((g, i) => { g.visible = i === k; g.rotation.y = time * 1.8; });
        (bubble.material as THREE.MeshPhysicalMaterial).color.set(EXTRA_COLORS[k]!);
        shadows.set(4, token.position.x, Y + 0.0012, token.position.z, 0.08, 0.2);
      } else shadows.hide(4);

      for (const e of f.events) {
        const [ex, ey] = [e[2] * flip, e[3] * flip];
        const strong = Math.min(1, e[4] / 4);
        if ((e[1] === 'hit' || e[1] === 'wall') && style.motion) {
          const n = Math.round(3 + strong * 9);
          for (let i = 0; i < n; i += 1) { const a = Math.random() * 6.3; const v = 0.3 + Math.random() * (0.6 + strong); speck(ex, Y + 0.03, ey, Math.cos(a) * v, 0.3 + Math.random() * 0.5, Math.sin(a) * v, 0.3 + Math.random() * 0.2, 0.02 + strong * 0.02, e[1] === 'hit' ? '#FFFFFF' : mood.tube); }
        }
        if (e[1] === 'hit' && e[4] > 3.2 && style.shake && style.motion) jolt = Math.max(jolt, 0.3);
        // The goal that was hit belongs to the other side.
        if (e[1] === 'goal') glow[e[2] === me ? 1 : 0] = 1;
      }
      const score = `${f.sure.score[me]}:${f.sure.score[he]}`;
      if (score !== shownScore) {
        shownScore = score;
        for (const [i, n] of [f.sure.score[me], f.sure.score[he]].entries()) { digits[i * 2]!(n >= 10 ? Math.floor(n / 10) % 10 : null); digits[i * 2 + 1]!(n % 10); }
      }
      glow = glow.map((g, i) => { const m = flashes[i]!; m.visible = g > 0; m.scale.setScalar(0.6 + (1 - g) * 1.6); (m.material as THREE.MeshBasicMaterial).opacity = g; return Math.max(0, g - dt * 1.1); });
      const beat = Math.max(glow[0]!, glow[1]!) > 0 && style.motion ? 0.55 + 0.45 * Math.sin(time * 34) : 1;
      tubes.forEach((m, i) => { m.color.set(i % 2 && tubes.length ? mood.tube : i >= tubes.length - 1 ? mood.far : mood.tube).multiplyScalar(beat); });

      for (let i = 0; i < MANY; i += 1) {
        const q = dust[i]!;
        if (q.life <= 0) { sparks.setMatrixAt(i, none); continue; }
        q.life -= dt;
        q.vy -= dt * 1.2 * (q.vx === 0 && q.vz === 0 ? 0 : 1);
        q.x += q.vx * dt; q.y = Math.max(Y + 0.006, q.y + q.vy * dt); q.z += q.vz * dt;
        const k = Math.max(0, q.life / q.span);
        o.position.set(q.x, q.y, q.z); o.quaternion.copy(camera.quaternion); o.scale.setScalar(Math.max(0.0001, q.size * (0.35 + 0.65 * k))); o.updateMatrix();
        sparks.setMatrixAt(i, o.matrix);
        sparks.setColorAt(i, c.set(q.tone).multiplyScalar(mood.shine > 0.5 ? 0.55 * k : 1));
      }
      sparks.instanceMatrix.needsUpdate = true;
      if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
      confetti.step(dt, 3);

      jolt = Math.max(0, jolt - dt * 3);
      const sway = style.motion && style.camera !== 'top' ? 0.05 : 0;
      const lean = (pucks[0]!.position.x * sway - (camera.position.x - eye.x)) * (fresh ? 1 : Math.min(1, dt * 3));
      const x = fresh ? eye.x : camera.position.x + lean;
      camera.position.set(x + (Math.random() - 0.5) * jolt * jolt * 0.03, eye.y + (Math.random() - 0.5) * jolt * jolt * 0.03, eye.z);
      camera.lookAt(target.x, target.y, target.z - lift);
      for (const m of [...halos, ...flashes]) m.quaternion.copy(camera.quaternion);
      fresh = false;
      return true;
    },
    dispose() { freeLight(); shadows.dispose(); heaven.dispose(); glowMap.dispose(); for (const g of shapes.values()) g.dispose(); disposeScene(scene); },
  };
}
