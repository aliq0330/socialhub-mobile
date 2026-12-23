import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { loadPicture } from '../../../kit/stage/assets';
import { createConfetti } from '../../../kit/stage/confetti';
import { makeFinish } from '../../../kit/stage/finish';
import { lightRoom } from '../../../kit/stage/room';
import { createSeatCamera } from '../../../kit/stage/seatCamera';
import { createSparks } from '../../../kit/stage/sparks';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { createShadows, disposeScene } from '../../../kit/stage/studio';
import { createRoundTable } from '../../../kit/stage/table';
import { TILES, isDouble, type EndSide, type Laid } from '../engine/engine';
import { GLOWING, TILE_LOOKS } from '../skins';

import { RACK_AWAY, bounds, handSpots, layout, still, type HandSpot, type Placed, type StillSpot } from './layout';

 
const MARBLE = require('../../../../../../assets/games/textures/marble.jpg') as number;
const ROSETTE = require('../../../../../../assets/games/ornaments/rosette.png') as number;

export interface DominoScene extends StageScene {
  /** The chain, my hand, what I may play now, and the tile that lies ready. */
  show(o: { chain: readonly Laid[]; hand: readonly number[]; may: readonly number[]; chosen: number | null; ends: readonly EndSide[]; /** How many tiles the others hold, and the stock. */ racks: readonly number[]; stock: number; fresh: boolean }): void;
  /** Where the next tile of the chain comes from: my hand (null), or one of the others. */
  from(rack: number | null): void;
  /** One of the others takes a tile from the stock. */
  drawn(rack: number): void;
  /** The strip my tiles lie in, points from the top. */
  tray(top: number, high: number): void;
  seat(view: string): void;
  pad(top: number, bottom: number): void;
  finale(): void;
}
export interface DominoStyle { room: string; table: string; tiles: string; motion: boolean }
export interface DominoEvents { tile(tile: number, dragged: boolean): void; end(side: EndSide): void; drop(tile: number, side: EndSide | null): void; land(kind: 'lay' | 'take', strength: number): void }

const THICK = 0.36;
const TABLE = 0;
/** How far before my eyes my own tiles stand. */
const NEAR = 5;

interface Piece {
  tile: number;
  at: THREE.Vector3;
  turn: THREE.Quaternion;
  size: number;
  place: 'chain' | 'hand' | 'away';
  spot: Placed | null;
  index: number;
  fly: { at: THREE.Vector3; turn: THREE.Quaternion; size: number; t: number; wait: number; time: number; high: number; land?: () => void } | null;
}

