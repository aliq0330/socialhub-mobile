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
import { createShadows, disposeScene } from '../../../kit/stage/studio';
import { WALNUT, createRoundTable } from '../../../kit/stage/table';
import type { Rules, Side } from '../engine/board';
import { BOARDS, MEN } from '../skins';

import { menOf, playMen, sameBoard, type Man, type Played } from './men';

/* eslint-disable @typescript-eslint/no-require-imports */
const INLAY = {
  rosette: require('../../../../../../assets/games/ornaments/rosette.png') as number,
  star: require('../../../../../../assets/games/ornaments/star.png') as number,
  border: require('../../../../../../assets/games/ornaments/border.png') as number,
  corner: require('../../../../../../assets/games/ornaments/corner.png') as number,
};
const MARBLE = require('../../../../../../assets/games/textures/marble.jpg') as number;

export interface CheckersScene extends StageScene {
  sync(board: readonly string[]): void;
  /** Plays one move; `hop` = seconds for each jump. */
  play(e: Played, hop: number): void;
  offer(o: { own: readonly number[]; chosen: number | null; targets: readonly number[]; way: readonly number[] }): void;
  mark(last: readonly number[]): void;
  seat(side: Side, view: string): void;
  pad(top: number, bottom: number): void;
  finale(winner: Side | null): void;
}
export interface CheckersStyle { room: string; table: string; board: string; men: string; rules: Rules; motion: boolean }
export interface CheckersEvents { tap(square: number | null): void; drop(from: number, to: number | null): void; lift(from: number): void; land(kind: 'place' | 'take' | 'crown', strength: number): void }

const R = 0.41;
const H = 0.2;
const xOf = (q: number) => (q & 7) - 3.5;
const zOf = (q: number) => 3.5 - (q >> 3);
const TABLE = -0.5;
/** A second frame for the taken men: stacks of four beside the board. */
const graveAt = (m: Man): THREE.Vector3 => {
  const s = m.side === 'b' ? 1 : -1;
  return new THREE.Vector3((-3.4 + Math.floor(m.grave / 3) * 0.98) * s, TABLE + (m.grave % 3) * (H + 0.004), s * 5.55);
};

/** A turned disc: beaded rim, a groove, a dished middle with room for the inlay. */
function discGeometry(detail: number): THREE.BufferGeometry {
  const p: [number, number][] = [[0, 0], [R - 0.05, 0], [R - 0.015, 0.016], [R, 0.045], [R - 0.012, 0.074], [R - 0.022, 0.082], [R - 0.012, 0.09], [R, 0.12], [R - 0.012, 0.155], [R - 0.04, 0.186], [R - 0.07, 0.198], [R - 0.098, 0.198], [R - 0.112, 0.184], [R - 0.128, 0.176], [0, 0.176]];
  const g = new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(Math.max(0.0001, x), y)), Math.round(56 * detail));
  const pos = g.attributes.position!;
  const uv = g.attributes.uv!;
  for (let i = 0; i < pos.count; i += 1) uv.setXY(i, 0.5 + pos.getX(i) * 0.5, 0.5 + (pos.getZ(i) + pos.getY(i)) * 0.5);
  return g.index ? g.toNonIndexed() : g;
}
function crownGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [new THREE.TorusGeometry(0.2, 0.026, 8, 36).rotateX(Math.PI / 2).translate(0, 0.02, 0), new THREE.CylinderGeometry(0.205, 0.195, 0.1, 36, 1, true).translate(0, 0.06, 0), new THREE.SphereGeometry(0.17, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1).translate(0, 0.04, 0)];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const tall = i % 2 ? 0.1 : 0.16;
    parts.push(new THREE.ConeGeometry(0.055, tall, 4).translate(Math.sin(a) * 0.215, 0.1 + tall / 2, Math.cos(a) * 0.215), new THREE.SphereGeometry(i % 2 ? 0.024 : 0.034, 10, 8).translate(Math.sin(a) * 0.222, 0.11 + tall, Math.cos(a) * 0.222));
  }
  return mergeGeometries(parts.map((g) => { const x = g.index ? g.toNonIndexed() : g; x.deleteAttribute('uv'); return x; }))!;
}

