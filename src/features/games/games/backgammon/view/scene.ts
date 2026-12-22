import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { loadPicture } from '../../../kit/stage/assets';
import { createConfetti } from '../../../kit/stage/confetti';
import { createDie, dieGeometry } from '../../../kit/stage/dice';
import { eyeAt, fitDistance, type Point } from '../../../kit/stage/frame';
import { createOrbit } from '../../../kit/stage/orbit';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { createShadows, disposeScene, lightStudio } from '../../../kit/stage/studio';
import { WALNUT, createTable } from '../../../kit/stage/table';
import { BAR, applyHop, type Hop, type Men } from '../engine/moves';

import { EDGE_Z, TRAY_Z, columnOf, edgeOf, placeOf, pointAt } from './places';

const BOARDS: Readonly<Record<string, { floor: string; frame: string; a: string; b: string; pearl: string; tray: string }>> = {
  walnut: { floor: '#C79A66', frame: '#A8673C', a: '#7E2A25', b: '#F0DDB8', pearl: '#F4E9D2', tray: '#5A1E22' },
  sedef: { floor: '#3A2723', frame: '#6E4029', a: '#2F9C92', b: '#E9DDC8', pearl: '#D9F3EC', tray: '#1E4B49' },
  felt: { floor: '#23634A', frame: '#8F5631', a: '#D9B25A', b: '#F1EAD6', pearl: '#F1EAD6', tray: '#173F30' },
};
/** Men of the first and the second player. */
export const MEN_INKS: Readonly<Record<string, readonly [string, string]>> = {
  ivory: ['#E2CDA0', '#3A2A26'], amber: ['#FFC766', '#8E1F1F'], sea: ['#EFF7F4', '#0F7F7A'],
};
const HIGH = 0.27;

export interface TavlaStyle { table: string; board: string; men: string; /** Ink of my men and of the rival's (0 first player, 1 second). */ mine: 0 | 1; motion: boolean }

export interface TavlaScene extends StageScene {
  /** The board as it is, at once (nothing happens when it already looks like that). */
  sync(mine: Men, foe: Men): void;
  /** Men glide back to this position (taking a move back). */
  glide(mine: Men, foe: Men, seconds: number): void;
  /** `side` moves; hops as seen from that side's chair. Returns the total seconds. */
  play(side: 0 | 1, hops: readonly Hop[], seconds: number): void;
  roll(side: 0 | 1, dice: readonly number[], seconds: number): void;
  /** Dice lie there without a throw (joined later). */
  show(side: 0 | 1, dice: readonly number[]): void;
  used(count: readonly boolean[]): void;
  offer(o: { own: readonly number[]; chosen: number | null; goals: readonly number[]; hints: boolean }): void;
  view(top: boolean): void;
  celebrate(side: 0 | 1): void;
}

interface Man { side: 0 | 1; p: number; i: number; at: THREE.Vector3; from: THREE.Vector3; to: THREE.Vector3; t: number; time: number; wait: number; high: number; edge: number; land?: () => void }

