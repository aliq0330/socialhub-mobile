import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import type { Frame } from '../../../kit/arena/useArena';
import type { Input } from '../../../kit/arena/types';
import { createConfetti } from '../../../kit/stage/confetti';
import { eyeAt, fitDistance } from '../../../kit/stage/frame';
import { drawn } from '../../../kit/stage/pictures';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { putColor } from '../../../kit/stage/instances';
import { joinStill, swarm } from '../../../kit/stage/still';
import { createShadows, disposeScene, lightStudio, spotTexture } from '../../../kit/stage/studio';
import { CLUB, type Place } from '../engine/places';
import { GOAL, HALF, MALLET, PUCK, goalHalf, malletSize, matchPoint, type HockeyState } from '../engine/sim';

import { FLASHES, MALLETS, MOODS, PAINT, PUCKS, TAILS } from '../skins';

import { createHall } from './hall';
import { createExtras } from './place';

/** What the other one plays with when nobody chose, or both chose the same. */
export const RIVAL = 'blue';
export const EXTRA_COLORS = ['#FFCE2E', '#B06BFF', '#3BE08A', '#FF6A2E'] as const;
const Y = 0.8;
const REACH: Readonly<Record<string, number>> = { near: 0.05, normal: 0.12, far: 0.21 };

export interface HockeyStyle { place: Place; puck: string; tail: string; flash: string; table: string; colors: readonly [string, string]; shapes: readonly [string, string]; reach: string; camera: string; trail: boolean; shake: boolean; motion: boolean }
export interface HockeyScene extends StageScene { goal(mine: boolean): void }

/** The picture on a puck of the store: a record, a doughnut, a coin, a melon. */
function puckFace(kind: number, x: number, y: number, base: readonly number[], ring: readonly number[]): [number, number, number, number] {
  const r = Math.hypot(x, y);
  const a = Math.atan2(y, x);
  const mix = (p: readonly number[], q: readonly number[], k: number) => p.map((v, i) => v + (q[i]! - v) * k);
  const WHITE = [255, 255, 255];
  let c: number[] = [...base];
  let cover = r < 0.98 ? 255 : 0;
  if (kind === 1) { const groove = 0.5 + 0.5 * Math.sin(r * 95); const shine = Math.max(0, Math.cos(a * 2 - 0.9)) ** 6; c = r < 0.36 ? (r < 0.06 ? [10, 10, 14] : r > 0.32 ? mix(ring, WHITE, 0.5) : [...ring]) : mix(mix(base, [52, 52, 64], groove * 0.7), WHITE, shine * 0.3); }
  else if (kind === 2) { const edge = 0.86 + 0.06 * Math.sin(a * 7); const inner = 0.34 + 0.03 * Math.sin(a * 5 + 1); if (r < 0.24) cover = 0; c = r > edge || r < inner ? [...ring] : mix(base, WHITE, 0.25 * Math.max(0, Math.cos((r - 0.56) * 6)) ** 3); const [u, v] = [Math.floor((x + 1) * 7), Math.floor((y + 1) * 7)]; const n = (Math.sin(u * 127.1 + v * 311.7) * 43758.5453) % 1; const [fx, fy] = [((x + 1) * 7) % 1 - 0.5, ((y + 1) * 7) % 1 - 0.5]; const t = n * 3.1; if (Math.abs(n) > 0.35 && r < edge - 0.06 && r > inner + 0.06 && Math.abs(fx * Math.cos(t) + fy * Math.sin(t)) < 0.34 && Math.abs(-fx * Math.sin(t) + fy * Math.cos(t)) < 0.1) c = [[255, 255, 255], [92, 232, 255], [255, 226, 90], [140, 90, 220]][Math.floor(Math.abs(n) * 97) % 4]!; }
  else if (kind === 3) { const star = 0.30 + 0.16 * Math.cos(a * 5 - Math.PI / 2); c = r > 0.86 ? mix(base, [150, 90, 10], 0.35 + 0.35 * Math.sin(a * 60)) : r > 0.78 ? [...ring] : r < star ? [...ring] : mix(base, [170, 100, 10], 0.18 + 0.12 * y); }
  else { const seed = Math.abs(((a / (Math.PI * 2)) * 11 + 11) % 1 - 0.5) < 0.13 && Math.abs(r - 0.52) < 0.09; c = r > 0.90 ? [...ring] : r > 0.82 ? [225, 248, 205] : seed ? [40, 18, 16] : mix(base, [255, 130, 120], 0.3 * (1 - r)); }
  return [c[0]!, c[1]!, c[2]!, cover];
}

