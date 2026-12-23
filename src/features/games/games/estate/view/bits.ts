import * as THREE from 'three';

import { TRAILS } from '../skins';

/** Small things in the air: coins from one place to another, puffs where something is built, the trail behind a figure. One instanced mesh each. */
interface Bit { on: boolean; t: number; time: number; wait: number; from: THREE.Vector3; to: THREE.Vector3; high: number; spin: number; size: number; fall: boolean }

function flock(geo: THREE.BufferGeometry, mat: THREE.Material, count: number) {
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const bits: Bit[] = Array.from({ length: count }, (_, i) => {
    mesh.setMatrixAt(i, zero);
    mesh.setColorAt(i, new THREE.Color('#FFFFFF'));
    return { on: false, t: 0, time: 1, wait: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), high: 0, spin: 0, size: 1, fall: false };
  });
  const o = new THREE.Object3D();
  let next = 0;
  return {
    mesh,
    add(b: Partial<Bit> & Pick<Bit, 'from' | 'to' | 'time' | 'size'>, color?: THREE.Color) {
      const i = next;
      next = (next + 1) % count;
      Object.assign(bits[i]!, { on: true, t: 0, wait: 0, high: 0, spin: Math.random() * 6, fall: false }, b);
      if (color) { mesh.setColorAt(i, color); if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
    },
    step(dt: number): boolean {
      let more = false;
      bits.forEach((b, i) => {
        if (!b.on) return;
        more = true;
        if (b.wait > 0) { b.wait -= dt; return; }
        b.t += dt / b.time;
        if (b.t >= 1) { b.on = false; mesh.setMatrixAt(i, zero); return; }
        const k = b.fall ? 1 - (1 - b.t) ** 2 : b.t * b.t * (3 - 2 * b.t);
        o.position.lerpVectors(b.from, b.to, k);
        o.position.y += b.high * 4 * k * (1 - k);
        o.rotation.set(b.spin + b.t * 9, b.spin * 2 + b.t * 7, 0);
        o.scale.setScalar(b.size * (b.fall ? Math.sin(Math.min(1, b.t * 1.2 + 0.18) * Math.PI) : Math.min(1, b.t * 6, (1 - b.t) * 7)));
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      if (more) mesh.instanceMatrix.needsUpdate = true;
      return more;
    },
  };
}

function starShape(points: number, inner: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? 0.5 : inner;
    const a = (i * Math.PI) / points;
    if (i === 0) s.moveTo(0, r); else s.lineTo(Math.sin(a) * r, Math.cos(a) * r);
  }
  return new THREE.ShapeGeometry(s);
}

export function createBits(trail: string) {
  const coins = flock(new THREE.CylinderGeometry(0.5, 0.5, 0.14, 14), new THREE.MeshStandardMaterial({ color: '#F7C33C', metalness: 0.75, roughness: 0.28, emissive: '#6B4300', emissiveIntensity: 0.6 }), 48);
  const puffs = flock(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 1, emissive: '#8A8378', emissiveIntensity: 0.4 }), 40);
  const look = TRAILS[trail] ?? TRAILS.dust!;
  const geo = look.shape === 'puff' ? new THREE.IcosahedronGeometry(0.5, 0) : look.shape === 'coin' ? new THREE.CylinderGeometry(0.5, 0.5, 0.14, 10) : look.shape === 'star' ? starShape(5, 0.22) : new THREE.CircleGeometry(0.5, 7).scale(0.6, 1, 1);
  const tail = flock(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 120);
  const inks = look.colors.map((c) => new THREE.Color(c));
  const rnd = (n: number) => (Math.random() - 0.5) * n;
  return {
    meshes: [coins.mesh, puffs.mesh, tail.mesh],
    coins(from: THREE.Vector3, to: THREE.Vector3, amount: number, seconds: number) {
      const n = Math.max(3, Math.min(16, Math.round(amount / 25)));
      for (let i = 0; i < n; i += 1) coins.add({ from: from.clone().add(new THREE.Vector3(rnd(0.4), 0.2, rnd(0.4))), to: to.clone().add(new THREE.Vector3(rnd(0.2), 0.3, rnd(0.2))), time: seconds * 0.7, wait: (i / n) * seconds * 0.3, size: 0.26, high: 1.2 + Math.random() * 0.8 });
    },
    puff(at: THREE.Vector3) {
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * Math.PI * 2;
        puffs.add({ from: at.clone().add(new THREE.Vector3(Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3)), to: at.clone().add(new THREE.Vector3(Math.cos(a) * 0.72, 0.12 + Math.random() * 0.25, Math.sin(a) * 0.72)), time: 0.55 + Math.random() * 0.25, size: 0.16 + Math.random() * 0.14, fall: true });
      }
    },
    tail(at: THREE.Vector3, rich: boolean) {
      const n = look.shape === 'puff' ? 3 : 5;
      for (let i = 0; i < (rich ? n : 2); i += 1) tail.add({ from: at.clone().add(new THREE.Vector3(rnd(0.24), 0.05, rnd(0.24))), to: at.clone().add(new THREE.Vector3(rnd(0.7), 0.16 + Math.random() * 0.62, rnd(0.7))), time: 0.5 + Math.random() * 0.4, size: look.shape === 'puff' ? 0.12 : 0.17, fall: true }, inks[Math.floor(Math.random() * inks.length)]);
    },
    /** One more bead of the thread that stays in the air behind the own figure. */
    thread(at: THREE.Vector3) {
      const fine = look.shape === 'puff';
      for (let i = 0; i < (fine ? 1 : 2); i += 1) tail.add({ from: at.clone().add(new THREE.Vector3(rnd(0.2), 0.06 + Math.random() * 0.2, rnd(0.2))), to: at.clone().add(new THREE.Vector3(rnd(0.5), Math.random() * 0.3, rnd(0.5))), time: fine ? 0.45 : 1 + Math.random() * 0.5, size: fine ? 0.08 : 0.13 + Math.random() * 0.08, fall: true }, inks[Math.floor(Math.random() * inks.length)]);
    },
    step(dt: number): boolean {
      const a = coins.step(dt);
      const b = puffs.step(dt);
      const c = tail.step(dt);
      return a || b || c;
    },
  };
}
