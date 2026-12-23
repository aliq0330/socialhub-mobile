import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { loadModel, loadPicture } from '../../../kit/stage/assets';
import { createConfetti } from '../../../kit/stage/confetti';
import { createDie, dieGeometry } from '../../../kit/stage/dice';
import { DICE } from '../../../kit/stage/diceLooks';
import { eyeAt, fitDistance, type Point } from '../../../kit/stage/frame';
import { createOrbit } from '../../../kit/stage/orbit';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { createShadows, disposeScene, lightStudio } from '../../../kit/stage/studio';
import { WALNUT, createTable } from '../../../kit/stage/table';
import { FIELDS, TILES } from '../engine/board';
import type { Owned } from '../engine/engine';
import { BOARDS, OTHER_PAWNS, PAWNS, SEAT_INKS } from '../skins';

import { createBits } from './bits';
import { CORNER, HALF, MAP_AT, ON_MAP, TRAY, fieldAt, isCorner, sideOf, siteOf, spotOf, standOn, wayTo, yawOf } from './places';
import { createSea } from './sea';

/* eslint-disable @typescript-eslint/no-require-imports */
const MODEL = require('../../../../../../assets/games/estate/estate.glb') as number;
const PRINT = require('../../../../../../assets/games/estate/board.png') as number;

/** Height of the fields' faces; the sea lies lower. */
const TOP = 0.42;
const FACE = TOP + 0.052;
const SEA = 0.2;
const DIE = 0.62;
/** What grows on a city, by level; the landmark (4) is the city's own model. */
const GROWN = ['flag', 'house', 'block', 'tower'] as const;

export interface EstateStyle { table: string; board: string; sea: string; pawn: string; dice: string; trail: string; motion: boolean; seats: number; me: number }
export interface Standing { land: Readonly<Record<number, Owned>>; at: readonly number[]; out: readonly boolean[]; seatOf(id: string): number; festival: number | null }
export type Place = { seat: number } | { tile: number } | 'bank';

export interface EstateScene extends StageScene {
  /** The picture as the referee says it is. */
  sync(s: Standing): void;
  roll(a: number, b: number, mine: boolean, seconds: number): void;
  walk(seat: number, from: number, to: number, how: 'walk' | 'back' | 'fly', step: number): void;
  /** Something new on a field: bought, built, taken over. */
  raise(tile: number, seat: number, level: number): void;
  drop(tile: number): void;
  coins(from: Place, to: Place, amount: number, seconds: number): void;
  festival(tile: number | null): void;
  thunder(): void;
  out(seat: number): void;
  offer(tiles: readonly number[], chosen: number | null): void;
  ready(on: boolean): void;
  /** Goes near a field, or back to the whole board. */
  look(at: number | null): void;
  view(kind: string): void;
  celebrate(seat: number): void;
}

interface Piece { geo: THREE.BufferGeometry; m: THREE.Matrix4 }
interface Man { seat: number; way: boolean; at: THREE.Vector3; yaw: number; goal: number; lift: number; squash: number; size: number; aim: number; legs: { to: THREE.Vector3; high: number; time: number; fly?: boolean; land?: () => void }[]; from: THREE.Vector3; t: number; tile: number; gone: number; parts: THREE.Mesh[]; base: THREE.Matrix4[] }