interface Body {
  man: Man;
  at: THREE.Vector3;
  /** Stops still ahead; each is a jump. */
  way: { to: THREE.Vector3; time: number; high: number; wait: number; land?: () => void }[];
  from: THREE.Vector3;
  t: number;
  turn: number;
  /** 0..1 how far the crown has come down. */
  crown: number;
  king: boolean;
}

export async function buildCheckers(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: CheckersStyle, on: CheckersEvents): Promise<CheckersScene> {
  const scene = new THREE.Scene();
  const paint = BOARDS[style.board] ?? BOARDS.walnut!;
  const set = MEN[style.men] ?? MEN.wood!;
  const stone = paint.base === 'marble';
  const [room, table, wood, woodN, marble, rosette, star, border, corner] = await Promise.all([
    lightRoom(renderer, scene, style.room, { reflections: quality.reflections }), createRoundTable(style.table, 11, TABLE), loadPicture(WALNUT.map, { repeat: 1 }), loadPicture(WALNUT.normal, { repeat: 1, color: false }), loadPicture(MARBLE, { repeat: 1 }),
    loadPicture(INLAY.rosette, { color: false }), loadPicture(INLAY.star, { color: false }), loadPicture(INLAY.border, { color: false, repeat: 1 }), loadPicture(INLAY.corner, { color: false }),
  ]);
  scene.add(table);
  const o = new THREE.Object3D();
  const col = new THREE.Color();
  const face = stone ? marble : wood;

  // The board: a frame, sixty-four veneers with their own piece of the grain, metal lines between them, an inlaid border.
  const frame = new THREE.Mesh(new RoundedBoxGeometry(10.1, 0.52, 10.1, 4, 0.13), new THREE.MeshStandardMaterial({ map: face, normalMap: stone ? null : woodN, color: paint.frame, roughness: stone ? 0.16 : 0.3, envMapIntensity: 1 }));
  frame.position.y = TABLE + 0.255;
  const metal = (color: string, map?: THREE.Texture) => new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: 0.24, envMapIntensity: 1.25, ...(map ? { alphaMap: map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 } : {}) });
  const line = new THREE.Mesh(new THREE.BoxGeometry(8.14, 0.02, 8.14), metal(paint.inlay));
  line.position.y = 0.004;
  const veneer = new THREE.BoxGeometry(0.965, 0.02, 0.965);
  const cut = new THREE.InstancedBufferAttribute(new Float32Array(128), 2);
  for (let i = 0; i < 64; i += 1) cut.setXY(i, ((i * 37) % 64) / 64, ((i * 23) % 64) / 64);
  veneer.setAttribute('cut', cut);
  const tileMat = new THREE.MeshStandardMaterial({ map: face, roughness: stone ? 0.14 : 0.32, envMapIntensity: 0.9 });
  tileMat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 cut;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = uv * 0.3 + cut;'); // i18n-ignore: shader
  };
  const tiles = new THREE.InstancedMesh(veneer, tileMat, 64);
  for (let i = 0; i < 64; i += 1) {
    o.position.set(xOf(i), 0.008, zOf(i));
    o.updateMatrix();
    tiles.setMatrixAt(i, o.matrix);
    tiles.setColorAt(i, col.set(((i >> 3) + (i & 7)) % 2 ? paint.light : paint.dark).multiplyScalar(stone ? 1.1 : 1.9));
  }
  const strips: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k += 1) {
    const g = new THREE.PlaneGeometry(8.1, 0.7).rotateX(-Math.PI / 2).translate(0, TABLE + 0.519, 4.57).rotateY((k * Math.PI) / 2);
    const uv = g.attributes.uv!;
    for (let i = 0; i < uv.count; i += 1) uv.setX(i, uv.getX(i) * 3);
    strips.push(g);
  }
  const band = new THREE.Mesh(mergeGeometries(strips)!, metal(paint.inlay, border));
  const caps = new THREE.Mesh(mergeGeometries([[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => new THREE.PlaneGeometry(0.7, 0.7).rotateX(-Math.PI / 2).translate(x! * 4.57, TABLE + 0.519, z! * 4.57)))!, metal(paint.inlay, corner));
  scene.add(frame, line, tiles, band, caps);
  const under = createShadows(2, 0.75);
  under.set(0, 0, TABLE + 0.01, 0, 8.6);
  under.set(1, 0.3, TABLE + 0.012, -0.2, 7.2);
  scene.add(under.mesh);

  const all = style.rules === 'turkish' ? 16 : 12;
  const disc = discGeometry(quality.detail);
  const meshes = {
    w: new THREE.InstancedMesh(disc, makeFinish(set.w, { map: style.men === 'marble' ? marble : wood, env: 1.05 }), 16),
    b: new THREE.InstancedMesh(disc, makeFinish(set.b, { map: style.men === 'marble' ? marble : wood, env: 1.05 }), 16),
  };
  const plate = new THREE.CircleGeometry(R - 0.125, 36).rotateX(-Math.PI / 2);
  const inlays = { w: new THREE.InstancedMesh(plate, metal(set.inlayW, rosette), 16), b: new THREE.InstancedMesh(plate, metal(set.inlayB, star), 16) };
  const crown = crownGeometry();
  const crownMat = { w: new THREE.MeshStandardMaterial({ color: '#FFC94A', metalness: 1, roughness: 0.2, envMapIntensity: 1.4, side: THREE.DoubleSide }), b: new THREE.MeshStandardMaterial({ color: '#E9EEF6', metalness: 1, roughness: 0.18, envMapIntensity: 1.4, side: THREE.DoubleSide }) };
  const crownsOf = { w: new THREE.InstancedMesh(crown, crownMat.w, 16), b: new THREE.InstancedMesh(crown, crownMat.b, 16) };
  for (const m of [meshes.w, meshes.b, inlays.w, inlays.b, crownsOf.w, crownsOf.b]) { m.frustumCulled = false; scene.add(m); }
  inlays.w.renderOrder = inlays.b.renderOrder = 2;
  const shadows = createShadows(32, 0.85);
  scene.add(shadows.mesh);

  const flat = (geo: THREE.BufferGeometry, n: number, opacity: number, color: string) => {
    const m = new THREE.InstancedMesh(geo.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), n);
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  const trail = flat(new THREE.PlaneGeometry(0.93, 0.93), 8, 0.42, '#FFC850');
  const rings = flat(new THREE.RingGeometry(0.4, 0.47, 40), 17, 0.9, '#7CE8FF');
  const dots = flat(new THREE.CircleGeometry(0.17, 28), 28, 0.95, '#7CE8FF');
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const put = (m: THREE.InstancedMesh, list: readonly number[], size: number) => {
    for (let i = 0; i < m.instanceMatrix.count; i += 1) {
      const q = list[i];
      if (q === undefined) { m.setMatrixAt(i, zero); continue; }
      o.rotation.set(0, 0, 0);
      o.position.set(xOf(q), 0.022, zOf(q));
      o.scale.set(size, 1, size);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  };
  const confetti = createConfetti(['#FFF4DC', '#F2C661', '#A2283A', '#1F6F9C', '#1F7A57']);
  const sparks = createSparks();
  scene.add(confetti.mesh, sparks.mesh);

  let bodies: Body[] = [];
  let offered: Parameters<CheckersScene['offer']>[0] = { own: [], chosen: null, targets: [], way: [] };
  let last: readonly number[] = [];
  let held: { body: Body; at: THREE.Vector3; over: number | null } | null = null;
  let time = 0;
  let dirty = true;
  const spot = (m: Man): THREE.Vector3 => (m.at >= 0 ? new THREE.Vector3(xOf(m.at), 0.018, zOf(m.at)) : graveAt(m));
  const body = (man: Man): Body => ({ man, at: spot(man), from: spot(man), way: [], t: 0, turn: (man.id * 0.7) % 6, crown: man.king ? 1 : 0, king: man.king });

  const seat = createSeatCamera({
    corners: [[-5.05, 5.05], [5.05, 5.05], [-5.05, -5.05], [5.05, -5.05], [-3.9, 6.0], [3.9, 6.0], [-3.9, -6.0], [3.9, -6.0]].map(([x, z]) => ({ x: x!, y: 0, z: z! })),
    pitch: 0.86, limits: { pitchMin: 0.35, pitchMax: Math.PI / 2 - 0.001 }, intro: style.motion,
  });

  const ray = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const point = new THREE.Vector3();
  const squareAt = (glass: THREE.Vector2, high: number): number | null => {
    ray.setFromCamera(glass, seat.camera);
    ground.constant = -high;
    if (!ray.ray.intersectPlane(ground, point)) return null;
    const f = Math.floor(point.x + 4);
    const r = Math.floor(4 - point.z);
    return f < 0 || f > 7 || r < 0 || r > 7 ? null : r * 8 + f;
  };

  return {
    scene, camera: seat.camera, orbit: seat.orbit,
    resize: (w, h) => seat.resize(w, h),
    pad(top, bottom) { seat.pad(top, bottom); dirty = true; },
    seat(side, view) {
      seat.home = side === 'w' ? 0 : Math.PI;
      room.face(seat.home);
      const first = Math.abs(seat.orbit.now.yaw - seat.home) > Math.PI / 2;
      seat.orbit.home({ yaw: seat.home, pitch: view === 'top' ? Math.PI / 2 - 0.001 : view === 'low' ? 0.6 : 0.86, zoom: 1 });
      if (first) seat.orbit.now.yaw = seat.home + (style.motion ? 0.6 : 0);
      dirty = true;
    },
    sync(board) {
      dirty = true;
      if (bodies.length > 0 && sameBoard(bodies.map((b) => b.man), board)) return;
      bodies = menOf(board, all).map(body);
    },
    play(e, hop) {
      const out = playMen(bodies.map((b) => b.man), e);
      if (!out) return;
      dirty = true;
      const mover = bodies.find((b) => b.man === out.mover)!;
      const dragged = e.path.length === 1 && Math.hypot(xOf(e.path[0]!) - mover.at.x, zOf(e.path[0]!) - mover.at.z) < 0.45;
      mover.from.copy(mover.at);
      mover.t = 0;
      mover.way = e.path.map((q, i) => {
        const prev = i === 0 ? e.from : e.path[i - 1]!;
        const far = Math.max(Math.abs((q & 7) - (prev & 7)), Math.abs((q >> 3) - (prev >> 3)));
        const victim = out.taken[i];
        return {
          to: new THREE.Vector3(xOf(q), 0.018, zOf(q)), time: dragged ? 0.1 : hop * (1 + Math.max(0, far - 2) * 0.12), high: victim ? 0.75 + far * 0.05 : dragged ? 0 : 0.16, wait: i > 0 ? 0.05 : 0,
          land: () => {
            if (victim) {
              const v = bodies.find((b) => b.man === victim)!;
              sparks.burst(v.at.x, 0.25, v.at.z, v.man.side === 'w' ? set.w.color : set.inlayB);
              v.from.copy(v.at);
              v.t = 0;
              v.way = [{ to: graveAt(victim), time: 0.55, high: 1.9, wait: 0, land: () => on.land('place', 0.3) }];
              seat.shake = Math.min(1, 0.5 + i * 0.2);
              on.land('take', Math.min(1, 0.7 + i * 0.15));
            } else on.land('place', 0.8);
            if (i === e.path.length - 1 && out.crowned) {
              mover.king = true;
              sparks.burst(mover.at.x, 0.8, mover.at.z, '#FFD25A', 46, 3.2);
              on.land('crown', 1);
            }
          },
        };
      });
    },
    offer(next) { offered = next; dirty = true; },
    mark(next) { last = next; dirty = true; },
    finale(winner) {
      dirty = true;
      if (winner !== null) confetti.burst(0, 1.4, winner === 'w' ? 2.6 : -2.6, 0.16, 11);
    },
    // A finger points at the top of a man rather than at the wood under it.
    tap(glass) { const top = squareAt(glass, H); on.tap(top !== null && bodies.some((b) => b.man.at === top) ? top : squareAt(glass, 0)); },
    grab: {
      start(glass) {
        const q = squareAt(glass, H);
        if (q === null || !offered.own.includes(q)) return false;
        const b = bodies.find((x) => x.man.at === q);
        if (!b || b.way.length > 0) return false;
        held = { body: b, at: new THREE.Vector3(b.at.x, 0.5, b.at.z), over: q };
        on.lift(q);
        dirty = true;
        return true;
      },
      move(glass) {
        if (!held) return;
        ray.setFromCamera(glass, seat.camera);
        ground.constant = -0.5;
        if (!ray.ray.intersectPlane(ground, point)) return;
        held.at.set(THREE.MathUtils.clamp(point.x, -4.6, 4.6), 0.5, THREE.MathUtils.clamp(point.z, -4.6, 4.6));
        const f = Math.floor(held.at.x + 4);
        const r = Math.floor(4 - held.at.z);
        held.over = f < 0 || f > 7 || r < 0 || r > 7 ? null : r * 8 + f;
        dirty = true;
      },
      end() {
        const h = held;
        held = null;
        if (!h) return;
        const from = h.body.man.at;
        dirty = true;
        const fine = h.over !== null && offered.targets.includes(h.over);
        if (!fine) { h.body.from.copy(h.body.at); h.body.t = 0; h.body.way = [{ to: spot(h.body.man), time: 0.2, high: 0, wait: 0 }]; }
        on.drop(from, fine ? h.over : null);
      },
    },
    update(dt) {
      time += dt;
      let more = dirty;
      dirty = false;
      more = confetti.step(dt, 9) || more;
      more = sparks.step(dt) || more;
      const pulse = style.motion ? 0.5 + 0.5 * Math.sin(time * 4.2) : 0.7;
      const used = { w: 0, b: 0 };
      const royal = { w: 0, b: 0 };
      bodies.forEach((b, i) => {
        let lift = 0;
        let tilt = 0;
        if (held?.body === b) { b.at.lerp(held.at, 1 - Math.exp(-dt * 26)); more = true; } else if (b.way.length > 0) {
          more = true;
          const w = b.way[0]!;
          if (w.wait > 0) w.wait -= dt;
          else {
            b.t = Math.min(1, b.t + dt / Math.max(0.02, w.time));
            const k = b.t * b.t * (3 - 2 * b.t);
            b.at.lerpVectors(b.from, w.to, k);
            lift = w.high * Math.sin(Math.PI * b.t);
            tilt = w.high > 1 ? b.t * Math.PI * 2 : w.high * 0.16 * Math.sin(Math.PI * 2 * b.t);
            if (b.t >= 1) { b.at.copy(w.to); b.from.copy(w.to); b.t = 0; b.way.shift(); w.land?.(); lift = 0; tilt = 0; }
          }
        }
        const chosen = offered.chosen !== null && offered.chosen === b.man.at && held?.body !== b && b.way.length === 0;
        if (chosen) { lift += 0.16 + (style.motion ? pulse * 0.07 : 0); more = more || style.motion; }
        if (b.king && b.crown < 1) { b.crown = style.motion ? Math.min(1, b.crown + dt * 1.5) : 1; more = true; }
        o.position.set(b.at.x, b.at.y + lift, b.at.z);
        o.rotation.set(tilt, b.turn, 0);
        o.scale.setScalar(1);
        o.updateMatrix();
        const side = b.man.side;
        const n = used[side];
        used[side] += 1;
        meshes[side].setMatrixAt(n, o.matrix);
        o.translateY(0.179);
        o.updateMatrix();
        inlays[side].setMatrixAt(n, o.matrix);
        if (b.crown > 0) {
          const k = 1 - (1 - b.crown) ** 3;
          o.position.set(b.at.x, b.at.y + lift + 0.18 + (1 - k) * 1.6, b.at.z);
          o.rotation.set(0, b.turn + (1 - k) * 7, 0);
          o.updateMatrix();
          crownsOf[side].setMatrixAt(royal[side], o.matrix);
          royal[side] += 1;
        }
        const down = b.at.y < -0.1;
        shadows.set(i, b.at.x + 0.07, down ? TABLE + 0.012 : 0.02, b.at.z + 0.09 * (seat.home === 0 ? 1 : -1), down && b.man.grave % 3 > 0 ? 0.01 : 0.66, (lift + Math.max(0, b.at.y - 0.02)) * 0.55);
      });
      for (let i = bodies.length; i < 32; i += 1) shadows.hide(i);
      for (const s of ['w', 'b'] as const) {
        meshes[s].count = inlays[s].count = used[s];
        crownsOf[s].count = royal[s];
        for (const m of [meshes[s], inlays[s], crownsOf[s]]) m.instanceMatrix.needsUpdate = true;
      }
      put(trail, last, 1);
      put(rings, offered.chosen === null ? offered.own : [offered.chosen], 1);
      put(dots, offered.targets, held?.over !== undefined && held?.over !== null && offered.targets.includes(held.over) ? 1.25 : 1);
      (rings.material as THREE.MeshBasicMaterial).opacity = 0.4 + pulse * 0.55;
      if (style.motion && (offered.own.length > 0 || offered.targets.length > 0)) more = true;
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
