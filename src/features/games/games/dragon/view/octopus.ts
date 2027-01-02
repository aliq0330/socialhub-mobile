import * as THREE from 'three';

import { nestEdge, nestMid, rowZ, tileX } from '../engine/course';
import { BURN, EYE, HZ, LANE, REST, TAIL, WALL, frontZ, lasts } from '../engine/drakes';

import type { Part } from './bake';
import { createEyes, createLimbs, hideOf, limb, near, wrap, type Guard, type Hide, type Limb } from './beast';

/** Length of the arm as built (`tools/games/dragon/worlds/kraken.py`). */
const LONG = 13;
export const SEA = -4;

/**
 * The kraken: its head comes up behind the wreck, its arms hang over the ribs of the ship and strike exactly where the rules say: along a column, across two
 * rows, on one half of the deck, or low along the whole way, to be jumped over. Both attackers of the last minute are arms of the same animal.
 */
export function createKraken(part: Part, hide: Hide, rows: number, air: THREE.Color, few: boolean): { group: THREE.Group; guards: [Guard, Guard] } {
  const group = new THREE.Group();
  const edge = nestEdge(rows);
  const middle = nestMid(rows);
  const head = new THREE.Group();
  head.name = 'kraken'; // i18n-ignore: name for the store's photographs
  const face = new THREE.Mesh(part.shape('head'), hideOf(part.picture, hide, air, { gain: 1.25, key: '#C8D8FF' }));
  const eyes = createEyes([[-1.16, 0.34, 2.12, 0.56], [1.16, 0.34, 2.12, 0.56]], hide.eye, [0.52, 0.17]);
  head.add(face, eyes.mesh);
  head.scale.setScalar(1.75);
  const home = edge - 15.5;
  head.position.set(0, SEA - 7, home);
  group.add(head);

  const strikes = [0, 1, 2, 3].map(limb);
  const idle = Array.from({ length: few ? 3 : 5 }, (_, i) => limb(4 + i));
  const limbs = createLimbs(part.shape('arm'), hideOf(part.picture, hide, air, { gain: 1.25, key: '#D0DCFF', bent: LONG }), [...strikes, ...idle]);
  group.add(limbs.mesh);
  for (const s of strikes) s.on = false;
  // the ones that only hang over the ship: [side, row, how far it leans]
  const hang = ([[-1, 1.5, 0.2], [1, 4.2, 0.7], [-1, rows - 1.6, 0.5], [1, rows + 0.6, 0.1], [-1, 4.8, 0.9]] as const).map(([s, r, k]) => ({ s, z: rowZ(r), k }));
  const want = [0, 1, 2, 3].map(() => new THREE.Vector3());
  /** Pulls a limb towards four points. */
  const lay = (l: Limb, dt: number, rate: number, p: readonly (readonly [number, number, number])[]) => {
    const fresh = !l.on;
    l.on = true;
    p.forEach(([x, y, z], i) => { want[i]!.set(x, y, z); if (fresh) l.p[i]!.set(x, SEA - 4, z); else l.p[i]!.lerp(want[i]!, 1 - Math.exp(-dt * (i === 0 ? 30 : rate))); });
  };
  const gone = (l: Limb, dt: number) => {
    if (!l.on) return;
    // back into the water the way it came
    l.p.forEach((v, i) => { v.y -= dt * (7 + i * 3.5); v.x += (l.p[0]!.x - v.x) * dt * 1.2; });
    if (l.p[3]!.y < SEA - 3 && l.p[2]!.y < SEA - 2) l.on = false;
  };
  let rage = 0;
  let yaw = 0;
  const clocks = [{ own: 0, known: -1, kind: REST }, { own: 0, known: -1, kind: REST }];
  const guard = (index: 0 | 1): Guard => {
    const at = new THREE.Vector3(0, 99, 99);
    const [one, two] = [strikes[index * 2]!, strikes[index * 2 + 1]!];
    const c = clocks[index]!;
    return {
      at,
      update(dt, time, d, wide, seen) {
        let flash = 0;
        if (d) {
          if (d.t !== c.known || d.kind !== c.kind) { c.known = d.t; c.own = Math.abs(c.own - d.t) > 4 || d.kind !== c.kind ? d.t : Math.max(d.t, Math.min(c.own, d.t + 3)); c.kind = d.kind; } else c.own += dt * HZ;
        }
        const kind = d?.kind ?? REST;
        const hit = d ? c.own - d.warn : -1;
        const soon = d ? Math.min(1, c.own / Math.max(1, d.warn)) : 0;
        const up = Math.min(1, soon * 2.2);
        const sway = Math.sin(time * 2.4 + index) * 0.7;
        one.wave = two.wave = 0.2; one.thick = two.thick = 1;
        if (kind === LANE) {
          const x = tileX(d!.a);
          if (hit < 0) lay(one, dt, 5, [[x, SEA - 2, edge - 0.3], [x, 3 * up, edge - 0.6], [x + sway * 0.4, 8.5 * up, edge + 0.6], [x + sway, 9.5 * up - 2 * (1 - up), edge + 3.4]]);
          else if (hit < lasts(LANE, rows) - (BURN.lane * 0.5)) { const z = Math.min(1.2, frontZ(LANE, hit, rows)); lay(one, dt, 26, [[x, SEA - 2, z - 9.5], [x, 1.8, z - 8.6], [x, 1.3, z - 3.6], [x, 0.38, z + 0.3]]); flash = 0.3; at.set(x, 0.5, z - 1); } else gone(one, dt);
          gone(two, dt);
        } else if (kind === WALL) {
          const s = d!.side;
          [one, two].forEach((l, i) => {
            const z = rowZ(d!.a + i);
            if (hit < 0) lay(l, dt, 5, [[s * 8.2, SEA - 2, z], [s * 8.8, 4 * up, z], [s * 7.0, 9 * up, z + sway * 0.3], [s * (4.2 + sway * 0.5), 10.5 * up - 2 * (1 - up), z + sway * 0.4]]);
            else if (hit < BURN.wall - 6) { lay(l, dt, 24, [[s * 8.0, SEA - 2, z], [s * 7.6, 3.4, z], [s * 2.6, 0.9, z], [-s * 4.7, 0.34, z]]); flash = hit < 8 ? 0.4 : 0.1; } else gone(l, dt);
          });
          at.set(0, hit >= 0 ? 0.5 : 99, rowZ(d!.a) - 1.4);
        } else if (kind === EYE) {
          const s = d!.a;
          [one, two].forEach((l, i) => {
            const z = middle + 2.0 - i * 3.4;
            if (hit < 0) lay(l, dt, 5, [[s * 8.0, SEA - 2, z], [s * 8.6, 4 * up, z], [s * 6.6, 8.6 * up, z], [s * (4.4 + sway * 0.4), 10 * up - 2 * (1 - up), z + sway * 0.5]]);
            else if (hit < BURN.nest - 6) { const push = Math.sin(time * 9) * 0.25; lay(l, dt, 22, [[s * 7.6, SEA - 2, z], [s * 7.0, 3.2, z], [s * 4.2, 1.0, z + push], [s * 0.75, 0.42, z + push * 2]]); flash = hit < 8 ? 0.4 : 0.1; } else gone(l, dt);
          });
        } else if (kind === TAIL) {
          const s = d!.side;
          const z = hit < 0 ? edge - 1.5 : frontZ(TAIL, hit, rows);
          one.thick = 0.72; one.wave = 0.07;
          const over = hit > 0 && z > 0.6;
          if (over) gone(one, dt); else lay(one, dt, hit < 0 ? 5 : 40, [[s * 8.6, SEA - 1, z - 1.6], [s * 7.6, hit < 0 ? 2.6 : 1.9, z - 0.8], [s * 2.4, hit < 0 ? 1.6 - soon : 0.22, z], [-s * 5.0, hit < 0 ? 2.4 - soon * 2 : 0.2, z + 0.1]]);
          gone(two, dt);
        } else { gone(one, dt); gone(two, dt); at.y = 99; }

        if (index === 0) {
          // the head: low in the water, up and close when it strikes; the eyes follow whoever leads
          const busy = clocks.some((q) => q.kind !== REST && q.own > 0);
          rage = near(rage, busy ? 1 : 0, 2.2, dt);
          head.position.x = near(head.position.x, Math.sin(time * 0.23) * 2.6, 1.4, dt);
          head.position.y = near(head.position.y, SEA + 2.6 + rage * 3.4 + wide * 0.4 + Math.sin(time * 0.9) * 0.35, 1.6, dt);
          head.position.z = home + rage * 1.2;
          const to = Math.atan2(seen.x - head.position.x, seen.z - head.position.z);
          yaw += wrap(to * 0.9 - yaw) * (1 - Math.exp(-dt * 2));
          head.rotation.set(0.16 + Math.sin(time * 0.8) * 0.03 - rage * 0.06, yaw, Math.sin(time * 0.6) * 0.04);
          eyes.look((seen.x - head.position.x) * 0.02, -0.16); eyes.glow(rage);
          (face.material as THREE.ShaderMaterial).uniforms.rage!.value = rage * 0.5;
          idle.forEach((l, i) => {
            const { s, z, k } = hang[i]!;
            const a = time * (0.5 + k * 0.2) + i * 1.9;
            const high = 1 + Math.sin(a * 0.7) * 0.14;
            l.thick = 0.9; l.wave = 0.38; l.twist = Math.sin(a * 0.5) * 0.5;
            l.p[0]!.set(s * 8.3, SEA - 2, z); l.p[1]!.set(s * (9.0 + Math.sin(a) * 0.4), 2.2 * high, z + Math.cos(a) * 0.5);
            l.p[2]!.set(s * (7.6 - k), 6.4 * high, z + Math.sin(a * 1.1) * 1.4); l.p[3]!.set(s * (5.9 + Math.sin(a * 0.8) * 0.9), 4.6 * high + Math.sin(a * 1.4) * 0.6, z + Math.cos(a * 0.9) * 2.2);
          });
          limbs.update(time);
        }
        return flash;
      },
      soon: (d) => (!d || d.kind === REST || d.kind === TAIL || d.t >= d.warn + 6 ? 0 : Math.max(0.12, Math.min(1, d.t / d.warn))),
    };
  };
  return { group, guards: [guard(0), guard(1)] };
}
