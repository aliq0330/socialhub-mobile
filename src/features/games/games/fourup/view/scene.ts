import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { loadPicture } from '../../../kit/stage/assets';
import { createConfetti } from '../../../kit/stage/confetti';
import { makeFinish } from '../../../kit/stage/finish';
import { lightRoom } from '../../../kit/stage/room';
import { createSeatCamera } from '../../../kit/stage/seatCamera';
import { createSparks } from '../../../kit/stage/sparks';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { createShadows, disposeScene, spotTexture } from '../../../kit/stage/studio';
import { WALNUT, createRoundTable } from '../../../kit/stage/table';
import { DISCS, FRAMES } from '../skins';

/* eslint-disable @typescript-eslint/no-require-imports */
const INLAY = { a: require('../../../../../../assets/games/ornaments/star.png') as number, b: require('../../../../../../assets/games/ornaments/rosette.png') as number };

export interface FourScene extends StageScene {
  sync(cells: readonly number[]): void;
  /** A disc falls into a cell. */
  drop(cell: number, who: number): void;
  /** The floor of the frame opens and everything falls out. */
  clear(): void;
  /** Whose disc waits over which column; null = nobody's. */
  hover(who: number, col: number | null, mine: boolean): void;
  line(cells: readonly number[]): void;
  mark(cell: number | null): void;
  seat(view: string): void;
  pad(top: number, bottom: number): void;
  finale(): void;
}
export interface FourStyle { room: string; table: string; frame: string; discs: string; cols: number; rows: number; motion: boolean }
export interface FourEvents { tap(col: number): void; aim(col: number): void; land(strength: number): void; spill(): void }

const HOLE = 0.405;
const DISC = 0.455;
const THICK = 0.2;
/** Middle of the lowest row above the table. */
const FOOT = 1.0;
const G = 34;

function discGeometry(detail: number): THREE.BufferGeometry {
  const h = THICK / 2;
  const half: [number, number][] = [[0.0001, h - 0.03], [0.27, h - 0.03], [0.285, h - 0.012], [0.305, h - 0.012], [0.32, h - 0.03], [0.345, h - 0.03], [0.365, h], [DISC - 0.035, h], [DISC - 0.008, h - 0.025], [DISC, h - 0.05]];
  const p = [...half.map(([x, y]) => [x, -y] as const), ...[...half].reverse().map(([x, y]) => [x, y] as const)];
  return new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), Math.round(48 * detail)).rotateX(Math.PI / 2);
}

interface Disc {
  who: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Where it comes to rest; -1 after the floor opened. */
  goal: number;
  cell: number;
  roll: number;
  spin: number;
  still: boolean;
  gone: number;
}

