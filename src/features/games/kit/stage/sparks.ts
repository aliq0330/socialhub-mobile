import * as THREE from 'three';

import { spotTexture } from './studio';

/** Glints of light that fly up and fade: a captured man, a king, a won stone. One draw call, still when nothing flies. */
export function createSparks(count = 90) {
  const at = new Float32Array(count * 3);
  const tint = new Float32Array(count * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(at, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  const map = spotTexture(32, 2.2);
  const mat = new THREE.PointsMaterial({ map, size: 0.2, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const mesh = new THREE.Points(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 5;
  const p = Array.from({ length: count }, () => ({ vx: 0, vy: 0, vz: 0, life: 0, span: 1, c: new THREE.Color() }));
  let next = 0;
  return {
    mesh,
    burst(x: number, y: number, z: number, color: string, amount = 22, power = 2.2) {
      mesh.visible = true;
      for (let n = 0; n < amount; n += 1) {
        const i = next;
        next = (next + 1) % count;
        const a = Math.random() * Math.PI * 2;
        const out = Math.random() * power * 0.6;
        const q = p[i]!;
        at.set([x, y, z], i * 3);
        q.vx = Math.cos(a) * out; q.vz = Math.sin(a) * out; q.vy = power * (0.4 + Math.random() * 0.8);
        q.life = q.span = 0.5 + Math.random() * 0.6;
        q.c.set(color).lerp(new THREE.Color('#FFFFFF'), Math.random() * 0.5);
      }
    },
    step(dt: number): boolean {
      if (!mesh.visible) return false;
      let more = false;
      p.forEach((q, i) => {
        if (q.life <= 0) { tint.fill(0, i * 3, i * 3 + 3); return; }
        more = true;
        q.life -= dt;
        q.vy -= dt * 4.2;
        at[i * 3] = at[i * 3]! + q.vx * dt;
        at[i * 3 + 1] = Math.max(0.02, at[i * 3 + 1]! + q.vy * dt);
        at[i * 3 + 2] = at[i * 3 + 2]! + q.vz * dt;
        const k = Math.max(0, q.life / q.span);
        tint.set([q.c.r * k * 2, q.c.g * k * 2, q.c.b * k * 2], i * 3);
      });
      geo.attributes.position!.needsUpdate = true;
      geo.attributes.color!.needsUpdate = true;
      mesh.visible = more;
      return more;
    },
  };
}
