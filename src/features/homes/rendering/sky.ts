import * as THREE from 'three';

import { OUT, SKY } from './glsl.ts';
import type { HomeQuality } from './levels.ts';
import type { HomeUniforms } from './materials.ts';

/** The world around the plot: sky with clouds, stars and moon, hills on the horizon, and meadow up to them. */
export function createSurroundings(u: HomeUniforms, quality: HomeQuality): { group: THREE.Group; plot(w: number, d: number): void; dispose(): void } {
  const NOISE = /* glsl */ `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < ${{ low: 3, medium: 4, high: 5 }[quality]}; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }`;
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 20),
    new THREE.ShaderMaterial({
      uniforms: u,
      side: THREE.BackSide,
      depthWrite: false,
      toneMapped: false,
      vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww * vec4(1.0, 1.0, 0.99999, 1.0); }',
      fragmentShader: /* glsl */ `precision highp float; uniform float uClock, uNight; varying vec3 vD; ${SKY} ${OUT} ${NOISE}
      void main() {
        vec3 d = normalize(vD);
        vec3 c = skyAt(vec3(d.x, max(d.y, 0.0), d.z));
        float s = max(dot(d, uSunDir), 0.0);
        c += uSunColor * mix(smoothstep(0.99985, 0.99993, s) * 9.0, smoothstep(0.99965, 0.9998, s) * 26.0, uNight);
        if (d.y > 0.0) {
          vec2 q = floor(d.xz / (d.y + 0.35) * 210.0);
          float st = hash(q); c += uNight * step(0.9972, st) * vec3(0.5, 0.55, 0.7) * fract(st * 991.0) * (0.75 + 0.25 * sin(uClock * 2.0 + st * 900.0)) * smoothstep(0.0, 0.25, d.y);
          vec2 p = d.xz / (d.y + 0.16) * 0.9 + uClock * 0.002;
          float f = fbm(p * 1.5), m = smoothstep(0.5, 0.85, f) * smoothstep(0.02, 0.22, d.y);
          vec3 light = mix(uHorizon * 1.05 + uSunColor * 0.09, uZenith * 0.7 + uHorizon * 0.35, smoothstep(0.55, 0.95, f)) + uGlow * pow(s, 4.0) * 0.5;
          c = mix(c, light, m * 0.8);
        }
        float a = atan(d.x, d.z);
        float e = 0.02 + 0.055 * fbm(vec2(a * 3.0, 3.0)), e2 = 0.006 + 0.022 * fbm(vec2(a * 7.0, 9.0)) + 0.012 * fbm(vec2(a * 70.0, 2.0));
        vec3 haze = mix(uHorizon, uGround, 0.25);
        c = mix(c, mix(uGround * vec3(0.7, 1.05, 0.75), haze, 0.55), smoothstep(0.0015, -0.0015, d.y - e));
        c = mix(c, mix(uGround * vec3(0.42, 0.8, 0.3) * (0.75 + 0.5 * noise(vec2(a * 160.0, d.y * 420.0))), haze, 0.4), smoothstep(0.001, -0.001, d.y - e2));
        gl_FragColor = shown(c, 400.0);
      }`,
    }),
  );
  sky.frustumCulled = false;
  // after everything that hides it: what is not seen is not worked out
  sky.renderOrder = 2;
  const uPlot = { value: new THREE.Vector2(12, 12) };
  const land = new THREE.Mesh(
    new THREE.CircleGeometry(260, 64).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { ...u, uPlot },
      toneMapped: false,
      vertexShader: 'varying vec3 vW; void main() { vW = position; vW.y = -0.03; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
      fragmentShader: /* glsl */ `precision highp float; uniform vec3 uEye; uniform vec2 uPlot; varying vec3 vW; ${SKY} ${OUT} ${NOISE}
      void main() {
        if (all(lessThan(abs(vW.xz), uPlot - 0.02))) discard;
        float d = distance(vW, uEye);
        float n = fbm(vW.xz * 0.05), m = noise(vW.xz * 1.7) * 0.6 + noise(vW.xz * 6.0) * 0.4;
        vec3 c = uGround * mix(vec3(0.6, 1.1, 0.3), vec3(1.35, 1.5, 0.5), n) * (0.75 + 0.5 * m);
        vec2 o = max(abs(vW.xz) - uPlot, 0.0);
        float edge = length(o);
        c *= 0.82 + 0.18 * smoothstep(0.0, 1.2, edge);
        // far away it is the colour of the wood at its end
  c = mix(c, mix(uGround * vec3(0.42, 0.8, 0.3), mix(uHorizon, uGround, 0.25), 0.4), 1.0 - exp(-max(0.0, d - 15.0) / 110.0));
        gl_FragColor = shown(c, d);
      }`,
    }),
  );
  land.frustumCulled = false;
  land.renderOrder = 1;
  const group = new THREE.Group();
  group.add(sky, land);
  return {
    group,
    plot: (w, d) => void uPlot.value.set(w / 2, d / 2),
    dispose() {
      for (const m of [sky, land]) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    },
  };
}