export async function buildFour(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: FourStyle, on: FourEvents): Promise<FourScene> {
  const { cols, rows } = style;
  const scene = new THREE.Scene();
  const look = FRAMES[style.frame] ?? FRAMES.blue!;
  const men = DISCS[style.discs] ?? DISCS.classic!;
  const [room, table, wood, woodN, starMap, roseMap] = await Promise.all([
    lightRoom(renderer, scene, style.room, { reflections: quality.reflections, lift: 0.12, wide: 3.4 }), createRoundTable(style.table, 7.4, 0), loadPicture(WALNUT.map, { repeat: 0.16 }), loadPicture(WALNUT.normal, { repeat: 0.16, color: false }),
    loadPicture(INLAY.a, { color: false }), loadPicture(INLAY.b, { color: false }),
  ]);
  scene.add(table);
  const xOf = (c: number) => c - (cols - 1) / 2;
  const yOf = (r: number) => FOOT + r;
  const W = cols + 0.36;
  const top = yOf(rows - 1) + 0.62;
  const low = FOOT - 0.6;
  const o = new THREE.Object3D();

  // Two plates with round windows; the discs slide between them.
  const shape = new THREE.Shape();
  const [l, r, b, t, k] = [-W / 2, W / 2, low, top, 0.24];
  shape.moveTo(l + k, b).lineTo(r - k, b).quadraticCurveTo(r, b, r, b + k).lineTo(r, t - k).quadraticCurveTo(r, t, r - k, t).lineTo(l + k, t).quadraticCurveTo(l, t, l, t - k).lineTo(l, b + k).quadraticCurveTo(l, b, l + k, b);
  for (let c = 0; c < cols; c += 1) for (let q = 0; q < rows; q += 1) shape.holes.push(new THREE.Path().absarc(xOf(c), yOf(q), HOLE + 0.02, 0, Math.PI * 2, true));
  const sheet = new THREE.ExtrudeGeometry(shape, { depth: 0.09, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 2, curveSegments: Math.round(20 * quality.detail) });
  const bodyMat = makeFinish(look.body, { map: wood, normalMap: woodN, env: 1.1 });
  if (look.clear) { bodyMat.transparent = true; bodyMat.opacity = look.clear; bodyMat.depthWrite = false; }
  const plates = new THREE.Mesh(mergeGeometries([sheet.clone().translate(0, 0, THICK / 2 + 0.03), sheet.translate(0, 0, -THICK / 2 - 0.12)])!, bodyMat);
  plates.renderOrder = look.clear ? 3 : 0;
  const rims = new THREE.InstancedMesh(new THREE.TorusGeometry(HOLE + 0.012, 0.024, 8, Math.round(36 * quality.detail)), makeFinish(look.rim, { env: 1.2 }), cols * rows);
  for (let i = 0; i < cols * rows; i += 1) { o.position.set(xOf(i % cols), yOf(Math.floor(i / cols)), THICK / 2 + 0.145); o.updateMatrix(); rims.setMatrixAt(i, o.matrix); }
  const footMat = makeFinish(look.foot, { map: wood, normalMap: woodN });
  const parts: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, round = 0.06) => parts.push(new RoundedBoxGeometry(w, h, d, 3, round).translate(x, y, z));
  for (const s of [-1, 1]) {
    box(0.34, top + 0.12, 0.62, s * (W / 2 + 0.1), (top + 0.12) / 2, 0, 0.12);
    box(0.62, 0.3, 2.9, s * (W / 2 + 0.1), 0.15, 0, 0.13);
    box(0.44, 0.24, 1.9, s * (W / 2 + 0.1), 0.4, 0, 0.11);
    parts.push(new THREE.SphereGeometry(0.24, 24, 16).translate(s * (W / 2 + 0.1), top + 0.28, 0));
  }
  for (let c = 0; c <= cols; c += 1) box(0.07, 0.34, THICK + 0.1, c - cols / 2, top - 0.16, 0, 0.03);
  const stand = new THREE.Mesh(mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))!, footMat);
  // The bolt under the discs.
  const bolt = new THREE.Mesh(new RoundedBoxGeometry(W + 0.5, 0.16, THICK + 0.06, 3, 0.05), makeFinish(look.rim.glow ? look.foot : look.rim, { env: 1.2 }));
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14).translate(W / 2 + 0.55, 0, 0), footMat);
  bolt.add(knob);
  bolt.position.set(0, low + 0.05, 0);
  scene.add(plates, rims, stand, bolt);
  const under = createShadows(3, 0.8);
  under.set(0, 0.1, 0.012, 0.5, 4.6, 0, 1.15);
  under.set(1, -W / 2 - 0.1, 0.014, 0.15, 1.5, 0, 0.5);
  under.set(2, W / 2 + 0.1, 0.014, 0.15, 1.5, 0, 0.5);
  scene.add(under.mesh);

  const max = cols * rows + 2;
  const geo = discGeometry(quality.detail);
  const meshes = [new THREE.InstancedMesh(geo, makeFinish(men.a, { env: 1.1 }), max), new THREE.InstancedMesh(geo, makeFinish(men.b, { env: 1.1 }), max)];
  const plate = new THREE.CircleGeometry(0.27, 32);
  const ink = (color: string, map: THREE.Texture) => new THREE.MeshStandardMaterial({ color, alphaMap: map, transparent: true, roughness: 0.3, metalness: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const inks = [new THREE.InstancedMesh(plate, ink(men.inkA, starMap), max), new THREE.InstancedMesh(plate, ink(men.inkB, roseMap), max)];
  for (const m of [...meshes, ...inks]) { m.frustumCulled = false; scene.add(m); }
  for (const m of inks) m.renderOrder = 1;

  // Light in front of the four that won, and round the last disc.
  const spot = spotTexture(64, 1.1);
  const halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: spot, color: '#FFFFFF', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }), 12);
  const ring = new THREE.InstancedMesh(new THREE.RingGeometry(0.41, 0.485, 48), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.95, depthWrite: false }), 13);
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
  const column = new THREE.Mesh(new THREE.PlaneGeometry(0.98, top - low), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.14, depthWrite: false }));
  column.position.set(0, (top + low) / 2, THICK / 2 + 0.17);
  column.visible = beam.visible = false;
  for (const m of [halo, ring]) { m.frustumCulled = false; m.renderOrder = 6; scene.add(m); }
  beam.renderOrder = column.renderOrder = 5;
  scene.add(beam, column);
  const confetti = createConfetti([men.a.color, men.b.color, '#FFFFFF', '#8FD0FF']);
  const sparks = createSparks();
  scene.add(confetti.mesh, sparks.mesh);

  let discs: Disc[] = [];
  let over = { who: 1, col: null as number | null, mine: false };
  let hoverX = 0;
  let row: readonly number[] = [];
  let last: number | null = null;
  let opening = 0;
  let time = 0;
  let dirty = true;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);

  const seat = createSeatCamera({
    corners: [[-W / 2 - 0.55, 0], [W / 2 + 0.55, 0], [-W / 2 - 0.45, top + 1.35], [W / 2 + 0.45, top + 1.35]].map(([x, y]) => ({ x: x!, y: y!, z: 0.4 })).concat([{ x: -W / 2 - 0.3, y: 0, z: 1.5 }, { x: W / 2 + 0.3, y: 0, z: 1.5 }]),
    target: { x: 0, y: (top + 1) / 2, z: 0 }, pitch: 0.16, fov: 30, limits: { yaw: 0.95, pitchMin: 0.04, pitchMax: 0.9, zoomMin: 0.5, zoomMax: 1.2 }, intro: style.motion,
  });
  const ray = new THREE.Raycaster();
  const wall = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.2);
  const point = new THREE.Vector3();
  const colAt = (glass: THREE.Vector2): number | null => {
    ray.setFromCamera(glass, seat.camera);
    if (!ray.ray.intersectPlane(wall, point)) return null;
    if (point.y < 0.2 || point.y > top + 2.4) return null;
    const c = Math.round(point.x + (cols - 1) / 2);
    return c < 0 || c >= cols ? null : c;
  };
  const still = (cell: number, who: number): Disc => ({ who, x: xOf(cell % cols), y: yOf(Math.floor(cell / cols)), z: 0, vx: 0, vy: 0, vz: 0, goal: yOf(Math.floor(cell / cols)), cell, roll: (cell * 1.7) % 6, spin: 0, still: true, gone: 0 });

  return {
    scene, camera: seat.camera, orbit: seat.orbit,
    resize: (w, h) => seat.resize(w, h),
    pad(a, z) { seat.pad(a, z); dirty = true; },
    seat(view) { seat.orbit.home({ yaw: view === 'side' ? 0.55 : 0, pitch: view === 'side' ? 0.3 : view === 'high' ? 0.45 : 0.16, zoom: 1 }); dirty = true; },
    sync(cells) {
      dirty = true;
      if (discs.some((d) => d.goal < 0 && d.gone < 1)) return;
      const have = new Map(discs.filter((d) => d.goal >= 0).map((d) => [d.cell, d.who]));
      if (have.size === cells.filter((c) => c !== 0).length && cells.every((c, i) => (have.get(i) ?? 0) === c)) return;
      discs = cells.flatMap((c, i) => (c === 0 ? [] : [still(i, c)]));
    },
    drop(cell, who) {
      const d = still(cell, who);
      d.y = top + 0.75;
      d.still = false;
      d.spin = (Math.random() - 0.5) * 3;
      discs.push(d);
      over = { ...over, col: null };
      last = cell;
      dirty = true;
    },
    clear() {
      opening = 1.5;
      row = [];
      last = null;
      dirty = true;
      setTimeout(() => {
        on.spill();
        for (const d of discs) { d.goal = -1; d.still = false; d.vy = -Math.random() * 1.2; d.spin = (Math.random() - 0.5) * 5; }
        dirty = true;
      }, 260);
    },
    hover(who, col, mine) { over = { who, col, mine }; dirty = true; },
    line(cells) {
      row = cells;
      dirty = true;
      if (cells.length === 0) return;
      const [a, z] = [cells[0]!, cells.at(-1)!];
      const [x1, y1, x2, y2] = [xOf(a % cols), yOf(Math.floor(a / cols)), xOf(z % cols), yOf(Math.floor(z / cols))];
      beam.position.set((x1 + x2) / 2, (y1 + y2) / 2, 0.36);
      beam.rotation.z = Math.atan2(y2 - y1, x2 - x1);
      beam.scale.set(Math.hypot(x2 - x1, y2 - y1) + 1, 0.95, 1);
      cells.forEach((c, i) => setTimeout(() => { sparks.burst(xOf(c % cols), yOf(Math.floor(c / cols)), 0.5, '#FFFFFF', 18, 2.6); dirty = true; }, i * 120));
    },
    mark(cell) { last = cell; dirty = true; },
    finale() { confetti.burst(0, top + 0.4, 0.6, 0.17, 10); dirty = true; },
    tap(glass) { const c = colAt(glass); if (c !== null) on.tap(c); },
    grab: {
      start(glass) {
        const c = colAt(glass);
        if (!over.mine || c === null || over.col === null) return false;
        ray.setFromCamera(glass, seat.camera);
        // Only the waiting disc is taken by the hand; elsewhere a finger turns the table.
        if (point.y < top - 0.1 || Math.abs(point.x - xOf(over.col)) > 1) return false;
        on.aim(c);
        return true;
      },
      move(glass) { const c = colAt(glass); if (c !== null && c !== over.col) on.aim(c); },
      end() { if (over.col !== null) on.tap(over.col); },
    },
    update(dt) {
      time += dt;
      let more = dirty;
      dirty = false;
      more = confetti.step(dt, 9) || more;
      more = sparks.step(dt) || more;
      if (opening > 0) { opening = Math.max(0, opening - dt); more = true; }
      const out = opening <= 0 ? 0 : Math.min(1, (1.5 - opening) * 5, opening * 3);
      bolt.position.x = out * (W + 0.7);
      const used = [0, 0];
      const set = (d: Pick<Disc, 'who' | 'x' | 'y' | 'z' | 'roll'>, tip = 0, scale = 1) => {
        const i = d.who - 1;
        const n = used[i]!;
        if (n >= max) return;
        used[i] = n + 1;
        o.position.set(d.x, d.y, d.z);
        o.rotation.set(tip, 0, d.roll);
        o.scale.setScalar(scale);
        o.updateMatrix();
        meshes[i]!.setMatrixAt(n, o.matrix);
        o.translateZ(THICK / 2 - 0.029);
        o.updateMatrix();
        inks[i]!.setMatrixAt(n, o.matrix);
      };
      const step = Math.min(dt, 0.033);
      for (const d of discs) {
        if (!d.still) {
          more = true;
          d.vy -= G * step;
          d.y += d.vy * step;
          d.x += d.vx * step;
          d.z += d.vz * step;
          d.roll += d.spin * step;
          const floor = d.goal >= 0 ? d.goal : DISC;
          if (d.y <= floor) {
            d.y = floor;
            const hit = -d.vy;
            if (d.goal >= 0) {
              if (hit > 1.2) on.land(Math.min(1, hit / 20));
              if (hit > 14) seat.shake = Math.max(seat.shake, 0.4);
              d.vy = hit > 1.6 ? hit * 0.3 : 0;
              if (d.vy === 0) { d.still = true; d.spin = 0; }
            } else {
              d.vy = hit * 0.38;
              if (d.vz === 0) { const way = Math.random() < 0.72 ? 1 : -1; d.vz = way * (2 + Math.random() * 5); d.vx = (Math.random() - 0.5) * 6; }
              d.vz *= 0.8;
            }
          }
          if (d.goal < 0) d.gone += step / 1.5;
        }
        if (d.goal < 0 && d.gone >= 1) continue;
        const shown = row.includes(d.cell) && d.goal >= 0;
        set(d, d.goal < 0 ? Math.min(1.45, Math.abs(d.vz) * d.gone * 0.5) : 0, d.goal < 0 ? Math.min(1, (1 - d.gone) * 5) : shown && style.motion ? 1 + 0.03 * Math.sin(time * 7) : 1);
      }
      discs = discs.filter((d) => d.goal >= 0 || d.gone < 1);
      if (over.col !== null) {
        const goal = xOf(over.col);
        const d = goal - hoverX;
        hoverX = Math.abs(d) < 0.003 ? goal : hoverX + d * (1 - Math.exp(-dt * 16));
        if (hoverX !== goal || style.motion) more = true;
        set({ who: over.who, x: hoverX, y: top + 0.72 + (style.motion ? Math.sin(time * 3.4) * 0.06 : 0), z: 0, roll: 0 }, 0, 1);
      }
      column.visible = over.col !== null && over.mine;
      column.position.x = hoverX;
      for (let i = 0; i < 2; i += 1) { meshes[i]!.count = inks[i]!.count = used[i]!; meshes[i]!.instanceMatrix.needsUpdate = inks[i]!.instanceMatrix.needsUpdate = true; }
      beam.visible = row.length > 0;
      const pulse = style.motion ? 0.5 + 0.5 * Math.sin(time * 5) : 0.8;
      if (row.length > 0 && style.motion) more = true;
      for (let i = 0; i < 12; i += 1) {
        const c = row[i];
        if (c === undefined) { halo.setMatrixAt(i, zero); ring.setMatrixAt(i, zero); continue; }
        o.rotation.set(0, 0, 0);
        o.position.set(xOf(c % cols), yOf(Math.floor(c / cols)), THICK / 2 + 0.18);
        o.scale.setScalar(0.8 + pulse * 0.35);
        o.updateMatrix();
        halo.setMatrixAt(i, o.matrix);
        o.scale.setScalar(1 + pulse * 0.05);
        o.updateMatrix();
        ring.setMatrixAt(i, o.matrix);
      }
      if (last !== null && row.length === 0 && discs.some((d) => d.cell === last && d.still)) { o.rotation.set(0, 0, 0); o.position.set(xOf(last % cols), yOf(Math.floor(last / cols)), THICK / 2 + 0.16); o.scale.setScalar(1); o.updateMatrix(); ring.setMatrixAt(12, o.matrix); } else ring.setMatrixAt(12, zero);
      (halo.material as THREE.MeshBasicMaterial).opacity = 0.2 + pulse * 0.25;
      halo.instanceMatrix.needsUpdate = ring.instanceMatrix.needsUpdate = true;
      return seat.place(dt) || more;
    },
    dispose() {
      room.dispose();
      under.dispose();
      disposeScene(scene);
    },
  };
}
