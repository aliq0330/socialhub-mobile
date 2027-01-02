import * as THREE from 'three';

import { nestEdge, rowZ, tileX } from '../engine/course';
import { BURN, HZ, LANE, REST, TAIL, WALL, FLY, frontZ, lasts, type Drake } from '../engine/drakes';

import type { Part } from './bake';
import { createEyes, createLimbs, hideOf, limb, near, wrap, type Guard, type Hide, type Limb } from './beast';
import type { Blaze, Fire } from './fire';

const LONG = 17;
/** Far down in the gorge, where the bodies end. */
const DEEP = -10;

interface Snake { head: THREE.Group; jaw: THREE.Object3D; body: Limb; tail: Limb; eyes: ReturnType<typeof createEyes>; skin: THREE.ShaderMaterial }
/**
 * The feathered snake of the temple: it rises out of the gorge beside the way, breathes its venom along a column, throws itself across two rows or draws its
 * tail over all the stones. In the last minute its sister comes from the other side.
 */
export function createSnakes(part: Part, looks: readonly [Hide, Hide], fires: readonly [Fire, Fire], rows: number, air: THREE.Color): { group: THREE.Group; guards: [Guard, Guard] } {
  const group = new THREE.Group();
  const edge = nestEdge(rows);
  const mid = edge / 2;
  const [top, chin, long] = [part.shape('head'), part.shape('jaw'), part.shape('body')];
  const snakes: Snake[] = looks.map((hide, i) => {
    const head = new THREE.Group();
    head.name = `snake${i}`; // i18n-ignore: name for the store's photographs
    const skin = hideOf(part.picture, hide, air, { gain: 1.35, key: '#FFF0D4', hot: '#7CFF5A' });
    const jaw = new THREE.Mesh(chin, skin);
    jaw.position.set(0, -0.08, 0.12);
    const eyes = createEyes([[-0.42, 0.33, 1.46, 0.20], [0.42, 0.33, 1.46, 0.20]], hide.eye, [0.18, 0.62]);
    head.add(new THREE.Mesh(top, skin), jaw, eyes.mesh);
    head.scale.setScalar(1.25);
    for (const o of head.children) o.frustumCulled = false;
    const [body, tail] = [limb(i * 2), limb(i * 2 + 1)];
    body.on = tail.on = false; body.thick = 1.15; tail.thick = 1;
    const limbs = createLimbs(long, hideOf(part.picture, hide, air, { gain: 1.35, key: '#FFF0D4', bent: LONG }), [body, tail]);
    group.add(head, limbs.mesh, fires[i]!.group);
    head.userData.limbs = limbs;
    return { head, jaw, body, tail, eyes, skin };
  });
  const to = new THREE.Vector3();
  const mouth = new THREE.Vector3();
  const guard = (index: 0 | 1): Guard => {
    const { head, jaw, body, tail, eyes, skin } = snakes[index]!;
    const fire = fires[index]!;
    const at = new THREE.Vector3((index ? -1 : 1) * 9, DEEP, mid);
    const blaze: Blaze = { x: 0, z: 0, hx: 1, hz: 1, head: 0, run: 0, power: 0 };
    const breath = { from: new THREE.Vector3(), to: new THREE.Vector3(), power: 0 };
    let side = index ? -1 : 1;
    let own = 0;
    let known = -1;
    let kind: number = REST;
    let yaw = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    let nod = 0;
    let open = 0;
    let rage = 0;
    let root = mid;
    return {
      at,
      update(dt, time, d, wide, seen) {
        head.visible = body.on = !!d;
        const limbs = head.userData.limbs as ReturnType<typeof createLimbs>;
        if (!d) { tail.on = false; limbs.update(time); fire.update(time, null, null); return 0; }
        if (d.t !== known || d.kind !== kind) { known = d.t; own = Math.abs(own - d.t) > 4 || d.kind !== kind ? d.t : Math.max(d.t, Math.min(own, d.t + 3)); kind = d.kind; } else own += dt * HZ;
        const hit = own - d.warn;
        const soon = Math.min(1, own / Math.max(1, d.warn));
        blaze.power = 0; breath.power = 0;
        let [flash, quick, jawTo, nodTo, face] = [0, 2.4, 0.08, 0.15, 0];
        let hangs = true;
        if (d.kind === REST) {
          side = index ? -1 : 1;
          // beside the way, in front of who it watches
          const z = THREE.MathUtils.clamp(seen.z + (seen.z > mid ? -7.5 : 7.5), edge + 3, -3);
          to.set(side * (6.9 - wide * 0.3 + Math.sin(time * 0.6) * 0.8), 3.4 + Math.sin(time * 0.9 + index * 2) * 0.9 + (1 - wide) * 1.2, z);
          face = Math.atan2(seen.x - at.x, seen.z - at.z); quick = 1.1;
          jawTo = 0.1 + Math.max(0, Math.sin(time * 1.3)) * 0.12;
        } else if (d.kind === LANE) {
          const x = tileX(d.a);
          const burn = frontZ(LANE, hit, rows);
          to.set(x + Math.sin(time * 3) * 0.2, hit < 0 ? 6.2 - soon : 5.0, hit < 0 ? edge - 6 : Math.min(-5, burn - 6.5));
          nodTo = 0.75; jawTo = hit < 0 ? soon * 0.6 : 1; quick = hit < 0 ? 3 : 9;
          if (hit >= 0 && hit < lasts(LANE, rows)) {
            Object.assign(blaze, { x, z: edge / 2, hx: 1.15, hz: -edge / 2 + 0.2, head: burn, run: (FLY.lane * BURN.lane) / HZ, power: 1 });
            breath.to.set(x, 0.1, Math.min(0.4, burn)); breath.power = burn < 0.8 ? 1 : 0; flash = 0.5;
          }
        } else if (d.kind === WALL) {
          side = d.side;
          const z = (rowZ(d.a) + rowZ(d.a + 1)) / 2;
          face = -side * (Math.PI / 2);
          // back for the run-up, then all the way across and lying there
          if (hit < 0) { to.set(side * (7.2 + soon * 1.6), 2.6 + Math.sin(soon * 3.1) * 1.4, z); jawTo = soon; nodTo = 0.25; quick = 3.6; } else if (hit < BURN.wall - 5) { to.set(-side * 4.2, 0.95, z + Math.sin(time * 8) * 0.3); jawTo = hit < 10 ? 1 : 0.35; nodTo = 0.05; quick = 13; flash = hit < 8 ? 0.35 : 0.08; } else { to.set(side * 8, 2, z); quick = 5; }
        } else {
          side = -d.side;
          // the head watches from the far end while the tail sweeps
          to.set(side * 7.4, 4.4, edge + 2); face = Math.atan2(seen.x - at.x, seen.z - at.z); jawTo = 0.5; quick = 2;
          const s = d.side;
          const z = hit < 0 ? edge - 1.5 : frontZ(TAIL, hit, rows);
          const over = hit > 0 && z > 0.6;
          hangs = false;
          if (!tail.on && !over) { tail.on = true; tail.p[0]!.set(-s * 5, DEEP, z); tail.p[1]!.set(0, DEEP, z); tail.p[2]!.set(s * 7, DEEP, z); tail.p[3]!.set(s * 9, DEEP, z); }
          tail.wave = 0.05; tail.thick = 0.85;
          const k = 1 - Math.exp(-dt * (hit < 0 ? 5 : 40));
          const lay = (i: number, x: number, y: number, q: number) => tail.p[i]!.lerp(mouth.set(x, y, q), k);
          if (over) hangs = true; else { lay(0, -s * 5.2, hit < 0 ? 2.2 - soon * 2 : 0.16, z + 0.2); lay(1, -s * 0.4, hit < 0 ? 1.5 - soon * 1.2 : 0.22, z); lay(2, s * 5.6, 0.7, z - 0.2); lay(3, s * 9.6, -9, z - 1.5); }
        }
        if (hangs && tail.on) { for (const v of tail.p) v.y -= dt * 11; if (tail.p[0]!.y < DEEP) tail.on = false; }
        at.lerp(to, 1 - Math.exp(-dt * quick));
        yaw += wrap(face - yaw) * (1 - Math.exp(-dt * 5)); nod = near(nod, nodTo, 5, dt); open = near(open, jawTo, 12, dt); rage = near(rage, d.kind === REST ? 0 : 1, 3, dt);
        head.position.copy(at); head.rotation.set(nod, yaw, Math.sin(time * 0.8 + index) * 0.06, 'YXZ'); // i18n-ignore: order of the axes
        jaw.rotation.x = open * 0.72;
        eyes.look(0, 0); eyes.glow(rage); skin.uniforms.rage!.value = rage * 0.35;
        // the body: out of the gorge, over a high bend, into the back of the head
        const [bx, bz] = [Math.sin(yaw) * Math.cos(nod), Math.cos(yaw) * Math.cos(nod)];
        root = near(root, d.kind === LANE ? at.z - 7 : at.z - 1.5, 2.2, dt);
        const s = d.kind === LANE ? (d.a === 0 ? -1 : 1) * 7.5 : side * 9.4;
        body.p[0]!.set(near(body.p[0]!.x, s, 4, dt), DEEP - 2, root); body.p[1]!.set(near(body.p[1]!.x, s * 1.05, 4, dt), Math.max(2.5, at.y + 1.5), root - Math.cos(yaw) * 1.5);
        body.p[3]!.set(at.x - bx * 0.25, at.y + 0.1 + Math.sin(nod) * 0.2, at.z - bz * 0.25); body.p[2]!.copy(body.p[3]!).add(mouth.set(-bx * 5, 1.2 + Math.sin(nod) * 4, -bz * 5));
        body.wave = d.kind === WALL && hit >= 0 ? 0.05 : 0.18;
        // what the breath leaves from
        breath.from.copy(at).add(mouth.set(Math.sin(yaw) * Math.cos(nod), -Math.sin(nod), Math.cos(yaw) * Math.cos(nod)).multiplyScalar(2.6));
        limbs.update(time);
        fire.update(time, blaze, breath);
        return flash;
      },
      soon: (d: Drake | null) => (!d || d.kind === REST || d.kind === TAIL || d.t >= d.warn + 6 ? 0 : Math.max(0.12, Math.min(1, d.t / d.warn))),
    };
  };
  return { group, guards: [guard(0), guard(1)] };
}
