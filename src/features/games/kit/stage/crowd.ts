import * as THREE from 'three';

export interface Seat { x: number; y: number; z: number; s: number; phase: number }

/**
 * Two swarms of simple people (bodies and heads) that breathe and jump. Only their height changes, so only their height is written: hundreds of
 * turned and scaled matrices in every picture are far too much for an old phone's processor.
 */
export function createCrowd(bodies: THREE.InstancedMesh, heads: THREE.InstancedMesh, seats: readonly Seat[], body: number, neck: number) {
  const m = new THREE.Matrix4();
  seats.forEach((q, i) => {
    m.makeScale(q.s, q.s, q.s).setPosition(q.x, q.y + body * q.s, q.z);
    bodies.setMatrixAt(i, m);
    heads.setMatrixAt(i, m.setPosition(q.x, q.y + (body + neck) * q.s, q.z));
  });
  bodies.frustumCulled = false;
  heads.frustumCulled = false;
  let wait = 0;
  return {
    /** `rate` = how fast, `high` = how high. Quiet breathing needs fewer pictures than jumping. */
    step(dt: number, time: number, rate: number, high: number, jumping: boolean): void {
      wait -= dt;
      if (wait > 0) return;
      wait = jumping ? 0 : 0.05;
      const [a, b] = [bodies.instanceMatrix.array, heads.instanceMatrix.array];
      for (let i = 0; i < seats.length; i += 1) {
        const q = seats[i]!;
        const up = q.y + body * q.s + Math.abs(Math.sin(time * rate + q.phase)) * high;
        a[i * 16 + 13] = up;
        b[i * 16 + 13] = up + neck * q.s;
      }
      bodies.instanceMatrix.needsUpdate = true;
      heads.instanceMatrix.needsUpdate = true;
    },
  };
}
