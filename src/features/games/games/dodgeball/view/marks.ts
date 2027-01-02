import * as THREE from 'three';

import { THROW } from '../engine/sim';
import type { PlaceId } from '../engine/places';

/** The way of a throw before it is thrown: dots in the air that get smaller towards the end. One drawing. */
export function createDots(most: number) {
  const mat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false });
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 8, 6), mat, most);
  mesh.frustumCulled = false; mesh.renderOrder = 8; mesh.visible = false; mesh.count = 0;
  const m = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const still = new THREE.Quaternion();
  const white = new THREE.Color('#FFFFFF');
  let [n, skip, run] = [0, 0, 0];
  return {
    mesh,
    begin(tone: string, charge: number, time: number) { n = 0; skip = 0; mat.color.set(tone).lerp(white, 0.35 + charge * 0.4); run = (time * (THROW.slow / 6)) % 1; },
    add(x: number, y: number, z: number, along: number) {
      // every second step gets a dot; the first ones are left out, they would be in the own hands
      skip += 1;
      if (skip < 3 || skip % 2 === 0 || n >= most) return;
      const wave = 0.8 + 0.35 * Math.max(0, Math.cos((along * 3 - run) * Math.PI * 2));
      mesh.setMatrixAt(n, m.compose(at.set(x, y, z), still, size.setScalar((1 - along * 0.55) * wave)));
      n += 1;
    },
    end() { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; },
  };
}

/** Marks that stay where somebody slid: dark rubber in the hall and on the roof, a furrow in the sand, a white scratch on the ice. They fade. One drawing. */
export function createSkids(most: number, place: PlaceId) {
  const tone = { gym: '#1A1014', roof: '#08080E', beach: '#6E421C', ice: '#F2FAFF' }[place];
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const fade = new THREE.InstancedBufferAttribute(new Float32Array(most), 1);
  geo.setAttribute('fade', fade);
  const mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { tone: { value: new THREE.Color(tone) } },
    vertexShader: 'attribute float fade; varying float k; varying vec2 u; void main() { k = fade; u = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 tone; varying float k; varying vec2 u; void main() { float x = abs(u.x - 0.5) * 2.0; float two = smoothstep(0.34, 0.2, abs(x - 0.55)); gl_FragColor = vec4(tone, two * k);
      #include <colorspace_fragment>
      }`,
  }), most);
  mesh.frustumCulled = false; mesh.renderOrder = 1;
  const m = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < most; i += 1) mesh.setMatrixAt(i, m);
  const last = new Map<number, { x: number; z: number }>();
  const at = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const size = new THREE.Vector3();
  let next = 0;
  let any = false;
  return {
    mesh,
    add(who: number, x: number, z: number) {
      const p = last.get(who);
      if (!p) { last.set(who, { x, z }); return; }
      const [dx, dz] = [x - p.x, z - p.z];
      const d = Math.hypot(dx, dz);
      if (d < 0.22) return;
      if (d < 1.5) {
        mesh.setMatrixAt(next, m.compose(at.set((x + p.x) / 2, 0.008, (z + p.z) / 2), turn.setFromAxisAngle(up, Math.atan2(dx, dz)), size.set(0.34, 1, d * 1.06)));
        fade.setX(next, place === 'beach' ? 0.5 : place === 'ice' ? 0.55 : 0.3);
        mesh.instanceMatrix.needsUpdate = true;
        next = (next + 1) % most; any = true;
      }
      p.x = x; p.z = z;
    },
    lift(who: number) { last.delete(who); },
    draw(dt: number) {
      if (!any) return;
      any = false;
      for (let i = 0; i < most; i += 1) { const k = fade.getX(i); if (k > 0) { fade.setX(i, Math.max(0, k - dt * 0.045)); any = true; } }
      fade.needsUpdate = true;
      mesh.visible = any;
    },
  };
}
