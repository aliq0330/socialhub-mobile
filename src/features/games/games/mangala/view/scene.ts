import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { loadPicture } from '../../../kit/stage/assets';
import { createConfetti } from '../../../kit/stage/confetti';
import { makeFinish } from '../../../kit/stage/finish';
import { lightRoom } from '../../../kit/stage/room';
import { createSeatCamera } from '../../../kit/stage/seatCamera';
import { createSparks } from '../../../kit/stage/sparks';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { createShadows, disposeScene } from '../../../kit/stage/studio';
import { WALNUT, createRoundTable } from '../../../kit/stage/table';
import { mineOf, storeOf } from '../engine/board';
import { BOARDS, STONES } from '../skins';

import { FLAT, STONE, pile, type Bowl, type Spot } from './piles';

 
const MARBLE = require('../../../../../../assets/games/textures/marble.jpg') as number;
const COUNTS = require('../../../../../../assets/games/ornaments/counts.png') as number;
const BORDER = require('../../../../../../assets/games/ornaments/border.png') as number;
const ROSETTE = require('../../../../../../assets/games/ornaments/rosette.png') as number;

export interface Sowing { pit: number; path: readonly number[]; from?: readonly number[]; won?: number; side: 0 | 1; sweep?: { by: 0 | 1; won: number } | null }
export interface MangalaScene extends StageScene {
  sync(board: readonly number[]): void;
  /** The stones of a hollow go round, one by one; `beat` = seconds for each. */
  sow(e: Sowing, beat: number): void;
  offer(pits: readonly number[], chosen: number | null, end: number | null): void;
  mark(pit: number | null): void;
  numbers(on: boolean): void;
  seat(side: 0 | 1, lie: string, view: string): void;
  pad(top: number, bottom: number): void;
  finale(side: 0 | 1 | null): void;
}
export interface MangalaStyle { room: string; table: string; board: string; stones: string; motion: boolean }
export interface MangalaEvents { tap(pit: number | null): void; land(kind: 'stone' | 'store' | 'take' | 'lift', step: number): void }

const TABLE = -0.62;
const PIT: Bowl = { rx: 0.4, rz: 0.4, depth: 0.36 };
const STORE: Bowl = { rx: 0.43, rz: 1.08, depth: 0.42 };
const xOf = (i: number): number => (i === 6 ? 3.62 : i === 13 ? -3.62 : i < 6 ? (i - 2.5) * 0.98 : (9.5 - i) * 0.98);
const zOf = (i: number): number => (i === 6 || i === 13 ? 0 : i < 6 ? 0.66 : -0.66);
const bowlOf = (i: number): Bowl => (i === 6 || i === 13 ? STORE : PIT);

interface Stone {
  color: number;
  at: THREE.Vector3;
  rot: THREE.Euler;
  /** Hollow it belongs to and its place there; -1 while it is in the hand. */
  pit: number;
  slot: number;
  fly: { from: THREE.Vector3; turn: THREE.Euler; t: number; wait: number; time: number; high: number; land?: () => void } | null;
}