export async function buildDomino(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: DominoStyle, on: DominoEvents): Promise<DominoScene> {
  const scene = new THREE.Scene();
  const look = TILE_LOOKS[style.tiles] ?? TILE_LOOKS.ivory!;
  const [room, table, marble, rosette] = await Promise.all([lightRoom(renderer, scene, style.room, { reflections: quality.reflections, front: 0.9 }), createRoundTable(style.table, 10.5, TABLE), loadPicture(MARBLE, { repeat: 1 }), loadPicture(ROSETTE, { color: false })]);
  scene.add(table);
  const N = 36;
  const o = new THREE.Object3D();

  // A tile: rounded block with a dark back, a line, a brass pin and hollow pips drawn by the shader, so they are sharp at any size.
  const block = new RoundedBoxGeometry(0.97, THICK, 1.97, Math.max(2, Math.round(4 * quality.detail)), 0.085);
  const paint = new Float32Array(block.attributes.position!.count * 3);
  const face = new THREE.Color('#FFFFFF');
  const rear = new THREE.Color(look.back).multiply(new THREE.Color(1 / Math.max(0.05, new THREE.Color(look.face.color).r), 1 / Math.max(0.05, new THREE.Color(look.face.color).g), 1 / Math.max(0.05, new THREE.Color(look.face.color).b)));
  for (let i = 0; i < block.attributes.position!.count; i += 1) { const c = block.attributes.position!.getY(i) < -0.05 ? rear : face; paint.set([c.r, c.g, c.b], i * 3); }
  block.setAttribute('color', new THREE.BufferAttribute(paint, 3));
  const bodyMat = makeFinish(look.face, { map: marble, env: 1.05 });
  bodyMat.vertexColors = true;
  const bodies = new THREE.InstancedMesh(block, bodyMat, N);
  const top = new THREE.PlaneGeometry(0.86, 1.86).rotateX(-Math.PI / 2).translate(0, THICK / 2 + 0.002, 0);
  const pips = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2);
  pips.setUsage(THREE.DynamicDrawUsage);
  top.setAttribute('pips', pips);
  const ink = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.32, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const colors = Array.from({ length: 6 }, (_, i) => new THREE.Color(look.pips[i % look.pips.length]!));
  const glow = GLOWING.has(style.tiles) ? 1.4 : 0;
  ink.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { inks: { value: colors }, seam: { value: new THREE.Color(look.line) }, shine: { value: glow } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 pips; varying vec2 vPips; varying vec2 vAt; varying vec3 vAcross; varying vec3 vAlong;') // i18n-ignore: shader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPips = pips; vAt = position.xz; mat3 way = mat3(modelViewMatrix) * mat3(instanceMatrix); vAcross = way * vec3(1.0, 0.0, 0.0); vAlong = way * vec3(0.0, 0.0, 1.0);'); // i18n-ignore: shader
    s.fragmentShader = s.fragmentShader
      // i18n-ignore: shader
      .replace('#include <common>', `#include <common>
        uniform vec3 inks[6]; uniform vec3 seam; uniform float shine;
        varying vec2 vPips; varying vec2 vAt; varying vec3 vAcross; varying vec3 vAlong;
        vec2 dent; float pinned;
        float hole(vec2 p, vec2 c, float r) { vec2 d = p - c; float l = length(d); float w = fwidth(l) + 0.004; float k = 1.0 - smoothstep(r - w, r + w, l); if (k > 0.0) dent = d / r; return k; }
        float number(vec2 p, float n) {
          float r = 0.098; float s = 0.255; float k = 0.0;
          if (mod(n, 2.0) > 0.5) k = max(k, hole(p, vec2(0.0), r));
          if (n > 1.5) { k = max(k, hole(p, vec2(-s, -s), r)); k = max(k, hole(p, vec2(s, s), r)); }
          if (n > 3.5) { k = max(k, hole(p, vec2(s, -s), r)); k = max(k, hole(p, vec2(-s, s), r)); }
          if (n > 5.5) { k = max(k, hole(p, vec2(-s, 0.0), r)); k = max(k, hole(p, vec2(s, 0.0), r)); }
          return k;
        }`)
      // i18n-ignore: shader
      .replace('#include <color_fragment>', `#include <color_fragment>
        dent = vec2(0.0);
        float n = floor((vAt.y < 0.0 ? vPips.x : vPips.y) + 0.5);
        float ink = number(vec2(vAt.x, abs(vAt.y) - 0.49), n);
        vec3 c = inks[int(clamp(n - 1.0, 0.0, 5.0))];
        float w = fwidth(vAt.y) + 0.004;
        float bar = (1.0 - smoothstep(0.012 - w * 0.5, 0.012 + w, abs(vAt.y))) * step(abs(vAt.x), 0.36);
        pinned = hole(vAt, vec2(0.0), 0.062);
        if (pinned <= 0.0 && ink <= 0.0) dent = vec2(0.0);
        diffuseColor = vec4(mix(mix(seam, c, step(0.001, ink)), seam, step(0.001, pinned)), max(max(ink, bar), pinned));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (pinned > 0.0) roughnessFactor = 0.22;') // i18n-ignore: shader
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (pinned > 0.0) metalnessFactor = 1.0;') // i18n-ignore: shader
      // A hollow leans inwards, the pin outwards. i18n-ignore: shader
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (normalize(vAcross) * dent.x + normalize(vAlong) * dent.y) * (pinned > 0.0 ? 0.8 : -0.75));') // i18n-ignore: shader
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * shine;'); // i18n-ignore: shader
  };
  const faces = new THREE.InstancedMesh(top, ink, N);
  const back = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.7, 0.7).rotateX(Math.PI / 2).translate(0, -THICK / 2 - 0.002, 0), new THREE.MeshStandardMaterial({ color: look.ink, metalness: 0.9, roughness: 0.28, alphaMap: rosette, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), N);
  for (const m of [bodies, faces, back]) { m.frustumCulled = false; scene.add(m); }
  faces.renderOrder = back.renderOrder = 2;
  const shadows = createShadows(N, 0.8);
  scene.add(shadows.mesh);

  // Places the ready tile may go to.
  const ghosts = new THREE.InstancedMesh(new RoundedBoxGeometry(1.02, 0.1, 2.02, 2, 0.05), new THREE.MeshBasicMaterial({ color: '#8FF0FF', transparent: true, opacity: 0.6, depthWrite: false }), 2);
  ghosts.frustumCulled = false;
  scene.add(ghosts);
  const confetti = createConfetti([look.face.color, look.back, look.pips[0]!, '#FFD25A']);
  const sparks = createSparks();
  scene.add(confetti.mesh, sparks.mesh);

  const seat = createSeatCamera({ corners: [], pitch: 0.88, limits: { pitchMin: 0.4, pitchMax: Math.PI / 2 - 0.001, zoomMin: 0.45 }, intro: style.motion });
  const pieces = new Map<number, Piece>();
  let extra: Piece[] = [];
  let state: Parameters<DominoScene['show']>[0] = { chain: [], hand: [], may: [], chosen: null, ends: [], racks: [], stock: 0, fresh: false };
  let goals: { side: EndSide; at: Placed }[] = [];
  let source: number | null = null;
  let rest: ReturnType<typeof still> = { racks: [], stock: [] };
  /** The tiles nobody sees, gliding to their places. */
  const calm: { at: THREE.Vector3; size: number; spot: StillSpot }[] = [];
  const upright = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + 0.16, 0, 0));
  const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, 0, 0));
  let [w, h] = [390, 800];
  let strip = { top: 600, high: 110 };
  let held: { piece: Piece; x: number; y: number } | null = null;
  let time = 0;
  let dirty = true;
  const limit = () => (w > h * 0.9 ? 7 : 4);
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  /** The middle of the tiles of one of the others; and the top of the stock. */
  const away = (rack: number) => { const r = rest.racks[rack] ?? []; const m = r[Math.floor(r.length / 2)]; return m ? new THREE.Vector3(m.x, 1.2, m.z) : new THREE.Vector3(seat.target.x, 1.4, seat.target.z - 6); };
  const heap = () => { const m = rest.stock.at(-1); return m ? new THREE.Vector3(m.x, m.y + 0.3, m.z) : new THREE.Vector3(seat.target.x, 0.6, seat.target.z); };

  const ray = new THREE.Vector3();
  const gaze = new THREE.Vector3();
  /** A point of the screen, NEAR before the camera; and the size of one point there. */
  const before = (x: number, y: number, out: THREE.Vector3, near = NEAR): THREE.Vector3 => {
    ray.set((x / w) * 2 - 1, 1 - (y / h) * 2, 0.5).unproject(seat.camera).sub(seat.camera.position).normalize();
    seat.camera.getWorldDirection(gaze);
    return out.copy(seat.camera.position).addScaledVector(ray, near / Math.max(0.2, ray.dot(gaze)));
  };
  const scaleAt = (px: number, near = NEAR) => (px * 2 * near * Math.tan((seat.camera.fov * Math.PI) / 360)) / h;
  const rested: Piece = { tile: -1, at: new THREE.Vector3(), turn: new THREE.Quaternion(), size: 1, place: 'away', spot: null, index: 0, fly: null };
  const stand = new THREE.Quaternion();
  const lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.12, 0, 0));
  let spots: HandSpot[] = [];
  const chainTurn = (p: Placed) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw);
  const goalOf = (p: Piece): { at: THREE.Vector3; turn: THREE.Quaternion; size: number } => {
    if (p.place === 'chain' && p.spot) return { at: new THREE.Vector3(p.spot.x, TABLE + THICK / 2, p.spot.z), turn: chainTurn(p.spot), size: 1 };
    const s = spots[p.index] ?? { x: w / 2, y: h, w: 40 };
    const may = state.may.includes(p.tile);
    const up = p.tile === state.chosen ? 14 + (style.motion ? Math.sin(time * 5) * 2 : 0) : may ? 5 : 0;
    return { at: before(s.x, s.y - up, new THREE.Vector3()), turn: stand.clone(), size: scaleAt(s.w) * (p.tile === state.chosen ? 1.08 : 1) };
  };
  const refit = () => {
    const b = bounds([...layout(state.chain, limit()), ...goals.map((g) => g.at)], w > h * 0.9 ? 5 : 3.2);
    rest = still(state.racks, state.stock, b, THICK);
    const others = state.racks.length > 0;
    const far = b.far - (others ? RACK_AWAY + 0.4 : 0.35);
    seat.target.x = (b.left + b.right) / 2;
    seat.target.z = (b.near + far) / 2;
    seat.corners = [[b.left - 0.35, 0, b.near + 0.35], [b.right + 0.35, 0, b.near + 0.35], [b.left - 0.35, others ? 1.6 : 0, far], [b.right + 0.35, others ? 1.6 : 0, far]].map(([x, y, z]) => ({ x: x!, y: y!, z: z! }));
    [...rest.racks.flat(), ...rest.stock].forEach((spot, i) => { const c = calm[i]; if (c && !state.fresh) c.spot = spot; else calm[i] = { at: new THREE.Vector3(spot.x, spot.y, spot.z), size: spot.size, spot }; });
    calm.length = rest.racks.flat().length + rest.stock.length;
  };
  refit();
  const glassToPx = (g: THREE.Vector2) => ({ x: ((g.x + 1) / 2) * w, y: ((1 - g.y) / 2) * h });
  const handAt = (g: THREE.Vector2): number | null => {
    const p = glassToPx(g);
    const i = spots.findIndex((s) => Math.abs(p.x - s.x) <= s.w / 2 + 3 && Math.abs(p.y - s.y) <= s.w + 8);
    return i < 0 ? null : (state.hand[i] ?? null);
  };
  const caster = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const point = new THREE.Vector3();
  /** The free end nearest to a point of the screen. */
  const endAt = (g: THREE.Vector2, most: number): EndSide | null => {
    caster.setFromCamera(g, seat.camera);
    if (!caster.ray.intersectPlane(ground, point)) return null;
    const near = goals.map((x) => ({ side: x.side, d: Math.hypot(x.at.x - point.x, x.at.z - point.z) })).sort((a, b) => a.d - b.d)[0];
    return near && near.d <= most ? near.side : null;
  };

  return {
    scene, camera: seat.camera, orbit: seat.orbit,
    resize(a, b) { [w, h] = [a, b]; seat.resize(a, b); spots = handSpots(state.hand.length, w, strip.top, strip.high); refit(); dirty = true; },
    pad(a, b) { seat.pad(a, b); dirty = true; },
    tray(y, high) { strip = { top: y, high }; spots = handSpots(state.hand.length, w, y, high); dirty = true; },
    seat(view) { seat.orbit.home({ yaw: 0, pitch: view === 'top' ? Math.PI / 2 - 0.001 : view === 'low' ? 0.6 : 0.88, zoom: 1 }); dirty = true; },
    from(rack) { source = rack; },
    drawn(rack) {
      if (!style.motion) return;
      const p: Piece = { tile: -1, at: heap(), turn: flat.clone(), size: 0.8, place: 'away', spot: null, index: 0, fly: null };
      p.fly = { at: p.at.clone(), turn: p.turn.clone(), size: 0.9, t: 0, wait: 0, time: 0.55, high: 0.8 };
      p.spot = { tile: -1, x: rack, z: 0, yaw: 0, cross: false };
      extra.push(p);
      on.land('take', 0.4);
      dirty = true;
    },
    show(next) {
      dirty = true;
      const before_ = state;
      state = next;
      const list = layout(next.chain, limit());
      goals = [];
      if (next.chosen !== null || held) {
        const tile = next.chosen ?? held!.piece.tile;
        for (const side of next.ends) {
          const ends = next.chain.length === 0 ? null : side;
          const [a, b] = TILES[tile]!;
          const open = openEnd(next.chain, side);
          const all = layout([...next.chain, { tile, side: ends ?? 'r', out: a === open ? b : a }], limit());
          goals.push({ side, at: all.at(-1)! });
        }
      }
      spots = handSpots(next.hand.length, w, strip.top, strip.high);
      refit();
      const keep = new Set([...next.hand, ...next.chain.map((c) => c.tile)]);
      for (const [id] of pieces) if (!keep.has(id)) pieces.delete(id);
      list.forEach((spot, i) => {
        const old = pieces.get(spot.tile);
        if (old?.place === 'chain') { if (old.spot!.x !== spot.x || old.spot!.z !== spot.z || old.spot!.yaw !== spot.yaw) old.spot = spot; return; }
        const p: Piece = old ?? { tile: spot.tile, at: away(source ?? 0), turn: upright.clone(), size: 1, place: 'chain', spot, index: 0, fly: null };
        p.place = 'chain';
        p.spot = spot;
        const last = i === list.length - 1;
        if (style.motion && last && !next.fresh) {
          p.fly = { at: p.at.clone(), turn: p.turn.clone(), size: p.size, t: 0, wait: 0, time: old ? 0.3 : 0.48, high: old ? 0.6 : 1.1, land: () => {
            on.land('lay', isDouble(spot.tile) ? 1 : 0.75);
            seat.shake = Math.max(seat.shake, isDouble(spot.tile) ? 0.6 : 0.35);
            if (isDouble(spot.tile)) sparks.burst(spot.x, 0.35, spot.z, '#FFE0A0', 16, 2.2);
          } };
        } else p.fly = null;
        pieces.set(spot.tile, p);
      });
      const dealt = before_.hand.length === 0 && next.hand.length > 1;
      next.hand.forEach((tile, i) => {
        const old = pieces.get(tile);
        if (old) { old.place = 'hand'; old.index = i; return; }
        const p: Piece = { tile, at: dealt ? new THREE.Vector3(seat.target.x, 0.6, seat.target.z) : heap(), turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, i * 0.7, 0)), size: 0.9, place: 'hand', spot: null, index: i, fly: null };
        if (style.motion && !next.fresh) p.fly = { at: p.at.clone(), turn: p.turn.clone(), size: 0.9, t: 0, wait: dealt ? 0.12 + i * 0.09 : 0, time: 0.42, high: 0.5, land: () => on.land('take', 0.5) };
        pieces.set(tile, p);
      });
    },
    finale() { confetti.burst(seat.target.x, 1.6, seat.target.z, 0.16, 9); dirty = true; },
    tap(g) {
      const tile = handAt(g);
      if (tile !== null) { on.tile(tile, false); return; }
      const side = endAt(g, 2.2);
      if (side) on.end(side);
    },
    grab: {
      start(g) {
        const tile = handAt(g);
        if (tile === null || !state.may.includes(tile)) return false;
        const piece = pieces.get(tile);
        if (!piece || piece.fly) return false;
        held = { piece, ...glassToPx(g) };
        on.tile(tile, true);
        dirty = true;
        return true;
      },
      move(g) { if (held) { Object.assign(held, glassToPx(g)); dirty = true; } },
      end(g) {
        const hold = held;
        held = null;
        dirty = true;
        if (!hold) return;
        const p = glassToPx(g);
        const side = p.y < strip.top - 6 ? (state.chain.length === 0 ? 'r' : endAt(g, 99)) : null;
        on.drop(hold.piece.tile, side);
      },
    },
    update(dt) {
      time += dt;
      let more = dirty;
      dirty = false;
      more = confetti.step(dt, 6) || more;
      more = sparks.step(dt) || more;
      // My tiles hang on the camera: it goes first.
      const moved = seat.place(dt);
      more = moved || more;
      stand.copy(seat.camera.quaternion).multiply(lean);
      let n = 0;
      const mine = state.may.length > 0;
      const draw = (p: Piece, shade: number) => {
        if (n >= N) return;
        o.position.copy(p.at);
        o.quaternion.copy(p.turn);
        o.scale.setScalar(p.size);
        o.updateMatrix();
        bodies.setMatrixAt(n, o.matrix);
        bodies.setColorAt(n, tint.setScalar(shade));
        const known = p.tile >= 0;
        faces.setMatrixAt(n, known ? o.matrix : zero);
        if (known) pips.setXY(n, TILES[p.tile]![0], TILES[p.tile]![1]);
        back.setMatrixAt(n, o.matrix);
        if (p.place === 'chain') { const lift = Math.max(0, p.at.y - THICK / 2); const long = Math.abs(Math.sin(p.spot!.yaw)) > 0.5; shadows.set(n, p.at.x + 0.08, TABLE + 0.012, p.at.z + 0.1, long ? 0.78 : 1.35, lift * 0.5, long ? 1.75 : 0.58); } else shadows.hide(n);
        n += 1;
      };
      const chase = 1 - Math.exp(-dt * 14);
      for (const p of pieces.values()) {
        const g = goalOf(p);
        if (held?.piece === p) {
          before(held.x, held.y - 34, p.at, NEAR - 0.4);
          p.turn.slerp(stand, chase);
          p.size += (scaleAt(58, NEAR - 0.4) - p.size) * chase;
          more = true;
        } else if (p.fly) {
          more = true;
          const f = p.fly;
          if (f.wait > 0) { f.wait -= dt; if (f.wait > 0.05) { continue; } } else {
            f.t = Math.min(1, f.t + dt / f.time);
            const k = p.place === 'chain' ? f.t * f.t * (3 - 2 * f.t) : 1 - (1 - f.t) ** 3;
            p.at.lerpVectors(f.at, g.at, k);
            p.at.y += f.high * Math.sin(Math.PI * f.t);
            p.turn.slerpQuaternions(f.turn, g.turn, Math.min(1, k * 1.15));
            p.size = f.size + (g.size - f.size) * k;
            if (f.t >= 1) { p.fly = null; f.land?.(); }
          }
        } else if (p.place === 'chain') {
          if (p.at.distanceToSquared(g.at) > 1e-5) more = true;
          p.at.lerp(g.at, chase);
          p.turn.slerp(g.turn, chase);
          p.size = 1;
        } else {
          // Held to the glass while the camera moves; new places are glided to.
          const far = p.at.distanceToSquared(g.at) > 1e-5;
          if (far) more = true;
          if (moved && !far) p.at.copy(g.at); else p.at.lerp(g.at, Math.max(chase, moved ? 0.6 : 0));
          p.turn.copy(g.turn);
          p.size += (g.size - p.size) * chase;
          if (Math.abs(g.size - p.size) > 0.001) more = true;
        }
        draw(p, p.place === 'hand' && mine && !state.may.includes(p.tile) ? 0.42 : 1);
      }
      for (const c of calm) {
        const { spot } = c;
        const d = c.at.distanceToSquared(point.set(spot.x, spot.y, spot.z)) + Math.abs(c.size - spot.size) * 0.1;
        if (d > 1e-5) more = true;
        c.at.lerp(point, style.motion ? chase * 0.6 : 1);
        c.size += (spot.size - c.size) * (style.motion ? chase * 0.6 : 1);
        rested.at.copy(c.at);
        rested.turn.copy(spot.stands ? upright : flat);
        rested.size = c.size;
        draw(rested, 1);
        if (n <= N) shadows.set(n - 1, spot.stands ? c.at.x + 0.06 : c.at.x + 0.08, TABLE + 0.012, spot.stands ? c.at.z + 0.1 * c.size : c.at.z + 0.1, (spot.stands ? 0.5 : 0.86) * c.size, 0, spot.stands ? 1.5 : 0.9);
      }
      extra = extra.filter((p) => {
        const f = p.fly!;
        more = true;
        f.t = Math.min(1, f.t + dt / f.time);
        p.at.lerpVectors(f.at, away(p.spot!.x), f.t * f.t);
        p.at.y += f.high * Math.sin(Math.PI * f.t);
        draw(p, 1);
        return f.t < 1;
      });
      bodies.count = faces.count = back.count = n;
      for (let i = n; i < N; i += 1) shadows.hide(i);
      pips.needsUpdate = true;
      for (const m of [bodies, faces, back]) m.instanceMatrix.needsUpdate = true;
      if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
      const pulse = style.motion ? 0.5 + 0.5 * Math.sin(time * 5) : 0.8;
      for (let i = 0; i < 2; i += 1) {
        const g = goals[i];
        if (!g) { ghosts.setMatrixAt(i, zero); continue; }
        more = more || style.motion;
        o.position.set(g.at.x, 0.06, g.at.z);
        o.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), g.at.yaw);
        o.scale.setScalar(0.97 + pulse * 0.05);
        o.updateMatrix();
        ghosts.setMatrixAt(i, o.matrix);
      }
      (ghosts.material as THREE.MeshBasicMaterial).opacity = 0.35 + pulse * 0.4;
      ghosts.instanceMatrix.needsUpdate = true;
      return more;
    },
    dispose() {
      room.dispose();
      shadows.dispose();
      disposeScene(scene);
    },
  };
}
const tint = new THREE.Color();

/** The number at one end of the chain. */
export function openEnd(chain: readonly Laid[], side: EndSide): number | null {
  const first = chain[0];
  if (!first) return null;
  const last = chain.slice(1).filter((c) => c.side === side).at(-1);
  return last ? last.out : side === 'l' ? TILES[first.tile]![0] : TILES[first.tile]![1];
}
