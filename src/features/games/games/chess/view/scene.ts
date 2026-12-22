import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { loadModel, loadPicture, meshGeometry } from '../../../kit/stage/assets';
import { createConfetti } from '../../../kit/stage/confetti';
import { eyeAt, fitDistance, type Point } from '../../../kit/stage/frame';
import { createOrbit } from '../../../kit/stage/orbit';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { createShadows, disposeScene, lightStudio } from '../../../kit/stage/studio';
import { WALNUT, createTable } from '../../../kit/stage/table';
import { sideOf, type Side } from '../engine/board';

import { menOf, playMen, sameBoard, type Man, type Played } from './men';

/* eslint-disable @typescript-eslint/no-require-imports */
const MODEL = require('../../../../../../assets/games/chess/chess.glb') as number;
const PIECES = {
  w: { map: require('../../../../../../assets/games/chess/pieces_white.jpg') as number, normal: require('../../../../../../assets/games/chess/pieces_white_n.jpg') as number },
  b: { map: require('../../../../../../assets/games/chess/pieces_black.jpg') as number, normal: require('../../../../../../assets/games/chess/pieces_black_n.jpg') as number },
};
const MARBLE = { map: require('../../../../../../assets/games/chess/board.jpg') as number, normal: require('../../../../../../assets/games/chess/board_n.jpg') as number };

const BOARDS: Readonly<Record<string, { light: string; dark: string; frame: string }>> = {
  wood: { light: '#E9C99A', dark: '#8A5230', frame: '#A9683C' },
  green: { light: '#EEEBD2', dark: '#5E8A55', frame: '#7A5236' },
};
const SETS: Readonly<Record<string, { w: THREE.MeshStandardMaterialParameters; b: THREE.MeshStandardMaterialParameters } | null>> = {
  classic: null,
  ivory: { w: { color: '#F7E9CC', roughness: 0.3 }, b: { color: '#7A1F1B', roughness: 0.3 } },
  metal: { w: { color: '#F2D58C', metalness: 1, roughness: 0.26 }, b: { color: '#7D8794', metalness: 1, roughness: 0.3 } },
};
const KINDS = ['p', 'n', 'b', 'r', 'q', 'k'] as const;
/** Height of each piece (squares), for the finger and the shadow. */
const HIGH: Readonly<Record<string, number>> = { p: 0.93, n: 1.3, b: 1.48, r: 1.05, q: 1.57, k: 1.64 };
const MAX = 10;
const GRAVE = 0.62;

export interface ChessScene extends StageScene {
  sync(board: readonly string[]): void;
  /** Plays one move; `seconds` for the mover. */
  play(e: Played, seconds: number): void;
  /** What the player can do: own pieces, the chosen one, its squares. */
  offer(o: { own: readonly number[]; chosen: number | null; targets: readonly { to: number; takes: boolean }[]; aim: number | null }): void;
  mark(last: readonly number[], check: number | null): void;
  seat(side: Side, top: boolean): void;
  /** The match is over: the losing king falls. */
  finale(winner: Side | null): void;
}

interface Body {
  man: Man;
  at: THREE.Vector3;
  from: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  time: number;
  high: number;
  wait: number;
  scale: number;
  goal: number;
  /** The letter shown: a pawn becomes its new piece when it has landed. */
  piece: string;
  land?: () => void;
  fall: number;
}

export interface ChessStyle { table: string; board: string; pieces: string; motion: boolean }

const xOf = (sq: number) => (sq & 7) - 3.5;
const zOf = (sq: number) => 3.5 - (sq >> 3);

