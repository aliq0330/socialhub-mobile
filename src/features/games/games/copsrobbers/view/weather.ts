import * as THREE from 'three';

import type { Air, Day } from '../engine/sim';

/**
 * What falls and floats around the camera: rain, snow, dust in the evening sun, fireflies at night. The places are worked out by the graphics chip from
 * the time alone (a box of drops that travels with the camera), so it costs the phone nothing but one draw call.
 */
const KINDS = {
  rain: { box: [26, 14, 26], fall: 15, blow: 1.6, size: 0.42, tone: [0.62, 0.72, 0.86], a: 0.34, count: 900 },
  snow: { box: [24, 12, 24], fall: 1.35, blow: 0.35, size: 0.055, tone: [1.0, 1.02, 1.08], a: 0.95, count: 1100 },
  dust: { box: [18, 6, 18], fall: 0.12, blow: 0.3, size: 0.028, tone: [1.9, 1.25, 0.7], a: 0.6, count: 150 },
  flies: { box: [22, 4, 22], fall: 0.05, blow: 0.12, size: 0.05, tone: [1.4, 2.2, 0.5], a: 1, count: 70 },
} as const;

export function createWeather(day: Day, air: Air, detail: number, night: number) {
  const kind = air === 'rain' ? 'rain' : air === 'snow' ? 'snow' : air === 'fog' ? null : day === 'night' ? 'flies' : 'dust';
  const eye = { value: new THREE.Vector3() };
  const time = { value: 0 };
  let mesh: THREE.Mesh | null = null;
  if (kind) {
    const k = KINDS[kind];
    const count = Math.round(k.count * (detail < 0.7 ? 0.45 : detail < 1 ? 0.7 : 1));
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < seed.length; i += 1) seed[i] = Math.random();
    geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
    geo.instanceCount = count;
    const dim = night ? 0.55 : 1;
    mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: kind === 'rain' || kind === 'snow' ? THREE.NormalBlending : THREE.AdditiveBlending, defines: { [kind.toUpperCase()]: '' },
      uniforms: { eye, time, box: { value: new THREE.Vector3(...k.box) }, fall: { value: k.fall }, blow: { value: k.blow }, size: { value: k.size }, tone: { value: new THREE.Vector3(...k.tone).multiplyScalar(kind === 'rain' || kind === 'snow' ? dim : 1) }, power: { value: k.a } },
      vertexShader: /* i18n-ignore: shader code */ `
        attribute vec4 seed; uniform vec3 eye; uniform vec3 box; uniform float time; uniform float fall; uniform float blow; uniform float size; varying vec2 u; varying float a;
        void main() {
          u = position.xy + 0.5; vec3 p = seed.xyz * box; float t = time; p.y -= t * fall * (0.75 + 0.5 * seed.w); p.x += t * blow * (0.7 + 0.6 * seed.w);
          #ifndef RAIN
            p.x += sin(t * (0.6 + seed.w) + seed.x * 40.0) * 0.45; p.z += cos(t * (0.5 + seed.y) + seed.z * 40.0) * 0.45;
          #endif
          vec3 mid = eye; mid.y = max(eye.y, box.y * 0.5 - 0.5); p = mod(p - mid + box * 0.5, box) - box * 0.5 + mid;
          vec4 v = viewMatrix * vec4(p, 1.0); float far = -v.z; a = smoothstep(0.4, 1.6, far) * (1.0 - smoothstep(box.x * 0.36, box.x * 0.5, far));
          #ifdef RAIN
            // a streak along its fall
            vec3 down = normalize((viewMatrix * vec4(blow, -fall, 0.0, 0.0)).xyz); vec2 along = normalize(down.xy + 1e-4); vec2 side = vec2(-along.y, along.x); v.xy += along * position.y * size * (0.4 + length(down.xy)) + side * position.x * (0.006 + far * 0.0011);
          #else
            v.xy += position.xy * size * (0.6 + 0.8 * seed.w) * (1.0 + far * 0.03);
          #endif
          #ifdef FLIES
            a *= smoothstep(0.3, 1.0, sin(t * (0.8 + seed.w * 1.4) + seed.x * 60.0));
          #endif
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* i18n-ignore: shader code */ `
        uniform vec3 tone; uniform float power; varying vec2 u; varying float a;
        void main() {
          #ifdef RAIN
            float k = (1.0 - abs(u.x * 2.0 - 1.0)) * smoothstep(0.0, 0.3, u.y) * smoothstep(1.0, 0.7, u.y);
          #else
            float k = 1.0 - smoothstep(0.35, 1.0, length(u * 2.0 - 1.0));
          #endif
          gl_FragColor = vec4(tone, a * k * power);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    mesh.frustumCulled = false; mesh.renderOrder = 11;
  }
  let wait = 7;
  let strike = 0;
  return {
    mesh, storm: air === 'rain',
    /** Lightning: how bright now, and whether the thunder begins. Never more than two flashes in a second, and none without movement. */
    update(dt: number, camera: THREE.Camera, motion: boolean): { flash: number; thunder: boolean } {
      time.value = (time.value + dt) % 3000;
      eye.value.copy(camera.position);
      if (air !== 'rain') return { flash: 0, thunder: false };
      let thunder = false;
      wait -= dt;
      if (wait < 0) { wait = 16 + Math.random() * 18; strike = 0.9; thunder = true; }
      strike = Math.max(0, strike - dt);
      const p = 0.9 - strike;
      const k = strike <= 0 ? 0 : p < 0.08 ? p / 0.08 : p < 0.3 ? 1 - (p - 0.08) / 0.22 : p < 0.5 ? 0.12 : p < 0.56 ? 0.75 : Math.max(0, 0.75 * (1 - (p - 0.56) / 0.34));
      return { flash: motion ? k * 0.8 : 0, thunder };
    },
    lighten() { const g = mesh?.geometry as THREE.InstancedBufferGeometry | undefined; if (g) g.instanceCount = Math.round(g.instanceCount * 0.5); },
  };
}