export async function buildMangala(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: MangalaStyle, on: MangalaEvents): Promise<MangalaScene> {
  const scene = new THREE.Scene();
  const look = BOARDS[style.board] ?? BOARDS.walnut!;
  const set = STONES[style.stones] ?? STONES.glass!;
  const stoneBoard = look.base === 'marble';
  const [room, table, wood, woodN, marble, digits, border, rosette] = await Promise.all([
    lightRoom(renderer, scene, style.room, { reflections: quality.reflections, front: 0.5 }), createRoundTable(style.table, 6.6, TABLE), loadPicture(WALNUT.map, { repeat: 0.22 }), loadPicture(WALNUT.normal, { repeat: 0.22, color: false }), loadPicture(MARBLE, { repeat: 0.2 }),
    loadPicture(COUNTS, { color: false }), loadPicture(BORDER, { color: false, repeat: 1 }), loadPicture(ROSETTE, { color: false }),
  ]);
  scene.add(table);
  const o = new THREE.Object3D();
  const map = stoneBoard ? marble : wood;
  const normalMap = stoneBoard ? null : woodN;

  // The board: a boat-shaped block with real holes, a bowl under each.
  const shape = new THREE.Shape();
  const [w, d, k] = [4.38, 1.42, 1.0];
  shape.moveTo(-w + k, -d).lineTo(w - k, -d).bezierCurveTo(w - k * 0.3, -d, w, -d * 0.62, w, 0).bezierCurveTo(w, d * 0.62, w - k * 0.3, d, w - k, d).lineTo(-w + k, d).bezierCurveTo(-w + k * 0.3, d, -w, d * 0.62, -w, 0).bezierCurveTo(-w, -d * 0.62, -w + k * 0.3, -d, -w + k, -d);
  const lip = 0.035;
  for (let i = 0; i < 14; i += 1) { const b = bowlOf(i); shape.holes.push(new THREE.Path().absellipse(xOf(i), -zOf(i), b.rx + lip, b.rz + lip, 0, Math.PI * 2, true)); }
  const slab = new THREE.ExtrudeGeometry(shape, { depth: -TABLE - 0.12, bevelEnabled: true, bevelSize: lip, bevelThickness: 0.05, bevelSegments: 4, curveSegments: Math.round(28 * quality.detail) }).rotateX(-Math.PI / 2).translate(0, TABLE + 0.07, 0);
  const body = new THREE.Mesh(slab, makeFinish(look.body, { map, normalMap, env: 1 }));
  scene.add(body);
  // Bowls get darker towards the bottom: that is what makes them look deep.
  const bowls: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 14; i += 1) {
    const b = bowlOf(i);
    const g = new THREE.SphereGeometry(1, Math.round(40 * quality.detail), Math.round(14 * quality.detail), 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(b.rx + 0.004, b.depth + 0.05, b.rz + 0.004);
    const shade = new Float32Array(g.attributes.position!.count * 3);
    for (let q = 0; q < g.attributes.position!.count; q += 1) { const deep = Math.min(1, -g.attributes.position!.getY(q) / b.depth); shade.fill(1 - 0.62 * deep ** 1.4, q * 3, q * 3 + 3); }
    g.setAttribute('color', new THREE.BufferAttribute(shade, 3));
    bowls.push(g.translate(xOf(i), 0, zOf(i)));
  }
  const hollow = new THREE.Mesh(mergeGeometries(bowls)!, new THREE.MeshStandardMaterial({ color: look.bowl, map, vertexColors: true, roughness: Math.min(0.6, look.body.rough + 0.16), metalness: look.body.metal ?? 0, side: THREE.BackSide, envMapIntensity: 0.7 }));
  hollow.material.color.multiplyScalar(1.5);
  scene.add(hollow);
  const brass = new THREE.MeshStandardMaterial({ color: look.rim, metalness: 1, roughness: 0.22, envMapIntensity: 1.3 });
  const rims: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 14; i += 1) {
    const b = bowlOf(i);
    const path = new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, q) => { const a = (q / 24) * Math.PI * 2; return new THREE.Vector3(xOf(i) + Math.cos(a) * (b.rx + 0.055), 0.004, zOf(i) + Math.sin(a) * (b.rz + 0.055)); }), true);
    rims.push(new THREE.TubeGeometry(path, Math.round(48 * quality.detail), 0.017, 6, true));
  }
  scene.add(new THREE.Mesh(mergeGeometries(rims)!, brass));
  const inlay = (alphaMap: THREE.Texture) => new THREE.MeshStandardMaterial({ color: look.rim, metalness: 1, roughness: 0.26, envMapIntensity: 1.2, alphaMap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const strip = (width: number, high: number, x: number, z: number, turns: number) => { const g = new THREE.PlaneGeometry(width, high).rotateX(-Math.PI / 2).translate(x, 0.004, z); const uv = g.attributes.uv!; for (let i = 0; i < uv.count; i += 1) uv.setX(i, uv.getX(i) * turns); return g; };
  scene.add(new THREE.Mesh(mergeGeometries([strip(5.9, 0.2, 0, 0, 5), strip(5.4, 0.2, 0, 1.25, 5), strip(5.4, 0.2, 0, -1.25, 5)])!, inlay(border)));
  scene.add(new THREE.Mesh(mergeGeometries([-1, 1].flatMap((s) => [-1, 1].map((z) => new THREE.PlaneGeometry(0.3, 0.3).rotateX(-Math.PI / 2).translate(s * 3.0, 0.005, z * 1.18))))!, inlay(rosette)));
  const under = createShadows(1, 0.85);
  under.set(0, 0.12, TABLE + 0.012, 0.12, 1.95, 0, 2.45);
  scene.add(under.mesh);

  // Forty-eight stones.
  const round = Math.round(18 * quality.detail);
  const geo = set.shape === 'gem' ? gem() : set.shape === 'bead' ? new THREE.SphereGeometry(STONE, round, Math.round(12 * quality.detail)).scale(1, 0.86, 1) : new THREE.SphereGeometry(STONE * 1.04, round, Math.round(11 * quality.detail)).scale(1.08, FLAT, 0.96);
  const mat = makeFinish({ ...set.finish, color: '#FFFFFF' }, { env: 1.15 });
  const mesh = new THREE.InstancedMesh(geo, mat, 48);
  mesh.frustumCulled = false;
  const tint = new THREE.Color();
  for (let i = 0; i < 48; i += 1) mesh.setColorAt(i, tint.set(set.colors[(i * 7 + (i >> 2)) % set.colors.length]!));
  scene.add(mesh);
  const shadows = createShadows(48, 0.6);
  scene.add(shadows.mesh);
  const spots: Spot[][] = Array.from({ length: 14 }, (_, i) => pile(bowlOf(i), i === 6 || i === 13 ? 48 : 26, 40 + i));

  // Numbers: one plane per hollow, always upright for whoever sits there.
  const numbers = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.42, 0.42).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: digits, alphaMap: digits, transparent: true, depthWrite: false, depthTest: false, color: '#FFFFFF' }), 14);
  const cell = new THREE.InstancedBufferAttribute(new Float32Array(14), 1);
  cell.setUsage(THREE.DynamicDrawUsage);
  numbers.geometry.setAttribute('cell', cell);
  (numbers.material as THREE.MeshBasicMaterial).onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float cell; varying vec2 vCell;').replace('#include <uv_vertex>', 'vCell = (vec2(mod(cell, 7.0), floor(cell / 7.0)) + vec2(uv.x, 1.0 - uv.y)) / 7.0;'); // i18n-ignore: shader
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vCell;').replace('#include <map_fragment>', 'vec4 ink = texture2D(map, vCell);').replace('#include <alphamap_fragment>', 'diffuseColor.rgb = mix(vec3(0.05, 0.03, 0.02), vec3(1.0, 0.97, 0.9), ink.g); diffuseColor.a = ink.r;'); // i18n-ignore: shader
  };
  numbers.frustumCulled = false;
  numbers.renderOrder = 8;
  scene.add(numbers);

  const flat = (r: number, thick: number, n: number, color: string) => {
    const m = new THREE.InstancedMesh(new THREE.RingGeometry(r, r + thick, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }), n);
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  const rings = flat(PIT.rx + 0.045, 0.05, 7, '#8FF0FF');
  const goal = flat(PIT.rx + 0.045, 0.06, 1, '#FFE07A');
  const trail = flat(PIT.rx + 0.045, 0.045, 1, '#FFFFFF');
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const confetti = createConfetti([...set.colors, '#FFFFFF']);
  const sparks = createSparks();
  scene.add(confetti.mesh, sparks.mesh);

  const stones: Stone[] = Array.from({ length: 48 }, (_, i) => ({ color: i, at: new THREE.Vector3(), rot: new THREE.Euler(), pit: Math.floor(i / 4) + (i >= 24 ? 1 : 0), slot: i % 4, fly: null }));
  let hand: { stones: Stone[]; path: readonly number[]; at: THREE.Vector3; t: number; next: number; beat: number; e: Sowing } | null = null;
  let offered = { pits: [] as readonly number[], chosen: null as number | null, end: null as number | null };
  let last: number | null = null;
  let shown = true;
  let time = 0;
  let dirty = true;
  const later: { t: number; run: () => void }[] = [];
  const inPit = (i: number): Stone[] => stones.filter((s) => s.pit === i).sort((a, b) => a.slot - b.slot);
  const spotOf = (s: Stone): THREE.Vector3 => { const p = spots[s.pit]![Math.min(s.slot, spots[s.pit]!.length - 1)]!; return new THREE.Vector3(xOf(s.pit) + p.x, p.y, zOf(s.pit) + p.z); };
  const lie = (s: Stone) => { const p = spots[s.pit]![Math.min(s.slot, spots[s.pit]!.length - 1)]!; s.at.copy(spotOf(s)); s.rot.set(p.tipX, p.spin, p.tipZ); };
  const send = (s: Stone, pit: number, time_: number, high: number, wait = 0, land?: () => void) => {
    s.pit = pit;
    s.slot = stones.filter((x) => x.pit === pit && x !== s).length;
    s.fly = { from: s.at.clone(), turn: s.rot.clone(), t: 0, wait, time: time_, high, land };
  };
  stones.forEach(lie);

  const seat = createSeatCamera({
    corners: [[-4.45, 0.6], [4.45, 0.6], [-4.45, -0.6], [4.45, -0.6], [-3.6, 1.46], [3.6, 1.46], [-3.6, -1.46], [3.6, -1.46]].map(([x, z]) => ({ x: x!, y: 0, z: z! })),
    pitch: 0.95, limits: { pitchMin: 0.35, pitchMax: Math.PI / 2 - 0.001, zoomMin: 0.45 }, intro: style.motion, margin: 0.02,
  });
  const ray = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const point = new THREE.Vector3();
  const pitAt = (glass: THREE.Vector2): number | null => {
    ray.setFromCamera(glass, seat.camera);
    if (!ray.ray.intersectPlane(ground, point)) return null;
    for (let i = 0; i < 14; i += 1) { const b = bowlOf(i); if (((point.x - xOf(i)) / (b.rx + 0.09)) ** 2 + ((point.z - zOf(i)) / (b.rz + 0.12)) ** 2 < 1) return i; }
    return null;
  };

  return {
    scene, camera: seat.camera, orbit: seat.orbit,
    resize: (a, b) => seat.resize(a, b),
    pad(a, b) { seat.pad(a, b); dirty = true; },
    seat(side, how, view) {
      // Upright: my hollows run down the left side and end in my store, next to my name.
      const yaw = (how === 'upright' ? Math.PI / 2 : 0) + (side === 0 ? 0 : Math.PI);
      const first = Math.abs(seat.home - yaw) > 0.1;
      seat.home = yaw;
      room.face(yaw);
      seat.orbit.home({ yaw, pitch: view === 'top' ? Math.PI / 2 - 0.001 : view === 'low' ? 0.68 : 0.98, zoom: 1 });
      if (first) seat.orbit.now.yaw = yaw + (style.motion ? 0.5 : 0);
      dirty = true;
    },
    numbers(v) { shown = v; dirty = true; },
    sync(board) {
      dirty = true;
      if (hand || later.length > 0 || stones.some((s) => s.fly)) { hand = null; later.length = 0; for (const s of stones) s.fly = null; }
      const now = Array.from({ length: 14 }, (_, i) => inPit(i).length);
      if (board.every((n, i) => n === now[i])) { stones.forEach(lie); return; }
      // A new set: everything flies back to its hollow.
      const spare = stones.filter((s) => s.pit < 0);
      for (let i = 0; i < 14; i += 1) { const here = inPit(i); while (here.length > board[i]!) { const s = here.pop()!; s.pit = -1; spare.push(s); } }
      for (let i = 0; i < 14; i += 1) {
        for (let n = inPit(i).length; n < board[i]!; n += 1) {
          const s = spare.pop();
          if (!s) return;
          if (style.motion) send(s, i, 0.5, 1.2, spare.length * 0.018, spare.length % 4 === 0 ? () => on.land('stone', 0) : undefined);
          else { s.pit = i; s.slot = n; lie(s); }
        }
      }
    },
    sow(e, beat) {
      dirty = true;
      const taken = inPit(e.pit);
      const at = new THREE.Vector3(xOf(e.pit), 0.85, zOf(e.pit));
      taken.forEach((s, i) => { s.pit = -1; s.fly = null; s.slot = i; });
      hand = { stones: taken, path: e.path, at, t: 0, next: 0, beat, e };
      on.land('lift', 0);
    },
    offer(pits, chosen, end) { offered = { pits, chosen, end }; dirty = true; },
    mark(pit) { last = pit; dirty = true; },
    finale(side) {
      dirty = true;
      if (side === null) return;
      const i = storeOf(side);
      confetti.burst(xOf(i), 0.8, zOf(i), 0.1, 6);
      sparks.burst(xOf(i), 0.4, 0, '#FFD777', 60, 3);
    },
    tap(glass) { on.tap(pitAt(glass)); },
    update(dt) {
      time += dt;
      let more = dirty;
      dirty = false;
      more = confetti.step(dt, 6) || more;
      more = sparks.step(dt) || more;
      for (const l of [...later]) { l.t -= dt; more = true; if (l.t <= 0) { later.splice(later.indexOf(l), 1); l.run(); } }
      if (hand) {
        more = true;
        const h = hand;
        h.t += dt;
        const goalPit = h.path[h.next]!;
        const lead = h.beat * 1.6;
        const due = lead + h.next * h.beat;
        const to = new THREE.Vector3(xOf(goalPit), 0.8, zOf(goalPit) * (goalPit === 6 || goalPit === 13 ? 0.2 : 1));
        h.at.lerp(to, 1 - Math.exp(-dt * (3.2 / h.beat)));
        if (h.t >= due) {
          const s = h.stones.pop();
          const step = h.next;
          h.next += 1;
          if (s) {
            s.slot = 0;
            const store = goalPit === 6 || goalPit === 13;
            send(s, goalPit, Math.max(0.12, h.beat * 1.1), 0.06, 0, () => { on.land(store ? 'store' : 'stone', step); if (store) sparks.burst(xOf(goalPit), 0.2, s.at.z, '#FFE09A', 9, 1.6); });
          }
          if (h.next >= h.path.length || h.stones.length === 0) {
            const { e, beat } = h;
            hand = null;
            const wait = beat * 1.6;
            const fly = (pits: readonly number[], side: 0 | 1) => {
              const all = pits.flatMap((p) => inPit(p));
              const store = storeOf(side);
              if (all.length === 0) return;
              on.land('take', all.length);
              for (const p of pits) sparks.burst(xOf(p), 0.25, zOf(p), '#FFFFFF', 14, 1.8);
              all.forEach((x, i) => send(x, store, 0.55, 1.1, i * 0.035, i % 2 === 0 ? () => on.land('stone', i) : undefined));
            };
            if (e.won && e.from) { const from = e.from; later.push({ t: wait, run: () => fly(from, e.side) }); }
            if (e.sweep) { const by = e.sweep.by; later.push({ t: wait + (e.won ? 0.95 : 0), run: () => fly(Array.from({ length: 14 }, (_, i) => i).filter((i) => i !== 6 && i !== 13), by) }); }
          }
        } else {
          h.stones.forEach((s, i) => {
            const a = i * 2.4 + time * 1.5;
            const r = 0.075 * Math.sqrt(i);
            const x = h.at.x + Math.cos(a) * r;
            const z = h.at.z + Math.sin(a) * r;
            const f = 1 - Math.exp(-dt * 16);
            s.at.set(s.at.x + (x - s.at.x) * f, s.at.y + (h.at.y + (i % 3) * 0.05 - s.at.y) * f, s.at.z + (z - s.at.z) * f);
            s.rot.set(Math.sin(a) * 0.4, a, Math.cos(a) * 0.4);
          });
        }
      }
      const count = Array.from({ length: 14 }, () => 0);
      stones.forEach((s, i) => {
        if (s.fly) {
          more = true;
          const f = s.fly;
          if (f.wait > 0) f.wait -= dt;
          else {
            f.t = Math.min(1, f.t + dt / f.time);
            const to = spotOf(s);
            const p = spots[s.pit]![Math.min(s.slot, spots[s.pit]!.length - 1)]!;
            const q = f.high > 0.5 ? f.t * f.t * (3 - 2 * f.t) : f.t;
            const drop = f.high > 0.5 ? q : f.t * f.t;
            s.at.set(f.from.x + (to.x - f.from.x) * q, f.from.y + (to.y - f.from.y) * drop + f.high * Math.sin(Math.PI * f.t), f.from.z + (to.z - f.from.z) * q);
            s.rot.set(f.turn.x + (p.tipX - f.turn.x) * q + (f.high > 0.5 ? Math.PI * 2 * q : 0), f.turn.y + (p.spin - f.turn.y) * q, f.turn.z + (p.tipZ - f.turn.z) * q);
            if (f.t >= 1) { lie(s); s.fly = null; f.land?.(); }
          }
        }
        if (s.pit >= 0 && !(s.fly && s.fly.t < 0.9)) count[s.pit]! += 1;
        o.position.copy(s.at);
        o.rotation.copy(s.rot);
        o.scale.setScalar(1);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
        const inside = s.pit >= 0 && !s.fly;
        if (inside) shadows.set(i, s.at.x + 0.02, s.at.y - STONE * FLAT * 0.9, s.at.z + 0.02, 0.17);
        else shadows.set(i, s.at.x, 0.012, s.at.z, 0.2, s.at.y * 0.6);
      });
      mesh.instanceMatrix.needsUpdate = true;
      const yaw = seat.home;
      for (let i = 0; i < 14; i += 1) {
        if (!shown) { numbers.setMatrixAt(i, zero); continue; }
        const store = i === 6 || i === 13;
        // Numbers stand outside the hollow, towards the edge of the board; those of the stores in the middle of the end.
        o.position.set(store ? xOf(i) + Math.sign(xOf(i)) * 0.62 : xOf(i), 0.03, store ? 0 : zOf(i) + (mineOf(0, i) ? 0.62 : -0.62));
        o.rotation.set(0, yaw, 0);
        o.scale.setScalar(store ? 1.35 : 1);
        o.updateMatrix();
        numbers.setMatrixAt(i, o.matrix);
        cell.setX(i, count[i]!);
      }
      cell.needsUpdate = true;
      numbers.instanceMatrix.needsUpdate = true;
      const pulse = style.motion ? 0.5 + 0.5 * Math.sin(time * 4) : 0.8;
      const ringAt = (m: THREE.InstancedMesh, i: number, pit: number | null | undefined, size: number) => {
        if (pit === null || pit === undefined) { m.setMatrixAt(i, zero); return; }
        o.position.set(xOf(pit), 0.03, zOf(pit));
        o.rotation.set(0, 0, 0);
        o.scale.set(size, 1, size * (pit === 6 || pit === 13 ? 2.5 : 1));
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      };
      for (let i = 0; i < 6; i += 1) ringAt(rings, i, offered.pits[i], 1);
      ringAt(rings, 6, offered.chosen, 1.08);
      ringAt(goal, 0, offered.end, 1 + pulse * 0.06);
      ringAt(trail, 0, offered.pits.length > 0 ? last : null, 1);
      (rings.material as THREE.MeshBasicMaterial).opacity = 0.35 + pulse * 0.6;
      (trail.material as THREE.MeshBasicMaterial).opacity = 0.4;
      for (const m of [rings, goal, trail]) m.instanceMatrix.needsUpdate = true;
      if (style.motion && offered.pits.length > 0) more = true;
      return seat.place(dt) || more;
    },
    dispose() {
      room.dispose();
      shadows.dispose();
      under.dispose();
      disposeScene(scene);
    },
  };
}

/** A cut stone: table, crown and pavilion, flat facets. */
function gem(): THREE.BufferGeometry {
  const rings: [number, number][] = [[0.055, 0.075], [0.1, 0.045], [0.125, 0.012], [0.12, -0.005], [0.06, -0.06], [0.0001, -0.085]];
  const pos: number[] = [];
  const at = (r: number, i: number): [number, number, number] => { const a = ((i + (r % 2) * 0.5) / 8) * Math.PI * 2; return [Math.cos(a) * rings[r]![0], rings[r]![1], Math.sin(a) * rings[r]![0]]; };
  for (let i = 0; i < 8; i += 1) {
    pos.push(0, 0.075, 0, ...at(0, i + 1), ...at(0, i));
    for (let r = 0; r < rings.length - 1; r += 1) {
      const odd = r % 2 === 1;
      if (odd) pos.push(...at(r, i), ...at(r, i + 1), ...at(r + 1, i + 1), ...at(r + 1, i), ...at(r, i), ...at(r + 1, i + 1));
      else pos.push(...at(r, i), ...at(r, i + 1), ...at(r + 1, i), ...at(r, i + 1), ...at(r + 1, i + 1), ...at(r + 1, i));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
