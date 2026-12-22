import * as THREE from 'three';

/** One burst of coloured paper for the winner: a single instanced mesh, simulated only while it flies. */
export function createConfetti(colors: readonly string[], count = 140) {
  const geo = new THREE.PlaneGeometry(1, 1.6);
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  mesh.visible = false;
  const p = Array.from({ length: count }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, w: 0, s: 1 }));
  const c = new THREE.Color();
  for (let i = 0; i < count; i += 1) mesh.setColorAt(i, c.set(colors[i % colors.length]!));
  const o = new THREE.Object3D();
  let life = 0;
  return {
    mesh,
    burst(x: number, y: number, z: number, size: number, power: number) {
      life = 3.4;
      mesh.visible = true;
      for (const q of p) {
        const a = Math.random() * Math.PI * 2;
        const h = Math.random();
        Object.assign(q, { x, y, z, vx: Math.cos(a) * h * power * 0.55, vz: Math.sin(a) * h * power * 0.55, vy: power * (0.6 + Math.random() * 0.7), r: Math.random() * 6, w: (Math.random() - 0.5) * 14, s: size * (0.6 + Math.random() * 0.8) });
      }
    },
    /** True while paper is in the air. */
    step(dt: number, gravity: number): boolean {
      if (life <= 0) return false;
      life -= dt;
      p.forEach((q, i) => {
        q.vy -= gravity * dt;
        const drag = Math.exp(-dt * 1.6);
        q.vx *= drag; q.vz *= drag; q.vy = Math.max(q.vy * drag, -gravity * 0.22);
        q.x += (q.vx + Math.sin(q.r) * gravity * 0.03) * dt; q.y += q.vy * dt; q.z += q.vz * dt;
        q.r += q.w * dt;
        o.position.set(q.x, q.y, q.z);
        o.rotation.set(q.r, q.r * 0.7, q.r * 0.3);
        o.scale.setScalar(q.s * Math.min(1, life * 2));
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (life <= 0) mesh.visible = false;
      return true;
    },
  };
}
