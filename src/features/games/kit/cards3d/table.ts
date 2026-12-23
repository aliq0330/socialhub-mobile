import * as THREE from 'three';

import { FACES } from '../cards/styles';
import { loadPicture } from '../stage/assets';
import { createConfetti } from '../stage/confetti';
import type { Point } from '../stage/frame';
import { lightRoom } from '../stage/room';
import { createSeatCamera } from '../stage/seatCamera';
import { createSparks } from '../stage/sparks';
import type { StageScene } from '../stage/Stage3D';
import { disposeScene } from '../stage/studio';
import { createRoundTable } from '../stage/table';

import { CARD_H, chance, type Card3 } from './places';
import { cardGeometry, softCard } from './sheet';
import { BACK_GRID, BACK_NAMES, BACK_SHEET, FACE_GRID, FACE_SHEETS } from './sheets';

/**
 * A card table in three dimensions (docs/CARD-GAMES.md): the games say where every card should be (`places.ts`), the cards fly there, bend in
 * the air and lie down with a shadow. All cards are one drawing, their shadows a second, their glow a third. My own hand hangs before the
 * camera, so it is as sharp as the screen.
 */
export interface CardTable extends StageScene {
  show(cards: readonly Card3[], o?: { /** Seconds a card flies. */ time?: number; /** Everything is simply there. */ fresh?: boolean }): void;
  /** What must stay in sight. */
  frame(corners: readonly Point[], target: Point): void;
  pad(top: number, bottom: number): void;
  view(kind: string): void;
  /** Points whose place on the screen the view wants to know (names at the chairs). */
  anchor(points: Readonly<Record<string, Point>>): void;
  /** Light and sparks at a place of the table. */
  burst(x: number, z: number, color: string, strong?: boolean): void;
  finale(): void;
}
export interface CardTableStyle { room: string; table: string; face: string; back: string; motion: boolean; radius?: number; pitch?: number; most?: number }
export interface CardTableEvents {
  /** A live card was tapped. */
  tap(key: string): void;
  /** The table was tapped where no live card lies. */
  table?(x: number, z: number): void;
  /** A card of my hand is being carried: over the hand (`x` on the screen in points) or over the table. */
  carry?(key: string, x: number, y: number): void;
  drop(key: string, at: { x: number; y: number; /** Thrown or put onto the table. */ out: boolean; world: { x: number; z: number } | null }): void;
  land?(strength: number, key: string): void;
  anchors?(at: Readonly<Record<string, { x: number; y: number }>> | null): void;
}

const NEAR = 5;
interface Body {
  key: string;
  goal: Card3;
  at: THREE.Vector3;
  turn: THREE.Quaternion;
  size: number;
  fly: { at: THREE.Vector3; turn: THREE.Quaternion; size: number; t: number; wait: number; time: number; arc: number; hidden: boolean } | null;
}
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

