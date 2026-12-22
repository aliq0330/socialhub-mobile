import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { loadModel, loadPicture, meshGeometry } from '../../../kit/stage/assets';
import { createConfetti } from '../../../kit/stage/confetti';
import { eyeAt, fitDistance, type Point } from '../../../kit/stage/frame';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { createShadows, disposeScene, lightStudio } from '../../../kit/stage/studio';
import { WALNUT } from '../../../kit/stage/table';
import { CUSHIONS, HALF_X, HALF_Z, HEAD_X, POCKETS, R, TURN, isFree, layoutOf, setTable, strike, type Hit, type Layout, type Shot, type Table } from '../engine/physics';

import { guideOf } from './guide';

/* eslint-disable @typescript-eslint/no-require-imports */
const BALLS = require('../../../../../../assets/games/pool/balls.jpg') as number;
const STOOL = require('../../../../../../assets/games/pool/stool.jpg') as number;
const MODEL = require('../../../../../../assets/games/pool/pool.glb') as number;
const PARQUET = { map: require('../../../../../../assets/games/textures/parquet.jpg') as number, normal: require('../../../../../../assets/games/textures/parquet_n.jpg') as number };
const FELT = { map: require('../../../../../../assets/games/textures/felt.jpg') as number, normal: require('../../../../../../assets/games/textures/velvet_n.jpg') as number };

const CLOTHS: Readonly<Record<string, string>> = { green: '#1F8F57', blue: '#2577BE', wine: '#A63A4C', slate: '#6A7683' };
const WOODS: Readonly<Record<string, { rail: string; metal: string }>> = { walnut: { rail: '#A8714A', metal: '#D9A441' }, ebony: { rail: '#4A3A34', metal: '#D6DCE4' }, white: { rail: '#F3E7D6', metal: '#C98A5A' } };
const CUES: Readonly<Record<string, readonly [string, string, string]>> = { maple: ['#E9C48D', '#5A2A18', '#C8202C'], ebony: ['#D9C7A6', '#15110F', '#D9A441'], neon: ['#EAF6FF', '#2B1C6B', '#35E0D0'] };

export interface PoolStyle { cloth: string; wood: string; cue: string; guide: string; motion: boolean; aim: number }

export interface PoolScene extends StageScene {
  /** The table lies like this now. */
  sync(layout: Layout): void;
  /** Plays a stroke; `speed` 1 = as fast as in the room. */
  shoot(before: Layout, shot: Shot, speed: number): void;
  /** Lets the cue appear and the finger aim. `hand`: the cue ball may be moved, `head`: only behind the line. */
  ready(on: boolean, hand: boolean, head: boolean, targets: readonly number[]): void;
  /** Direction from the cue ball to a ball. */
  aimAt(ball: number): void;
  nudge(by: number): void;
  pull(power: number): void;
  tip(side: number, top: number): void;
  /** Where the cue points now; `pocket`: the one the called ball should fall into. */
  aimed(): { angle: number; x: number; z: number; pocket: number };
  /** The pocket has to be called: it is marked, and a tap on another one changes it. */
  call(on: boolean): void;
  look(cue: boolean): void;
  celebrate(): void;
  rolling(): boolean;
}

/** Edge of the opening in the wooden frame: the cloth and the pockets together, seen from the middle. */
function opening(grow: number, hole: number): THREE.Vector2[] {
  const out: THREE.Vector2[] = [];
  const [w, h] = [HALF_X + grow, HALF_Z + grow];
  for (let i = 0; i < 900; i += 1) {
    const a = (i / 900) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    let r = Math.min(w / Math.max(1e-6, Math.abs(c)), h / Math.max(1e-6, Math.abs(s)));
    for (const p of POCKETS) {
      const b = p.x * c + p.z * s;
      const q = b * b - (p.x * p.x + p.z * p.z - (p.r + hole) * (p.r + hole));
      if (b > 0 && q > 0) r = Math.max(r, b + Math.sqrt(q));
    }
    out.push(new THREE.Vector2(c * r, s * r));
  }
  return out;
}

/** Texture coordinates in metres, as seen from above (sides get their height). */
function planar(geo: THREE.BufferGeometry, scale: number, turn = false): THREE.BufferGeometry {
  const p = geo.attributes.position!;
  const n = geo.attributes.normal!;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 1) {
    const up = Math.abs(n.getY(i)) > 0.5;
    const u = p.getX(i) * scale;
    const v = (up ? p.getZ(i) : p.getY(i) + p.getZ(i)) * scale;
    uv.set(turn ? [v, u] : [u, v], i * 2);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

const flat = (shape: THREE.Shape, depth: number, bevel = 0): THREE.BufferGeometry => {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 10 });
  // The shape is drawn in x/z; standing up it would be mirrored, so z is turned with the winding kept.
  g.rotateX(Math.PI / 2);
  g.computeVertexNormals();
  return g;
};

