import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { loadModel, loadPicture, meshGeometry } from '../../../kit/stage/assets';
import { createConfetti } from '../../../kit/stage/confetti';
import { eyeAt, fitDistance, type Point } from '../../../kit/stage/frame';
import { createOrbit } from '../../../kit/stage/orbit';
import { drawn, skyPicture } from '../../../kit/stage/pictures';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { createShadows, disposeScene, lightStudio } from '../../../kit/stage/studio';
import type { Hole, P2 } from '../engine/holes';
import { CUP, R, TURN, heightAt, inside, setBall, slideAt, spinAt, step, type Ball, type Bang, type Putt } from '../engine/physics';

import { LAWN, boardGeometry, grassGeometry, patchGeometry } from './ground';

/* eslint-disable @typescript-eslint/no-require-imports */
const MODEL = require('../../../../../../assets/games/golf/golf.glb') as number;
const TURF = require('../../../../../../assets/games/textures/turf.jpg') as number;
const FELT = require('../../../../../../assets/games/textures/felt.jpg') as number;

interface Sky { top: string; low: string; lawn: string; light: string; dark: string; key: string; rim: string; sky: string; ground: string; power: number; glow: number; leaf: readonly [string, string]; water: string }
const TIMES: Readonly<Record<string, Sky>> = {
  day: { top: '#4FA9F2', low: '#CDEBFF', lawn: '#4E9A34', light: '#67CB3D', dark: '#51B52F', key: '#FFF1CF', rim: '#BFE2FF', sky: '#EAF7FF', ground: '#4F7A38', power: 1.75, glow: 0.3, leaf: ['#4FA64A', '#7CC352'], water: '#1593DB' },
  sunset: { top: '#5B3F8F', low: '#FFB27A', lawn: '#5D7E38', light: '#86BF45', dark: '#6FA83A', key: '#FFC38A', rim: '#C58CFF', sky: '#FFD9C2', ground: '#6A4A5E', power: 1.8, glow: 0.28, leaf: ['#6B8A34', '#D07A2E'], water: '#6A5BD8' },
  night: { top: '#0B1236', low: '#2C3F86', lawn: '#1F4A3C', light: '#3BA86B', dark: '#2F935C', key: '#C9DAFF', rim: '#7BE8FF', sky: '#9FB8FF', ground: '#14233A', power: 1.6, glow: 0.35, leaf: ['#1F6A55', '#2C5B7A'], water: '#2E7BE0' },
};
const BOARDS: Readonly<Record<string, readonly string[]>> = { wood: ['#C98B52', '#BE8049', '#D2965E'], white: ['#FBFAF5', '#EFEDE5'], candy: ['#F0484F', '#FFFFFF'] };

/** The ball is drawn a little larger than it is: easier to see on a phone. */
const BIG = R * 1.22;

export interface GolfStyle { time: string; wall: string; motion: boolean; preview: boolean; trail: boolean; anywhere: boolean; colors: readonly string[] }
export interface GolfScene extends StageScene {
  /** Builds a hole; the balls lie on the tee. */
  course(h: Hole): void;
  /** Rolls a ball. `late` = seconds of it that are already over. */
  putt(who: number, from: P2, p: Putt, late: number): void;
  /** Balls that do not roll lie here; null = not on the green (holed or gone). */
  sync(lies: readonly (P2 | null)[]): void;
  /** I may putt this ball now. */
  ready(who: number | null): void;
  look(follow: boolean, top: boolean): void;
  rolling(who?: number): boolean;
  celebrate(): void;
}

/** Arrows for the boost strips. */
const arrowPicture = () => drawn(64, 64, (x, y) => { const k = (x + Math.abs(y - 32)) % 64; return k > 14 && k < 34 ? [255, 255, 255, 235] : [255, 140, 40, 190]; });
/** Light nets on water; tiles in both directions. */
const ripplePicture = () => {
  const k = (Math.PI * 2) / 64;
  const t = drawn(64, 64, (x, y) => {
    const a = Math.sin((x + 5 * Math.sin(y * k * 2)) * k * 2) + Math.sin((y + 6 * Math.sin(x * k)) * k * 3);
    const c = 175 + 80 * Math.max(0, 1 - Math.abs(a) * 3.2);
    return [c, c, Math.min(255, c + 25), 255];
  });
  t.repeat.set(2, 2);
  return t;
};

