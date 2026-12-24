import * as THREE from 'three';

import { swarm } from '../../../kit/stage/still';

type Tone = readonly [string, string];

/** Sparks, shock waves and flashes: a fixed number of each, made before the match, so that nothing is built while playing. */
export function createEffects(scene: THREE.Scene, camera: THREE.PerspectiveCamera, spot: THREE.Texture, quality: { detail: number }) {
  const MANY = quality.detail < 1 ? 70 : 190;
  const share = quality.detail < 1 ? 0.42 : 1;
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: spot, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), MANY);
  mesh.renderOrder = 7;
  scene.add(mesh);
  const sparks = swarm(mesh, camera);
  const dust = Array.from({ length: MANY }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, life: 0, span: 1, size: 0.1, tone: new THREE.Color() }));
  let next = 0;
  const speck = (x: number, y: number, z: number, vx: number, vy: number, vz: number, g: number, span: number, size: number, tone: string) => { const d = dust[next]!; next = (next + 1) % MANY; Object.assign(d, { x, y, z, vx, vy, vz, g, life: span, span, size }); d.tone.set(tone); };

  // rings of energy: a bright front with a soft tail inside
  const plane = new THREE.PlaneGeometry(2, 2);
  const waves = Array.from({ length: 7 }, () => {
    const m = new THREE.Mesh(plane, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NormalBlending, premultipliedAlpha: true, uniforms: { k: { value: 1 }, tone: { value: new THREE.Color() }, hot: { value: new THREE.Color() }, rays: { value: 0 } },
      vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float k; uniform vec3 tone; uniform vec3 hot; uniform float rays; varying vec2 p;
        void main() {
          float r = length(p); float a = atan(p.y, p.x); float at = 0.12 + 0.86 * (1.0 - pow(1.0 - k, 2.4));
          float front = smoothstep(0.075, 0.0, abs(r - at)); float tail = smoothstep(at - 0.42, at, r) * step(r, at);
          float beam = rays * smoothstep(0.55, 1.0, abs(sin(a * 6.0 + 1.7))) * smoothstep(at, 0.0, r) * 0.8;
          float f = (1.0 - k) * (1.0 - k);
          vec3 lit = (hot * front * front * 0.45 + tone * (front * 0.7 + tail * 0.42 + beam * 0.7)) * f;
          gl_FragColor = vec4(lit, min(max(lit.r, max(lit.g, lit.b)) * 0.85, 1.0)); // covers a little of what is behind it, so that blue stays blue over a red floor
        }`,
    }));
    m.frustumCulled = false; m.renderOrder = 6; m.visible = false;
    scene.add(m);
    return { m, age: 9, span: 0.5, size: 1, flat: false };
  });
  let nextWave = 0;
  const wave = (x: number, y: number, z: number, size: number, span: number, flat: boolean, [tone, hot]: Tone, rays = 0) => {
    const w = waves[nextWave % waves.length]!;
    nextWave += 1;
    Object.assign(w, { age: 0, span, size, flat });
    w.m.position.set(x, y, z);
    w.m.scale.setScalar(size);
    const u = w.m.material.uniforms;
    (u.tone!.value as THREE.Color).set(tone); (u.hot!.value as THREE.Color).set(hot); u.rays!.value = rays;
  };
  const glows = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: spot, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false })); m.renderOrder = 8; m.visible = false; scene.add(m); return { m, age: 9, span: 0.2, size: 1 }; });
  let nextGlow = 0;
  const glow = (x: number, y: number, z: number, size: number, span: number, tone: string) => { const g = glows[nextGlow % glows.length]!; nextGlow += 1; Object.assign(g, { age: 0, span, size }); g.m.position.set(x, y, z); g.m.material.color.set(tone); };
  const fan = (n: number, x: number, y: number, z: number, power: number, size: number, span: number, tone: Tone, g = 7, ux = 0, uz = 0) => {
    for (let i = 0; i < Math.round(n * share); i += 1) {
      const a = Math.random() * 6.283; const h = Math.random() * 2 - 1; const f = Math.sqrt(1 - h * h); const v = power * (0.35 + Math.random() * 0.9);
      speck(x, y, z, Math.cos(a) * f * v + ux, h * v + power * 0.35, Math.sin(a) * f * v + uz, g, span * (0.6 + Math.random() * 0.7), size * (0.5 + Math.random()), tone[Math.random() < 0.35 ? 1 : 0]);
    }
  };
  return {
    speck, wave, glow, fan,
    update(dt: number) {
      sparks.begin();
      for (const d of dust) {
        if (d.life <= 0) continue;
        d.life -= dt; d.vy -= d.g * dt;
        const drag = Math.exp(-dt * 2.2);
        d.vx *= drag; d.vz *= drag;
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        if (d.y < 0.03) { d.y = 0.03; d.vy *= -0.4; }
        const k = Math.max(0, d.life / d.span);
        sparks.add(d.x, d.y, d.z, d.size * (0.3 + 0.7 * k), d.tone.r * k * 1.3, d.tone.g * k * 1.3, d.tone.b * k * 1.3);
      }
      sparks.end();
      for (const w of waves) {
        w.age += dt;
        const k = w.age / w.span;
        w.m.visible = k < 1;
        if (k >= 1) continue;
        w.m.material.uniforms.k!.value = k;
        if (w.flat) w.m.rotation.set(-Math.PI / 2, 0, 0); else w.m.quaternion.copy(camera.quaternion);
      }
      for (const g of glows) {
        g.age += dt;
        const k = g.age / g.span;
        g.m.visible = k < 1;
        if (k >= 1) continue;
        g.m.quaternion.copy(camera.quaternion);
        g.m.scale.setScalar(g.size * (0.7 + k * 0.5));
        g.m.material.opacity = (1 - k) * (1 - k);
      }
    },
  };
}