export async function buildPool(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: PoolStyle, on: { hit(h: Hit): void; strike(power: number): void; moved(): void; done(): void }): Promise<PoolScene> {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 30);
  const freeLight = lightStudio(renderer, scene, { background: '#070C0B', key: '#FFEBCB', rim: '#7FC6FF', sky: '#E9FFF4', ground: '#20130C', glow: 0.42, keyPower: 1.9 }, quality.reflections);
  const wood = WOODS[style.wood] ?? WOODS.walnut!;
  const cloth = CLOTHS[style.cloth] ?? CLOTHS.green!;
  const [balls, stoolMap, model, fMap, fNor, wMap, wNor, vMap, vNor] = await Promise.all([
    loadPicture(BALLS), loadPicture(STOOL), loadModel(MODEL), loadPicture(PARQUET.map, { repeat: 5 }), loadPicture(PARQUET.normal, { repeat: 5, color: false }),
    loadPicture(WALNUT.map, { repeat: 1 }), loadPicture(WALNUT.normal, { repeat: 1, color: false }), loadPicture(FELT.map, { repeat: 1 }), loadPicture(FELT.normal, { repeat: 1, color: false }),
  ]);

  // The room: parquet that fades into the dark, stools along the walls, a rug of light under the lamps.
  const floorY = -0.82;
  const floorGeo = new THREE.CircleGeometry(5.2, 64, 0, Math.PI * 2).rotateX(-Math.PI / 2);
  const fade = new Float32Array(floorGeo.attributes.position!.count * 3).fill(0.01);
  fade.fill(0.9, 0, 3);
  floorGeo.setAttribute('color', new THREE.BufferAttribute(fade, 3));
  const floor = new THREE.Mesh(floorGeo, new THREE.MeshStandardMaterial({ map: fMap, normalMap: fNor, color: '#B98A62', roughness: 0.5, vertexColors: true, envMapIntensity: 0.35 }));
  floor.position.y = floorY;
  scene.add(floor);
  const seatGeo = meshGeometry(model, 'stool');
  const stools = new THREE.InstancedMesh(seatGeo, new THREE.MeshStandardMaterial({ map: stoolMap, roughness: 0.55, metalness: 0.15, envMapIntensity: 0.8 }), 5);
  const o = new THREE.Object3D();
  ([[-0.75, 1.22], [0.45, 1.25], [1.95, 0.42], [1.9, -0.5], [-0.2, -1.24]] as const).forEach(([x, z], i) => {
    o.position.set(x, floorY, z);
    o.rotation.set(0, i * 1.7, 0);
    o.updateMatrix();
    stools.setMatrixAt(i, o.matrix);
  });
  scene.add(stools);
  const ground = createShadows(8, 0.8);
  ground.set(0, 0, floorY + 0.01, 0, 1.25, 0, 1.75);
  ([[-0.75, 1.22], [0.45, 1.25], [1.95, 0.42], [1.9, -0.5], [-0.2, -1.24]] as const).forEach(([x, z], i) => ground.set(i + 1, x, floorY + 0.012, z, 0.34));
  scene.add(ground.mesh);

  // Cloth with its six holes.
  const bedShape = new THREE.Shape(opening(0.06, -0.002));
  for (const p of POCKETS) { const hole = new THREE.Path(); hole.absarc(p.x, p.z, p.r - 0.004, 0, Math.PI * 2, true); bedShape.holes.push(hole); }
  const bedGeo = new THREE.ShapeGeometry(bedShape, 20).rotateX(Math.PI / 2);
  const felt = new THREE.MeshStandardMaterial({ map: vMap, normalMap: vNor, normalScale: new THREE.Vector2(0.45, 0.45), color: cloth, roughness: 0.96, envMapIntensity: 0.12, side: THREE.DoubleSide });
  {
    const n = bedGeo.attributes.normal!;
    for (let i = 0; i < n.count; i += 1) n.setXYZ(i, 0, 1, 0);
    // Turned over with the shape: the front has to look up again.
    const ix = bedGeo.index!;
    for (let i = 0; i < ix.count; i += 3) { const k = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, k); }
    planar(bedGeo, 5);
  }
  const bed = new THREE.Mesh(bedGeo, felt);
  scene.add(bed);
  const lamp = createShadows(1, 1);
  (lamp.mesh.material as THREE.MeshBasicMaterial).color.set('#FFF2C8');
  (lamp.mesh.material as THREE.MeshBasicMaterial).opacity = 0.2;
  (lamp.mesh.material as THREE.MeshBasicMaterial).blending = THREE.AdditiveBlending;
  lamp.set(0, 0, 0.0008, 0, 0.72, 0, 1.75);
  scene.add(lamp.mesh);
  // Marks: head line, its half circle's spot and the foot spot.
  const chalk = new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const mark = (geo: THREE.BufferGeometry, x: number, z: number) => { const m = new THREE.Mesh(geo, chalk); m.position.set(x, 0.0006, z); scene.add(m); };
  mark(new THREE.PlaneGeometry(0.004, HALF_Z * 2).rotateX(-Math.PI / 2), HEAD_X, 0);
  mark(new THREE.CircleGeometry(0.009, 18).rotateX(-Math.PI / 2), HEAD_X, 0);
  mark(new THREE.CircleGeometry(0.009, 18).rotateX(-Math.PI / 2), -HEAD_X, 0);

  // Cushions: the noses are the lines of the physics, the backs reach under the frame.
  const rubber: THREE.Shape[] = [];
  const poly = (pts: [number, number][]) => rubber.push(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z))));
  for (let k = 0; k < 16; k += 4) {
    const [nose, side, corner, end] = [CUSHIONS[k]!, CUSHIONS[k + 1]!, CUSHIONS[k + 2]!, CUSHIONS[k + 3]!];
    poly([[nose.ax, nose.az], [nose.bx, nose.bz], [corner.bx, corner.bz], [side.bx, side.bz]]);
    if (end.az > 0) { const low = CUSHIONS.find((c, i) => i % 4 === 3 && i < 16 && c.ax === end.ax && c.az < 0)!; poly([[end.ax, end.az], [end.bx, end.bz], [low.bx, low.bz], [low.ax, low.az]]); }
  }
  const nose = new THREE.MeshStandardMaterial({ map: vMap, color: new THREE.Color(cloth).multiplyScalar(0.86), roughness: 0.92, envMapIntensity: 0.15, side: THREE.DoubleSide });
  for (const s of rubber) {
    const g = planar(flat(s, 0.03, 0.0035), 2.2);
    const m = new THREE.Mesh(g, nose);
    m.position.y = 0.0385;
    scene.add(m);
  }

  // Frame, skirt and pockets.
  const frameShape = new THREE.Shape();
  const [ox, oz, or] = [HALF_X + 0.155, HALF_Z + 0.155, 0.075];
  frameShape.moveTo(-ox + or, -oz).lineTo(ox - or, -oz).absarc(ox - or, -oz + or, or, -Math.PI / 2, 0, false).lineTo(ox, oz - or).absarc(ox - or, oz - or, or, 0, Math.PI / 2, false).lineTo(-ox + or, oz).absarc(-ox + or, oz - or, or, Math.PI / 2, Math.PI, false).lineTo(-ox, -oz + or).absarc(-ox + or, -oz + or, or, Math.PI, Math.PI * 1.5, false);
  frameShape.holes.push(new THREE.Path(opening(0.042, 0.006).reverse()));
  const lacquer = new THREE.MeshPhysicalMaterial({ map: wMap, normalMap: wNor, color: wood.rail, roughness: 0.32, clearcoat: quality.reflections ? 0.7 : 0, clearcoatRoughness: 0.18, envMapIntensity: 1, side: THREE.DoubleSide });
  const frame = new THREE.Mesh(planar(flat(frameShape, 0.04, 0.009), 1.1), lacquer);
  frame.position.y = 0.047;
  scene.add(frame);
  const skirt = new THREE.Mesh(planar(new RoundedBoxGeometry(ox * 2 - 0.05, 0.2, oz * 2 - 0.05, 2, 0.05), 1.1), lacquer);
  skirt.position.y = -0.2;
  scene.add(skirt);
  const metal = new THREE.MeshStandardMaterial({ color: wood.metal, metalness: 0.95, roughness: 0.24, envMapIntensity: 1.3 });
  const legs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.045, 0.56, 20), lacquer, 4);
  const feet = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.052, 0.058, 0.05, 20), metal, 4);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], i) => {
    legs.setMatrixAt(i, new THREE.Matrix4().makeTranslation(sx! * (HALF_X - 0.08), -0.54, sz! * (HALF_Z - 0.06)));
    feet.setMatrixAt(i, new THREE.Matrix4().makeTranslation(sx! * (HALF_X - 0.08), floorY + 0.025, sz! * (HALF_Z - 0.06)));
  });
  scene.add(legs, feet);
  const dark = new THREE.MeshBasicMaterial({ color: '#050505', side: THREE.DoubleSide });
  const leather = new THREE.MeshStandardMaterial({ color: '#1A1412', roughness: 0.7, envMapIntensity: 0.4, side: THREE.DoubleSide });
  for (const p of POCKETS) {
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(p.r + 0.004, p.r * 0.86, 0.1, 26, 1, true), leather);
    wall.position.set(p.x, -0.052, p.z);
    const base = new THREE.Mesh(new THREE.CircleGeometry(p.r, 24).rotateX(-Math.PI / 2), dark);
    base.position.set(p.x, -0.099, p.z);
    // A metal collar on the side that looks away from the table.
    const wide = p.x === 0 ? Math.PI * 0.98 : Math.PI * 1.36;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(p.r + 0.0065, 0.0065, 10, 36, wide).rotateX(Math.PI / 2), metal);
    collar.position.set(p.x, 0.0475, p.z);
    collar.rotation.y = -(Math.atan2(p.x === 0 ? Math.sign(p.z) : Math.sign(p.z), Math.sign(p.x)) - wide / 2);
    scene.add(wall, base, collar);
  }
  const sights = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.002, 16), new THREE.MeshStandardMaterial({ color: '#FFF6DE', roughness: 0.25, envMapIntensity: 1 }), 18);
  let sight = 0;
  const dot = (x: number, z: number) => { sights.setMatrixAt(sight, new THREE.Matrix4().makeTranslation(x, 0.0475, z)); sight += 1; };
  for (const sz of [-1, 1]) for (const k of [-3, -2, -1, 1, 2, 3]) dot((k * HALF_X) / 4, sz * (HALF_Z + 0.105));
  for (const sx of [-1, 1]) for (const k of [-1, 0, 1]) dot(sx * (HALF_X + 0.105), (k * HALF_Z) / 2);
  scene.add(sights);

  // Balls.
  const seg = quality.detail < 1 ? 20 : 32;
  const ivory = new THREE.MeshPhysicalMaterial({ map: balls, roughness: 0.12, clearcoat: quality.reflections ? 1 : 0, clearcoatRoughness: 0.04, envMapIntensity: 1.15 });
  const spheres: THREE.Mesh[] = Array.from({ length: 16 }, (_, i) => {
    const g = new THREE.SphereGeometry(R, seg, Math.round(seg * 0.7));
    const uv = g.attributes.uv!;
    const [cx, cy] = [i % 4, Math.floor(i / 4)];
    // Half a point inside its own field, so the neighbours never shine through.
    for (let k = 0; k < uv.count; k += 1) uv.setXY(k, (cx + 0.004 + uv.getX(k) * 0.992) / 4, (cy + 0.004 + (1 - uv.getY(k)) * 0.992) / 4);
    const m = new THREE.Mesh(g, ivory);
    m.visible = false;
    scene.add(m);
    return m;
  });
  const shadows = createShadows(17, 0.95);
  scene.add(shadows.mesh);

  // The cue.
  const [shaft, butt, band] = CUES[style.cue] ?? CUES.maple!;
  const parts: [number, number, string][] = [[0, 0.0058, '#3B6EA8'], [0.008, 0.0062, '#F7F1E3'], [0.03, 0.0062, shaft!], [0.72, 0.0098, shaft!], [0.721, 0.0101, band!], [0.735, 0.0101, band!], [0.736, 0.0102, butt!], [1.02, 0.0124, butt!], [1.021, 0.0126, band!], [1.03, 0.0126, band!], [1.031, 0.0126, '#20242B'], [1.27, 0.014, '#20242B'], [1.271, 0.0142, band!], [1.285, 0.0142, band!], [1.286, 0.0142, butt!], [1.4, 0.0146, butt!], [1.42, 0.0138, '#15110F'], [1.42, 0, '#15110F']];
  const cueGeo = new THREE.LatheGeometry([new THREE.Vector2(0, 0), ...parts.map(([y, r]) => new THREE.Vector2(r, y))], 18);
  {
    const c = new Float32Array(cueGeo.attributes.position!.count * 3);
    const col = new THREE.Color();
    const rows = parts.length + 1;
    for (let i = 0; i < c.length / 3; i += 1) col.set(parts[Math.max(0, (i % rows) - 1)]![2]).toArray(c, i * 3);
    cueGeo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    cueGeo.rotateX(-Math.PI / 2); // the tip at the origin, the butt towards -z
    cueGeo.computeVertexNormals();
  }
  const cue = new THREE.Mesh(cueGeo, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.28, clearcoat: quality.reflections ? 0.8 : 0, clearcoatRoughness: 0.1, side: THREE.DoubleSide }));
  cue.visible = false;
  scene.add(cue);

  // The aiming line: thin strips and a ring where the cue ball will be.
  const line = (color: string, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: false });
  const strip = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0);
  const lines = [line('#FFFFFF', 0.85), line('#FFE08A', 0.95), line('#FFFFFF', 0.45)].map((m) => { const x = new THREE.Mesh(strip(), m); x.renderOrder = 3; x.visible = false; scene.add(x); return x; });
  const ghost = new THREE.Mesh(new THREE.RingGeometry(R * 0.86, R, 36).rotateX(-Math.PI / 2), line('#FFFFFF', 0.9));
  ghost.renderOrder = 3;
  ghost.visible = false;
  scene.add(ghost);
  const lay = (m: THREE.Mesh, x: number, z: number, dx: number, dz: number, far: number, wide: number) => {
    m.visible = far > 0.004;
    m.position.set(x, 0.004, z);
    m.rotation.y = -Math.atan2(dz, dx);
    m.scale.set(Math.max(0.001, far), 1, wide);
  };
  const halo = new THREE.InstancedMesh(new THREE.RingGeometry(R * 1.25, R * 1.6, 30).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.8, depthWrite: false }), 16);
  halo.frustumCulled = false;
  halo.renderOrder = 2;
  scene.add(halo);
  const goal = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.085, 40).rotateX(-Math.PI / 2), line('#FFD65A', 0.95));
  goal.renderOrder = 3;
  goal.visible = false;
  scene.add(goal);
  const grip = new THREE.Mesh(new THREE.RingGeometry(R * 1.9, R * 2.25, 36).rotateX(-Math.PI / 2), line('#FFFFFF', 0.95));
  grip.renderOrder = 3;
  grip.visible = false;
  scene.add(grip);
  const confetti = createConfetti(['#F2B705', '#1B4FC4', '#D92B2B', '#0E7A46', '#F07818', '#FFFFFF']);
  scene.add(confetti.mesh);

  /* ------------------------------------------------ state */
  let layout: Layout = [];
  let table: Table | null = null;
  let clock = 0;
  let heard = 0;
  let speed = 1;
  let shot: Shot | null = null;
  let swing = 0; // seconds since the stroke began
  const drops = new Map<number, { t: number; x: number; z: number; px: number; pz: number }>();
  let on1 = false;
  let hand = false;
  let head = false;
  let targets: readonly number[] = [];
  let angle = 0; // radians
  let power = 0;
  let shownPower = 0;
  let tipSide = 0;
  let tipTop = 0;
  let close = false;
  let calling = false;
  let called: number | null = null;
  let dirty = true;
  let time = 0;
  let aspect = 0.6;
  const spin = spheres.map((_, i) => new THREE.Quaternion().setFromEuler(new THREE.Euler(i % 2 ? 0.35 : -0.3, 0, Math.PI / 2 + ((i * 7) % 5) * 0.12 - 0.24)));
  const q = new THREE.Quaternion();
  const axis = new THREE.Vector3();
  const m4 = new THREE.Matrix4();
  const none = new THREE.Matrix4().makeScale(0, 0, 0);
  const eye = new THREE.Vector3(-3, 3, 0);
  const goalEye = new THREE.Vector3();
  const target = new THREE.Vector3();
  const goalTarget = new THREE.Vector3();
  const upV = new THREE.Vector3(0, 1, 0);
  const goalUp = new THREE.Vector3(0, 1, 0);
  let placed = false;
  let shotFrom: [number, number] = [0, 0];
  const frameCorners: Point[] = [-1, 1].flatMap((x) => [-1, 1].map((z) => ({ x: x * (HALF_X + 0.17), y: 0.04, z: z * (HALF_Z + 0.17) })));

  const pose = () => {
    const c = layout[0];
    if (close && c && (on1 || table)) {
      const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
      goalEye.set(c[0] - dx * 0.98, 0.56, c[1] - dz * 0.98);
      goalTarget.set(c[0] + dx * 0.55, -0.02, c[1] + dz * 0.55);
      goalUp.set(0, 1, 0);
      return;
    }
    const pitch = 1.24;
    const yaw = -Math.PI / 2;
    const wide = aspect > 1;
    const turn = wide ? 0 : yaw;
    const d = fitDistance(frameCorners, { x: 0, y: 0, z: 0 }, turn, pitch, camera.fov, aspect * (wide ? 1 : 0.86), 0.015);
    const e = eyeAt({ x: 0, y: 0, z: 0 }, turn, pitch, d);
    goalEye.set(e.x, e.y, e.z);
    goalTarget.set(0, 0, 0);
    goalUp.set(-Math.sin(turn) * Math.sin(pitch), Math.cos(pitch), -Math.cos(turn) * Math.sin(pitch));
  };
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -R);
  const touch = new THREE.Vector3();
  const pointAt = (at: THREE.Vector2): THREE.Vector3 | null => { ray.setFromCamera(at, camera); return ray.ray.intersectPlane(plane, touch); };
  let drag: { kind: 'ball' | 'aim'; last: number; x: number } | null = null;

  /** The pocket the hit ball rolls towards, unless the player chose another one. */
  const pocketNow = (): number => {
    if (called !== null) return called;
    const g = guideOf(layout, Math.cos(angle), Math.sin(angle));
    const b = g.ball === null ? null : layout[g.ball];
    if (!b || !g.hit) return 0;
    let best = 0;
    let most = -2;
    POCKETS.forEach((p, i) => { const [x, z] = [p.x - b[0], p.z - b[1]]; const v = (x * g.hit!.x + z * g.hit!.z) / Math.hypot(x, z); if (v > most) { most = v; best = i; } });
    return best;
  };

  const show = (i: number, x: number, y: number, z: number) => {
    const s = spheres[i]!;
    s.visible = true;
    s.position.set(x, y, z);
    s.quaternion.copy(spin[i]!);
    shadows.set(i, x + 0.007, 0.001, z - 0.005, R * 2.15, 0);
  };
  const draw = () => {
    layout.forEach((p, i) => {
      if (p) show(i, p[0], R, p[1]);
      else if (!drops.has(i)) { spheres[i]!.visible = false; shadows.hide(i); }
    });
    for (let i = layout.length; i < 16; i += 1) { spheres[i]!.visible = false; shadows.hide(i); }
  };

  return {
    scene, camera,
    resize(w, h) { aspect = w / Math.max(1, h); placed = false; },
    sync(next) { if (table) return; layout = next.map((p) => (p ? [p[0], p[1]] : null)); drops.clear(); dirty = true; draw(); },
    shoot(before, s, rate) {
      layout = before.map((p) => (p ? [p[0], p[1]] : null));
      shot = s;
      speed = rate;
      angle = (s.angle / TURN) * Math.PI * 2;
      power = s.power;
      tipSide = s.side;
      tipTop = s.top;
      swing = 0;
      clock = 0;
      heard = 0;
      drops.clear();
      table = setTable(layout);
      on1 = false;
      dirty = true;
      draw();
    },
    ready(v, h, line2, list) {
      if (table) return;
      on1 = v; hand = v && h; head = line2; targets = v ? list : [];
      if (v) { power = 0; shownPower = 0; }
      dirty = true;
    },
    aimAt(ball) { const [c, b] = [layout[0], layout[ball]]; if (c && b) angle = Math.atan2(b[1] - c[1], b[0] - c[0]); dirty = true; },
    nudge(by) { angle += by; dirty = true; },
    pull(p) { power = p; dirty = true; },
    tip(s, t) { tipSide = s; tipTop = t; dirty = true; },
    aimed() { const c = layout[0] ?? [0, 0]; const a = Math.round((angle / (Math.PI * 2)) * TURN); return { angle: ((a % TURN) + TURN) % TURN, x: Math.round(c[0] * 1e5), z: Math.round(c[1] * 1e5), pocket: pocketNow() }; },
    call(v) { calling = v; called = null; dirty = true; },
    look(v) { close = v; dirty = true; },
    celebrate() { if (style.motion) confetti.burst(0, 0.3, 0, 0.022, 1.7); dirty = true; },
    rolling: () => table !== null,
    tap(at) {
      if (!on1) return;
      const p = pointAt(at);
      const c = layout[0];
      if (!p || !c) return;
      if (calling) { const k = POCKETS.findIndex((q2) => Math.hypot(q2.x - p.x, q2.z - p.z) < 0.13); if (k >= 0) { called = k; dirty = true; on.moved(); return; } }
      // A tap on a ball aims at its middle, a tap on the cloth at that spot.
      let best: [number, number] = [p.x, p.z];
      let near = R * 2.2;
      layout.forEach((b, i) => { if (!b || i === 0) return; const d = Math.hypot(b[0] - p.x, b[1] - p.z); if (d < near) { near = d; best = b; } });
      if (Math.hypot(best[0] - c[0], best[1] - c[1]) < R * 2) return;
      angle = Math.atan2(best[1] - c[1], best[0] - c[0]);
      dirty = true;
      on.moved();
    },
    grab: {
      start(at) {
        const c = layout[0];
        if (!on1 || !c) return true;
        const p = pointAt(at);
        if (hand && p && Math.hypot(p.x - c[0], p.z - c[1]) < (close ? 0.08 : 0.14)) drag = { kind: 'ball', last: 0, x: 0 };
        else drag = { kind: 'aim', last: p ? Math.atan2(p.z - c[1], p.x - c[0]) : 0, x: at.x };
        return true;
      },
      move(at) {
        const c = layout[0];
        if (!drag || !on1 || !c) return;
        const p = pointAt(at);
        if (drag.kind === 'ball') {
          if (!p) return;
          const x = Math.min(head ? HEAD_X : HALF_X - R, Math.max(-HALF_X + R, p.x));
          const z = Math.min(HALF_Z - R, Math.max(-HALF_Z + R, p.z));
          if (isFree(layout, x, z, 0)) layout[0] = [Math.round(x * 1e5) / 1e5, Math.round(z * 1e5) / 1e5];
          draw();
        } else if (close || !p) {
          angle += (at.x - drag.x) * 0.7 * style.aim;
          drag.x = at.x;
        } else {
          const now = Math.atan2(p.z - c[1], p.x - c[0]);
          let d = now - drag.last;
          if (d > Math.PI) d -= Math.PI * 2;
          if (d < -Math.PI) d += Math.PI * 2;
          // Near the ball a finger turns wildly: there it counts less.
          angle += d * Math.min(1, Math.hypot(p.x - c[0], p.z - c[1]) / 0.35) * style.aim;
          drag.last = now;
        }
        dirty = true;
      },
      end() { if (drag) on.moved(); drag = null; dirty = true; },
    },
    update(dt) {
      time += dt;
      let more = dirty;
      dirty = false;
      if (table && shot) {
        more = true;
        const before = swing;
        swing += dt;
        if (before < 0.1 && swing >= 0.1) { strike(table, shot); on.strike(shot.power / 100); }
        if (swing >= 0.1) {
          clock += dt * speed;
          let alive = true;
          const from = table.balls.map((b) => [b.x, b.z, b.s]);
          while (alive && table.t < clock) alive = table.step();
          table.balls.forEach((b, i) => {
            const f = from[i]!;
            const [dx, dz] = [b.x - f[0]!, b.z - f[1]!];
            const way = Math.hypot(dx, dz);
            if (way > 1e-7 || Math.abs(b.s) > 0.01) {
              axis.set(dz / R, (-b.s * dt * speed) / R, -dx / R);
              const a = axis.length();
              if (a > 1e-6) spin[i]!.premultiply(q.setFromAxisAngle(axis.divideScalar(a), a)).normalize();
            }
          });
          for (; heard < table.hits.length; heard += 1) {
            const h = table.hits[heard]!;
            on.hit(h);
            if (h.kind === 'pocket') { const b = table.balls[h.a]!; const p = POCKETS[h.b]!; drops.set(h.a, { t: 0, x: b.x, z: b.z, px: p.x, pz: p.z }); }
          }
          layout = table.balls.map((b) => (b.on ? [b.x, b.z] : null));
          draw();
          if (!alive) { layout = layoutOf(table); table = null; shot = null; draw(); on.done(); }
        }
      }
      for (const [i, d] of drops) {
        d.t += dt * 4.5;
        more = true;
        if (d.t >= 1) { drops.delete(i); spheres[i]!.visible = false; shadows.hide(i); continue; }
        show(i, d.x + (d.px - d.x) * Math.min(1, d.t * 1.6), R - d.t * d.t * 0.1, d.z + (d.pz - d.z) * Math.min(1, d.t * 1.6));
        shadows.hide(i);
      }
      more = confetti.step(dt, 2.6) || more;

      const c = layout[0];
      const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
      // The cue leans over the frame a little and is drawn back with the strength.
      cue.visible = c !== null && c !== undefined && (on1 || (table !== null && swing < 0.45));
      if (cue.visible && c) {
        shownPower += (power - shownPower) * Math.min(1, dt * 22);
        if (Math.abs(power - shownPower) > 0.2) more = true;
        const back = table ? (swing < 0.1 ? (1 - swing / 0.1) * (0.02 + power * 0.0034) : (swing - 0.1) * 0.5) : 0.014 + shownPower * 0.0034 + (style.motion ? Math.sin(time * 2.4) * 0.004 : 0);
        const lean = 0.075;
        const start = table && swing >= 0.1 ? shotFrom : c;
        if (!(table && swing >= 0.1)) shotFrom = [c[0], c[1]];
        const [sx, sz] = [-dz * (tipSide / 100) * R * 0.55, dx * (tipSide / 100) * R * 0.55];
        const far = R + back;
        cue.position.set(start[0] - dx * far + sx, R + (tipTop / 100) * R * 0.5 + far * lean, start[1] - dz * far + sz);
        cue.rotation.set(0, 0, 0);
        cue.rotation.order = 'YXZ';
        cue.rotation.y = Math.atan2(dx, dz);
        cue.rotation.x = lean;
      }
      const aiming = on1 && !!c && !table;
      const long = style.guide === 'off' ? 0 : style.guide === 'short' ? 0.16 : 0.5;
      if (aiming && c) {
        const g = guideOf(layout, dx, dz);
        lay(lines[0]!, c[0] + dx * R * 1.15, c[1] + dz * R * 1.15, dx, dz, style.guide === 'off' ? Math.min(0.3, g.far) : g.far - R * 2.1, 0.0045);
        ghost.visible = style.guide !== 'off';
        ghost.position.set(g.x, 0.004, g.z);
        (ghost.material as THREE.MeshBasicMaterial).color.set(g.ball !== null && targets.length > 0 && !targets.includes(g.ball) ? '#FF6B5E' : '#FFFFFF');
        const b = g.ball === null ? null : layout[g.ball];
        if (b && g.hit && long > 0) lay(lines[1]!, b[0] + g.hit.x * R, b[1] + g.hit.z * R, g.hit.x, g.hit.z, 0.05 + long * g.full, 0.0055); else lines[1]!.visible = false;
        if (g.cue && long > 0) lay(lines[2]!, g.x + g.cue.x * R, g.z + g.cue.z * R, g.cue.x, g.cue.z, g.ball === null ? long * 0.8 : 0.04 + long * 0.6 * (1 - g.full), 0.004); else lines[2]!.visible = false;
      } else { for (const l of lines) l.visible = false; ghost.visible = false; }
      const beat = style.motion ? 0.5 + 0.5 * Math.sin(time * 4) : 0.8;
      for (let i = 0; i < 16; i += 1) {
        const p = aiming && targets.length < 8 && targets.includes(i) ? layout[i] : null;
        halo.setMatrixAt(i, p ? m4.makeScale(0.95 + beat * 0.12, 1, 0.95 + beat * 0.12).setPosition(p[0], 0.002, p[1]) : none);
      }
      halo.instanceMatrix.needsUpdate = true;
      grip.visible = aiming && hand;
      if (grip.visible && c) { grip.position.set(c[0], 0.005, c[1]); grip.scale.setScalar(0.95 + beat * 0.14); }
      goal.visible = aiming && calling;
      if (goal.visible) { const p = POCKETS[pocketNow()]!; goal.position.set(p.x, 0.055, p.z); goal.scale.setScalar(0.95 + beat * 0.12); }
      if (aiming && style.motion) more = true;

      pose();
      if (!placed) { placed = true; eye.copy(goalEye); target.copy(goalTarget); upV.copy(goalUp); more = true; }
      const k = style.motion ? 1 - Math.exp(-dt * (drag ? 14 : 5.5)) : 1;
      if (eye.distanceToSquared(goalEye) + target.distanceToSquared(goalTarget) + upV.distanceToSquared(goalUp) > 1e-7) more = true;
      eye.lerp(goalEye, k); target.lerp(goalTarget, k); upV.lerp(goalUp, k);
      camera.position.copy(eye);
      camera.up.copy(upV).normalize();
      camera.lookAt(target);
      return more;
    },
    dispose() { freeLight(); shadows.dispose(); ground.dispose(); lamp.dispose(); disposeScene(scene); },
  };
}
