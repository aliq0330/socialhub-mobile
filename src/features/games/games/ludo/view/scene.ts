import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { loadPicture } from '../../../kit/stage/assets';
import { createConfetti } from '../../../kit/stage/confetti';
import { createDie, dieGeometry } from '../../../kit/stage/dice';
import { eyeAt, fitDistance, type Point } from '../../../kit/stage/frame';
import { createOrbit } from '../../../kit/stage/orbit';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { createShadows, disposeScene, lightStudio } from '../../../kit/stage/studio';
import { HOME, TRACK, YARD } from '../engine/engine';

import { YARD_MIDDLE, pathOf, seatTurn, seatYaw, spotOf, type Spot } from './track';

/* eslint-disable @typescript-eslint/no-require-imports */
const TABLES: Readonly<Record<string, { map: number; normal: number; repeat: number; tint: string; rough: number }>> = {
  walnut: { map: require('../../../../../../assets/games/textures/darkwood.jpg') as number, normal: require('../../../../../../assets/games/textures/darkwood_n.jpg') as number, repeat: 3, tint: '#C9A78C', rough: 0.62 },
  velvet: { map: require('../../../../../../assets/games/textures/velvet.jpg') as number, normal: require('../../../../../../assets/games/textures/velvet_n.jpg') as number, repeat: 6, tint: '#7A1E2C', rough: 0.95 },
  oak: { map: require('../../../../../../assets/games/textures/oak.jpg') as number, normal: require('../../../../../../assets/games/textures/oak_n.jpg') as number, repeat: 3, tint: '#E8D2B0', rough: 0.6 },
};
const FRAME = { map: require('../../../../../../assets/games/textures/walnut.jpg') as number, normal: require('../../../../../../assets/games/textures/walnut_n.jpg') as number };

const BOARDS: Readonly<Record<string, { plate: string; field: string; ring: string; cup: string }>> = {
  cream: { plate: '#F3E3C3', field: '#FFFBF0', ring: '#7A5A3C', cup: '#FFF6E2' },
  night: { plate: '#25304A', field: '#EDF1FA', ring: '#8E9CBD', cup: '#33415F' },
  candy: { plate: '#FBD3DE', field: '#FFFFFF', ring: '#C9708C', cup: '#FFF0F5' },
};
/** Seat colours: red, blue, yellow, green. */
export const PAWN_INKS = ['#DE3A30', '#2C7FDB', '#F0AC1E', '#2FA356'] as const;

const TOP = 0.5;
const TRAY: Spot = { x: 0, z: 8.7 };
const TRAY_R = 2.0;

const PROFILES: Readonly<Record<string, readonly [number, number][]>> = {
  classic: [[0, 0], [0.34, 0], [0.36, 0.05], [0.33, 0.12], [0.24, 0.2], [0.155, 0.34], [0.12, 0.52], [0.13, 0.58], [0.2, 0.62], [0.2, 0.655], [0.12, 0.69], [0.17, 0.75], [0.215, 0.84], [0.21, 0.94], [0.16, 1.02], [0.08, 1.06], [0, 1.07]],
  round: [[0, 0], [0.33, 0], [0.37, 0.08], [0.38, 0.22], [0.34, 0.38], [0.25, 0.49], [0.2, 0.53], [0.26, 0.6], [0.28, 0.72], [0.24, 0.85], [0.13, 0.94], [0, 0.96]],
  tower: [[0, 0], [0.35, 0], [0.35, 0.1], [0.27, 0.17], [0.215, 0.3], [0.2, 0.66], [0.27, 0.72], [0.29, 0.78], [0.29, 0.96], [0.2, 0.96], [0.2, 0.86], [0, 0.86]],
};

function pawnGeometry(kind: string, detail: number): THREE.BufferGeometry {
  const raw = (PROFILES[kind] ?? PROFILES.classic!).map(([x, y]) => new THREE.Vector2(x, y));
  const pts = kind === 'tower' ? raw : new THREE.SplineCurve(raw).getPoints(detail < 1 ? 22 : 40).map((p) => new THREE.Vector2(Math.max(0, p.x), Math.max(0, p.y)));
  const g = new THREE.LatheGeometry(pts, detail < 1 ? 18 : 30);
  g.computeVertexNormals();
  return g;
}

interface Pawn {
  color: number;
  index: number;
  at: THREE.Vector3;
  squash: number;
  /** Legs still to go: from, to, height of the hop, seconds. */
  legs: { to: THREE.Vector3; high: number; time: number; wait: number; land?: () => void }[];
  from: THREE.Vector3;
  t: number;
}