export async function createCardTable(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: CardTableStyle, on: CardTableEvents): Promise<CardTable> {
  const scene = new THREE.Scene();
  const N = style.most ?? 140;
  const [room, table, faces, backs] = await Promise.all([
    lightRoom(renderer, scene, style.room, { reflections: quality.reflections, front: 0.9 }), createRoundTable(style.table, style.radius ?? 7.6, 0),
    loadPicture(FACE_SHEETS[style.face] ?? FACE_SHEETS.classic!), loadPicture(BACK_SHEET),
  ]);
  scene.add(table);

  const geo = cardGeometry(quality.detail);
  const cell = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
  const bend = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
  cell.setUsage(THREE.DynamicDrawUsage);
  bend.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('cell', cell);
  geo.setAttribute('bend', bend);
  const mat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: quality.reflections ? 0.46 : 0.6, envMapIntensity: 0.62 }); // dull without the room's light: the print stays clear
  const back = Math.max(0, BACK_NAMES.indexOf(style.back));
  const look = FACES[style.face] ?? FACES.classic!;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { faces: { value: faces }, backs: { value: backs }, rear: { value: new THREE.Vector2(back % BACK_GRID[0], Math.floor(back / BACK_GRID[0])) }, rim: { value: new THREE.Color(look.paper) } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float side; attribute float cell; attribute float bend; varying float vSide; varying float vCell; varying vec2 vOn;') // i18n-ignore: shader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(normal + vec3(0.0, 0.0, -2.0 * bend * position.z * sign(normal.y)));') // i18n-ignore: shader
      .replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.y += bend * position.z * position.z; vSide = side; vCell = cell; vOn = uv;'); // i18n-ignore: shader
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D faces; uniform sampler2D backs; uniform vec2 rear; uniform vec3 rim; varying float vSide; varying float vCell; varying vec2 vOn;') // i18n-ignore: shader
      // i18n-ignore: shader
      .replace('#include <map_fragment>', `
        vec2 on = clamp(vOn, 0.006, 0.994);
        float n = floor(vCell + 0.5);
        vec3 front = texture2D(faces, (vec2(mod(n, ${FACE_GRID[0]}.0), floor(n / ${FACE_GRID[0]}.0)) + on) / vec2(${FACE_GRID[0]}.0, ${FACE_GRID[1]}.0)).rgb;
        front = pow(front, vec3(1.2)) * 0.94;
        vec3 behind = 0.92 * texture2D(backs, (rear + vec2(1.0 - on.x, on.y)) / vec2(${BACK_GRID[0]}.0, ${BACK_GRID[1]}.0)).rgb;
        diffuseColor.rgb *= vSide > 0.75 && n >= 0.0 ? front : vSide > 0.75 || vSide < 0.25 ? behind : rim * 0.82;`);
  };
  const cards = new THREE.InstancedMesh(geo, mat, N);
  cards.frustumCulled = false;
  scene.add(cards);

  const spot = softCard(0.6);
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const shade = new THREE.InstancedMesh(flat, new THREE.MeshBasicMaterial({ map: spot, color: '#000000', transparent: true, opacity: 0.5, depthWrite: false }), N);
  const halo = new THREE.InstancedMesh(flat, new THREE.MeshBasicMaterial({ map: spot, color: '#FFFFFF', transparent: true, opacity: 0.95, depthWrite: false }), N);
  for (const m of [shade, halo]) { m.frustumCulled = false; scene.add(m); }
  shade.renderOrder = 1;
  halo.renderOrder = 2;
  const confetti = createConfetti([look.red, look.gold, '#FFFFFF', '#FFD25A', look.robe]);
  const sparks = createSparks();
  scene.add(confetti.mesh, sparks.mesh);

  const seat = createSeatCamera({ corners: [{ x: -3, y: 0, z: -3 }, { x: 3, y: 0, z: -3 }, { x: -3, y: 0, z: 3 }, { x: 3, y: 0, z: 3 }], pitch: style.pitch ?? 1.02, limits: { yaw: 0.55, pitchMin: 0.5, pitchMax: Math.PI / 2 - 0.001, zoomMin: 0.55, zoomMax: 1.15 }, intro: style.motion });
  const bodies = new Map<string, Body>();
  let order: Body[] = [];
  let [w, h] = [390, 800];
  let held: { body: Body; x: number; y: number; dx: number } | null = null;
  let points: Readonly<Record<string, Point>> = {};
  let told = '';
  let quiet = true;
  let time = 0;
  let dirty = true;

  const ray = new THREE.Vector3();
  const gaze = new THREE.Vector3();
  const before = (x: number, y: number, out: THREE.Vector3, near: number): THREE.Vector3 => {
    ray.set((x / w) * 2 - 1, 1 - (y / h) * 2, 0.5).unproject(seat.camera).sub(seat.camera.position).normalize();
    seat.camera.getWorldDirection(gaze);
    return out.copy(seat.camera.position).addScaledVector(ray, near / Math.max(0.2, ray.dot(gaze)));
  };
  const scaleAt = (px: number, near: number) => (px * 2 * near * Math.tan((seat.camera.fov * Math.PI) / 360)) / h;
  const turnX = new THREE.Quaternion();
  const turnZ = new THREE.Quaternion();
  const turnR = new THREE.Quaternion();
  /** Where a card belongs now. */
  const aim = (c: Omit<Card3, 'key' | 'card' | 'from'>, at: THREE.Vector3, turn: THREE.Quaternion): number => {
    if (c.place === 'hand') {
      const near = NEAR - (c.h ?? 0) * 0.012;
      before(c.x, c.y, at, near);
      turn.copy(seat.camera.quaternion).multiply(turnZ.setFromAxisAngle(Z, c.yaw ?? 0)).multiply(turnX.setFromAxisAngle(X, Math.PI / 2 - 0.05));
      if (!c.up) turn.multiply(turnR.setFromAxisAngle(Z, Math.PI));
      return scaleAt(c.size, near);
    }
    const stand = c.stand ?? 0;
    at.set(c.x, (c.h ?? 0) + 0.006 + (Math.sin(stand) * CARD_H * c.size) / 2, c.y);
    turn.setFromAxisAngle(Y, c.yaw ?? 0);
    if (stand) turn.multiply(turnX.setFromAxisAngle(X, stand));
    if (c.roll) turn.multiply(turnR.setFromAxisAngle(Y, c.roll));
    if (!c.up) turn.multiply(turnZ.setFromAxisAngle(Z, Math.PI));
    return c.size;
  };
  const same = (a: Card3, b: Card3) => a.place === b.place && Math.abs(a.x - b.x) < 0.002 && Math.abs(a.y - b.y) < 0.002 && (a.h ?? 0) === (b.h ?? 0) && (a.yaw ?? 0) === (b.yaw ?? 0) && (a.stand ?? 0) === (b.stand ?? 0) && a.up === b.up && a.size === b.size;

  const px = (g: THREE.Vector2) => ({ x: ((g.x + 1) / 2) * w, y: ((1 - g.y) / 2) * h });
  /** The card of my hand under a finger: the one that lies in front. */
  const handAt = (x: number, y: number): Body | null => {
    let best: Body | null = null;
    for (const b of order) {
      const g = b.goal;
      if (g.place !== 'hand') continue;
      const [dx, dy, a] = [x - g.x, y - g.y, g.yaw ?? 0];
      const u = dx * Math.cos(a) - dy * Math.sin(a);
      const v = dx * Math.sin(a) + dy * Math.cos(a);
      if (Math.abs(u) <= g.size / 2 + 2 && Math.abs(v) <= (g.size * CARD_H) / 2 + 8 && (!best || (g.h ?? 0) > (best.goal.h ?? 0))) best = b;
    }
    return best;
  };
  const caster = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  const floor = (g: THREE.Vector2): { x: number; z: number } | null => { caster.setFromCamera(g, seat.camera); return caster.ray.intersectPlane(ground, hit) ? { x: hit.x, z: hit.z } : null; };
  const tableAt = (p: { x: number; z: number }): Body | null => {
    let best: Body | null = null;
    for (const b of order) {
      const g = b.goal;
      if (g.place !== 'table' || !g.live) continue;
      const [dx, dz, a] = [p.x - g.x, p.z - g.y, g.yaw ?? 0];
      const u = dx * Math.cos(a) - dz * Math.sin(a);
      const v = dx * Math.sin(a) + dz * Math.cos(a);
      if (Math.abs(u) <= g.size * 0.56 && Math.abs(v) <= g.size * CARD_H * 0.56 && (!best || (g.h ?? 0) >= (best.goal.h ?? 0))) best = b;
    }
    return best;
  };

  const o = new THREE.Object3D();
  const goalAt = new THREE.Vector3();
  const stood = new THREE.Vector3();
  const goalTurn = new THREE.Quaternion();
  const color = new THREE.Color();
  const lean = new THREE.Quaternion();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const project = () => {
    const at: Record<string, { x: number; y: number }> = {};
    for (const [k, p] of Object.entries(points)) { hit.set(p.x, p.y, p.z).project(seat.camera); at[k] = { x: Math.round(((hit.x + 1) / 2) * w), y: Math.round(((1 - hit.y) / 2) * h) }; }
    return at;
  };

  return {
    scene, camera: seat.camera, orbit: seat.orbit,
    resize(a, b) { [w, h] = [a, b]; seat.resize(a, b); dirty = true; },
    pad(a, b) { seat.pad(a, b); dirty = true; },
    frame(corners, target) { seat.corners = [...corners]; seat.target = target; dirty = true; },
    view(kind) { seat.orbit.home({ yaw: 0, pitch: kind === 'top' ? Math.PI / 2 - 0.001 : kind === 'low' ? 0.74 : (style.pitch ?? 1.02), zoom: 1 }); dirty = true; },
    anchor(p) { points = p; told = ''; dirty = true; },
    burst(x, z, tint, strong) { if (!style.motion) return; sparks.burst(x, 0.3, z, tint, strong ? 46 : 18, strong ? 4.2 : 2.4); if (strong) seat.shake = 1; dirty = true; },
    finale() { confetti.burst(seat.target.x, 1.6, seat.target.z, 0.16, 9); dirty = true; },
    show(list, opts = {}) {
      dirty = true;
      const keep = new Set<string>();
      order = list.slice(0, N).map((c) => {
        keep.add(c.key);
        const old = bodies.get(c.key);
        const flies = style.motion && !opts.fresh;
        if (!old) {
          const b: Body = { key: c.key, goal: c, at: new THREE.Vector3(), turn: new THREE.Quaternion(), size: 1, fly: null };
          b.size = aim(c.from && flies ? c.from : c, b.at, b.turn);
          if (c.from && flies) b.fly = { at: b.at.clone(), turn: b.turn.clone(), size: b.size, t: 0, wait: (c.delay ?? 0) / 1000, time: opts.time ?? 0.36, arc: c.arc ?? 0.5, hidden: (c.delay ?? 0) > 0 };
          bodies.set(c.key, b);
          return b;
        }
        const moved = !same(old.goal, c);
        const far = old.goal.place !== c.place || old.goal.up !== c.up || (c.place === 'table' && Math.hypot(old.goal.x - c.x, old.goal.y - c.y) > 0.6) || c.arc !== undefined;
        old.goal = c;
        // Small changes (the hand closes up, a pile settles) are glided to; a real move is a flight.
        if (moved && far && flies && held?.body !== old) old.fly = { at: old.at.clone(), turn: old.turn.clone(), size: old.size, t: 0, wait: (c.delay ?? 0) / 1000, time: opts.time ?? 0.36, arc: c.arc ?? (c.place === 'table' ? 0.35 : 0.2), hidden: false };
        else if (moved && !flies) { old.fly = null; old.size = aim(c, old.at, old.turn); }
        return old;
      });
      for (const [key, b] of bodies) if (!keep.has(key)) { bodies.delete(key); if (held?.body === b) held = null; }
    },
    tap(g) {
      const p = px(g);
      const mine = handAt(p.x, p.y);
      if (mine) { if (mine.goal.live) on.tap(mine.key); return; }
      const f = floor(g);
      if (!f) return;
      const lying = tableAt(f);
      if (lying) on.tap(lying.key); else on.table?.(f.x, f.z);
    },
    grab: {
      start(g) {
        const p = px(g);
        const b = handAt(p.x, p.y);
        if (!b) return false;
        if (!b.goal.live) return true;
        held = { body: b, x: p.x, y: p.y, dx: 0 };
        b.fly = null;
        dirty = true;
        on.carry?.(b.key, p.x, p.y);
        return true;
      },
      move(g) { if (!held) return; const p = px(g); held.dx = p.x - held.x; held.x = p.x; held.y = p.y; dirty = true; on.carry?.(held.body.key, p.x, p.y); },
      end(g, v) {
        const was = held;
        held = null;
        dirty = true;
        if (!was) return;
        const p = px(g);
        const top = was.body.goal.y - was.body.goal.size * CARD_H;
        const b = was.body;
        // From the finger to wherever the game puts it.
        if (style.motion) b.fly = { at: b.at.clone(), turn: b.turn.clone(), size: b.size, t: 0, wait: 0, time: 0.24, arc: 0.05, hidden: false };
        on.drop(b.key, { x: p.x, y: p.y, out: p.y < top || v.y < -700, world: floor(g) });
      },
    },
    update(dt) {
      time += dt;
      let more = dirty;
      dirty = false;
      more = confetti.step(dt, 6) || more;
      more = sparks.step(dt) || more;
      const settling = seat.place(dt);
      const moved = settling || seat.camera.position.distanceToSquared(stood) > 1e-8;
      stood.copy(seat.camera.position);
      more = moved || more;
      const chase = 1 - Math.exp(-dt * 15);
      const beat = style.motion ? 0.5 + 0.5 * Math.sin(time * 4.6) : 0.7;
      let n = 0;
      let lit = 0;
      for (const b of order) {
        const g = b.goal;
        const size = aim(g, goalAt, goalTurn);
        let bent = g.place === 'hand' ? 0.05 : g.stand ? 0.06 : 0;
        let high = 0;
        if (held?.body === b) {
          before(held.x, held.y - g.size * 0.35, goalAt, NEAR - 0.6);
          goalTurn.multiply(lean.setFromAxisAngle(Y, -Math.max(-0.5, Math.min(0.5, held.dx * 0.04))));
          held.dx *= 0.86;
          b.at.lerp(goalAt, style.motion ? 0.55 : 1);
          b.turn.slerp(goalTurn, chase);
          b.size += (scaleAt(g.size * 1.12, NEAR - 0.6) - b.size) * chase;
          bent = 0.12;
          more = true;
        } else if (b.fly) {
          more = true;
          const f = b.fly;
          if (f.wait > 0) { f.wait -= dt; if (f.hidden) continue; } else {
            f.hidden = false;
            f.t = Math.min(1, f.t + dt / f.time);
            const k = 1 - (1 - f.t) ** 2.4;
            b.at.lerpVectors(f.at, goalAt, k);
            high = Math.sin(Math.PI * Math.min(1, f.t * 1.05)) * f.arc;
            b.at.y += Math.max(0, high);
            b.turn.slerpQuaternions(f.turn, goalTurn, f.t * f.t * (3 - 2 * f.t));
            b.size = f.size + (size - f.size) * k;
            bent += Math.sin(Math.PI * f.t) * 0.22 * Math.min(1, f.arc + 0.35);
            if (f.t >= 1) { b.fly = null; if (g.land) on.land?.(0.55 + 0.45 * chance(b.key), b.key); }
          }
        } else {
          const gap = b.at.distanceToSquared(goalAt) + Math.abs(b.size - size) * 0.02;
          if (gap > 1e-6) more = true;
          if (g.place === 'hand' && moved && gap < 1e-3) { b.at.copy(goalAt); b.turn.copy(goalTurn); } else {
            const k = style.motion ? Math.max(chase, moved && g.place === 'hand' ? 0.6 : 0) : 1;
            b.at.lerp(goalAt, k);
            if (b.turn.angleTo(goalTurn) > 0.002) { more = true; b.turn.slerp(goalTurn, k); }
            b.size += (size - b.size) * k;
          }
        }
        o.position.copy(b.at);
        o.quaternion.copy(b.turn);
        o.scale.setScalar(b.size);
        o.updateMatrix();
        cards.setMatrixAt(n, o.matrix);
        cards.setColorAt(n, color.setScalar(g.dim ? 0.32 : 1));
        cell.setX(n, g.card);
        bend.setX(n, bent);
        if (g.place === 'table' && !g.bare) {
          const base = g.stand ? 0 : (g.h ?? 0);
          const lift = Math.max(0, b.at.y - base - 0.006 - (g.stand ? Math.sin(g.stand) * CARD_H * g.size * 0.5 : 0));
          const grow = 1.2 + Math.min(1.2, lift) * 0.5;
          o.position.set(b.at.x + 0.035 + lift * 0.2, base + 0.003, b.at.z + 0.04 + lift * 0.12);
          o.quaternion.setFromAxisAngle(Y, g.yaw ?? 0);
          o.scale.set(b.size * grow, 1, b.size * CARD_H * (g.stand ? 0.42 : 1) * grow);
          if (g.stand) { o.position.x = b.at.x + 0.05; o.position.z = b.at.z + 0.05; }
          o.updateMatrix();
          shade.setMatrixAt(n, lift > 1.4 ? zero : o.matrix);
        } else shade.setMatrixAt(n, zero);
        if (g.glow && !b.fly) {
          more = more || style.motion;
          o.position.copy(b.at);
          o.quaternion.copy(b.turn);
          if (!g.up) o.quaternion.multiply(turnZ.setFromAxisAngle(Z, Math.PI));
          o.translateY(-0.012 * b.size);
          o.scale.set(b.size * (1.42 + beat * 0.1), 1, b.size * (CARD_H + 0.42 + beat * 0.1));
          o.updateMatrix();
          halo.setMatrixAt(lit, o.matrix);
          halo.setColorAt(lit, color.set(g.glow));
          lit += 1;
        }
        n += 1;
      }
      cards.count = shade.count = n;
      halo.count = lit;
      cell.needsUpdate = bend.needsUpdate = true;
      for (const m of [cards, shade, halo]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      // Names belong to places on the table: told once the camera stands still.
      if (moved) { if (quiet && told) { on.anchors?.(null); told = ''; } quiet = false; } else {
        quiet = true;
        const at = project();
        const text = JSON.stringify(at);
        if (text !== told) { told = text; on.anchors?.(at); }
      }
      return more;
    },
    dispose() {
      room.dispose();
      faces.dispose();
      backs.dispose();
      disposeScene(scene);
    },
  };
}
