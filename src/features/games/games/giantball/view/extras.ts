import * as THREE from 'three';

import { CRANE, craneIn } from '../engine/places';

import type { StreetState } from './street';

/** The claw of the crane in the harbour: it waits high over the square, comes down over the ball, carries it to the middle. Everything in one mesh of two colours. */
export function createClaw(teams: readonly THREE.Color[]) {
  const group = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: '#F0A818', roughness: 0.5, metalness: 0.15, emissive: '#5A3800', emissiveIntensity: 0.55 });
  const dark = new THREE.MeshStandardMaterial({ color: '#3A3D46', roughness: 0.6, emissive: '#15161C' });
  const head = new THREE.Group();
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.9, 1.1, 14), steel); drum.position.y = 1.3;
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.35, 14), dark); plate.position.y = 0.6;
  head.add(drum, plate);
  // four fingers, each of two pieces, open and close round the ball
  const fingers = Array.from({ length: 4 }, (_, i) => {
    const root = new THREE.Group(); root.rotation.y = (i * Math.PI) / 2 + Math.PI / 4;
    const joint = new THREE.Group(); joint.position.set(1.9, 0.5, 0); root.add(joint);
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.2, 0.8).translate(0, -2.4, 0), steel); a.rotation.z = 0.95;
    const elbow = new THREE.Group(); elbow.position.set(Math.sin(0.95) * 4.9, -Math.cos(0.95) * 4.9, 0);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.0, 0.7).translate(0, -1.8, 0), steel); b.rotation.z = -0.35;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.2, 4), dark); tip.position.set(-1.35, -3.9, 0); tip.rotation.z = Math.PI - 0.5;
    elbow.add(b, tip); joint.add(a, elbow); head.add(root);
    return joint;
  });
  const ropes = [-0.8, 0.8].map((x) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 5).translate(0, 0.5, 0), dark); m.position.set(x, 1.8, 0); head.add(m); return m; });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), new THREE.MeshBasicMaterial({ color: '#FF4A2A', toneMapped: false })); lamp.position.set(0, 2.1, 1.3); head.add(lamp);
  group.add(head);
  const at = new THREE.Vector3(0, 41, 0);
  const to = new THREE.Vector3();
  let grip = 0;
  let time = 0;
  void teams;
  return {
    group,
    update(dt: number, s: StreetState) {
      time += dt;
      const held = (s.held ?? 0) > 0;
      const soon = s.step === undefined ? 999 : craneIn(s.step);
      const warns = soon <= CRANE.warn && Math.abs(s.ball.z) < CRANE.edge;
      if (held) to.set(s.ball.x, s.ball.y + s.radius + 0.6, s.ball.z);
      else if (warns) { const k = 1 - soon / CRANE.warn; to.set(s.ball.x, s.ball.y + s.radius + 0.6 + 15 * (1 - k * k), s.ball.z); }
      else to.set(Math.sin(time * 0.15) * 8, 38.5, Math.sin(time * 0.1) * 14);
      at.lerp(to, 1 - Math.exp(-dt * (held ? 26 : warns ? 7 : 1.6)));
      head.position.copy(at);
      grip += ((held ? 1 : 0) - grip) * Math.min(1, dt * 12);
      for (const f of fingers) f.rotation.z = 0.42 - grip * 0.42 + Math.sin(time * 2) * 0.03 * (1 - grip);
      head.rotation.y = Math.sin(time * 0.6) * 0.12 * (1 - grip);
      for (const r of ropes) r.scale.y = Math.max(0.1, 60 - at.y);
      lamp.visible = !(held || warns) || Math.sin(time * 18) > 0;
    },
  };
}

/** What the ball leaves in the snow: a row of soft dark dents that fill again. */
export function createTrack(n: number) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, uniforms: { now: { value: 0 } },
    vertexShader: 'attribute float born; attribute float deep; uniform float now; varying vec2 u; varying float k; void main() { u = uv * 2.0 - 1.0; k = deep * max(0.0, 1.0 - (now - born) / 14.0); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', // i18n-ignore: shader code
    fragmentShader: 'varying vec2 u; varying float k; void main() { float x = abs(u.x); float a = smoothstep(1.0, 0.72, x) * smoothstep(1.0, 0.5, abs(u.y)); float wall = smoothstep(0.62, 0.84, x) * smoothstep(1.0, 0.9, x); gl_FragColor = vec4(mix(vec3(0.10, 0.13, 0.24), vec3(0.75, 0.82, 1.0), wall), a * k * (0.34 + wall * 0.2)); }', // i18n-ignore: shader code
  });
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const born = new THREE.InstancedBufferAttribute(new Float32Array(n).fill(-99), 1);
  const deep = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
  geo.setAttribute('born', born); geo.setAttribute('deep', deep);
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.frustumCulled = false; mesh.renderOrder = 1;
  const o = new THREE.Object3D();
  o.scale.setScalar(0); o.updateMatrix();
  for (let i = 0; i < n; i += 1) mesh.setMatrixAt(i, o.matrix);
  let next = 0;
  let last: [number, number] | null = null;
  return {
    mesh,
    update(s: StreetState) {
      mat.uniforms.now!.value += 1 / 60;
      const low = s.ball.y - s.radius < 0.5 && s.radius > 2;
      if (!low) { last = null; return; }
      if (!last) { last = [s.ball.x, s.ball.z]; return; }
      const [dx, dz] = [s.ball.x - last[0], s.ball.z - last[1]];
      const d = Math.hypot(dx, dz);
      if (d < 1.6) return;
      if (d < 12) {
        o.position.set((s.ball.x + last[0]) / 2, 0.02, (s.ball.z + last[1]) / 2); o.rotation.set(0, Math.atan2(dx, dz), 0); o.scale.set(s.radius * 0.95, 1, d + 1.1); o.updateMatrix();
        mesh.setMatrixAt(next, o.matrix); born.setX(next, mat.uniforms.now!.value as number); deep.setX(next, 1);
        mesh.instanceMatrix.needsUpdate = true; born.needsUpdate = true; deep.needsUpdate = true;
        next = (next + 1) % n;
      }
      last = [s.ball.x, s.ball.z];
    },
  };
}