export async function buildChess(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: ChessStyle, on: { tap(square: number | null, piece: number | null): void; drop(from: number, to: number | null): void; lift(from: number): void; land(kind: 'place' | 'take', strength: number): void }): Promise<ChessScene> {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 90);
  const freeLight = lightStudio(renderer, scene, { background: '#0F1A20', key: '#FFEBCF', rim: '#A9CFFF', sky: '#EAF2F6', ground: '#2A2A2E', glow: 0.36, keyPower: 1.75 }, quality.reflections);
  const set = SETS[style.pieces] ?? null;
  const paint = BOARDS[style.board];
  const [table, model, wMap, wNor, bMap, bNor, boardMap, boardNor] = await Promise.all([
    createTable(style.table, 24, -0.32), loadModel(MODEL),
    set ? null : loadPicture(PIECES.w.map), loadPicture(PIECES.w.normal, { color: false }), set ? null : loadPicture(PIECES.b.map), loadPicture(PIECES.b.normal, { color: false }),
    loadPicture(paint ? WALNUT.map : MARBLE.map), loadPicture(paint ? WALNUT.normal : MARBLE.normal, { color: false }),
  ]);
  scene.add(table);

  const o = new THREE.Object3D();
  const col = new THREE.Color();
  if (paint) {
    const frame = new THREE.Mesh(new RoundedBoxGeometry(9.3, 0.3, 9.3, 3, 0.1), new THREE.MeshStandardMaterial({ map: boardMap, normalMap: boardNor, color: paint.frame, roughness: 0.34, envMapIntensity: 1.1 }));
    frame.position.y = -0.165;
    const squares = new THREE.InstancedMesh(new THREE.BoxGeometry(0.995, 0.03, 0.995), new THREE.MeshStandardMaterial({ map: boardMap, roughness: 0.38, envMapIntensity: 0.8 }), 64);
    for (let i = 0; i < 64; i += 1) {
      o.position.set(xOf(i), -0.015, zOf(i));
      o.updateMatrix();
      squares.setMatrixAt(i, o.matrix);
      squares.setColorAt(i, col.set(((i >> 3) + (i & 7)) % 2 ? paint.light : paint.dark).multiplyScalar(((i >> 3) + (i & 7)) % 2 ? 2 : 1.5));
    }
    const line = new THREE.Mesh(new THREE.BoxGeometry(8.16, 0.01, 8.16), new THREE.MeshStandardMaterial({ color: '#D9A441', metalness: 0.95, roughness: 0.28 }));
    line.position.y = -0.012;
    scene.add(frame, line, squares);
  } else {
    // The marble board: a1 has to be a dark square.
    const board = new THREE.Mesh(meshGeometry(model, 'board'), new THREE.MeshStandardMaterial({ color: '#CFC8BA', map: boardMap, normalMap: boardNor, roughness: 0.22, envMapIntensity: 1 }));
    scene.add(board);
  }
  const under = createShadows(1, 0.8);
  under.set(0, 0, -0.31, 0.2, 7.9);
  scene.add(under.mesh);

  const skin = (side: Side) => new THREE.MeshStandardMaterial(set ? { ...set[side], normalMap: side === 'w' ? wNor : bNor, envMapIntensity: 1.25 } : { color: side === 'w' ? '#F3DDB4' : '#FFFFFF', map: side === 'w' ? wMap! : bMap!, normalMap: side === 'w' ? wNor : bNor, roughness: 0.36, envMapIntensity: 1.1 });
  const skins = { w: skin('w'), b: skin('b') };
  const meshes = new Map<string, THREE.InstancedMesh>();
  for (const k of KINDS) {
    const geo = meshGeometry(model, k);
    for (const side of ['w', 'b'] as const) {
      const m = new THREE.InstancedMesh(geo, skins[side], MAX);
      m.frustumCulled = false;
      meshes.set(side === 'w' ? k.toUpperCase() : k, m);
      scene.add(m);
    }
  }
  const shadows = createShadows(34, 0.6);
  scene.add(shadows.mesh);

  // Marks on the squares: last move, chosen square, places to go, the king in danger.
  const flat = (geo: THREE.BufferGeometry, n: number, opacity: number) => {
    const m = new THREE.InstancedMesh(geo.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), n);
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  const tiles = flat(new THREE.PlaneGeometry(0.97, 0.97), 4, 0.5);
  const dots = flat(new THREE.CircleGeometry(0.17, 24), 28, 0.85);
  const rings = flat(new THREE.RingGeometry(0.4, 0.485, 32), 12, 0.95);
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const place = (m: THREE.InstancedMesh, i: number, sq: number | null, color: string, s = 1) => {
    if (sq === null) return m.setMatrixAt(i, zero);
    o.rotation.set(0, 0, 0);
    o.position.set(xOf(sq), 0.006, zOf(sq));
    o.scale.set(s, 1, s);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, col.set(color));
  };
  const confetti = createConfetti(['#F4EFE3', '#E9D8B0', '#C99A3B', '#8FB7C6']);
  scene.add(confetti.mesh);

  let bodies: Body[] = [];
  let offered: Parameters<ChessScene['offer']>[0] = { own: [], chosen: null, targets: [], aim: null };
  let marks: { last: readonly number[]; check: number | null } = { last: [], check: null };
  let held: { body: Body; at: THREE.Vector3; over: number | null } | null = null;
  let time = 0;
  let dirty = true;

  const spot = (m: Man): THREE.Vector3 => {
    if (m.at >= 0) return new THREE.Vector3(xOf(m.at), 0, zOf(m.at));
    // Taken men stand in a row beside the winner's edge of the board: black men in front of white.
    const front = sideOf(m.piece) === 'b' ? 1 : -1;
    return new THREE.Vector3((-3.92 + m.grave * 0.56) * front, -0.31, front * 5.25);
  };
  const body = (man: Man): Body => ({ man, at: spot(man), from: new THREE.Vector3(), to: spot(man), t: 1, time: 1, high: 0, wait: 0, scale: man.at >= 0 ? 1 : GRAVE, goal: man.at >= 0 ? 1 : GRAVE, piece: man.piece, fall: 0 });

  const orbit = createOrbit({ yaw: 0, pitch: 1.0, zoom: 1 }, { yaw: 1.3, pitchMin: 0.4, pitchMax: Math.PI / 2 - 0.001, zoomMin: 0.45, zoomMax: 1.3 });
  if (style.motion) Object.assign(orbit.now, { yaw: 0.7, pitch: 0.5, zoom: 1.35 });
  let aspect = 1;
  let home = 0;
  const corners: Point[] = [[-4.75, 4.75], [4.75, 4.75], [-4.75, -4.75], [4.75, -4.75], [-4, 5.7], [4, 5.7], [-4, -5.7], [4, -5.7]].map(([x, z]) => ({ x: x!, y: 0, z: z! }));
  corners.push({ x: -3.6, y: 1.6, z: -3.8 }, { x: 3.6, y: 1.6, z: -3.8 }, { x: -3.6, y: 1.6, z: 3.8 }, { x: 3.6, y: 1.6, z: 3.8 });
  const target: Point = { x: 0, y: 0, z: 0 };
  const aim = () => {
    const { yaw, pitch, zoom } = orbit.now;
    const d = fitDistance(corners, target, home, pitch, camera.fov, aspect, 0.02) * zoom;
    const e = eyeAt(target, yaw, pitch, d);
    camera.position.set(e.x, e.y, e.z);
    camera.up.set(-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch));
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
  };

  const ray = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const point = new THREE.Vector3();
  const squareAt = (glass: THREE.Vector2, lift = 0): number | null => {
    ray.setFromCamera(glass, camera);
    ground.constant = -lift;
    if (!ray.ray.intersectPlane(ground, point)) return null;
    const f = Math.floor(point.x + 4);
    const r = Math.floor(4 - point.z);
    return f < 0 || f > 7 || r < 0 || r > 7 ? null : r * 8 + f;
  };
  /** The piece under the finger: its upright axis passes close to the line of sight; the nearest one wins. */
  const pieceAt = (glass: THREE.Vector2): number | null => {
    ray.setFromCamera(glass, camera);
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    let best: number | null = null;
    let near = Infinity;
    for (const x of bodies) {
      if (x.man.at < 0) continue;
      a.copy(x.at);
      b.copy(x.at).setY(x.at.y + HIGH[x.piece.toLowerCase()]!);
      const on3d = new THREE.Vector3();
      const gap = Math.sqrt(ray.ray.distanceSqToSegment(a, b, on3d));
      const depth = on3d.distanceTo(ray.ray.origin);
      if (gap < 0.36 && depth < near) { near = depth; best = x.man.at; }
    }
    return best;
  };

  const go = (b: Body, seconds: number, high: number, wait: number, land?: () => void) => {
    b.from.copy(b.at);
    b.to.copy(spot(b.man));
    b.t = 0;
    b.time = Math.max(0.02, seconds);
    b.high = high;
    b.wait = wait;
    b.goal = b.man.at >= 0 ? 1 : GRAVE;
    b.land = land;
  };

  return {
    scene, camera, orbit,
    resize(w, h) { aspect = w / Math.max(1, h); },
    seat(side, top) {
      home = side === 'w' ? 0 : Math.PI;
      const first = Math.abs(orbit.now.yaw - home) > Math.PI / 2;
      orbit.home({ yaw: home, pitch: top ? Math.PI / 2 - 0.001 : 1.0, zoom: 1 });
      if (first) orbit.now.yaw = home + (style.motion ? 0.7 : 0);
      dirty = true;
    },
    sync(board) {
      dirty = true;
      if (bodies.length > 0 && sameBoard(bodies.map((b) => b.man), board)) return;
      bodies = menOf(board).map(body);
    },
    play(e, seconds) {
      const shifts = playMen(bodies.map((b) => b.man), e);
      const taken = shifts.some((s) => s.taken);
      shifts.forEach((s, i) => {
        const b = bodies.find((x) => x.man === s.man);
        if (!b) return;
        if (s.taken) return go(b, 0.55, 2.1, seconds * 0.72, () => on.land('place', 0.35));
        const far = s.to >= 0 ? Math.hypot(xOf(s.to) - b.at.x, zOf(s.to) - b.at.z) : 1;
        const knight = b.piece.toLowerCase() === 'n';
        // A piece that was dragged is already there: it only settles down.
        const dragged = far < 0.45 && i === 0;
        go(b, dragged ? 0.12 : seconds * (i === 0 ? 1 : 0.9), dragged ? 0 : i > 0 || knight ? 1.25 : taken ? 0.5 : 0.28, i === 0 ? 0 : seconds * 0.5, () => {
          b.piece = b.man.piece;
          on.land(taken && i === 0 ? 'take' : 'place', 1);
        });
      });
      dirty = true;
    },
    offer(next) { offered = next; dirty = true; },
    mark(last, check) { marks = { last, check }; dirty = true; },
    finale(winner) {
      dirty = true;
      if (winner === null) return;
      const loser = bodies.find((b) => b.man.piece === (winner === 'w' ? 'k' : 'K'));
      if (loser) loser.fall = 0.001;
      confetti.burst(0, 1.5, winner === 'w' ? 3 : -3, 0.16, 12);
    },
    tap(glass) {
      on.tap(squareAt(glass), pieceAt(glass));
    },
    grab: {
      start(glass) {
        const sq = pieceAt(glass) ?? squareAt(glass);
        if (sq === null || !offered.own.includes(sq)) return false;
        const b = bodies.find((x) => x.man.at === sq);
        if (!b) return false;
        held = { body: b, at: new THREE.Vector3(b.at.x, 0.55, b.at.z), over: sq };
        on.lift(sq);
        dirty = true;
        return true;
      },
      move(glass) {
        if (!held) return;
        ray.setFromCamera(glass, camera);
        ground.constant = -0.55;
        if (!ray.ray.intersectPlane(ground, point)) return;
        held.at.set(THREE.MathUtils.clamp(point.x, -4.6, 4.6), 0.55, THREE.MathUtils.clamp(point.z, -4.6, 4.6));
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
        const fine = h.over !== null && offered.targets.some((x) => x.to === h.over);
        if (!fine) go(h.body, 0.2, 0, 0);
        else h.body.t = 1;
        on.drop(from, fine ? h.over : null);
      },
    },
    update(dt) {
      time += dt;
      let more = dirty;
      dirty = false;
      more = confetti.step(dt, 11) || more;
      const pulse = style.motion ? 0.5 + 0.5 * Math.sin(time * 4.5) : 0.7;
      const used = new Map<string, number>();
      for (const [i, b] of bodies.entries()) {
        let lift = 0;
        if (held?.body === b) {
          b.at.lerp(held.at, 1 - Math.exp(-dt * 28));
          more = true;
        } else if (b.t < 1) {
          more = true;
          if (b.wait > 0) b.wait -= dt;
          else {
            b.t = Math.min(1, b.t + dt / b.time);
            const k = b.t * b.t * (3 - 2 * b.t);
            b.at.lerpVectors(b.from, b.to, k);
            lift = b.high * Math.sin(Math.PI * b.t);
            b.scale += (b.goal - b.scale) * k;
            if (b.t >= 1) {
              b.at.copy(b.to);
              b.scale = b.goal;
              const land = b.land;
              b.land = undefined;
              land?.();
            }
          }
        }
        const up = held?.body !== b && b.man.at >= 0 && offered.chosen === b.man.at && b.t >= 1 ? 0.18 + (style.motion ? pulse * 0.08 : 0) : 0;
        if (up > 0 && style.motion) more = true;
        if (b.fall > 0 && b.fall < 1) { b.fall = Math.min(1, b.fall + dt * 1.1); more = true; }
        const lie = b.fall * b.fall * (b.fall < 1 ? 1 : 1);
        o.position.set(b.at.x, b.at.y + lift + up + lie * 0.3, b.at.z);
        // Knights look at the other side; the fallen king rolls onto its flank.
        o.rotation.set(0, sideOf(b.piece) === 'w' ? Math.PI : 0, lie * Math.PI * 0.47);
        o.scale.setScalar(b.scale);
        o.updateMatrix();
        const n = used.get(b.piece) ?? 0;
        used.set(b.piece, n + 1);
        if (n < MAX) meshes.get(b.piece)!.setMatrixAt(n, o.matrix);
        shadows.set(i, b.at.x, b.at.y < -0.1 ? -0.305 : 0.004, b.at.z, 0.46 * b.scale, (lift + up + Math.max(0, b.at.y)) * 0.6);
      }
      for (let i = bodies.length; i < 34; i += 1) shadows.hide(i);
      for (const [k, m] of meshes) { m.count = Math.min(MAX, used.get(k) ?? 0); m.instanceMatrix.needsUpdate = true; }

      place(tiles, 0, marks.last[0] ?? null, '#E8B84A');
      place(tiles, 1, marks.last[1] ?? null, '#E8B84A');
      place(tiles, 2, marks.check, '#FF3B2F');
      place(tiles, 3, held ? held.over : offered.aim ?? offered.chosen, '#57C7E8');
      const quietOnes = offered.targets.filter((x) => !x.takes);
      const takes = offered.targets.filter((x) => x.takes);
      for (let i = 0; i < 28; i += 1) place(dots, i, quietOnes[i]?.to ?? null, '#1E9FCB', quietOnes[i]?.to === held?.over || quietOnes[i]?.to === offered.aim ? 1.6 : 1);
      for (let i = 0; i < 12; i += 1) place(rings, i, takes[i]?.to ?? null, '#FF6A4D', 1);
      for (const m of [tiles, dots, rings]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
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