export interface LudoScene extends StageScene {
  sync(pawns: Readonly<Record<number, readonly number[]>>): void;
  roll(value: number, color: number, seconds: number): void;
  move(color: number, pawn: number, from: number, to: number, hopSeconds: number, hit: { color: number; pawn: number } | null): void;
  /** Pawns that may be chosen now, the chosen one and the place it would go to. */
  offer(color: number, pawns: readonly number[], chosen: number | null, target: number | null): void;
  /** The tray waits for a throw. */
  ready(on: boolean): void;
  celebrate(color: number): void;
  seat(color: number, top: boolean): void;
}

export interface LudoStyle {
  table: string;
  board: string;
  pawn: string;
  colors: readonly number[];
  pawnsEach: number;
  motion: boolean;
}

export async function buildLudo(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: LudoStyle, on: { pawn(i: number): void; tray(): void; hop(kind: 'step' | 'hit' | 'home' | 'die', strength: number): void }): Promise<LudoScene> {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 1, 90);
  const freeLight = lightStudio(renderer, scene, { background: '#2A130B', key: '#FFE9C9', rim: '#9CC3FF', sky: '#FFF1DC', ground: '#4A2A18', glow: 0.32, keyPower: 1.75 }, quality.reflections);
  const paint = BOARDS[style.board] ?? BOARDS.cream!;
  const cloth = TABLES[style.table] ?? TABLES.walnut!;
  const [tMap, tNor, fMap, fNor] = await Promise.all([
    loadPicture(cloth.map, { repeat: cloth.repeat }), loadPicture(cloth.normal, { repeat: cloth.repeat, color: false }),
    loadPicture(FRAME.map), loadPicture(FRAME.normal, { color: false }),
  ]);

  // Table: a disc that fades into the dark by vertex colours.
  const ground = new THREE.CircleGeometry(22, 48).rotateX(-Math.PI / 2);
  {
    const p = ground.attributes.position!;
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i += 1) c.fill(i === 0 ? 1 : 0.02, i * 3, i * 3 + 3);
    ground.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  scene.add(new THREE.Mesh(ground, new THREE.MeshStandardMaterial({ map: tMap, normalMap: tNor, color: cloth.tint, roughness: cloth.rough, vertexColors: true, envMapIntensity: 0.4 })));

  const wood = new THREE.MeshStandardMaterial({ map: fMap, normalMap: fNor, color: '#C98A5A', roughness: 0.34, envMapIntensity: 1.1 });
  const slab = new THREE.Mesh(new RoundedBoxGeometry(12.5, TOP, 12.5, 3, 0.16), wood);
  slab.position.y = TOP / 2;
  scene.add(slab);
  const plate = new THREE.Mesh(new RoundedBoxGeometry(11.5, 0.08, 11.5, 2, 0.04), new THREE.MeshStandardMaterial({ color: paint.plate, roughness: 0.42, envMapIntensity: 0.7 }));
  plate.position.y = TOP + 0.01;
  scene.add(plate);
  const inlay = new THREE.MeshStandardMaterial({ color: '#D9A441', metalness: 0.95, roughness: 0.28 });
  // Brass line around the plate.
  for (const [x, z, w, d] of [[0, 5.86, 11.8, 0.06], [0, -5.86, 11.8, 0.06], [5.86, 0, 0.06, 11.8], [-5.86, 0, 0.06, 11.8]] as const) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, d), inlay);
    m.position.set(x, TOP + 0.012, z);
    scene.add(m);
  }
  const face = TOP + 0.05;

  // Fields: a ring and an inner disc each, one draw call per kind.
  type Field = { at: Spot; r: number; ring: string; disc: string };
  const fields: Field[] = [];
  for (let i = 0; i < TRACK; i += 1) {
    const start = i % 10 === 0;
    fields.push({ at: spotOf(0, 0, i), r: 0.43, ring: start ? PAWN_INKS[i / 10]! : paint.ring, disc: start ? PAWN_INKS[i / 10]! : paint.field });
  }
  for (let c = 0; c < 4; c += 1) {
    for (let k = 0; k < HOME; k += 1) fields.push({ at: spotOf(c, 0, TRACK + k), r: 0.4, ring: PAWN_INKS[c]!, disc: PAWN_INKS[c]! });
    for (let k = 0; k < 4; k += 1) fields.push({ at: spotOf(c, k, YARD), r: 0.4, ring: PAWN_INKS[c]!, disc: paint.cup });
  }
  const seg = quality.detail < 1 ? 20 : 36;
  const satin = new THREE.MeshStandardMaterial({ roughness: 0.36, envMapIntensity: 0.8 });
  const rings = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1.03, 0.04, seg), satin, fields.length + 4);
  const discs = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 0.04, seg), satin, fields.length + 4);
  const o = new THREE.Object3D();
  const col = new THREE.Color();
  const put = (mesh: THREE.InstancedMesh, i: number, s: Spot, r: number, y: number, color: string) => {
    o.position.set(s.x, y, s.z);
    o.scale.set(r, 1, r);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, col.set(color));
  };
  fields.forEach((f, i) => { put(rings, i, f.at, f.r, face + 0.012, f.ring); put(discs, i, f.at, f.r - 0.075, face + 0.026, f.disc); });
  // Yards: a big plate in the seat's colour under the four cups.
  for (let c = 0; c < 4; c += 1) {
    const at = seatTurn(YARD_MIDDLE, c);
    put(rings, fields.length + c, at, 1.42, face - 0.008, PAWN_INKS[c]!);
    put(discs, fields.length + c, at, 1.3, face - 0.002, paint.plate);
  }
  scene.add(rings, discs);

  // The middle: a low pyramid in the four colours with a brass knob.
  const heart = new THREE.ConeGeometry(0.64, 0.26, 4, 1, true).toNonIndexed();
  {
    const p = heart.attributes.position!;
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i += 3) {
      const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
      const z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
      const a = Math.atan2(x, z) + Math.PI / 4;
      const arm = ((Math.round(-(a - Math.PI / 4) / (Math.PI / 2) - 0.5) % 4) + 4) % 4;
      for (let k = 0; k < 3; k += 1) col.set(PAWN_INKS[arm]!).toArray(c, (i + k) * 3);
    }
    heart.setAttribute('color', new THREE.BufferAttribute(c, 3));
    heart.computeVertexNormals();
    heart.rotateY(Math.PI / 4);
  }
  const middle = new THREE.Mesh(heart, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 }));
  middle.position.y = face + 0.13;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.12, 18, 14), inlay);
  knob.position.y = face + 0.29;
  scene.add(middle, knob);

  // Dice tray in front of my seat.
  const tray = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(TRAY_R, 0.17, 12, quality.detail < 1 ? 32 : 56).rotateX(Math.PI / 2), wood);
  rim.position.y = 0.17;
  const felt = new THREE.Mesh(new THREE.CircleGeometry(TRAY_R, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#1E6B46', roughness: 0.95, envMapIntensity: 0.15 }));
  felt.position.y = 0.03;
  const glow = new THREE.Mesh(new THREE.RingGeometry(TRAY_R + 0.22, TRAY_R + 0.36, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#FFD98A', transparent: true, opacity: 0 }));
  glow.position.y = 0.02;
  tray.add(rim, felt, glow);
  scene.add(tray);
  const dieMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, envMapIntensity: 1 });
  const die = createDie(dieGeometry('#FFF8EA', '#23160F', '#D2362B'), dieMat, 1.3, 0.03, (s) => on.hop('die', s));
  scene.add(die.mesh);

  // Pawns.
  const pawns: Pawn[] = style.colors.flatMap((color) => Array.from({ length: style.pawnsEach }, (_, index) => {
    const s = spotOf(color, index, YARD);
    return { color, index, at: new THREE.Vector3(s.x, face + 0.045, s.z), squash: 0, legs: [], from: new THREE.Vector3(), t: 0 };
  }));
  const floor = face + 0.045;
  const men = new THREE.InstancedMesh(pawnGeometry(style.pawn, quality.detail), new THREE.MeshPhysicalMaterial({ roughness: 0.24, clearcoat: quality.reflections ? 0.8 : 0, clearcoatRoughness: 0.12, envMapIntensity: 1.1, side: THREE.DoubleSide }), pawns.length);
  men.frustumCulled = false;
  pawns.forEach((p, i) => men.setColorAt(i, col.set(PAWN_INKS[p.color]!)));
  scene.add(men);
  const shadows = createShadows(pawns.length + 3, 0.5);
  scene.add(shadows.mesh);
  // Soft shadow of the board itself on the table.
  const under = createShadows(2, 0.75);
  under.set(0, 0, 0.012, 0.2, 10.4);
  scene.add(under.mesh);

  const halo = new THREE.InstancedMesh(new THREE.RingGeometry(0.42, 0.56, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.95, depthWrite: false }), 5);
  halo.frustumCulled = false;
  halo.renderOrder = 2;
  scene.add(halo);
  const confetti = createConfetti([...PAWN_INKS, '#FFFFFF', '#FFD66B']);
  scene.add(confetti.mesh);

  const orbit = createOrbit({ yaw: 0, pitch: 1.12, zoom: 1 }, { yaw: 1.1, pitchMin: 0.55, pitchMax: Math.PI / 2 - 0.001, zoomMin: 0.5, zoomMax: 1.25 });
  let mySeat = 0;
  let aspect = 1;
  let corners: Point[] = [];
  let target: Point = { x: 0, y: 0, z: 0 };
  const placeSeat = () => {
    const t = seatTurn(TRAY, mySeat);
    tray.position.set(t.x, 0, t.z);
    const mid = seatTurn({ x: 0, z: 1.9 }, mySeat);
    target = { x: mid.x, y: 0.2, z: mid.z };
    corners = [[-6.3, -6.3], [6.3, -6.3], [6.3, 6.3], [-6.3, 6.3], [-2.2, 10.9], [2.2, 10.9]].map(([x, z]) => { const s = seatTurn({ x: x!, z: z! }, mySeat); return { x: s.x, y: 0.5, z: s.z }; });
  };
  placeSeat();
  const aim = () => {
    const { yaw, pitch, zoom } = orbit.now;
    // Fitted for the straight look from the seat, so turning the table does not change its size.
    const d = fitDistance(corners, target, seatYaw(mySeat), pitch, camera.fov, aspect, 0.02) * zoom;
    const e = eyeAt(target, yaw, pitch, d);
    camera.position.set(e.x, e.y, e.z);
    camera.up.set(-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch));
    camera.lookAt(target.x, target.y, target.z);
  };

  let offered: { color: number; pawns: readonly number[]; chosen: number | null; target: number | null } = { color: 0, pawns: [], chosen: null, target: null };
  let waiting = false;
  let time = 0;
  let dirty = true;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const find = (color: number, index: number) => pawns.find((p) => p.color === color && p.index === index);
  const vec = (s: Spot) => new THREE.Vector3(s.x, floor, s.z);
  const ray = new THREE.Raycaster();
  const flat = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitAt = new THREE.Vector3();

  return {
    scene, camera, orbit,
    resize(w, h) { aspect = w / Math.max(1, h); },
    seat(color, top) {
      mySeat = color;
      placeSeat();
      orbit.home({ yaw: seatYaw(color), pitch: top ? Math.PI / 2 - 0.001 : 1.12, zoom: 1 });
      dirty = true;
    },
    sync(all) {
      for (const p of pawns) {
        const progress = all[p.color]?.[p.index];
        if (progress === undefined) continue;
        p.legs = [];
        p.t = 0;
        p.squash = 0;
        p.at.copy(vec(spotOf(p.color, p.index, progress)));
      }
      dirty = true;
    },
    roll(value, color, seconds) {
      const t = seatTurn(TRAY, mySeat);
      const from = seatTurn({ x: (Math.random() - 0.5) * 3, z: color === mySeat ? 12 : 3.4 }, mySeat);
      die.roll(value, new THREE.Vector3(from.x, 0, from.z), new THREE.Vector3(t.x + (Math.random() - 0.5) * 1.1, 0, t.z + (Math.random() - 0.5) * 1.1), seconds);
      dirty = true;
    },
    move(color, index, from, to, hop, hit) {
      const p = find(color, index);
      if (!p) return;
      const path = pathOf(color, index, from, to);
      p.from.copy(p.at);
      p.t = 0;
      p.legs = path.map((s, i) => ({
        to: vec(s), high: path.length === 1 && from === YARD ? 1.5 : 0.62, time: path.length === 1 && from === YARD ? hop * 2.2 : hop, wait: 0,
        land: () => {
          p.squash = 1;
          const last = i === path.length - 1;
          if (last && hit) {
            on.hop('hit', 1);
            const v = find(hit.color, hit.pawn);
            if (v) {
              v.from.copy(v.at);
              v.t = 0;
              v.legs = [{ to: vec(spotOf(v.color, v.index, YARD)), high: 3.4, time: hop * 4, wait: 0, land: () => { v.squash = 1; on.hop('step', 0.8); } }];
            }
          } else on.hop(last && to >= TRACK ? 'home' : 'step', 0.6 + (i / path.length) * 0.4);
        },
      }));
      dirty = true;
    },
    offer(color, list, chosen, to) {
      offered = { color, pawns: list, chosen, target: to };
      dirty = true;
    },
    ready(v) { waiting = v; dirty = true; },
    celebrate(color) {
      const s = seatTurn({ x: 0, z: 1.5 }, color);
      confetti.burst(s.x, 1, s.z, 0.16, 13);
      dirty = true;
    },
    tap(at) {
      ray.setFromCamera(at, camera);
      // The nearest pawn that may move, measured on the glass: small targets, big fingers.
      let best = -1;
      let near = 0.13;
      const v = new THREE.Vector3();
      for (const i of offered.pawns) {
        const p = find(offered.color, i);
        if (!p) continue;
        v.set(p.at.x, p.at.y + 0.5, p.at.z).project(camera);
        const d = Math.hypot((v.x - at.x) * Math.min(1, aspect), (v.y - at.y) * Math.min(1, 1 / aspect));
        if (d < near) { near = d; best = i; }
      }
      if (best >= 0) return on.pawn(best);
      if (waiting && ray.ray.intersectPlane(flat, hitAt)) {
        const t = seatTurn(TRAY, mySeat);
        if (Math.hypot(hitAt.x - t.x, hitAt.z - t.z) < TRAY_R + 0.8) on.tray();
      }
    },
    update(dt) {
      time += dt;
      let more = dirty;
      dirty = false;
      more = die.step(dt) || more;
      more = confetti.step(dt, 11) || more;
      const pulse = style.motion ? 0.5 + 0.5 * Math.sin(time * 5) : 0.8;
      if (style.motion && (waiting || offered.pawns.length > 0)) more = true;
      pawns.forEach((p, i) => {
        let lift = 0;
        if (p.legs.length > 0) {
          more = true;
          const leg = p.legs[0]!;
          p.t += dt / Math.max(0.02, leg.time);
          const k = Math.min(1, p.t);
          p.at.lerpVectors(p.from, leg.to, k);
          lift = leg.high * 4 * k * (1 - k);
          if (k >= 1) {
            p.at.copy(leg.to);
            p.from.copy(leg.to);
            p.t = Math.min(0.5, p.t - 1);
            p.legs.shift();
            if (p.legs.length === 0) p.t = 0;
            leg.land?.();
          }
        }
        if (p.squash > 0) { p.squash = Math.max(0, p.squash - dt * 6); more = true; }
        const can = p.legs.length === 0 && offered.color === p.color && offered.pawns.includes(p.index);
        if (can && style.motion) lift = Math.abs(Math.sin(time * 4 + p.index * 0.7)) * 0.22;
        if (can && offered.chosen === p.index) lift = 0.5;
        const q = Math.sin(p.squash * Math.PI) * 0.16;
        o.position.set(p.at.x, p.at.y + lift, p.at.z);
        o.rotation.set(0, 0, 0);
        o.scale.set(1 + q, 1 - q, 1 + q);
        o.updateMatrix();
        men.setMatrixAt(i, o.matrix);
        shadows.set(i, p.at.x, p.at.y + 0.004, p.at.z, 0.56, lift * 0.5);
      });
      o.scale.set(1, 1, 1);
      men.instanceMatrix.needsUpdate = true;
      const d = die.mesh.position;
      shadows.set(pawns.length, d.x, 0.036, d.z, 1.2, die.lift() * 0.4);
      for (let k = 0; k < 5; k += 1) {
        const pawn = k < 4 ? offered.pawns[k] : undefined;
        const p = pawn === undefined ? undefined : find(offered.color, pawn);
        const at = k === 4 ? (offered.target === null || offered.chosen === null ? null : spotOf(offered.color, offered.chosen, offered.target)) : p && p.legs.length === 0 ? { x: p.at.x, z: p.at.z } : null;
        if (!at) { halo.setMatrixAt(k, zero); continue; }
        o.position.set(at.x, face + 0.056, at.z);
        const s = k === 4 ? 0.85 + pulse * 0.2 : 0.92 + pulse * 0.16;
        o.scale.set(s, 1, s);
        o.updateMatrix();
        halo.setMatrixAt(k, o.matrix);
      }
      halo.instanceMatrix.needsUpdate = true;
      (glow.material as THREE.MeshBasicMaterial).opacity = waiting ? 0.35 + pulse * 0.6 : 0;
      aim();
      return more;
    },
    dispose() {
      freeLight();
      shadows.dispose();
      under.dispose();
      disposeScene(scene);
    },
  };
}