export async function buildTavla(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: TavlaStyle, on: { tap(point: number | null): void; drop(from: number, to: number | null): void; lift(from: number): void; land(kind: 'man' | 'hit' | 'die', strength: number): void }): Promise<TavlaScene> {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 1, 90);
  const freeLight = lightStudio(renderer, scene, { background: '#1D0A10', key: '#FFE3BC', rim: '#9BD8FF', sky: '#FFF0DC', ground: '#3A1A18', glow: 0.3, keyPower: 1.5 }, quality.reflections);
  const paint = BOARDS[style.board] ?? BOARDS.walnut!;
  const [table, map, normalMap] = await Promise.all([createTable(style.table, 26, -0.42), loadPicture(WALNUT.map), loadPicture(WALNUT.normal, { color: false })]);
  scene.add(table);
  const wood = new THREE.MeshStandardMaterial({ map, normalMap, color: paint.frame, roughness: 0.32, envMapIntensity: 1.1 });
  const brass = new THREE.MeshStandardMaterial({ color: '#D9A441', metalness: 0.95, roughness: 0.28 });
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, r = 0.08) => {
    const m = new THREE.Mesh(r > 0 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  };
  // Floor of both halves, frame, bar and the two trays for the men that are off.
  box(14.4, 0.36, 14.5, 0, -0.24, 0, wood, 0.12);
  const floor = new THREE.MeshStandardMaterial(style.board === 'felt' ? { color: paint.floor, roughness: 0.95, envMapIntensity: 0.15 } : { map, color: paint.floor, roughness: 0.5, envMapIntensity: 0.6 });
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6.2, EDGE_Z * 2).rotateX(-Math.PI / 2), floor);
    m.position.set(s * 3.55, 0, 0);
    scene.add(m);
    box(0.44, 0.62, 14.5, s * 6.98, 0.1, 0, wood);
    box(13.9, 0.56, 0.3, 0, 0.07, s * (EDGE_Z + 0.15), wood);
    box(13.9, 0.56, 0.3, 0, 0.07, s * (TRAY_Z + 0.6), wood);
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(13.5, 0.9).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: paint.tray, roughness: 0.95, envMapIntensity: 0.15 }));
    bed.position.set(0, -0.04, s * TRAY_Z);
    scene.add(bed);
    if (s > 0) for (const z of [-3.6, 3.6]) box(0.5, 0.04, 0.62, 0, 0.325, z * 1.18, brass, 0.018);
  }
  box(0.9, 0.5, EDGE_Z * 2, 0, 0.06, 0, wood);
  box(0.03, 0.02, EDGE_Z * 2, 0, 0.32, 0, brass, 0);

  // The points: one mesh with vertex colours, a pearl at the foot of each.
  const tris: number[] = [];
  const inks: number[] = [];
  const col = new THREE.Color();
  const tri = (a: [number, number], b: [number, number], c: [number, number], y: number, ink: string) => {
    for (const [x, z] of [a, b, c]) { tris.push(x, y, z); col.set(ink).toArray(inks, inks.length); }
  };
  const fan = (x: number, z: number, r: number, n: number, y: number, ink: string) => {
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      const b = ((i + 1) / n) * Math.PI * 2;
      tri([x, z], [x + Math.sin(b) * r, z + Math.cos(b) * r], [x + Math.sin(a) * r, z + Math.cos(a) * r], y, ink);
    }
  };
  for (let p = 1; p <= 24; p += 1) {
    const x = columnOf(p);
    const s = edgeOf(p);
    const ink = p % 2 ? paint.a : paint.b;
    const rim = p % 2 ? paint.b : paint.a;
    const flip = (a: [number, number], b: [number, number], c: [number, number], y: number, k: string) => (s > 0 ? tri(a, b, c, y, k) : tri(a, c, b, y, k));
    flip([x - 0.48, s * EDGE_Z], [x + 0.48, s * EDGE_Z], [x, s * 0.85], 0.006, rim);
    flip([x - 0.415, s * EDGE_Z], [x + 0.415, s * EDGE_Z], [x, s * 1.25], 0.01, ink);
    fan(x, s * 0.62, 0.09, 4, 0.01, paint.pearl);
    fan(x, s * (EDGE_Z - 0.5), 0.13, 12, 0.014, rim);
  }
  for (const s of [-1, 1]) {
    // A star in the middle of each half.
    for (let k = 0; k < 8; k += 1) {
      const a = (k * Math.PI) / 4;
      const w = Math.PI / 8;
      const at = (ang: number, r: number): [number, number] => [s * 3.5 + Math.sin(ang) * r, Math.cos(ang) * r];
      tri(at(a, 0.42), [s * 3.5, 0], at(a + w, 0.18), 0.008, k % 2 ? paint.a : paint.pearl);
      tri(at(a - w, 0.18), [s * 3.5, 0], at(a, 0.42), 0.008, k % 2 ? paint.a : paint.pearl);
    }
  }
  const inlay = new THREE.BufferGeometry();
  inlay.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
  inlay.setAttribute('color', new THREE.Float32BufferAttribute(inks, 3));
  inlay.computeVertexNormals();
  scene.add(new THREE.Mesh(inlay, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, envMapIntensity: 0.8, side: THREE.DoubleSide })));

  const under = createShadows(1, 0.8);
  under.set(0, 0, -0.41, 0.2, 11.5);
  scene.add(under.mesh);

  // Men: turned discs with a raised ring.
  const profile = [[0, 0.085], [0.2, 0.085], [0.235, 0.12], [0.27, 0.12], [0.3, 0.09], [0.37, 0.09], [0.4, 0.13], [0.44, 0.115], [0.462, 0.06], [0.462, -0.06], [0.44, -0.115], [0.4, -0.13], [0, -0.13]].map(([x, y]) => new THREE.Vector2(x, y));
  const disc = new THREE.LatheGeometry(profile, quality.detail < 1 ? 22 : 40);
  const inksOf = MEN_INKS[style.men] ?? MEN_INKS.ivory!;
  const men3d = new THREE.InstancedMesh(disc, new THREE.MeshPhysicalMaterial({ roughness: 0.26, clearcoat: quality.reflections ? 0.7 : 0, clearcoatRoughness: 0.15, envMapIntensity: 1.1, side: THREE.DoubleSide }), 30);
  men3d.frustumCulled = false;
  scene.add(men3d);
  const shadows = createShadows(32, 0.55);
  scene.add(shadows.mesh);

  const dieMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, envMapIntensity: 1 });
  const cube = dieGeometry('#FFF8EA', '#23160F', '#C3322B');
  const dice = [0, 1].map(() => createDie(cube, dieMat(), 0.82, 0.012, (s) => on.land('die', s)));
  for (const d of dice) { d.mesh.visible = false; scene.add(d.mesh); }

  // Glow: men that may move, places to go, the throw.
  const flatMesh = (geo: THREE.BufferGeometry, n: number, color: string, opacity: number) => {
    const m = new THREE.InstancedMesh(geo.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }), n);
    m.frustumCulled = false;
    m.renderOrder = 2;
    scene.add(m);
    return m;
  };
  const halo = flatMesh(new THREE.RingGeometry(0.455, 0.55, 32), 26, '#14E3CC', 1);
  const goal = flatMesh(new THREE.CircleGeometry(0.4, 28), 6, '#2BE8D2', 0.85);
  const tray = flatMesh(new THREE.PlaneGeometry(7, 0.9), 1, '#3FD0BE', 0.4);
  tray.position.set(3.2, -0.02, TRAY_Z);
  tray.visible = false;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const confetti = createConfetti(['#3FD0BE', '#FFD27A', '#FFF1E0', '#E0574F']);
  scene.add(confetti.mesh);

  let bodies: Man[] = [];
  let now: [number[], number[]] = [[], []];
  let queue: { at: number; run(): void }[] = [];
  let clock = 0;
  let offered: Parameters<TavlaScene['offer']>[0] = { own: [], chosen: null, goals: [], hints: true };
  let held: { man: Man; at: THREE.Vector3; over: number | null } | null = null;
  let dirty = true;
  const vec = (side: 0 | 1, p: number, i: number) => { const a = placeOf(side, p, i); return { at: new THREE.Vector3(a.x, a.y, a.z), edge: a.edge ? 1 : 0 }; };

  /** Men that already lie right stay; the others go to the free places. */
  const arrange = (next: [readonly number[], readonly number[]], seconds: number, hit = false) => {
    now = [next[0].slice(), next[1].slice()];
    for (const side of [0, 1] as const) {
      const free: { p: number; i: number }[] = [];
      const own = bodies.filter((b) => b.side === side);
      const stay = new Set<Man>();
      next[side].forEach((n, p) => { for (let i = 0; i < n; i += 1) { const b = own.find((x) => x.p === p && x.i === i); if (b) stay.add(b); else free.push({ p, i }); } });
      const movers = own.filter((b) => !stay.has(b)).sort((a, b) => b.i - a.i);
      free.forEach((f, k) => {
        let b = movers[k];
        const goalAt = vec(side, f.p, f.i);
        if (!b) {
          b = { side, p: f.p, i: f.i, at: goalAt.at.clone(), from: goalAt.at.clone(), to: goalAt.at.clone(), t: 1, time: 1, wait: 0, high: 0, edge: goalAt.edge };
          bodies.push(b);
          return;
        }
        const far = b.at.distanceTo(goalAt.at);
        Object.assign(b, { p: f.p, i: f.i });
        b.from.copy(b.at);
        b.to.copy(goalAt.at);
        if (seconds <= 0) { b.at.copy(b.to); b.t = 1; b.edge = goalAt.edge; return; }
        b.t = 0;
        b.time = far < 0.6 ? 0.12 : seconds;
        b.high = f.p === BAR ? 1.8 : Math.min(1.5, 0.35 + far * 0.13);
        b.wait = f.p === BAR && hit ? seconds * 0.75 : 0;
        const bar = f.p === BAR;
        b.land = () => on.land(bar ? 'hit' : 'man', 0.6 + Math.random() * 0.4);
      });
    }
    dirty = true;
  };
  const same = (a: Men, b: Men) => a.length === b.length && a.every((n, i) => n === b[i]);

  const orbit = createOrbit({ yaw: 0, pitch: 1.08, zoom: 1 }, { yaw: 0.9, pitchMin: 0.5, pitchMax: Math.PI / 2 - 0.001, zoomMin: 0.45, zoomMax: 1.25 });
  if (style.motion) Object.assign(orbit.now, { yaw: -0.5, pitch: 0.6, zoom: 1.3 });
  let aspect = 1;
  const corners: Point[] = [[-7.25, -7.3], [7.25, -7.3], [7.25, 7.3], [-7.25, 7.3]].map(([x, z]) => ({ x: x!, y: 0.3, z: z! }));
  const target: Point = { x: 0, y: 0, z: 0 };
  const aim = () => {
    const { yaw, pitch, zoom } = orbit.now;
    const e = eyeAt(target, yaw, pitch, fitDistance(corners, target, 0, pitch, camera.fov, aspect, 0.015) * zoom);
    camera.position.set(e.x, e.y, e.z);
    camera.up.set(-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch));
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
  };
  const ray = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.2);
  const point = new THREE.Vector3();
  const under3d = (glass: THREE.Vector2, high: number): THREE.Vector3 | null => { ray.setFromCamera(glass, camera); ground.constant = -high; return ray.ray.intersectPlane(ground, point); };
  const o = new THREE.Object3D();
  let time = 0;

  const land = (side: 0 | 1, k: number, total: number) => new THREE.Vector3((side === 0 ? 1 : -1) * (2.4 + (total > 1 ? k * 1.9 : 1) + (Math.random() - 0.5) * 0.5), 0, (Math.random() - 0.5) * 1.1);
  return {
    scene, camera, orbit,
    resize(w, h) { aspect = w / Math.max(1, h); },
    view(top) { orbit.home({ yaw: 0, pitch: top ? Math.PI / 2 - 0.001 : 1.08, zoom: 1 }); dirty = true; },
    sync(mine, foe) {
      if (queue.length === 0 && same(now[0], mine) && same(now[1], foe)) return;
      queue = [];
      arrange([mine, foe], 0);
    },
    glide(mine, foe, seconds) { queue = []; arrange([mine, foe], seconds); },
    play(side, hops, seconds) {
      let at = clock;
      for (const h of hops) {
        queue.push({ at, run: () => {
          const next = applyHop(now[side]!, now[side === 0 ? 1 : 0]!, h);
          arrange(side === 0 ? [next.men, next.foe] : [next.foe, next.men], seconds, h.hit);
        } });
        at += seconds * (h.hit ? 1.5 : 1.02);
      }
      dirty = true;
    },
    roll(side, values, seconds) {
      dice.forEach((d, k) => {
        d.mesh.visible = true;
        (d.mesh.material as THREE.MeshStandardMaterial).color.set('#FFFFFF');
        const to = land(side, k, 2);
        d.roll(values[k]!, new THREE.Vector3(to.x * 0.5, 0, (side === 0 ? 1 : -1) * 8.5), to, seconds * (0.92 + k * 0.08));
      });
      dirty = true;
    },
    show(side, values) {
      dice.forEach((d, k) => { d.mesh.visible = values.length > 0; if (values[k]) { (d.mesh.material as THREE.MeshStandardMaterial).color.set('#FFFFFF'); d.show(values[k]!, land(side, k, 2)); } });
      dirty = true;
    },
    used(list) {
      dice.forEach((d, k) => (d.mesh.material as THREE.MeshStandardMaterial).color.set(list[k] ? '#6E6258' : '#FFFFFF'));
      dirty = true;
    },
    offer(next) { offered = next; dirty = true; },
    celebrate(side) { confetti.burst(0, 1, side === 0 ? 4 : -4, 0.17, 13); dirty = true; },
    tap(glass) {
      const at = under3d(glass, 0.2);
      if (!at) return on.tap(null);
      on.tap(pointAt(at.x, at.z));
    },
    grab: {
      start(glass) {
        const at = under3d(glass, 0.25);
        const p = at ? pointAt(at.x, at.z) : null;
        if (p === null || !offered.own.includes(p)) return false;
        const man = bodies.filter((b) => b.side === 0 && b.p === p).sort((a, b) => b.i - a.i)[0];
        if (!man) return false;
        held = { man, at: man.at.clone().setY(1), over: p };
        on.lift(p);
        dirty = true;
        return true;
      },
      move(glass) {
        const at = under3d(glass, 1);
        if (!held || !at) return;
        held.at.set(THREE.MathUtils.clamp(at.x, -6.6, 6.6), 1, THREE.MathUtils.clamp(at.z, -5.2, 6.9));
        held.over = pointAt(held.at.x, held.at.z);
        dirty = true;
      },
      end() {
        const h = held;
        held = null;
        if (!h) return;
        dirty = true;
        const to = h.over !== null && offered.goals.includes(h.over) ? h.over : null;
        if (to === null) { h.man.from.copy(h.man.at); h.man.to.copy(vec(0, h.man.p, h.man.i).at); h.man.t = 0; h.man.time = 0.18; h.man.high = 0; h.man.wait = 0; h.man.land = undefined; }
        on.drop(h.man.p, to);
      },
    },
    update(dt) {
      time += dt;
      clock += dt;
      let more = dirty;
      dirty = false;
      while (queue.length > 0 && queue[0]!.at <= clock) queue.shift()!.run();
      if (queue.length > 0) more = true;
      for (const d of dice) more = d.step(dt) || more;
      more = confetti.step(dt, 11) || more;
      const pulse = style.motion ? 0.5 + 0.5 * Math.sin(time * 4.5) : 0.8;
      if (style.motion && offered.own.length > 0) more = true;
      bodies.forEach((b, k) => {
        let lift = 0;
        const flatGoal = b.p === 0 ? 1 : 0;
        if (held?.man === b) { b.at.lerp(held.at, 1 - Math.exp(-dt * 28)); more = true; } else if (b.t < 1) {
          more = true;
          if (b.wait > 0) b.wait -= dt;
          else {
            b.t = Math.min(1, b.t + dt / Math.max(0.02, b.time));
            const s = b.t * b.t * (3 - 2 * b.t);
            b.at.lerpVectors(b.from, b.to, s);
            b.edge += (flatGoal - b.edge) * s;
            lift = b.high * Math.sin(Math.PI * b.t);
            if (b.t >= 1) { b.at.copy(b.to); b.edge = flatGoal; const f = b.land; b.land = undefined; f?.(); }
          }
        }
        const up = held?.man !== b && b.side === 0 && offered.chosen === b.p && b.t >= 1 && b.i === (now[0][b.p] ?? 0) - 1 ? 0.25 + pulse * 0.1 : 0;
        o.position.set(b.at.x, b.at.y + lift + up, b.at.z);
        o.rotation.set(0, 0, b.edge * Math.PI * 0.5);
        o.scale.setScalar(1);
        o.updateMatrix();
        men3d.setMatrixAt(k, o.matrix);
        men3d.setColorAt(k, col.set(inksOf[(b.side === 0 ? style.mine : 1 - style.mine) as 0 | 1]));
        const floorY = b.p === BAR && b.t >= 1 ? 0.315 : b.p === 0 && b.t >= 1 ? -0.035 : 0.016;
        shadows.set(k, b.at.x + 0.05, floorY, b.at.z + 0.03, b.edge > 0.5 ? 0.4 : 0.6, Math.max(0, b.at.y + lift + up - 0.14) * 0.45);
      });
      men3d.count = bodies.length;
      men3d.instanceMatrix.needsUpdate = true;
      if (men3d.instanceColor) men3d.instanceColor.needsUpdate = true;
      dice.forEach((d, k) => (d.mesh.visible ? shadows.set(30 + k, d.mesh.position.x, 0.018, d.mesh.position.z, 0.75, d.lift() * 0.4) : shadows.hide(30 + k)));

      for (let k = 0; k < 26; k += 1) {
        const p = offered.hints ? offered.own[k] : undefined;
        const n = p === undefined ? 0 : (now[0][p] ?? 0);
        if (p === undefined || n === 0 || held) { halo.setMatrixAt(k, zero); continue; }
        const a = placeOf(0, p, n - 1);
        o.rotation.set(0, 0, 0);
        o.position.set(a.x, a.y + HIGH / 2 + 0.01, a.z);
        o.scale.setScalar(0.95 + pulse * 0.1);
        o.updateMatrix();
        halo.setMatrixAt(k, o.matrix);
      }
      const spots = (offered.hints ? offered.goals : []).filter((p) => p > 0);
      for (let k = 0; k < 6; k += 1) {
        const p = spots[k];
        if (p === undefined) { goal.setMatrixAt(k, zero); continue; }
        const n = now[0][p] ?? 0;
        const a = placeOf(0, p, n);
        o.rotation.set(0, 0, 0);
        o.position.set(a.x, Math.max(0.02, a.y - HIGH / 2 + 0.02), a.z);
        o.scale.setScalar(held?.over === p ? 1.25 : 0.9 + pulse * 0.15);
        o.updateMatrix();
        goal.setMatrixAt(k, o.matrix);
      }
      halo.instanceMatrix.needsUpdate = true;
      goal.instanceMatrix.needsUpdate = true;
      tray.visible = offered.hints && offered.goals.includes(0);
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
