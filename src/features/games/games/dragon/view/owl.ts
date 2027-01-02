import * as THREE from 'three';

import type { Part } from './bake';
import { createEyes, hideOf, near, type Hide } from './beast';
import { REST_POSE, type Dragon, type Pose } from './dragon';

/**
 * The clockwork owl, moved like the dragon (`flight.ts` flies both): a body, a head that turns on its own, two stiff wings that beat in one piece with a little
 * lag at the tips. Out of its beak comes steam.
 */
export function createOwl(part: Part, hide: Hide, air: THREE.Color): Dragon {
  const root = new THREE.Group();
  root.name = 'owl'; // i18n-ignore: name for the store's photographs
  const mat = hideOf(part.picture, hide, air, { gain: 1.5, key: '#FFF0D8', both: true, hot: '#FFB45A' });
  const body = new THREE.Mesh(part.shape('body'), mat);
  const top = new THREE.Group();
  const eyes = createEyes([[-0.42, 0.74, 0.62, 0.34], [0.42, 0.74, 0.62, 0.34]], hide.eye, [0.34, 0.34]);
  top.add(new THREE.Mesh(part.shape('head'), mat), eyes.mesh);
  top.position.set(0, 1.28, 0.1);
  const wing = part.shape('wing');
  // the left one is the same turned over: its triangles look the other way, which a material of both sides does not mind
  const [right, left] = [new THREE.Mesh(wing, mat), new THREE.Mesh(wing, mat)];
  right.position.set(0.85, 0.75, 0); left.position.set(-0.85, 0.75, 0); left.scale.x = -1;
  root.add(body, top, right, left);
  for (const o of [body, right, left, ...top.children]) o.frustumCulled = false;
  const now: Pose = { ...REST_POSE };
  let beat = 0;
  let time = 0;
  const mouth = new THREE.Vector3();
  const aim = new THREE.Vector3(0, 0, 1);
  const neck = new THREE.Vector3();
  return {
    root, mouth, aim,
    update(dt, p) {
      time += dt;
      for (const k of Object.keys(now) as (keyof Pose)[]) now[k] = near(now[k], p[k], k === 'jaw' ? 11 : 6, dt);
      beat += dt * now.beat * 6.283;
      const s = Math.sin(beat);
      const fold = Math.max(0, Math.cos(beat));
      // the tail of the dragon is the owl itself: it comes low over the gears with both wings spread
      const spread = Math.min(1, Math.abs(now.curl));
      for (const [o, d] of [[right, 1], [left, -1]] as const) o.rotation.set(-0.12 + fold * 0.3, d * (fold * 0.30 * (1 - spread)), d * (0.14 + s * 0.72 * now.reach * (1 - spread) - spread * 0.28));
      body.rotation.x = -s * 0.05 + spread * 0.9;
      body.position.y = -Math.cos(beat + 0.3) * 0.10 * now.reach;
      // an owl turns its head by jerks, like a clock
      top.rotation.set(now.nod * 0.7 + spread * 0.4, now.turn * 1.15 + Math.sin(time * 0.9) * 0.05, Math.sin(time * 0.7) * 0.10);
      top.position.y = 1.28 + body.position.y;
      eyes.look(0, -0.08);
      root.updateMatrixWorld(true);
      mouth.set(0, 0.35, 1.35).applyMatrix4(top.matrixWorld);
      aim.copy(mouth).sub(neck.set(0, 0.5, 0).applyMatrix4(top.matrixWorld)).normalize();
    },
    heat(on) { mat.uniforms.rage!.value = on * 0.6; eyes.glow(on); },
    coat() { /* its metal is chosen once */ },
    dispose() { /* the scene frees it */ },
  };
}
