import * as THREE from 'three';

import { BURN, EYE, FLY, HZ, LANE, REST, TAIL, WALL, frontZ, lasts, type Drake } from '../engine/drakes';
import { TILE, nestEdge, nestMid, rowZ, tileX } from '../engine/course';

import type { Way } from './way';
import { REST_POSE, type Dragon, type Pose } from './dragon';
import type { Blaze, Fire } from './fire';

const STRAIGHT: Way = { point: (v) => v, turn: () => 0, lift: () => 0, glsl: '' };
/** How large a dragon is against its model. */
export const SIZE = 1.3;

/**
 * Where a dragon flies and what its fire does, from the few numbers the server tells of an attack: it dives while the glass reddens, strikes exactly along
 * the line the rules use, and circles under the crater's mouth in between.
 */
export function createFlight(dragon: Dragon, fire: Fire, index: number, rows: number, way: Way = STRAIGHT, own_: { size: number; tail: boolean } = { size: SIZE, tail: true }) {
  /** In the tower there is less room towards the wall. */
  const room = way === STRAIGHT ? 99 : 6.4;
  const at = new THREE.Vector3(index ? -12 : Math.min(room, 12), 12, nestMid(rows) - 8);
  const want = new THREE.Vector3();
  const speed = new THREE.Vector3();
  const to = new THREE.Vector3();
  const edge = nestEdge(rows);
  const middle = nestMid(rows);
  const blaze: Blaze = { x: 0, z: 0, hx: 1, hz: 1, head: 0, run: 0, power: 0 };
  const breath = { from: dragon.mouth, to: new THREE.Vector3(), power: 0 };
  const pose: Pose = { ...REST_POSE };
  let yaw = 0;
  let bank = 0;
  let round = index * 3.1;
  let own = 0;
  let kind: number = REST;
  let known = -1;
  dragon.root.scale.setScalar(own_.size);
  return {
    at,
    /** Returns how much its fire lights the crater, 0..1. `wide` = 0 on an upright screen, 1 on a long one: there it circles lower, or nobody would see it. */
    update(dt: number, time: number, d: Drake | null, wide: number): number {
      dragon.root.visible = !!d;
      if (!d) { fire.update(time, null, null); return 0; }
      // the numbers come fifteen times a second; between them the attack goes on by itself
      if (d.t !== known || d.kind !== kind) { known = d.t; own = Math.abs(own - d.t) > 4 || d.kind !== kind ? d.t : Math.max(d.t, Math.min(own, d.t + 3)); kind = d.kind; } else own += dt * HZ;
      Object.assign(pose, REST_POSE);
      pose.beat = 0.85;
      blaze.power = 0; breath.power = 0;
      let face = 0;
      let quick = 2.2;
      let flash = 0;
      const hit = own - d.warn;
      const soon = Math.min(1, own / Math.max(1, d.warn));
      if (d.kind === REST) {
        round += dt * 0.42;
        // a large eight behind and above the nest, always somewhere in the picture
        want.set(Math.sin(round) * (13 + wide * 3), 10.5 - wide * 4.6 + Math.sin(round * 1.7 + index) * (2.0 - wide * 0.7) + index * 1.5, middle - 9 + Math.sin(round * 2) * 4.5);
        face = Math.atan2(Math.cos(round) * 13, Math.cos(round * 2) * 9);
        // in the tower it flies through the open middle, over the heads of those who climb
        if (!own_.tail) { const k = 0.5 + Math.sin(round * 0.55 + index * 1.7) * 0.42; want.set(-7.4 + Math.sin(round * 1.3) * 1.6, 5.2 + Math.sin(round * 1.7 + index) * 1.2 + wide * 0.4, edge * k); face = Math.cos(round * 0.55 + index * 1.7) > 0 ? Math.PI : 0; }
        // it looks at the people
        pose.turn = THREE.MathUtils.clamp(wrap(Math.atan2(-at.x, -at.z - 8) - yaw), -1.1, 1.1);
        pose.nod = 0.25;
        quick = 1.6;
      } else if (d.kind === LANE) {
        const x = tileX(d.a);
        const z = hit < 0 ? edge - 11 : frontZ(LANE, hit, rows) - 7.5;
        want.set(x, hit < 0 ? 8.6 - soon * 1.4 : 7.2 + Math.max(0, z + 3) * 0.55, z);
        const burn = frontZ(LANE, hit, rows);
        const run = (FLY.lane * BURN.lane) / HZ;
        if (hit >= 0 && hit < lasts(LANE, rows)) {
          Object.assign(blaze, { x, z: edge / 2, hx: TILE.w / 2 + 0.05, hz: -edge / 2 + 0.2, head: burn, run, power: 1 });
          breath.to.set(x, 0.1, Math.min(0.4, burn));
          breath.power = burn < 0.8 ? 1 : 0;
          flash = 0.8;
        }
        quick = hit < 0 ? 3.2 : 9;
        pose.beat = hit < 0 ? 1.5 : 0.9; pose.reach = hit < 0 ? 1 : 0.55; pose.nod = 0.95;
        pose.jaw = hit < 0 ? soon * 0.7 : breath.power;
      } else if (d.kind === WALL) {
        const z = (rowZ(d.a) + rowZ(d.a + 1)) / 2;
        want.set(d.side * (10.2 - soon * 1.2), 3.6, z);
        face = -d.side * (Math.PI / 2);
        breath.to.set(-d.side * 3.2, 0.2, z);
        if (hit >= 0 && hit < BURN.wall) {
          Object.assign(blaze, { x: 0, z, hx: TILE.stepX + TILE.w / 2 + 0.1, hz: TILE.stepZ / 2 + TILE.d / 2, head: 0, run: 0, power: Math.min(1, hit / 4, (BURN.wall - hit) / 6) });
          breath.power = blaze.power; flash = blaze.power;
        }
        quick = 3.4; pose.beat = 1.7; pose.nod = 0.45; pose.jaw = hit < 0 ? soon * 0.75 : 1; pose.turn = Math.sin(time * 5) * 0.12 * breath.power;
      } else if (d.kind === EYE) {
        const x = d.a * 2.3;
        want.set(d.a * 10.4, 5.2, middle + 0.8);
        face = -d.a * (Math.PI / 2);
        breath.to.set(x, 0.1, middle);
        if (!own_.tail && hit >= 0) flash = Math.max(0, 1 - hit / 20);
        if (own_.tail && hit >= 0 && hit < BURN.nest) {
          Object.assign(blaze, { x, z: middle + 0.3, hx: 2.1, hz: 4.0, head: 0, run: 0, power: Math.min(1, hit / 4, (BURN.nest - hit) / 6) });
          breath.power = blaze.power; flash = blaze.power;
        }
        quick = 3.4; pose.beat = 1.7; pose.nod = 0.75; pose.jaw = hit < 0 ? soon * 0.75 : 1; pose.turn = Math.sin(time * 4) * 0.22 * breath.power;
      } else if (d.kind === TAIL) {
        // it flies beside the bridge and draws its tail across: the tail lies where the rules say
        const z = hit < 0 ? edge - 1.5 : frontZ(TAIL, hit, rows);
        want.set(d.side * 6.9, hit < 0 ? 1.5 + (1 - soon) * 4 : 1.15 + Math.max(0, z) * 0.9, z + 3.0);
        quick = hit < 0 ? 3.4 : 12;
        pose.beat = 1.25; pose.reach = 0.5; pose.curl = d.side * 1.62 * (hit < 0 ? soon * soon : z > 1 ? Math.max(0, 1 - (z - 1) * 0.6) : 1); pose.long = 1 + 0.42 * soon; pose.hang = -0.05;
        pose.turn = d.side * -0.35; pose.jaw = hit < 0 ? soon * 0.5 : 0.35;
        // the owl has no tail to draw over the gears: it comes itself, low, with both wings spread
        if (!own_.tail) { want.set(0, hit < 0 ? 4.5 - soon * 2.6 : 0.95 + Math.max(0, z + 1) * 1.6, z - 0.4); pose.turn = 0; pose.nod = 0.2; if (hit < 0) pose.curl = soon * 0.4; }
      }
      want.x = Math.min(want.x, room);
      // it follows its line without lagging behind it
      if (quick > 8) speed.copy(want).sub(to).divideScalar(Math.max(dt, 1e-3)); else speed.set(0, 0, 0);
      if (speed.lengthSq() > 900) speed.set(0, 0, 0);
      to.copy(want);
      const k = 1 - Math.exp(-dt * quick);
      const [bx, bz] = [at.x, at.z];
      at.addScaledVector(speed, dt).addScaledVector(want.sub(at), k);
      const [mx, mz] = [(at.x - bx) / Math.max(dt, 1e-3), (at.z - bz) / Math.max(dt, 1e-3)];
      // far from its place it looks where it flies
      const off = Math.hypot(to.x - at.x, to.z - at.z);
      const aim = d.kind !== REST && d.kind !== LANE && off > 7 && Math.hypot(mx, mz) > 3 ? Math.atan2(mx, mz) : face;
      const turn = wrap(aim - yaw);
      yaw += THREE.MathUtils.clamp(turn, -1, 1) * Math.min(1, dt * 3.4);
      bank += (THREE.MathUtils.clamp(-turn * 0.55, -0.6, 0.6) - bank) * Math.min(1, dt * 3);
      dragon.root.position.copy(at); dragon.root.position.y += way.lift(at.z); way.point(dragon.root.position);
      breath.to.y += way.lift(breath.to.z); way.point(breath.to);
      dragon.root.rotation.set(d.kind === LANE && hit >= 0 ? 0.1 : -0.04, yaw + way.turn(at.z), -bank, 'YXZ'); // i18n-ignore: order of the axes
      dragon.update(dt, pose);
      dragon.heat(d.kind === REST || d.kind === TAIL ? 0 : hit < 0 ? soon : breath.power);
      fire.update(time, blaze, breath);
      return flash;
    },
    /** What the glass has to show: 0 = nothing, up to 1 = now. */
    soon(d: Drake | null): number { return !d || d.kind === REST || d.kind === TAIL || d.t >= d.warn + 6 ? 0 : Math.max(0.12, Math.min(1, d.t / d.warn)); },
  };
}
function wrap(a: number): number { const b = (a + Math.PI) % (Math.PI * 2); return (b < 0 ? b + Math.PI * 2 : b) - Math.PI; }
export type Flight = ReturnType<typeof createFlight>;