export async function buildGolf(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: GolfStyle, on: { clock(): number; bang(b: Bang, mine: boolean): void; end(who: number, out: Ball['out']): void; aim(power: number): void; putt(angle: number, power: number, tick: number): void }): Promise<GolfScene> {
  const sky = TIMES[style.time] ?? TIMES.day!;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 120);
  const freeLight = lightStudio(renderer, scene, { background: sky.low, key: sky.key, rim: sky.rim, sky: sky.sky, ground: sky.ground, glow: sky.glow, keyPower: sky.power }, quality.reflections);
  const heaven = skyPicture(sky.top, sky.low);
  scene.background = heaven;
  scene.fog = new THREE.Fog(new THREE.Color(sky.low), 16, 42);
  const [model, turf, felt] = await Promise.all([loadModel(MODEL), loadPicture(TURF, { repeat: 22 }), loadPicture(FELT, { repeat: 1 })]);

  const lawn = new THREE.Mesh(new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: turf, color: sky.lawn, roughness: 1, envMapIntensity: 0.2 }));
  lawn.position.y = LAWN;
  scene.add(lawn);

  // One material for everything whose colours are in its points.
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, envMapIntensity: 0.7 });
  const boards = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, envMapIntensity: 0.8 });
  const grass = new THREE.MeshStandardMaterial({ map: felt, vertexColors: true, roughness: 0.95, envMapIntensity: 0.25 });
  const light = new THREE.Color(sky.light);
  const dark = new THREE.Color(sky.dark);
  const arrows = arrowPicture();
  const ripples = ripplePicture();
  const boost = new THREE.MeshBasicMaterial({ map: arrows, transparent: true, depthWrite: false });
  const sandy = new THREE.MeshStandardMaterial({ map: felt, color: '#F0BE62', roughness: 1, envMapIntensity: 0.2 });
  const wet = new THREE.MeshPhysicalMaterial({ color: sky.water, roughness: 0.08, metalness: 0.1, envMapIntensity: 0.7, map: ripples });
  const red = new THREE.MeshStandardMaterial({ color: '#E23B40', roughness: 0.3, envMapIntensity: 0.9 });
  const cream = new THREE.MeshStandardMaterial({ color: '#FFF6E6', roughness: 0.6 });
  const black = new THREE.MeshBasicMaterial({ color: '#0C0F0C' });
  const steel = new THREE.MeshStandardMaterial({ color: '#8FE0C2', roughness: 0.25, metalness: 0.4, envMapIntensity: 1 });
  const keep = new Set<THREE.Material>([paint, boards, grass, boost, sandy, wet, red, cream, black, steel]);
  const shapes = {
    mill: meshGeometry(model, 'mill'), blades: meshGeometry(model, 'blades'), castle: meshGeometry(model, 'castle'), flag: meshGeometry(model, 'flag'),
    crown: new THREE.IcosahedronGeometry(1, 1), cone: new THREE.ConeGeometry(1, 1, 9), trunk: new THREE.CylinderGeometry(0.5, 0.7, 1, 7),
    cap: new THREE.LatheGeometry([[0, 1], [0.42, 0.93], [0.8, 0.68], [1, 0.32], [0.98, 0.18], [0.5, 0.12], [0, 0.12]].map(([x, y]) => new THREE.Vector2(x, y)), 28), stem: new THREE.CylinderGeometry(0.42, 0.55, 1, 18), dot: new THREE.SphereGeometry(1, 10, 8),
    disc: new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2), rim: new THREE.TorusGeometry(1, 0.1, 8, 36).rotateX(Math.PI / 2),
  };
  for (const g of Object.values(shapes)) if (!g.boundingSphere) g.computeBoundingSphere();

  /* ------------------------------------------------ the hole */
  let hole: Hole | null = null;
  const still = createShadows(80, 0.5);
  scene.add(still.mesh);
  let ground: THREE.Group | null = null;
  let sails: THREE.Object3D | null = null;
  let flag: THREE.Object3D | null = null;
  const blocks: { mesh: THREE.Object3D; at: (t: number) => void }[] = [];
  const posts: { mesh: THREE.Object3D; x: number; z: number; hit: number }[] = [];
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  let corners: Point[] = [];
  let middle: Point = { x: 0, y: 0, z: 0 };

  /** Everything of the last hole goes; shared shapes and materials stay. */
  const clear = () => {
    if (!ground) return;
    scene.remove(ground);
    const shared = new Set<THREE.BufferGeometry>(Object.values(shapes));
    ground.traverse((x) => { const m = x as THREE.Mesh; if (m.geometry && !shared.has(m.geometry)) m.geometry.dispose(); const mat = m.material as THREE.Material | undefined; if (mat && !keep.has(mat)) mat.dispose(); (x as THREE.InstancedMesh).dispose?.(); });
    ground = null; sails = null; flag = null;
    blocks.length = 0; posts.length = 0;
  };

  const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, s: number | [number, number, number] = 1): THREE.Mesh => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    if (typeof s === 'number') mesh.scale.setScalar(s); else mesh.scale.set(...s);
    ground!.add(mesh);
    return mesh;
  };

  function course(h: Hole): void {
    clear();
    hole = h;
    ground = new THREE.Group();
    scene.add(ground);
    const walls = (BOARDS[style.wall] ?? BOARDS.wood!).map((x) => new THREE.Color(x));
    add(grassGeometry(h, light, dark, quality.detail < 1 ? 0.16 : 0.1), grass);
    add(boardGeometry(h, h.out, walls, false), boards);
    for (const i of h.islands ?? []) add(boardGeometry(h, i, walls, true), boards);
    for (const [x, z, r] of h.sand ?? []) add(patchGeometry(h, x, z, r, r, true, 0.006), sandy);
    for (const [x, z, w, d] of h.water ?? []) {
      add(patchGeometry(h, x, z, w * 1.1 + 0.03, d * 1.1 + 0.03, false, 0.004), cream);
      add(patchGeometry(h, x, z, w, d, false, 0.008), wet);
    }
    for (const b of h.boosts ?? []) {
      const g = patchGeometry(h, b.x, b.z, b.w, b.d, false, 0.008);
      const uv = g.attributes.uv!;
      const p = g.attributes.position!;
      for (let i = 0; i < uv.count; i += 1) { const along = (p.getX(i) - b.x) * b.to[0] + (p.getZ(i) - b.z) * b.to[1]; const side = (p.getX(i) - b.x) * -b.to[1] + (p.getZ(i) - b.z) * b.to[0]; uv.setXY(i, along * 1.6, side / (Math.abs(b.to[1]) > 0.5 ? b.w : b.d) / 2 + 0.5); }
      add(g, boost);
    }
    for (const [x, z, r] of h.posts ?? []) {
      const y = heightAt(h, x, z);
      const g = new THREE.Group();
      g.position.set(x, y, z);
      const stem = new THREE.Mesh(shapes.stem, cream);
      stem.scale.set(r, 0.16, r); stem.position.y = 0.08;
      const cap = new THREE.Mesh(shapes.cap, red);
      cap.scale.set(r * 1.18, r * 1.05, r * 1.18); cap.position.y = 0.08;
      const dots = new THREE.InstancedMesh(shapes.dot, cream, 7);
      [[0, 0], [0.62, 0.2], [0.62, 1.25], [0.62, 2.3], [0.62, 3.35], [0.62, 4.4], [0.62, 5.45]].forEach(([f, a], i) => { o.position.set(Math.cos(a!) * f! * r * 1.15, 0.08 + r * (f === 0 ? 1.03 : 0.86), Math.sin(a!) * f! * r * 1.15); o.scale.set(r * 0.17, r * 0.07, r * 0.17); o.rotation.set(0, 0, 0); o.updateMatrix(); dots.setMatrixAt(i, o.matrix); });
      g.add(stem, cap, dots);
      ground.add(g);
      posts.push({ mesh: g, x, z, hit: 0 });
    }
    if (h.mill) {
      const s = 1.7;
      const m = add(shapes.mill, paint, h.mill.x, 0, h.mill.z, [s, s * 0.74, s]);
      m.rotation.y = Math.PI;
      const b = add(shapes.blades, paint, h.mill.x, 0.957 * s * 0.74, h.mill.z + 0.446 * s + 0.12, [s * 1.05, s * 1.05, s * 0.8]);
      sails = b;
    }
    if (h.castle) add(shapes.castle, paint, h.castle[0], 0, h.castle[1], 1.7);
    for (const s of h.slides ?? []) {
      const m = add(new RoundedBoxGeometry(s.w * 2, 0.26, s.d * 2, 2, 0.05), red, s.x, heightAt(h, s.x, s.z) + 0.13, s.z);
      const stripe = new THREE.Mesh(new RoundedBoxGeometry(s.w * 0.5, 0.27, s.d * 2 + 0.01, 2, 0.05), cream);
      m.add(stripe);
      const rail = add(new THREE.BoxGeometry((s.far + s.w) * 2, 0.006, 0.05), steel, s.x, heightAt(h, s.x, s.z) + 0.005, s.z);
      rail.renderOrder = 1;
      blocks.push({ mesh: m, at: (t) => { m.position.x = slideAt(s, t); } });
    }
    for (const s of h.spins ?? []) {
      const g = new THREE.Group();
      g.position.set(s.x, heightAt(h, s.x, s.z), s.z);
      const beam = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, s.r * 2 - 0.02, 6, 14).rotateZ(Math.PI / 2), red);
      beam.position.y = 0.1;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.26, 24), cream);
      hub.position.y = 0.13;
      const knob = new THREE.Mesh(shapes.dot, steel);
      knob.scale.setScalar(0.11); knob.position.y = 0.28;
      for (const k of [-1, 1]) for (const f of [0.45, 0.8]) { const band = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.16, 14).rotateZ(Math.PI / 2), cream); band.position.set(k * f * s.r, 0.1, 0); g.add(band); }
      g.add(beam, hub, knob);
      ground.add(g);
      blocks.push({ mesh: g, at: (t) => { g.rotation.y = -spinAt(s, t); } });
    }
    for (const p of h.pipes ?? []) for (const [at, exit] of [[p.from, false], [p.to, true]] as const) {
      const y = heightAt(h, at[0], at[1]);
      if (!exit) { add(shapes.disc, black, at[0], y + 0.007, at[1], 0.17); add(shapes.rim, steel, at[0], y + 0.012, at[1], 0.185); continue; }
      const tube = add(new THREE.TorusGeometry(0.17, 0.05, 12, 30), steel, at[0], y + 0.15, at[1] - p.out[1] * 0.02);
      const hollow = add(new THREE.CircleGeometry(0.16, 24), black, at[0], y + 0.15, at[1] - p.out[1] * 0.06);
      const turn = Math.atan2(p.out[0], p.out[1]);
      tube.rotation.y = turn; hollow.rotation.y = turn;
    }
    // Cup and flag.
    const cy = heightAt(h, h.cup[0], h.cup[1]);
    add(shapes.disc, black, h.cup[0], cy + 0.009, h.cup[1], CUP * 0.96);
    add(shapes.rim, cream, h.cup[0], cy + 0.009, h.cup[1], CUP);
    flag = add(shapes.flag, paint, h.cup[0], cy, h.cup[1], 1.15);
    flag.rotation.y = Math.PI * 0.85;
    // The tee: a little mat.
    const mat = add(new RoundedBoxGeometry(0.62, 0.012, 0.42, 2, 0.006), new THREE.MeshStandardMaterial({ color: '#2B3A55', roughness: 0.9 }), h.tee[0], heightAt(h, h.tee[0], h.tee[1]) + 0.004, h.tee[1]);
    mat.renderOrder = 1;

    // Trees, bushes and flowers around it: the same garden every time a hole is built.
    let seed = [...h.id].reduce((a, x) => a * 31 + x.charCodeAt(0), 7) % 2147483647;
    const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const [xs, zs] = [h.out.map((p) => p[0]), h.out.map((p) => p[1])];
    const box = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
    const many = quality.detail < 1 ? 26 : 46;
    const spots: { x: number; z: number; s: number; kind: number }[] = [];
    for (let i = 0; i < 600 && spots.length < many; i += 1) {
      const x = (rand() - 0.5) * 17;
      const z = -11 + rand() * 17;
      const s = 0.55 + rand() * 0.6;
      const near = z > box.z0 && Math.abs(x) < 5 ? 0.3 + s * 1.15 : 0.3 + s * 0.75;
      if (inside(h.out, x, z) || h.out.some((a, k) => { const b = h.out[(k + 1) % h.out.length]!; const [ex, ez] = [b[0] - a[0], b[1] - a[1]]; const t = Math.min(1, Math.max(0, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez))); return Math.hypot(a[0] + ex * t - x, a[1] + ez * t - z) < near; })) continue;
      // Nothing tall between the player and the grass.
      if (z > box.z1 - 0.5 && Math.abs(x) < 5) continue;
      if (spots.some((q) => Math.hypot(q.x - x, q.z - z) < 0.7)) continue;
      spots.push({ x, z, s, kind: rand() < 0.45 ? 0 : 1 });
    }
    const leaf = new THREE.MeshStandardMaterial({ roughness: 0.9, envMapIntensity: 0.3, flatShading: true });
    const round = new THREE.InstancedMesh(shapes.crown, leaf, spots.length * 2);
    const firs = new THREE.InstancedMesh(shapes.cone, leaf, spots.length * 3);
    const trunks = new THREE.InstancedMesh(shapes.trunk, new THREE.MeshStandardMaterial({ color: '#8A5A3A', roughness: 1 }), spots.length);
    let [r1, f1] = [0, 0];
    const place = (m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, turn: number, tone: number) => { o.position.set(x, y, z); o.scale.set(sx, sy, sx); o.rotation.set(0, turn, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(sky.leaf[0]).lerp(new THREE.Color(sky.leaf[1]), tone)); };
    spots.forEach((q, i) => {
      o.position.set(q.x, LAWN + q.s * 0.3, q.z); o.scale.set(q.s * 0.16, q.s * 0.7, q.s * 0.16); o.rotation.set(0, 0, 0); o.updateMatrix(); trunks.setMatrixAt(i, o.matrix);
      if (q.kind === 0) { place(round, r1, q.x, LAWN + q.s * 0.95, q.z, q.s * 0.55, q.s * 0.6, rand() * 6, rand()); place(round, r1 + 1, q.x + q.s * 0.3, LAWN + q.s * 0.75, q.z + q.s * 0.15, q.s * 0.36, q.s * 0.36, rand() * 6, rand()); r1 += 2; }
      else for (let k = 0; k < 3; k += 1) { place(firs, f1, q.x, LAWN + q.s * (0.62 + k * 0.42), q.z, q.s * (0.56 - k * 0.13), q.s * 0.75, rand() * 6, 0.1 + k * 0.3); f1 += 1; }
    });
    round.count = r1; firs.count = f1;
    const flowers = new THREE.InstancedMesh(shapes.dot, new THREE.MeshStandardMaterial({ roughness: 0.7 }), 90);
    let fl = 0;
    for (let i = 0; i < 400 && fl < 90; i += 1) {
      const [x, z] = [(rand() - 0.5) * 13, -7 + rand() * 14];
      if (x > box.x0 - 0.3 && x < box.x1 + 0.3 && z > box.z0 - 0.3 && z < box.z1 + 0.3) continue;
      o.position.set(x, LAWN + 0.05, z); o.scale.setScalar(0.035 + rand() * 0.025); o.rotation.set(0, 0, 0); o.updateMatrix();
      flowers.setMatrixAt(fl, o.matrix); flowers.setColorAt(fl, c.set(['#FFFFFF', '#FFD84D', '#FF7FA5', '#B48CFF'][fl % 4]!)); fl += 1;
    }
    flowers.count = fl;
    ground.add(round, firs, trunks, flowers);

    for (let i = 0; i < 80; i += 1) still.hide(i);
    let sh = 0;
    for (const q of spots) { still.set(sh, q.x + q.s * 0.18, LAWN + 0.01, q.z + q.s * 0.12, q.s * 0.95); sh += 1; }
    for (const [x, z, r] of h.posts ?? []) { still.set(sh, x + r * 0.2, heightAt(h, x, z) + 0.01, z + r * 0.2, r * 1.75); sh += 1; }
    for (const at of [h.mill ? ([h.mill.x, h.mill.z] as const) : null, h.castle ?? null]) if (at) { still.set(sh, at[0] + 0.1, 0.012, at[1] + 0.1, 1.55); sh += 1; }

    corners = h.out.flatMap(([x, z]) => [{ x, y: heightAt(h, x, z) + 0.3, z }]);
    corners.push({ x: h.cup[0], y: cy + 0.9, z: h.cup[1] });
    middle = { x: (box.x0 + box.x1) / 2, y: 0, z: (box.z0 + box.z1) / 2 };
    dirty = true;
  }

  /* ------------------------------------------------ balls */
  const men = style.colors.map((color, i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(BIG, quality.detail < 1 ? 16 : 26, quality.detail < 1 ? 12 : 18), new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: quality.reflections ? 0.8 : 0, clearcoatRoughness: 0.1 }));
    m.visible = false;
    scene.add(m);
    return { mesh: m, who: i, at: null as P2 | null, sim: null as { b: Ball; tick: number; clock: number; heard: number } | null, sink: 0, x: 0, z: 0 };
  });
  const shadows = createShadows(men.length, 0.6);
  scene.add(shadows.mesh);
  const halo = new THREE.Mesh(new THREE.RingGeometry(R * 1.7, R * 2.15, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.9, depthWrite: false }));
  halo.renderOrder = 3;
  halo.visible = false;
  scene.add(halo);
  const DOTS = 26;
  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.036, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.95, depthTest: false }), DOTS);
  dots.frustumCulled = false; dots.renderOrder = 4; dots.visible = false;
  scene.add(dots);
  const bow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.75, depthTest: false }));
  bow.renderOrder = 4; bow.visible = false;
  scene.add(bow);
  const TAIL = 40;
  const tail = new THREE.InstancedMesh(new THREE.CircleGeometry(R * 0.7, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false }), TAIL);
  tail.frustumCulled = false; tail.renderOrder = 2;
  scene.add(tail);
  const trail: { x: number; y: number; z: number; age: number; who: number }[] = [];
  const drops = new THREE.InstancedMesh(shapes.dot, new THREE.MeshBasicMaterial({ color: '#DDF4FF' }), 24);
  drops.frustumCulled = false; drops.visible = false;
  scene.add(drops);
  const spray = Array.from({ length: 24 }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }));
  let spraying = 0;
  const confetti = createConfetti(['#F0484F', '#FFD84D', '#3FB6EE', '#7ED957', '#FFFFFF', '#B48CFF']);
  scene.add(confetti.mesh);

  /* ------------------------------------------------ camera and hands */
  const home = { yaw: 0, pitch: 0.98, zoom: 1 };
  const orbit = createOrbit(home, { yaw: 1.4, pitchMin: 0.4, pitchMax: 1.5, zoomMin: 0.4, zoomMax: 1.25 });
  let follow = false;
  let top = false;
  let aspect = 0.6;
  let me: number | null = null;
  let mineLast: number | null = null;
  const look = new THREE.Vector3();
  let far = 10;
  let fresh = true;
  let time = 0;
  let clock = 0;
  let dirty = true;
  let pull: { angle: number; power: number } | null = null;
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const touch = new THREE.Vector3();
  const v3 = new THREE.Vector3();
  const none = new THREE.Matrix4().makeScale(0, 0, 0);
  const m4 = new THREE.Matrix4();
  const spot = (at: THREE.Vector2, y: number): THREE.Vector3 | null => { plane.constant = -y; ray.setFromCamera(at, camera); return ray.ray.intersectPlane(plane, touch); };

  const stand = (dt: number, still: boolean) => {
    if (!hole) return;
    const { yaw, pitch, zoom } = orbit.now;
    const tall = top ? 1.5 : pitch;
    const ball = mineLast === null ? null : men[mineLast];
    let want = fitDistance(corners, middle, 0, tall, camera.fov, aspect, 0.05) * zoom;
    let [tx, ty, tz] = [middle.x, middle.y, middle.z];
    if (follow && ball?.at) { want = 6.6 * zoom; tx = ball.x; ty = heightAt(hole, ball.x, ball.z); tz = ball.z - 1.5; }
    const k = still || fresh ? 1 : 1 - Math.exp(-dt * 6);
    look.x += (tx - look.x) * k; look.y += (ty - look.y) * k; look.z += (tz - look.z) * k;
    far += (want - far) * k;
    fresh = false;
    const e = eyeAt(look, yaw, tall, far);
    camera.position.set(e.x, e.y, e.z);
    camera.up.set(-Math.sin(yaw) * Math.sin(tall), Math.cos(tall), -Math.cos(yaw) * Math.sin(tall));
    camera.lookAt(look);
  };

  const splash = (x: number, z: number) => {
    spraying = 0.8;
    drops.visible = true;
    for (const p of spray) { const a = Math.random() * 6.3; const s = 0.3 + Math.random() * 0.7; Object.assign(p, { x, y: 0.02, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 1.4 + Math.random() * 1.6 }); }
  };

  return {
    scene, camera, orbit,
    course,
    resize(w, h) { aspect = w / Math.max(1, h); fresh = true; },
    look(f, t) { follow = f; top = t; dirty = true; },
    rolling: (who) => (who === undefined ? men.some((m) => m.sim) : !!men[who]?.sim),
    celebrate() { if (hole && style.motion) confetti.burst(hole.cup[0], heightAt(hole, hole.cup[0], hole.cup[1]) + 0.4, hole.cup[1], 0.07, 4.6); dirty = true; },
    ready(who) { me = who; if (who !== null) mineLast = who; else pull = null; dirty = true; },
    sync(lies) {
      lies.forEach((p, i) => { const m = men[i]; if (!m || m.sim) return; m.at = p; if (p) { m.x = p[0]; m.z = p[1]; m.sink = 0; } });
      dirty = true;
    },
    putt(who, from, p, late) {
      const m = men[who];
      if (!m || !hole) return;
      const b = setBall(from, p);
      m.at = from; m.x = from[0]; m.z = from[1]; m.sink = 0;
      m.sim = { b, tick: p.tick, clock: Math.max(0, late), heard: 0 };
      dirty = true;
    },
    grab: {
      start(at) {
        const m = me === null ? null : men[me];
        if (!m?.at || m.sim || !hole) return false;
        const y = heightAt(hole, m.x, m.z) + R;
        v3.set(m.x, y, m.z).project(camera);
        const near = Math.hypot((v3.x - at.x) * Math.min(1, aspect), (v3.y - at.y) * Math.min(1, 1 / aspect));
        if (!style.anywhere && near > 0.2) return false;
        pull = { angle: 0, power: 0 };
        this.move(at);
        return true;
      },
      move(at) {
        const m = me === null ? null : men[me];
        if (!pull || !m || !hole) return;
        const p = spot(at, heightAt(hole, m.x, m.z) + R);
        if (!p) return;
        const [dx, dz] = [m.x - p.x, m.z - p.z];
        const d = Math.hypot(dx, dz);
        const a = Math.round((Math.atan2(dz, dx) / (Math.PI * 2)) * TURN);
        // As far as the picture reaches is full strength, whatever the zoom.
        pull = { angle: ((a % TURN) + TURN) % TURN, power: d < R * 2.2 ? 0 : Math.min(100, Math.max(1, Math.round(((d - R * 2) / (far * 0.17)) * 100))) };
        on.aim(pull.power);
        dirty = true;
      },
      end() {
        const p = pull;
        pull = null;
        on.aim(0);
        dirty = true;
        if (p && p.power > 0) on.putt(p.angle, p.power, Math.max(0, Math.round(clock * 1000)));
      },
    },
    update(dt) {
      if (!hole) return false;
      time += dt;
      let more = dirty;
      dirty = false;
      // The clock of the moving parts is the referee's, without its jumps.
      const real = on.clock() / 1000;
      clock += dt;
      if (Math.abs(real - clock) > 0.8) clock = Math.max(0, real); else clock += (real - clock) * Math.min(1, dt * 2);
      if (sails && hole.mill) { sails.rotation.z = -sailTurn(hole.mill.turn, clock); more = true; }
      for (const b of blocks) { b.at(clock); more = true; }
      if (style.motion && (hole.water?.length ?? 0) > 0) { ripples.offset.set(Math.sin(time * 0.3) * 0.3, time * 0.05 % 1); more = true; }
      if ((hole.boosts?.length ?? 0) > 0) { arrows.offset.x = -(time * 1.4) % 1; more = true; }
      for (const m of posts) if (m.hit > 0) { m.hit = Math.max(0, m.hit - dt * 4); const s = 1 + Math.sin(m.hit * Math.PI * 2.5) * 0.18 * m.hit; m.mesh.scale.set(s, 2 - s, s); more = true; }
      for (const m of men) {
        let y = 0;
        if (m.sim) {
          more = true;
          const { sim } = m;
          sim.clock += dt;
          let alive = true;
          while (alive && sim.b.t < sim.clock) alive = step(hole, sim.b, sim.tick);
          for (; sim.heard < sim.b.bangs.length; sim.heard += 1) {
            const g = sim.b.bangs[sim.heard]!;
            on.bang(g, m.who === mineLast);
            if (g.kind === 'post') { const p = posts.reduce((a, q) => (Math.hypot(q.x - sim.b.x, q.z - sim.b.z) < Math.hypot(a.x - sim.b.x, a.z - sim.b.z) ? q : a)); p.hit = 1; }
            if (g.kind === 'water') splash(sim.b.x, sim.b.z);
          }
          const [ox, oz] = [m.x, m.z];
          m.x = sim.b.x; m.z = sim.b.z;
          const d = Math.hypot(m.x - ox, m.z - oz);
          if (d > 1e-5 && d < 1) { v3.set((m.z - oz) / d, 0, -(m.x - ox) / d); m.mesh.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(v3, d / R)); }
          m.mesh.visible = sim.b.hidden <= 0;
          if (style.trail && d > 0.004 && sim.b.hidden <= 0) { trail.push({ x: m.x, y: heightAt(hole, m.x, m.z) + 0.012, z: m.z, age: 0, who: m.who }); if (trail.length > TAIL) trail.shift(); }
          if (!alive) {
            const { out } = sim.b;
            m.sim = null;
            m.at = out === null ? [m.x, m.z] : null;
            if (out === 'cup') m.sink = 0.001;
            on.end(m.who, out);
          }
        }
        if (m.sink > 0) { m.sink = Math.min(1, m.sink + dt * 5); more = m.sink < 1 || more; }
        const own = mineLast === null ? null : men[mineLast]!;
        // Balls that lie in one spot (the tee) would run into each other: there only mine is drawn.
        const under = m !== own && !m.sim && m.at && (own?.at ? Math.hypot(own.x - m.x, own.z - m.z) < R * 1.2 : men.some((q) => q.who < m.who && q.at && Math.hypot(q.x - m.x, q.z - m.z) < R * 1.2));
        const shown = !under && (m.at !== null || !!m.sim || (m.sink > 0 && m.sink < 1));
        if (!m.sim) m.mesh.visible = shown;
        y = heightAt(hole, m.x, m.z);
        m.mesh.position.set(m.x, y + BIG - (m.sink > 0 ? m.sink * 0.3 : 0), m.z);
        if (shown && m.mesh.visible && m.sink === 0) shadows.set(m.who, m.x + 0.02, y + 0.013, m.z - 0.015, R * 1.7); else shadows.hide(m.who);
      }
      // The flag makes way for a ball that comes near.
      if (flag) {
        const close = men.some((m) => (m.sim || m.sink > 0) && Math.hypot(m.x - hole!.cup[0], m.z - hole!.cup[1]) < 0.9);
        const base = heightAt(hole, hole.cup[0], hole.cup[1]);
        const goal = base + (close ? 0.55 : 0);
        if (Math.abs(flag.position.y - goal) > 0.002) { flag.position.y += (goal - flag.position.y) * Math.min(1, dt * 7); more = true; }
        if (style.motion) flag.rotation.y = Math.PI * 0.85 + Math.sin(time * 1.6) * 0.12;
      }
      for (let i = 0; i < TAIL; i += 1) {
        const p = trail[i];
        if (!p || p.age > 0.7) { tail.setMatrixAt(i, none); continue; }
        p.age += dt;
        more = true;
        const s = Math.max(0.01, 1 - p.age / 0.7);
        tail.setMatrixAt(i, m4.makeScale(s, 1, s).setPosition(p.x, p.y, p.z));
        tail.setColorAt(i, c.set(style.colors[p.who]!));
      }
      tail.instanceMatrix.needsUpdate = true;
      if (tail.instanceColor) tail.instanceColor.needsUpdate = true;
      if (spraying > 0) {
        spraying -= dt; more = true;
        spray.forEach((p, i) => { p.vy -= 6 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; o.position.set(p.x, p.y, p.z); o.rotation.set(0, 0, 0); o.scale.setScalar(p.y < 0 ? 0 : 0.022 + (i % 4) * 0.008); o.updateMatrix(); drops.setMatrixAt(i, o.matrix); });
        drops.instanceMatrix.needsUpdate = true;
        if (spraying <= 0) drops.visible = false;
      }
      more = confetti.step(dt, 7) || more;

      const mine = me === null ? null : men[me]!;
      const can = !!mine?.at && !mine.sim;
      halo.visible = can;
      if (can && mine) {
        const y = heightAt(hole, mine.x, mine.z);
        const beat = style.motion ? 0.5 + 0.5 * Math.sin(time * 4.5) : 0.7;
        halo.position.set(mine.x, y + 0.016, mine.z);
        halo.scale.setScalar(1 + beat * 0.25);
        if (style.motion) more = true;
        dots.visible = !!pull && pull.power > 0;
        bow.visible = dots.visible;
        if (pull && pull.power > 0) {
          const a = (pull.angle / TURN) * Math.PI * 2;
          const heat = c.set('#FFFFFF').lerp(new THREE.Color('#FF4B3A'), Math.max(0, pull.power - 35) / 65);
          (bow.material as THREE.MeshBasicMaterial).color.copy(heat);
          (dots.material as THREE.MeshBasicMaterial).color.copy(heat);
          bow.position.set(mine.x, y + 0.02, mine.z);
          bow.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
          bow.scale.set(0.05 + pull.power * 0.0006, 1, 0.25 + pull.power * 0.016);
          // The dots are the first stretch of the real way; without the help only a short straight line.
          const b = setBall([mine.x, mine.z], { ...pull, tick: Math.round(clock * 1000) });
          let way = 0;
          let n = 0;
          let [px, pz] = [b.x, b.z];
          const reach = style.preview ? 0.5 + pull.power * 0.032 : 0.4 + pull.power * 0.008;
          while (n < DOTS && way < reach) {
            if (style.preview) { if (!step(hole, b, Math.round(clock * 1000)) || b.hidden > 0) break; } else { b.x += Math.cos(a) * 0.02; b.z += Math.sin(a) * 0.02; }
            way += Math.hypot(b.x - px, b.z - pz);
            [px, pz] = [b.x, b.z];
            if (way > 0.16 + n * 0.145) { const s = 1 - (n / DOTS) * 0.55; dots.setMatrixAt(n, m4.makeScale(s, 1, s).setPosition(b.x, heightAt(hole, b.x, b.z) + 0.02, b.z)); n += 1; }
          }
          for (; n < DOTS; n += 1) dots.setMatrixAt(n, none);
          dots.instanceMatrix.needsUpdate = true;
        }
      } else { dots.visible = false; bow.visible = false; }
      const [lx, lz, lf] = [look.x, look.z, far];
      stand(dt, !style.motion);
      if (Math.abs(lx - look.x) + Math.abs(lz - look.z) + Math.abs(lf - far) > 0.0008) more = true;
      return more;
    },
    dispose() { clear(); freeLight(); shadows.dispose(); heaven.dispose(); arrows.dispose(); ripples.dispose(); still.dispose(); for (const g of Object.values(shapes)) g.dispose(); for (const m of keep) m.dispose(); disposeScene(scene); },
  };
}
const sailTurn = (turn: number, t: number): number => (t / turn) * Math.PI * 2;