export async function buildHockey(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: HockeyStyle, on: { frame(dt: number, mine: Input): Frame<HockeyState>; events(f: Frame<HockeyState>): void }): Promise<HockeyScene> {
  const mood = MOODS[style.table === 'place' ? (style.place === 'arcade' ? 'neon' : style.place) : style.table] ?? MOODS.neon!;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 40);
  const freeLight = lightStudio(renderer, scene, { background: mood.low, key: mood.key, rim: mood.rim, sky: mood.key, ground: mood.carpet[0], glow: mood.glow, keyPower: mood.power }, quality.reflections);
  const c = new THREE.Color();
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D = scene): THREE.Mesh => { const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); to.add(mesh); return mesh; };
  const rgb = (hex: string): [number, number, number] => { const q = new THREE.Color(hex).convertLinearToSRGB(); return [q.r * 255, q.g * 255, q.b * 255]; };

  const hall = await createHall(mood, style.place, style.motion);
  scene.add(hall.mesh);
  const glowMap = spotTexture(64, 1.3);
  const halo = (color: string, size: number, x: number, y: number, z: number, power = 1) => { const m = add(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: glowMap, color: c.set(color).multiplyScalar(power).clone(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), x, y, z); return m; };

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
  // A wave of light runs over the table from where it was hit: two at a time.
  const waves = [0, 1].map(() => ({ value: new THREE.Vector4(0, 0, 9, 0) }));
  const waveTone = new THREE.Color(mood.tube);
  surface.onBeforeCompile = (q) => {
    q.uniforms.waveA = waves[0]!; q.uniforms.waveB = waves[1]!; q.uniforms.waveTone = { value: waveTone };
    q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 tableAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntableAt = position.xz;');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 tableAt; uniform vec4 waveA; uniform vec4 waveB; uniform vec3 waveTone; float ringOf(vec4 w) { float d = distance(tableAt, w.xy) - w.z * 1.15; return w.w * (smoothstep(0.045, 0.0, abs(d)) + 0.35 * smoothstep(0.0, -0.18, d) * step(d, 0.0)) * max(0.0, 1.0 - w.z * 1.9); }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += waveTone * (ringOf(waveA) + ringOf(waveB));');
  };
  let waveAt = 0;
  const ripple = (x: number, z: number, power: number) => { waves[waveAt]!.value.set(x, z, 0, power); waveAt = 1 - waveAt; };
  const sheet = new THREE.PlaneGeometry(W * 2, L * 2).rotateX(-Math.PI / 2);
  // drawn() starts at the bottom row, the plane's v at its far edge.
  const uv = sheet.attributes.uv!;
  for (let i = 0; i < uv.count; i += 1) uv.setY(i, 1 - uv.getY(i));
  add(sheet, surface, 0, Y, 0);
  const lit = (color: string) => new THREE.MeshBasicMaterial({ color });
  // The tubes: a goal sends light around the table, the last goal to come makes them red.
  const run = { value: 0 }; const runAt = { value: 1 }; const danger = { value: 0 };
  const flashTones = (FLASHES[style.flash] ?? []).map((x) => new THREE.Color(x));
  const runTone = { value: new THREE.Color(1, 1, 1) };
  const neon = lit(mood.tube);
  neon.onBeforeCompile = (q) => {
    Object.assign(q.uniforms, { run, runAt, danger, runTone });
    q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 tubeAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntubeAt = (modelMatrix * vec4(position, 1.0)).xyz;');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 tubeAt; uniform float run; uniform float runAt; uniform float danger; uniform vec3 runTone;')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(1.0, 0.05, 0.06), danger); float away = 0.9 - tubeAt.z * runAt + abs(tubeAt.x) * 0.5; outgoingLight = mix(outgoingLight, runTone * (0.15 + 1.5 * smoothstep(0.55, 1.0, sin(away * 9.0 - run * 22.0))), step(0.001, run) * smoothstep(0.0, 0.25, run));\n#include <opaque_fragment>');
  };
  const h = 0.075;
  for (const s of [-1, 1]) {
    add(new RoundedBoxGeometry(R, h, (L + R) * 2, 3, 0.02), rail, s * (W + R / 2), Y + h / 2 - 0.005, 0);
    add(new THREE.BoxGeometry(0.012, 0.012, L * 2), neon, s * (W + 0.004), Y + 0.045, 0);
    add(new THREE.BoxGeometry(0.016, 0.02, (L + R) * 1.92), neon, s * (W + R + 0.004), Y - 0.12, 0);
    const wide = W - GOAL;
    for (const k of [-1, 1]) {
      add(new RoundedBoxGeometry(wide, h, R, 3, 0.02), rail, k * (GOAL + wide / 2), Y + h / 2 - 0.005, s * (L + R / 2));
      add(new THREE.BoxGeometry(wide, 0.012, 0.012), neon, k * (GOAL + wide / 2), Y + 0.045, s * (L + 0.004));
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
  add(new THREE.BoxGeometry(1.06, 0.018, 0.1), neon, 0, 0.215, 0, board);
  add(new THREE.BoxGeometry(1.06, 0.018, 0.1), neon, 0, -0.215, 0, board);
  for (const x of [-0.38, 0.38]) add(new THREE.CylinderGeometry(0.018, 0.018, 1, 10), rail, x, -0.7, -0.05, board);
  for (const y of [-0.05, 0.05]) add(new THREE.BoxGeometry(0.024, 0.024, 0.01), lit('#FFFFFF'), 0, y, 0.054, board);
  const SEGMENTS: readonly (readonly [number, number, boolean])[] = [[0, 1, true], [1, 0.5, false], [1, -0.5, false], [0, -1, true], [-1, -0.5, false], [-1, 0.5, false], [0, 0, true]];
  const DIGITS = ['1111110', '0110000', '1101101', '1111001', '0110011', '1011011', '1011111', '1110000', '1111111', '1111011'];
  // the bars of the four digits are one drawing: what changes is their colour
  const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.01), new THREE.MeshBasicMaterial(), 28);
  bars.frustumCulled = false;
  board.add(bars);
  const OFF = new THREE.Color('#0E1530');
  const spot = new THREE.Matrix4();
  const digit = (k: number, x: number, color: string) => {
    const on = new THREE.Color(color);
    SEGMENTS.forEach(([sx, sy, flat], i) => { bars.setMatrixAt(k * 7 + i, spot.makeScale(flat ? 0.085 : 0.02, flat ? 0.02 : 0.095, 1).setPosition(x + sx * 0.052, sy * 0.11, 0.054)); bars.setColorAt(k * 7 + i, OFF); });
    return { show: (n: number | null) => SEGMENTS.forEach((_, i) => putColor(bars, k * 7 + i, n !== null && DIGITS[n]![i] === '1' ? on : OFF)) };
  };
  const mine = PAINT[style.colors[0]] ?? PAINT.red!;
  const other = PAINT[style.colors[1]] ?? PAINT.blue!;
  const digits = [digit(0, -0.34, mine), digit(1, -0.18, mine), digit(2, 0.18, other), digit(3, 0.34, other)];
  let shownScore = '';

  /* ------------------------------------------------ mallets, pucks, tokens */
  const lathe = (pts: readonly (readonly [number, number])[], n = 40) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), quality.detail < 1 ? 26 : n);
  const M = MALLET;
  const mallets = style.colors.map((name, i) => {
    const g = new THREE.Group();
    const tone = PAINT[name] ?? PAINT.red!;
    const shape = MALLETS[style.shapes[i]!] ? style.shapes[i]! : 'classic';
    add(lathe(MALLETS[shape]!.map(([r, y]) => [r * M, y])), new THREE.MeshPhysicalMaterial({ color: tone, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1, emissive: tone, emissiveIntensity: 0.16 }), 0, 0, 0, g);
    add(new THREE.TorusGeometry(M * 0.985, 0.0042, 8, 44).rotateX(Math.PI / 2), lit('#FFFFFF'), 0, 0.021, 0, g);
    if (shape === 'gear') { const teeth = new THREE.InstancedMesh(new THREE.BoxGeometry(0.014, 0.022, 0.018), new THREE.MeshStandardMaterial({ color: tone, roughness: 0.3, metalness: 0.3 }), 14); const q = new THREE.Matrix4(); for (let k = 0; k < 14; k += 1) { const a = (k / 14) * Math.PI * 2; teeth.setMatrixAt(k, q.makeRotationY(-a).setPosition(Math.cos(a) * M * 0.93, 0.02, Math.sin(a) * M * 0.93)); } g.add(teeth); }
    if (shape === 'ufo') { const dome = add(new THREE.SphereGeometry(0.03, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: '#BFF6FF', transparent: true, opacity: 0.55, roughness: 0.05, clearcoat: 1, emissive: '#27E3F5', emissiveIntensity: 0.25 }), 0, 0.085, 0, g); dome.scale.y = 1.25; for (let k = 0; k < 8; k += 1) add(new THREE.SphereGeometry(0.0062, 10, 8), lit(['#FFE27A', '#7CF5FF', '#FF8FD0'][k % 3]!), Math.cos((k * Math.PI) / 4) * M * 0.82, 0.041, Math.sin((k * Math.PI) / 4) * M * 0.82, g); }
    if (shape === 'crystal') for (let k = 0; k < 6; k += 1) { const a = (k * Math.PI) / 3; const q = add(new THREE.OctahedronGeometry(0.017, 0), new THREE.MeshPhysicalMaterial({ color: '#FFFFFF', emissive: tone, emissiveIntensity: 0.7, roughness: 0.05, clearcoat: 1, flatShading: true }), Math.cos(a) * M * 0.66, 0.052, Math.sin(a) * M * 0.66, g); q.scale.y = 1.7; q.rotation.z = -Math.cos(a) * 0.4; q.rotation.x = Math.sin(a) * 0.4; }
    if (shape === 'star') for (let k = 0; k < 5; k += 1) add(new THREE.SphereGeometry(0.012, 14, 10), new THREE.MeshStandardMaterial({ color: '#FFFFFF', emissive: tone, emissiveIntensity: 0.9, roughness: 0.2 }), Math.cos((k * Math.PI * 2) / 5) * M * 0.72, 0.046, Math.sin((k * Math.PI * 2) / 5) * M * 0.72, g);
    if (shape === 'crown') for (let k = 0; k < 6; k += 1) add(new THREE.SphereGeometry(0.0085, 12, 8), new THREE.MeshStandardMaterial({ color: '#FFF3C4', emissive: '#FFD23F', emissiveIntensity: 0.5, roughness: 0.2 }), Math.cos((k * Math.PI) / 3) * M * 0.48, 0.118, Math.sin((k * Math.PI) / 3) * M * 0.48, g);
    scene.add(g);
    return g;
  });
  const P = PUCK;
  const puckShape = lathe([[0, 0.003], [P * 0.94, 0.003], [P, 0.008], [P, 0.018], [P * 0.94, 0.023], [P * 0.78, 0.023], [P * 0.74, 0.02], [P * 0.4, 0.02], [P * 0.36, 0.023], [0, 0.023]]);
  const [base, rim, kind] = PUCKS[style.puck] ?? PUCKS.table!;
  const puckTone = base || mood.puck;
  const pucks = [puckTone, '#B06BFF'].map((tone, which) => {
    const g = new THREE.Group();
    if (which === 0 && kind > 0) {
      const face = drawn(128, 128, (px, py) => puckFace(kind, (px + 0.5) / 64 - 1, (py + 0.5) / 64 - 1, rgb(base), rgb(rim)), false);
      add(puckShape, new THREE.MeshStandardMaterial({ color: kind === 4 ? rim : kind === 2 ? rim : tone, roughness: kind === 3 ? 0.2 : 0.35, metalness: kind === 3 ? 0.6 : 0, emissive: tone, emissiveIntensity: 0.15, envMapIntensity: 0.9 }), 0, 0, 0, g);
      add(new THREE.CircleGeometry(P * 0.96, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: face, roughness: kind === 3 ? 0.25 : 0.4, metalness: kind === 3 ? 0.4 : 0, emissiveMap: face, emissive: '#FFFFFF', emissiveIntensity: 0.35, transparent: true }), 0, 0.0236, 0, g);
      scene.add(g);
      return g;
    }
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
    if (k === 0) { const q = add(lathe(MALLETS.classic!.map(([r, y]) => [r * M, y]), 24), m, 0, -0.035, 0, g); q.scale.setScalar(0.62); }
    else if (k === 1) for (const x of [-0.022, 0.022]) add(new THREE.CylinderGeometry(0.024, 0.024, 0.014, 20), m, x, x, 0, g).rotation.x = 0.7;
    else if (k === 2) { const s = add(new THREE.CylinderGeometry(0.04, 0.012, 0.018, 6), m, 0, 0, 0, g); s.rotation.x = Math.PI / 2; }
    else { add(new THREE.ConeGeometry(0.018, 0.05, 16), m, 0, 0.022, 0, g); add(new THREE.CylinderGeometry(0.018, 0.018, 0.034, 16), lit('#FFFFFF'), 0, -0.018, 0, g); }
    g.position.y = 0.09;
    token.add(g);
    return g;
  });
  const shadows = createShadows(5, mood.shine > 0.5 ? 0.75 : 0.45);
  scene.add(shadows.mesh);

  const extras = createExtras(style.place, Y, quality.detail, style.motion);
  scene.add(extras.group);

  const MANY = quality.detail < 1 ? 70 : 130;
  const sparks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowMap, transparent: true, blending: mood.shine > 0.5 ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false }), MANY);
  sparks.frustumCulled = false;
  scene.add(sparks);
  const dust = Array.from({ length: MANY }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, span: 1, size: 0.03, tone: '#FFFFFF' }));
  let next = 0;
  const speck = (x: number, y: number, z: number, vx: number, vy: number, vz: number, span: number, size: number, tone: string) => { Object.assign(dust[next]!, { x, y, z, vx, vy, vz, life: span, span, size, tone }); next = (next + 1) % MANY; };
  const confetti = createConfetti([mood.tube, mood.far, '#FFFFFF', '#FFCE2E', mine]);
  scene.add(confetti.mesh);

  const sparkle = swarm(sparks, camera);
  for (const g of [...mallets, ...pucks, ...inside]) joinStill(g);
  joinStill(scene, [neon, surface, token, hall.mesh, extras.group, ...flashes, ...guards, ...mallets, ...pucks, bars]);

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
  /** A hard shot holds the picture for a moment (the match itself goes on). */
  let stop = 0;
  let held: number[] | null = null;
  /** The puck of the last goal: it slides on into the slot and falls. */
  let fall: { x: number; z: number; vx: number; vz: number; t: number } | null = null;
  let lastWay: [number, number] = [0, 0];
  let lastGoal: [number, number] = [0, 0];
  const tail = (TAILS[style.tail] ?? []);
  let tailAt = 0;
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
      // on a screen that lies on its side the eye comes down a little: the whole hall behind the table and its scoreboard are seen
      const low = aspect > 1.3 && style.camera !== 'top';
      const pitch = low ? 0.66 : view.pitch;
      target.y = low ? Y + 0.06 : Y;
      const d = fitDistance(low ? [...corners, { x: 0, y: 1.43, z: -L - 0.34 }] : corners, target, 0, pitch, view.fov, aspect, low ? 0.03 : 0.015);
      const e = eyeAt(target, 0, pitch, d);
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
      const real = f.at.map((v) => v * flip);
      // after a stop the picture catches up within a few frames
      if (stop > 0) { stop -= dt; held ??= real; } else if (held) { const k = Math.min(1, dt * 30); held = held.map((v, i) => v + (real[i]! - v) * k); if (held.every((v, i) => Math.abs(v - real[i]!) < 0.004)) held = null; }
      const at = held ?? real;
      hall.update(time);
      extras.update(dt, s, flip);
      for (const w of waves) w.value.z = Math.min(9, w.value.z + dt);
      // I am always the near mallet.
      const [me, he] = seat === 1 ? [1, 0] as const : [0, 1] as const;
      lastGoal = lastPuck[0]!;
      for (const [i, n] of [me, he].entries()) {
        const g = mallets[i]!;
        g.position.set(at[n * 2]!, Y, at[n * 2 + 1]!);
        const want = malletSize(s, n) / MALLET;
        g.scale.setScalar(g.scale.x + (want - g.scale.x) * Math.min(1, dt * 9));
        shadows.set(i, g.position.x + 0.01, Y + 0.0015, g.position.z + 0.012, MALLET * 1.5 * g.scale.x);
        guards[i]!.visible = goalHalf(s, n) < GOAL && (s.shield[n] > 90 || Math.floor(time * 8) % 2 === 0);
        if (s.fast[n] && style.motion && Math.random() < dt * 60) { const a = Math.random() * 6.3; speck(g.position.x + Math.cos(a) * MALLET * g.scale.x, Y + 0.02, g.position.z + Math.sin(a) * MALLET * g.scale.x, -Math.cos(a) * 0.05, 0.22, -Math.sin(a) * 0.05, 0.4, 0.05, Math.random() < 0.5 ? '#FFE27A' : '#FF8A1E'); }
        if (s.rocket[n] > 0 && style.motion && Math.random() < dt * 45) speck(g.position.x + (Math.random() - 0.5) * 0.1, Y + 0.03, g.position.z + (Math.random() - 0.5) * 0.1, 0, 0.25, 0, 0.45, 0.07, '#FF7A2E');
      }
      for (let i = 0; i < 2; i += 1) {
        const g = pucks[i]!;
        const there = i < s.pucks.length;
        g.visible = there;
        if (!there) { shadows.hide(2 + i); continue; }
        const [x, z] = [at[4 + i * 2]!, at[5 + i * 2]!];
        g.position.set(x, Y + 0.004, z);
        g.scale.setScalar(1);
        if (i === 0 && fall) {
          // the slot swallows it; then the next one drops onto the middle
          fall.t += dt;
          if (fall.t < 0.55) { fall.x += fall.vx * dt; fall.z += fall.vz * dt; fall.vx *= Math.exp(-dt * 6); fall.vz *= Math.exp(-dt * 7); g.position.set(fall.x, Y + 0.004 - Math.max(0, fall.t - 0.12) ** 2 * 0.9, fall.z); shadows.hide(2); continue; }
          const k = Math.min(1, (fall.t - 0.55) / 0.28);
          g.position.y = Y + 0.004 + (1 - k) ** 2 * 0.22; g.scale.setScalar(0.4 + 0.6 * k);
          if (k >= 1) { fall = null; if (style.motion) ripple(x, z, 0.5); }
        }
        shadows.set(2 + i, x + 0.006, Y + 0.001, z + 0.008, PUCK * 1.5);
        const speed = Math.hypot(s.pucks[i]![2], s.pucks[i]![3]);
        const [ox, oz] = lastPuck[i]!;
        const way = Math.hypot(x - ox, z - oz);
        if (style.trail && speed > 0.5 && way < 0.3) {
          const hot = s.rocket[s.last] > 0;
          const burning = hot || speed > s.top * 1.12;
          const steps = Math.min(4, Math.ceil(way / 0.02));
          for (let k = 0; k < steps; k += 1) speck(ox + ((x - ox) * k) / steps, Y + 0.012, oz + ((z - oz) * k) / steps, 0, burning ? 0.12 : 0, 0, burning ? 0.4 : tail.length > 0 ? 0.34 : 0.22, PUCK * (burning ? 2.6 : 1.9), burning ? '#FF7A2E' : i === 1 ? '#B06BFF' : tail.length > 0 ? tail[(tailAt = (tailAt + 1) % (tail.length * 3)) % tail.length]! : puckTone);
        }
        if (i === 0 && way < 0.3 && dt > 0) lastWay = [(x - ox) / dt, (z - oz) / dt];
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
        if (style.motion && (e[1] === 'hit' || e[1] === 'wall') && e[4] > 0.9) ripple(ex, ey, Math.min(0.55, e[4] * 0.11));
        if (e[1] === 'jelly') { extras.sting(ex); if (style.motion) for (let i = 0; i < 9; i += 1) { const a = Math.random() * 6.3; speck(ex * 0.96, Y + 0.05, ey, -Math.sign(ex) * (0.2 + Math.random() * 0.5), 0.2 + Math.random() * 0.4, Math.sin(a) * 0.5, 0.5, 0.045, ex * flip > 0 ? '#FF6EB6' : '#4FE8FF'); } }
        if (e[1] === 'fast' && style.motion) { const who = mallets[e[2] === me ? 0 : 1]!.position; ripple(who.x, who.z, 1); if (style.shake) jolt = Math.max(jolt, 0.55); stop = Math.max(stop, 0.07); for (let i = 0; i < 16; i += 1) { const a = Math.random() * 6.3; speck(who.x, Y + 0.04, who.z, Math.cos(a) * 0.9, 0.5, Math.sin(a) * 0.9, 0.45, 0.06, i % 2 ? '#FFE27A' : '#FF7A2E'); } }
        if (e[1] === 'hit' && e[4] > 3.2 && style.motion) { stop = Math.max(stop, 0.045); if (style.shake) jolt = Math.max(jolt, 0.3); }
        // The goal that was hit belongs to the other side.
        if (e[1] === 'goal') {
          const end = e[2] === me ? -1 : 1;
          glow[e[2] === me ? 1 : 0] = 1;
          if (style.motion) {
            const v = Math.hypot(...lastWay) || 1;
            fall = { x: lastGoal[0], z: end * Math.max(L, Math.abs(lastGoal[1])), vx: (lastWay[0] / v) * 0.25, vz: end * 0.55, t: 0 };
            run.value = 1; runAt.value = end; runTone.value.set(PAINT[style.colors[end < 0 ? 0 : 1]!] ?? PAINT.red!);
            ripple(0, end * L * 0.9, 1);
          }
        }
      }
      const score = `${f.sure.score[me]}:${f.sure.score[he]}`;
      if (score !== shownScore) {
        shownScore = score;
        for (const [i, n] of [f.sure.score[me], f.sure.score[he]].entries()) { digits[i * 2]!.show(n >= 10 ? Math.floor(n / 10) % 10 : null); digits[i * 2 + 1]!.show(n % 10); }
      }
      glow = glow.map((g, i) => { const m = flashes[i]!; m.visible = g > 0; m.scale.setScalar(0.6 + (1 - g) * 1.6); (m.material as THREE.MeshBasicMaterial).opacity = g; return Math.max(0, g - dt * 1.1); });
      run.value = Math.max(0, run.value - dt * 0.72);
      if (run.value > 0 && flashTones.length > 0) runTone.value.copy(flashTones[Math.floor(time * 9) % flashTones.length]!);
      // one goal from the end: the edge turns red and beats like a heart
      const last = matchPoint(f.sure) && f.running;
      const heart = style.motion ? 0.45 + 0.4 * Math.max(0, Math.sin(time * 7)) ** 3 : 0.6;
      danger.value += ((last ? heart : 0) - danger.value) * Math.min(1, dt * 6);

      sparkle.begin();
      for (let i = 0; i < MANY; i += 1) {
        const q = dust[i]!;
        if (q.life <= 0) continue;
        q.life -= dt;
        q.vy -= dt * 1.2 * (q.vx === 0 && q.vz === 0 ? 0 : 1);
        q.x += q.vx * dt; q.y = Math.max(Y + 0.006, q.y + q.vy * dt); q.z += q.vz * dt;
        const k = Math.max(0, q.life / q.span);
        c.set(q.tone).multiplyScalar(mood.shine > 0.5 ? 0.55 * k : 1);
        sparkle.add(q.x, q.y, q.z, q.size * (0.35 + 0.65 * k), c.r, c.g, c.b);
      }
      sparkle.end();
      confetti.step(dt, 3);

      jolt = Math.max(0, jolt - dt * 3);
      const sway = style.motion && style.camera !== 'top' ? 0.05 : 0;
      const lean = (pucks[0]!.position.x * sway - (camera.position.x - eye.x)) * (fresh ? 1 : Math.min(1, dt * 3));
      const x = fresh ? eye.x : camera.position.x + lean;
      camera.position.set(x + (Math.random() - 0.5) * jolt * jolt * 0.03, eye.y + (Math.random() - 0.5) * jolt * jolt * 0.03, eye.z);
      camera.lookAt(target.x, target.y, target.z - lift);
      for (const m of flashes) m.quaternion.copy(camera.quaternion);
      fresh = false;
      return true;
    },
    dispose() { freeLight(); shadows.dispose(); hall.dispose(); glowMap.dispose(); disposeScene(scene); },
  };
}
