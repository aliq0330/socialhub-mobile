import * as THREE from 'three';

import { REACH, type View } from '../engine/sim';

/** What the tricks leave in the picture: dust with footprints, cameras on a stand, and a mark that points to where a noise came from. */
export interface Tricks {
  print(x: number, z: number, degrees: number): void;
  alarm(x: number, z: number, degrees: number): void;
  /** A noise: for a moment an arrow on the ground round the player points there. */
  heard(x: number, z: number, color: string): void;
  step(dt: number, time: number, v: View, x: number, z: number, mine: boolean): void;
}
const PRINTS = 48;
const LASTS = 9;
const MOST = 4;

export function createTricks(scene: THREE.Scene, spot: THREE.Texture, motion: boolean): Tricks {
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  const none = new THREE.Matrix4().makeScale(0, 0, 0);
  const paint = (color: string, opacity: number, map?: THREE.Texture) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false, ...(map ? { map } : null) });
  const flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);

  const disc = flat(new THREE.CircleGeometry(REACH.dust, 40));
  const dust = Array.from({ length: MOST }, () => { const m = new THREE.Mesh(disc, paint('#E9CFFF', 0.3, spot)); m.position.y = 0.022; m.renderOrder = 2; m.visible = false; scene.add(m); return m; });

  // a foot: the ball and the heel
  const foot = new THREE.Shape().absellipse(0, 0.07, 0.055, 0.085, 0, Math.PI * 2, false, 0);
  const heel = new THREE.Shape().absellipse(0, -0.075, 0.042, 0.05, 0, Math.PI * 2, false, 0);
  const prints = new THREE.InstancedMesh(flat(new THREE.ShapeGeometry([foot, heel], 10)), paint('#FF7AD0', 0.95), PRINTS);
  prints.frustumCulled = false; prints.renderOrder = 3; prints.visible = false; prints.name = 'prints';
  for (let i = 0; i < PRINTS; i += 1) { prints.setMatrixAt(i, none); prints.setColorAt(i, c.set('#FFFFFF')); }
  scene.add(prints);
  const marks = Array.from({ length: PRINTS }, () => ({ x: 0, z: 0, r: 0, age: LASTS }));
  let next = 0;

  // a small camera on three legs, with a red light that turns
  const body = new THREE.MeshBasicMaterial({ color: '#3B4560', toneMapped: false });
  const lens = new THREE.MeshBasicMaterial({ color: '#8FD8FF', toneMapped: false });
  const legs = new THREE.ConeGeometry(0.2, 0.95, 3, 1, true).translate(0, 0.475, 0);
  const box = new THREE.BoxGeometry(0.2, 0.16, 0.26).translate(0, 1.04, 0);
  const eye = new THREE.CylinderGeometry(0.055, 0.07, 0.1, 12).rotateX(Math.PI / 2).translate(0, 1.04, 0.17);
  const wire = new THREE.MeshBasicMaterial({ color: '#77829E', wireframe: true, toneMapped: false });
  const sight = flat(new THREE.RingGeometry(REACH.camera - 0.05, REACH.camera, 56));
  const cams = Array.from({ length: MOST }, () => {
    const g = new THREE.Group();
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6).translate(0.06, 1.15, -0.06), new THREE.MeshBasicMaterial({ color: '#FF3B3B', toneMapped: false }));
    const ring = new THREE.Mesh(sight, paint('#FF5A5A', 0.3)); ring.position.y = 0.03;
    const way = new THREE.Mesh(flat(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.4, -1), new THREE.Vector2(0, -1.9), new THREE.Vector2(0.4, -1), new THREE.Vector2(0, -1.25)]))), paint('#FF4B4B', 0)); way.position.y = 0.05; way.visible = false;
    const head = new THREE.Group(); head.add(new THREE.Mesh(box, body), new THREE.Mesh(eye, lens), lamp);
    g.add(new THREE.Mesh(legs, wire), head, ring, way); g.visible = false; scene.add(g);
    return { g, head, ring, way, x: 0, z: 0, call: 0 };
  });

  const arrow = new THREE.Shape([new THREE.Vector2(-0.3, 0), new THREE.Vector2(0, 0.5), new THREE.Vector2(0.3, 0), new THREE.Vector2(0, 0.12)]);
  const pointer = flat(new THREE.ShapeGeometry(arrow));
  const noises = Array.from({ length: 3 }, () => { const m = new THREE.Mesh(pointer, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false })); m.renderOrder = 39; m.visible = false; scene.add(m); return { m, x: 0, z: 0, age: 9 }; });
  let turn = 0;

  return {
    print(x, z, degrees) {
      const side = next % 2 === 0 ? 0.09 : -0.09;
      const r = (degrees / 180) * Math.PI;
      Object.assign(marks[next]!, { x: x + Math.cos(r) * side, z: z - Math.sin(r) * side, r: r + Math.PI, age: 0 });
      next = (next + 1) % PRINTS;
    },
    alarm(x, z, degrees) {
      const q = cams.find((k) => k.g.visible && Math.hypot(k.x - x, k.z - z) < 0.3);
      if (q) { q.call = 2; q.way.rotation.y = (degrees / 180) * Math.PI + Math.PI - q.g.rotation.y; }
    },
    heard(x, z, color) {
      const q = noises[turn % noises.length]!;
      turn += 1;
      q.x = x; q.z = z; q.age = 0; q.m.material.color.set(color);
    },
    step(dt, time, v, x, z, mine) {
      dust.forEach((m, i) => { const d = v.dust[i]; m.visible = !!d; if (d) m.position.set(d[0], 0.022, d[1]); });
      let any = false;
      marks.forEach((q, i) => {
        if (q.age >= LASTS) return;
        q.age += dt;
        any = true;
        const k = Math.max(0, 1 - q.age / LASTS);
        o.position.set(q.x, 0.034, q.z); o.rotation.set(0, q.r, 0); o.scale.setScalar(k > 0 ? 0.75 + 0.35 * k : 0); o.updateMatrix();
        prints.setMatrixAt(i, k > 0 ? o.matrix : none);
      });
      prints.visible = any;
      if (any) prints.instanceMatrix.needsUpdate = true;
      cams.forEach((q, i) => {
        const d = v.cams[i];
        q.g.visible = !!d;
        if (!d) { q.call = 0; return; }
        [q.x, q.z] = [d[0], d[1]];
        q.g.position.set(d[0], 0, d[1]); q.g.rotation.y = d[2];
        if (motion) q.head.rotation.y = Math.sin(time * 0.9 + i) * 0.9;
        q.call = Math.max(0, q.call - dt);
        q.ring.material.opacity = q.call > 0 ? 0.75 : 0.22;
        q.way.visible = q.call > 0; q.way.material.opacity = Math.min(1, q.call);
      });
      for (const q of noises) {
        q.age += dt;
        const far = Math.hypot(q.x - x, q.z - z);
        const on = mine && q.age < 1.7 && far > 1.6;
        q.m.visible = on;
        if (!on) continue;
        const a = Math.atan2(-(q.x - x), -(q.z - z));
        const out = 1.05 + (motion ? Math.sin(q.age * 11) * 0.06 : 0);
        q.m.position.set(x - Math.sin(a) * out, 0.07, z - Math.cos(a) * out); q.m.rotation.y = a; q.m.material.opacity = Math.min(1, (1.7 - q.age) * 1.6);
      }
    },
  };
}