export async function buildEstate(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: EstateStyle, on: { tile(i: number): void; tray(): void; hop(kind: 'step' | 'die' | 'build' | 'land', strength: number): void }): Promise<EstateScene> {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 90);
  const freeLight = lightStudio(renderer, scene, { background: '#1D2B45', key: '#FFF0D2', rim: '#A9CBFF', sky: '#EAF4FF', ground: '#6B5A48', glow: 0.34, keyPower: 2.1 }, quality.reflections);
  const paint = BOARDS[style.board] ?? BOARDS.cream!;
  const [table, model, print, wMap, wNor] = await Promise.all([createTable(style.table, 26), loadModel(MODEL), loadPicture(PRINT), loadPicture(WALNUT.map), loadPicture(WALNUT.normal, { color: false })]);
  scene.add(table);

  const pieces = new Map<string, Piece>();
  model.updateMatrixWorld(true);
  model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) pieces.set(m.name, { geo: m.geometry, m: m.matrixWorld.clone() }); });
  const piece = (name: string): Piece => { const p = pieces.get(name); if (!p) throw new Error(`no model ${name}`); return p; };
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, envMapIntensity: 0.55 });
  const o = new THREE.Object3D();
  const col = new THREE.Color();
  const mat = new THREE.Matrix4();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  /** A model that stands there once. */
  const stand = (name: string, x: number, y: number, z: number, size = 1, turn = 0): THREE.Group => {
    const g = new THREE.Group();
    for (const n of [name, `${name}_tint`]) {
      const p = pieces.get(n);
      if (!p) continue;
      const mesh = new THREE.Mesh(p.geo, solid);
      mesh.applyMatrix4(p.m);
      g.add(mesh);
    }
    g.position.set(x, y, z);
    g.scale.setScalar(size);
    g.rotation.y = turn;
    scene.add(g);
    return g;
  };

  // ---- the board: a wooden frame around the sea, a metal line, the fields
  const wood = new THREE.MeshStandardMaterial({ map: wMap, normalMap: wNor, color: paint.frame, roughness: 0.36, envMapIntensity: 1 });
  const metal = new THREE.MeshStandardMaterial({ color: paint.edge, metalness: paint.metal, roughness: 0.28, envMapIntensity: 1.2 });
  const wide = HALF * 2 + 0.56;
  const inner = (HALF - CORNER) * 2;
  const foot = new THREE.Mesh(new RoundedBoxGeometry(wide, 0.16, wide, 3, 0.07), wood);
  foot.position.y = 0.08;
  scene.add(foot);
  const ring = (w: number, x: number, z: number, sx: number, sz: number, y: number, h: number, m: THREE.Material) => {
    const b = new THREE.Mesh(new RoundedBoxGeometry(sx, h, sz, 2, Math.min(w, h, sx, sz) * 0.3), m);
    b.position.set(x, y, z);
    scene.add(b);
  };
  const beam = (wide - inner) / 2;
  for (const s of [-1, 1]) {
    ring(0.2, 0, s * (inner / 2 + beam / 2), wide, beam, TOP / 2 + 0.05, TOP - 0.1, wood);
    ring(0.2, s * (inner / 2 + beam / 2), 0, beam, inner + 0.02, TOP / 2 + 0.05, TOP - 0.1, wood);
    // Two lines of metal: outside the fields and around the water.
    for (const [r, h] of [[HALF + 0.07, 0.05], [inner / 2 - 0.0, 0.07]] as const) {
      ring(0.05, 0, s * r, r * 2 + 0.07, 0.07, TOP + h / 2 - 0.02, h, metal);
      ring(0.05, s * r, 0, 0.07, r * 2 - 0.07, TOP + h / 2 - 0.02, h, metal);
    }
  }
  const paper = new THREE.MeshStandardMaterial({ color: paint.paper, roughness: 0.62, envMapIntensity: 0.6 });
  const plates = new THREE.InstancedMesh(new RoundedBoxGeometry(0.965, 0.05, CORNER - 0.035, 2, 0.02), paper, FIELDS - 4);
  const corners = new THREE.InstancedMesh(new RoundedBoxGeometry(CORNER - 0.035, 0.05, CORNER - 0.035, 2, 0.02), paper, 4);
  // The print: one mesh of 32 pictures from one sheet.
  const [pos, uv, idx]: [number[], number[], number[]] = [[], [], []];
  let [a, b] = [0, 0];
  for (let i = 0; i < FIELDS; i += 1) {
    const s = spotOf(i);
    o.position.set(s.x, TOP + 0.025, s.z);
    o.rotation.set(0, yawOf(sideOf(i)), 0);
    o.scale.set(1, 1, 1);
    o.updateMatrix();
    const big = isCorner(i);
    (big ? corners : plates).setMatrixAt(big ? a++ : b++, o.matrix);
    const n = i - 1 - sideOf(i);
    const [u0, v0, u1, v1] = big ? [(i / 8) * 412, 1636, (i / 8) * 412 + 412, 2048] : [(n % 8) * 256, Math.floor(n / 8) * 409, (n % 8) * 256 + 256, Math.floor(n / 8) * 409 + 409];
    const w = (big ? CORNER : 1) / 2 - 0.012;
    const d = CORNER / 2 - 0.012;
    const k = pos.length / 3;
    const p = new THREE.Vector3();
    for (const [x, z, u, v] of [[-w, -d, u0, v0], [w, -d, u1, v0], [w, d, u1, v1], [-w, d, u0, v1]] as const) {
      p.set(x, 0.0275, z).applyMatrix4(o.matrix);
      pos.push(p.x, p.y, p.z);
      uv.push(u / 2048, v / 2048);
    }
    idx.push(k, k + 3, k + 2, k, k + 2, k + 1);
  }
  o.rotation.set(0, 0, 0);
  scene.add(plates, corners);
  const sheet = new THREE.BufferGeometry();
  sheet.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  sheet.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  sheet.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  sheet.setIndex(idx);
  print.anisotropy = 8;
  const printed = new THREE.Mesh(sheet, new THREE.MeshStandardMaterial({ map: print, transparent: true, depthWrite: false, roughness: 0.6, envMapIntensity: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  scene.add(printed);

  // ---- the sea, the map, the little raft for the dice
  const sea = createSea(style.sea, inner + 0.04, quality.detail);
  sea.mesh.position.y = SEA;
  scene.add(sea.mesh);
  const map = stand('turkey', MAP_AT.x, SEA, MAP_AT.z);
  map.scale.set(1, 1.15, 1);
  const raft = new THREE.Mesh(new RoundedBoxGeometry(4.6, 0.2, 1.75, 3, 0.09), wood);
  raft.position.set(TRAY.x, SEA + 0.05, TRAY.z);
  const felt = new THREE.Mesh(new RoundedBoxGeometry(4.34, 0.04, 1.49, 2, 0.02), new THREE.MeshStandardMaterial({ color: '#17704E', roughness: 0.95, envMapIntensity: 0.15 }));
  felt.position.set(TRAY.x, SEA + 0.142, TRAY.z);
  scene.add(raft, felt);
  const FELT = SEA + 0.164;
  const glow = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.03, 1), new THREE.MeshBasicMaterial({ color: '#FFE08A', transparent: true, opacity: 0 }), 4);
  [[0, 0.8, 4.5, 0.05], [0, -0.8, 4.5, 0.05], [2.23, 0, 0.05, 1.6], [-2.23, 0, 0.05, 1.6]].forEach(([x, z, w, d], i) => glow.setMatrixAt(i, mat.makeScale(w!, 1, d!).setPosition(TRAY.x + x!, SEA + 0.16, TRAY.z + z!)));
  scene.add(glow);
  const ink = DICE[style.dice] ?? DICE.classic!;
  const dieGeo = dieGeometry(ink.body, ink.pip, ink.one);
  const dieMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, envMapIntensity: 1 });
  const dice = [0, 1].map((k) => createDie(dieGeo, dieMat, DIE, FELT, k === 0 ? (s) => on.hop('die', s) : undefined));
  dice.forEach((d, k) => { d.show(k === 0 ? 6 : 5, new THREE.Vector3(TRAY.x - 0.55 + k * 1.1, 0, TRAY.z)); scene.add(d.mesh); });

  // ---- what always stands there
  const shadows = createShadows(FIELDS + 6 + 3 + 2, 0.5);
  scene.add(shadows.mesh);
  shadows.set(FIELDS + 8, 0, 0.012, 0.25, 8.9);
  const special: Record<string, [string, number]> = { start: ['start', 1], storm: ['storm', 0.86], festival: ['festival', 0.84], airport: ['airport', 0.84], surprise: ['gift', 1], tax: ['bank', 0.94] };
  const props: THREE.Group[] = [];
  TILES.forEach((t, i) => {
    const s = siteOf(i);
    if (t.kind === 'sight') {
      props[i] = stand(`city_${t.id}`, s.x, FACE, s.z, 0.92);
      shadows.set(i, s.x, FACE + 0.004, s.z, 0.62);
    } else if (t.kind !== 'city') {
      const [name, size] = special[t.kind]!;
      props[i] = stand(name, s.x, FACE, s.z, size);
      shadows.set(i, s.x, FACE + 0.004, s.z, t.kind === 'surprise' ? 0.42 : 0.66);
    }
  });

  // ---- what the players build
  const many = (name: string) => [name, `${name}_tint`].flatMap((n) => {
    const p = pieces.get(n);
    if (!p) return [];
    const mesh = new THREE.InstancedMesh(p.geo, solid, FIELDS);
    mesh.frustumCulled = false;
    for (let i = 0; i < FIELDS; i += 1) mesh.setColorAt(i, col.set('#FFFFFF'));
    mesh.count = 0;
    scene.add(mesh);
    return [{ mesh, m: p.m, tint: n.endsWith('_tint'), on: new Map<number, { m: THREE.Matrix4; ink: string }>() }];
  });
  /** One building more, moved or gone: only what stands is drawn. */
  const put = (p: ReturnType<typeof many>[number], i: number, m: THREE.Matrix4 | null, seat: number) => {
    if (!m && !p.on.has(i)) return;
    if (m) p.on.set(i, { m: m.clone(), ink: p.tint ? SEAT_INKS[seat]! : '#FFFFFF' }); else p.on.delete(i);
    let n = 0;
    for (const s of p.on.values()) { p.mesh.setMatrixAt(n, s.m); p.mesh.setColorAt(n, col.set(s.ink)); n += 1; }
    p.mesh.count = n;
    p.mesh.visible = n > 0;
    p.mesh.instanceMatrix.needsUpdate = true;
    if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true;
  };
  const plinths = many('plinth');
  const grown = GROWN.map(many);
  const marks = new Map<number, THREE.Group>();
  const site = TILES.map(() => ({ seat: -1, level: -1, t: 1, from: -1 }));
  // Pins on the map.
  const pinGeo = new THREE.SphereGeometry(0.078, 14, 10).translate(0, 0.27, 0);
  const needleGeo = new THREE.CylinderGeometry(0.014, 0.01, 0.24, 6).translate(0, 0.12, 0);
  const pins = new THREE.InstancedMesh(pinGeo, new THREE.MeshStandardMaterial({ roughness: 0.25, envMapIntensity: 1 }), FIELDS);
  const needles = new THREE.InstancedMesh(needleGeo, new THREE.MeshStandardMaterial({ color: '#F4F1EA', roughness: 0.4 }), FIELDS);
  for (const m of [pins, needles]) { m.frustumCulled = false; for (let i = 0; i < FIELDS; i += 1) { m.setMatrixAt(i, zero); if (m === pins) m.setColorAt(i, col.set('#FFFFFF')); } scene.add(m); }

  const place = (i: number) => {
    const s = site[i]!;
    const at = siteOf(i);
    const tile = TILES[i]!;
    const owned = s.seat >= 0;
    // A new building jumps up and swings into place.
    const k = s.t;
    const size = k >= 1 ? 1 : k < 0.12 ? 0.02 : 1 - Math.exp(-6 * (k - 0.12)) * Math.cos((k - 0.12) * 15);
    for (const p of plinths) {
      o.position.set(at.x, FACE, at.z);
      o.rotation.set(0, yawOf(sideOf(i)), 0);
      o.scale.set(1.0, 1, 0.9);
      o.updateMatrix();
      put(p, i, owned ? mat.multiplyMatrices(o.matrix, p.m) : null, s.seat);
    }
    o.rotation.set(0, 0, 0);
    grown.forEach((list, l) => {
      for (const p of list) {
        const here = owned && tile.kind === 'city' && s.level === l;
        if (here) {
          o.position.set(at.x, FACE + 0.04, at.z);
          o.scale.set(0.84 * (2 - size), 0.92 * size, 0.84 * (2 - size));
          if (size < 0.3) o.scale.set(0.3, 0.02, 0.3);
          o.updateMatrix();
          put(p, i, mat.multiplyMatrices(o.matrix, p.m), s.seat);
        } else put(p, i, null, s.seat);
      }
    });
    if (tile.kind === 'city') {
      let mark = marks.get(i);
      if (owned && s.level === 4) {
        if (!mark) { mark = stand(`city_${tile.id}`, at.x, FACE + 0.035, at.z); marks.set(i, mark); }
        mark.visible = true;
        const w = 0.98 * (2 - size);
        mark.scale.set(size < 0.3 ? 0.3 : w, Math.max(0.02, 1.12 * size), size < 0.3 ? 0.3 : w);
      } else if (mark) mark.visible = false;
      if (owned) shadows.set(i, at.x, FACE + 0.05, at.z, 0.4 + s.level * 0.06);
      else shadows.hide(i);
    } else if (props[i] && tile.kind === 'sight') {
      props[i]!.position.y = FACE + (owned ? 0.03 : 0);
    }
    const m = ON_MAP[tile.id];
    if (m) {
      o.position.set(m.x, SEA + 0.07, m.z);
      o.scale.setScalar(owned ? (0.8 + s.level * 0.16) * Math.max(0.05, size) : 0);
      o.updateMatrix();
      pins.setMatrixAt(i, owned ? o.matrix : zero);
      needles.setMatrixAt(i, owned ? o.matrix : zero);
      if (owned) pins.setColorAt(i, col.set(SEAT_INKS[s.seat]!));
      pins.instanceMatrix.needsUpdate = true;
      needles.instanceMatrix.needsUpdate = true;
      if (pins.instanceColor) pins.instanceColor.needsUpdate = true;
    }
  };

  // ---- the figures
  const used: string[] = [];
  const men: Man[] = Array.from({ length: style.seats }, (_, seat) => {
    const kind = seat === style.me && PAWNS[style.pawn] ? style.pawn : OTHER_PAWNS.find((p) => p !== style.pawn && !used.includes(p))!;
    used.push(kind);
    const s = standOn(0, seat, style.seats);
    const parts: THREE.Mesh[] = [];
    const base: THREE.Matrix4[] = [];
    for (const n of [`pawn_${kind}`, `pawn_${kind}_tint`]) {
      const p = piece(n);
      const mesh = new THREE.Mesh(p.geo, n.endsWith('_tint') ? new THREE.MeshPhysicalMaterial({ vertexColors: true, color: SEAT_INKS[seat]!, roughness: 0.3, clearcoat: quality.reflections ? 0.7 : 0, clearcoatRoughness: 0.15, envMapIntensity: 0.9 }) : solid);
      mesh.matrixAutoUpdate = false;
      if (seat === style.me) mesh.name = 'mine'; // i18n-ignore: name for the store's photographs
      mesh.frustumCulled = false;
      scene.add(mesh);
      parts.push(mesh);
      base.push(p.m);
    }
    const way = PAWNS[kind]!.way;
    return { seat, way, at: new THREE.Vector3(s.x, FACE, s.z), yaw: way ? Math.PI : 0, goal: way ? Math.PI : 0, lift: 0, squash: 0, size: 1, aim: 1, legs: [], from: new THREE.Vector3(), t: 0, tile: 0, gone: 0, parts, base };
  });
  /** The plane that carries whoever flies. */
  const plane = stand('plane', 0, 0, 0, 1.5);
  plane.visible = false;
  let flyer: Man | null = null;
  const sizeFor = (n: number) => (n === 1 ? 1.32 : n === 2 ? 1.12 : n <= 4 ? 0.9 : 0.8);
  /** Makes room on every field: who stands where, how large. */
  const settle = (jump: boolean) => {
    const on_: Record<number, Man[]> = {};
    for (const m of men) if (m.gone === 0) (on_[m.tile] ??= []).push(m);
    for (const [tile, list] of Object.entries(on_)) list.forEach((m, k) => {
      m.aim = isCorner(Number(tile)) ? Math.max(1.05, sizeFor(list.length)) : sizeFor(list.length);
      const s = standOn(Number(tile), k, list.length);
      if (jump) { m.at.set(s.x, FACE, s.z); m.size = m.aim; m.legs = []; m.t = 0; } else if (m.legs.length === 0 && Math.hypot(m.at.x - s.x, m.at.z - s.z) > 0.02) { m.from.copy(m.at); m.t = 0; m.legs = [{ to: new THREE.Vector3(s.x, FACE, s.z), high: 0.05, time: 0.2 }]; }
      if (m.way && jump) m.yaw = m.goal = yawOf(sideOf(Number(tile))) + Math.PI;
    });
  };

  const bits = createBits(style.trail);
  scene.add(...bits.meshes);
  // The festival: a ring of lights that turns over the city.
  const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.052, 8, 6), new THREE.MeshBasicMaterial(), 18);
  lamps.frustumCulled = false;
  lamps.visible = false;
  ['#FF5A5F', '#FFD23F', '#2EC4B6', '#FF7AC6', '#7CC6FF', '#FFFFFF'].forEach((c, k) => { for (let i = k; i < 18; i += 6) lamps.setColorAt(i, col.set(c)); });
  const ray3 = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.46, 2.2, 20, 1, true).translate(0, 1.1, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ink: { value: new THREE.Color('#FF9A3D') } },
    vertexShader: 'varying float h; void main() { h = position.y / 2.2; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float h; uniform vec3 ink; void main() { gl_FragColor = vec4(ink, pow(1.0 - h, 2.0) * 0.5); }',
  }));
  ray3.visible = false;
  scene.add(lamps, ray3);
  let party: number | null = null;
  // Fields to choose from.
  const frame = new THREE.Shape([new THREE.Vector2(-0.5, -0.8), new THREE.Vector2(0.5, -0.8), new THREE.Vector2(0.5, 0.8), new THREE.Vector2(-0.5, 0.8)]);
  frame.holes.push(new THREE.Path([new THREE.Vector2(-0.43, -0.73), new THREE.Vector2(-0.43, 0.73), new THREE.Vector2(0.43, 0.73), new THREE.Vector2(0.43, -0.73)]));
  const halo = new THREE.InstancedMesh(new THREE.ShapeGeometry(frame).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, depthWrite: false, side: THREE.DoubleSide }), FIELDS);
  halo.frustumCulled = false;
  halo.renderOrder = 2;
  scene.add(halo);
  let offered: readonly number[] = [];
  let chosen: number | null = null;
  const veil = new THREE.Color('#1D2B45');
  let flash = 0;
  const confetti = createConfetti([...SEAT_INKS, '#FFFFFF', '#FFD66B'], 180);
  scene.add(confetti.mesh);

  // ---- the camera: the player's turn of the table, and a glide towards what happens
  const orbit = createOrbit({ yaw: 0, pitch: 1.1, zoom: 1 }, { yaw: 1.2, pitchMin: 0.42, pitchMax: Math.PI / 2 - 0.001, zoomMin: 0.34, zoomMax: 1.2 });
  let aspect = 1;
  let follow = true;
  let kindOf = 'follow';
  // A tall picture shows more of the table from higher up.
  const tilt = () => (kindOf === 'top' ? Math.PI / 2 - 0.001 : aspect < 0.95 ? 1.12 : 0.96);
  const near = { on: 0, goal: 0, x: 0, z: 0, gx: 0, gz: 0 };
  let watched: Man | null = null;
  const frameOf: Point[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([x, z]) => [{ x: x! * (HALF + 0.3), y: 0.4, z: z! * (HALF + 0.3) }, { x: x! * (HALF - 0.3), y: z! < 0 ? 1.4 : 0.4, z: z! * HALF }]);
  const aim = () => {
    const { yaw, pitch, zoom } = orbit.now;
    const whole: Point = { x: 0, y: 0.2, z: 0.1 };
    const d = fitDistance(frameOf, whole, 0, pitch, camera.fov, aspect, 0.015);
    const k = near.on;
    // Close up it looks at the town from the side, not from above.
    const tip = kindOf === 'top' ? 0 : 0.4 * k * Math.max(0, Math.min(1, (pitch - 0.5) / 0.4));
    const target = { x: near.x * 0.74 * k, y: 0.2 + 0.25 * k, z: whole.z * (1 - k) + near.z * 0.76 * k };
    const e = eyeAt(target, yaw, pitch - tip, d * zoom * (1 - 0.54 * k));
    camera.position.set(e.x, e.y, e.z);
    camera.up.set(-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch));
    camera.lookAt(target.x, target.y, target.z);
  };

  const where = (p: Place): THREE.Vector3 => {
    if (p === 'bank') return new THREE.Vector3(TRAY.x, FELT + 0.4, TRAY.z);
    if ('seat' in p) return men[p.seat]!.at.clone().setY(FACE + 0.35);
    const s = siteOf(p.tile);
    return new THREE.Vector3(s.x, FACE + 0.5, s.z);
  };
  let waiting = false;
  let tailed = 0;
  const spare = new THREE.Vector3();
  let time = 0;
  let dirty = true;
  const ray = new THREE.Raycaster();
  const flat = new THREE.Plane(new THREE.Vector3(0, 1, 0), -FACE);
  const low = new THREE.Plane(new THREE.Vector3(0, 1, 0), -FELT);
  const hit = new THREE.Vector3();

  const self: EstateScene = {
    scene, camera, orbit,
    resize(w, h) { const was = tilt(); aspect = w / Math.max(1, h); if (tilt() !== was) orbit.home({ yaw: 0, pitch: tilt(), zoom: 1 }); dirty = true; },
    view(kind) {
      follow = kind === 'follow';
      kindOf = kind;
      orbit.home({ yaw: 0, pitch: tilt(), zoom: 1 });
      if (!follow) near.goal = 0;
      dirty = true;
    },
    sync(s) {
      s.at.forEach((tile, seat) => { const m = men[seat]!; m.tile = tile; m.gone = s.out[seat] ? 1 : 0; });
      for (let i = 0; i < FIELDS; i += 1) {
        const own = s.land[i];
        const [seat, level] = own ? [s.seatOf(own.by), own.level] : [-1, -1];
        if (site[i]!.seat !== seat || site[i]!.level !== level || site[i]!.t < 1) { Object.assign(site[i]!, { seat, level, t: 1 }); place(i); }
      }
      self.festival(s.festival);
      settle(true);
      flyer = null;
      plane.visible = false;
      watched = null;
      dirty = true;
    },
    roll(x, y, mine, seconds) {
      [x, y].forEach((v, k) => dice[k]!.roll(v, new THREE.Vector3((mine ? 0.8 : -2.6) + k * 0.7, 0, mine ? 5.6 : -1.6), new THREE.Vector3(TRAY.x - 0.75 + k * 1.35 + (Math.random() - 0.5) * 0.5, 0, TRAY.z + (Math.random() - 0.5) * 0.5), seconds * (k === 0 ? 0.92 : 1)));
      near.goal = 0;
      dirty = true;
    },
    walk(seat, from, to, how, step) {
      const m = men[seat];
      if (!m) return;
      m.from.copy(m.at);
      m.t = 0;
      const vec = (i: number, alone: boolean) => { const s = alone ? standOn(i, 0, 1) : spotOf(i, 0, isCorner(i) ? 0.3 : 0.2); return new THREE.Vector3(s.x, FACE, s.z); };
      m.tile = to;
      m.aim = 1.32;
      watched = m;
      if (follow) near.goal = 1;
      if (how === 'fly') {
        flyer = m;
        const end = vec(to, true);
        m.legs = [{ to: end, high: 2.3, time: step, fly: true, land: () => { flyer = null; plane.visible = false; m.squash = 1; bits.puff(end); on.hop('land', 1); settle(false); } }];
      } else {
        const way = wayTo(from, to, how === 'back');
        m.legs = way.map((i, k) => ({ to: vec(i, k === way.length - 1), high: 0.5, time: step, land: () => {
          m.squash = 1;
          const last = k === way.length - 1;
          on.hop('step', last ? 1 : 0.35 + (k / way.length) * 0.45);
          if (style.motion) bits.tail(m.at, m.seat === style.me);
          if (last) settle(false);
        } }));
      }
      dirty = true;
    },
    raise(tile, seat, level) {
      Object.assign(site[tile]!, { seat, level, t: style.motion ? 0 : 1 });
      place(tile);
      const s = siteOf(tile);
      bits.puff(new THREE.Vector3(s.x, FACE, s.z));
      if (level === 4) confetti.burst(s.x, 1.2, s.z, 0.09, 6);
      on.hop('build', level / 4);
      self.look(tile);
    },
    drop(tile) {
      Object.assign(site[tile]!, { seat: -1, level: -1, t: 1 });
      place(tile);
      const s = siteOf(tile);
      bits.puff(new THREE.Vector3(s.x, FACE, s.z));
      dirty = true;
    },
    coins(from, to, amount, seconds) { bits.coins(where(from), where(to), amount, seconds); dirty = true; },
    festival(tile) {
      party = tile;
      lamps.visible = ray3.visible = tile !== null;
      if (tile !== null) { const s = siteOf(tile); ray3.position.set(s.x, FACE, s.z); }
      dirty = true;
    },
    thunder() { flash = 1; dirty = true; },
    out(seat) { const m = men[seat]; if (m) { m.gone = Math.max(m.gone, 0.001); m.legs = []; } dirty = true; },
    offer(tiles, pick) { offered = tiles; chosen = pick; dirty = true; },
    ready(v) { waiting = v; dirty = true; },
    look(tile) {
      if (tile === null) { near.goal = 0; watched = null; } else if (follow) {
        const s = spotOf(tile);
        watched = null;
        near.goal = 1;
        near.gx = s.x;
        near.gz = s.z;
      }
      dirty = true;
    },
    celebrate(seat) {
      const m = men[seat];
      if (m) { confetti.burst(m.at.x * 0.5, 1.4, m.at.z * 0.5, 0.17, 12); m.squash = 1; }
      dirty = true;
    },
    tap(at) {
      ray.setFromCamera(at, camera);
      if (waiting && ray.ray.intersectPlane(low, hit) && Math.abs(hit.x - TRAY.x) < 2.6 && Math.abs(hit.z - TRAY.z) < 1.1) return on.tray();
      if (!ray.ray.intersectPlane(flat, hit)) return;
      const i = fieldAt(hit.x, hit.z);
      if (i !== null) on.tile(i);
    },
    update(dt) {
      time += dt;
      let more = dirty;
      dirty = false;
      for (const d of dice) more = d.step(dt) || more;
      more = confetti.step(dt, 9) || more;
      more = bits.step(dt) || more;
      if (style.motion && (waiting || offered.length > 0 || party !== null)) more = true;
      // Buildings that are just going up.
      site.forEach((s, i) => { if (s.t < 1) { s.t = Math.min(1, s.t + dt / 0.95); place(i); more = true; } });
      for (const m of men) {
        let lift = 0;
        if (m.gone > 0 && m.gone < 1) { m.gone = Math.min(1, m.gone + dt * 1.4); more = true; }
        if (m.legs.length > 0) {
          more = true;
          const leg = m.legs[0]!;
          m.t += dt / Math.max(0.02, leg.time);
          const k = Math.min(1, m.t);
          const e = leg.fly ? k * k * (3 - 2 * k) : k;
          m.at.lerpVectors(m.from, leg.to, e);
          lift = leg.fly ? leg.high * Math.sin(Math.PI * k) ** 0.7 : leg.high * 4 * k * (1 - k);
          const [dx, dz] = [leg.to.x - m.from.x, leg.to.z - m.from.z];
          if (Math.hypot(dx, dz) > 0.3) {
            const yaw = Math.atan2(-dz, dx);
            if (m.way) m.goal = yaw;
            if (leg.fly) { plane.visible = true; plane.position.set(m.at.x, m.at.y + lift, m.at.z); plane.rotation.set(0, yaw, Math.cos(Math.PI * k) * 0.35, 'YXZ'); }
          }
          // The own figure leaves its trail all along the way.
          if (style.motion && m.seat === style.me && !leg.fly) for (tailed += dt; tailed > 0.045; tailed -= 0.045) bits.thread(spare.copy(m.at).setY(m.at.y + lift * 0.8));
          if (k >= 1) {
            m.at.copy(leg.to);
            m.from.copy(leg.to);
            m.t = Math.min(0.5, m.t - 1);
            m.legs.shift();
            if (m.legs.length === 0) m.t = 0;
            leg.land?.();
          }
        }
        const turn = Math.atan2(Math.sin(m.goal - m.yaw), Math.cos(m.goal - m.yaw));
        if (Math.abs(turn) > 0.002) { m.yaw += turn * (1 - Math.exp(-dt * 14)); more = true; }
        if (Math.abs(m.aim - m.size) > 0.003) { m.size += (m.aim - m.size) * (1 - Math.exp(-dt * 10)); more = true; }
        if (m.squash > 0) { m.squash = Math.max(0, m.squash - dt * 5.5); more = true; }
        const q = Math.sin(m.squash * Math.PI) * 0.2;
        const up = flyer === m ? 0.1 : 0;
        const size = m.size * (1 - m.gone) * (flyer === m ? 0.8 : 1);
        o.position.set(m.at.x, m.at.y + lift + up, m.at.z);
        o.rotation.set(0, m.yaw + m.gone * 8, 0);
        o.scale.set(size * (1 + q), size * (1 - q), size * (1 + q));
        o.updateMatrix();
        m.parts.forEach((p, k) => { p.visible = m.gone < 1; p.matrix.multiplyMatrices(o.matrix, m.base[k]!); });
        if (m.gone < 1) shadows.set(FIELDS + m.seat, m.at.x, FACE + 0.006, m.at.z, 0.26 * m.size, Math.min(1.2, lift * 0.6)); else shadows.hide(FIELDS + m.seat);
      }
      o.rotation.set(0, 0, 0);
      dice.forEach((d, k) => shadows.set(FIELDS + 6 + k, d.mesh.position.x, FELT + 0.004, d.mesh.position.z, DIE * 0.85, d.lift() * 0.4));
      const pulse = style.motion ? 0.5 + 0.5 * Math.sin(time * 5) : 0.8;
      for (let k = 0; k < FIELDS; k += 1) {
        const i = offered[k];
        if (i === undefined) { halo.setMatrixAt(k, zero); continue; }
        const s = spotOf(i);
        const pick = chosen === i;
        o.position.set(s.x, FACE + 0.012 + (pick ? 0.03 : 0), s.z);
        o.rotation.set(0, yawOf(sideOf(i)), 0);
        const g = (pick ? 1.04 : 0.95) + pulse * 0.04;
        o.scale.set(isCorner(i) ? g * CORNER : g, 1, g);
        o.updateMatrix();
        halo.setMatrixAt(k, o.matrix);
        halo.setColorAt(k, col.set(pick ? '#FFD23F' : '#FFFFFF'));
      }
      o.rotation.set(0, 0, 0);
      halo.instanceMatrix.needsUpdate = true;
      if (halo.instanceColor) halo.instanceColor.needsUpdate = true;
      (halo.material as THREE.MeshBasicMaterial).opacity = 0.55 + pulse * 0.4;
      (glow.material as THREE.MeshBasicMaterial).opacity = waiting ? 0.35 + pulse * 0.6 : 0;
      if (party !== null) {
        const s = siteOf(party);
        for (let k = 0; k < 18; k += 1) {
          const angle = (k / 18) * Math.PI * 2 + time * 0.8;
          o.position.set(s.x + Math.cos(angle) * 0.62, FACE + 1.32 + Math.sin(angle * 3 + time * 2) * 0.06, s.z + Math.sin(angle) * 0.5);
          o.scale.setScalar(0.75 + 0.45 * Math.sin(time * 6 + k * 2.1));
          o.updateMatrix();
          lamps.setMatrixAt(k, o.matrix);
        }
        lamps.instanceMatrix.needsUpdate = true;
      }
      if (flash > 0) {
        flash = Math.max(0, flash - dt * 1.6);
        (scene.background as THREE.Color).copy(veil).lerp(col.set('#CFE6FF'), Math.abs(Math.sin(flash * 11)) * flash);
        more = true;
      }
      if (watched && follow) { near.gx = watched.at.x; near.gz = watched.at.z; }
      const kk = 1 - Math.exp(-dt * 3.6);
      if (Math.abs(near.goal - near.on) > 0.002) { near.on += (near.goal - near.on) * kk; more = true; } else near.on = near.goal;
      if (near.on < 0.02) { near.x = near.gx; near.z = near.gz; }
      if (Math.hypot(near.gx - near.x, near.gz - near.z) > 0.004) { near.x += (near.gx - near.x) * kk * 1.3; near.z += (near.gz - near.z) * kk * 1.3; more = more || near.on > 0; }
      sea.tick(time);
      aim();
      return more;
    },
    dispose() {
      freeLight();
      shadows.dispose();
      disposeScene(scene);
      for (const p of pieces.values()) p.geo.dispose();
    },
  };
  return self;
}
