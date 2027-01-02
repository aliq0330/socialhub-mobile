import * as THREE from 'three';

import type { World } from '../engine/world';

/** Stars, a far cloud and a planet behind everything: one rectangle at the back of the picture, moved with the camera. */
export function createSpace(tone: readonly [string, string], detail: number) {
  const mat = new THREE.ShaderMaterial({
    depthWrite: false, uniforms: { t: { value: 0 }, aspect: { value: 1 }, off: { value: new THREE.Vector2() }, fast: { value: 1 }, planet: { value: new THREE.Vector3(0.62, 0.55, 0.42) }, low: { value: new THREE.Color(tone[0]) }, high: { value: new THREE.Color(tone[1]) } },
    vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = vec4(position.xy, 0.99999, 1.0); }',
    fragmentShader: /* i18n-ignore: shader code */ `
      varying vec2 p; uniform float t; uniform float aspect; uniform vec2 off; uniform float fast; uniform vec3 planet; uniform vec3 low; uniform vec3 high;
      float h(vec2 q) { q = fract(q * vec2(123.34, 456.21)); q += dot(q, q + 45.32); return fract(q.x * q.y); }
      float n(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
      float cloud(vec2 q) { float a = 0.5, s = 0.0; for (int i = 0; i < ${detail >= 1 ? 4 : 2}; i++) { s += a * n(q); q = q * 2.1 + 3.7; a *= 0.5; } return s; }
      float stars(vec2 q, float size, float many) { vec2 i = floor(q), f = fract(q) - 0.5; float r = h(i); vec2 o = vec2(h(i + 7.1), h(i + 3.3)) - 0.5; float d = length((f - o * 0.7) * vec2(1.0 / fast, 1.0)); return step(1.0 - many, r) * smoothstep(size, 0.0, d) * (0.6 + 0.4 * sin(t * (1.0 + r * 3.0) + r * 40.0)); }
      void main() {
        vec2 q = vec2(p.x * aspect, p.y);
        vec2 drift = off + vec2(t * 0.02 * fast, 0.0);
        float c = cloud(q * 1.3 + drift * 0.6 + 4.0);
        float c2 = cloud(q * 2.2 - drift * 0.3 + 9.0);
        vec3 col = vec3(0.004, 0.006, 0.016) + low * pow(c, 3.0) * 0.9 + high * pow(c2, 5.0) * 1.3;
        col += vec3(0.85, 0.92, 1.0) * (stars(q * 9.0 + drift * 9.0, 0.09, 0.4) + stars(q * 17.0 + drift * 12.0 + 5.0, 0.08, 0.35) * 0.6 + stars(q * 30.0 + drift * 16.0 + 2.0, 0.1, 0.3) * 0.35);
        // a planet, lit from the left
        if (planet.z > 0.0) {
          vec2 e = (q - vec2(planet.x * aspect, planet.y)) / planet.z; float d = length(e);
          if (d < 1.0) { vec3 nrm = vec3(e, sqrt(1.0 - d * d)); float l = max(0.0, dot(nrm, normalize(vec3(-0.75, 0.45, 0.35)))); float band = cloud(vec2(nrm.x * 1.5, nrm.y * 5.0) + vec2(t * 0.01, 1.0)); vec3 body = mix(vec3(0.1, 0.32, 0.62), vec3(0.86, 0.72, 0.55), band * 1.2); col = body * l * 1.1 + vec3(0.02, 0.05, 0.12) + vec3(0.3, 0.6, 1.0) * pow(1.0 - nrm.z, 3.0) * l; }
          else col += vec3(0.2, 0.5, 1.0) * exp(-(d - 1.0) * 14.0) * 0.5 * smoothstep(0.6, -0.8, e.x - e.y * 0.6);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  // drawn last of the solid things: only where nothing covers it
  mesh.renderOrder = 0;
  return {
    mesh,
    update(time: number, aspect: number, x: number, z: number, fast: number, planet: readonly [number, number, number]) {
      const u = mat.uniforms;
      u.t!.value = time; u.aspect!.value = aspect; (u.off!.value as THREE.Vector2).set(x * 0.012, -z * 0.012); u.fast!.value = fast; (u.planet!.value as THREE.Vector3).set(...planet);
    },
  };
}

/** The escape pod that takes somebody away: white shell, glass in front, a flame below. */
export function createPod(paint: readonly [string, string], trail: readonly [string, string] = ['#FFDB80', '#FF4708'], water = false) {
  const near = new THREE.Color(trail[0]);
  const far = new THREE.Color(trail[1]);
  const group = new THREE.Group();
  group.name = 'pod'; // i18n-ignore: name for the store's photographs
  const [shell, trim] = [new THREE.MeshStandardMaterial({ color: paint[0], roughness: 0.42, metalness: 0.25, side: THREE.DoubleSide }), new THREE.MeshStandardMaterial({ color: paint[1], roughness: 0.5, metalness: 0.1 })];
  const steel = new THREE.MeshStandardMaterial({ color: '#59606E', roughness: 0.4, metalness: 0.7 });
  const open = 0.95;
  const line = [[0.42, -0.3], [0.74, -0.16], [0.86, 0.1], [0.9, 0.8], [0.84, 1.5], [0.62, 2.0], [0.3, 2.24], [0, 2.3]].map(([x, y]) => new THREE.Vector2(x, y));
  group.add(new THREE.Mesh(new THREE.LatheGeometry(line, 36, open, Math.PI * 2 - open * 2), shell));
  const glass = new THREE.Mesh(new THREE.LatheGeometry(line.slice(2, 7), 20, -open, open * 2), new THREE.MeshStandardMaterial({ color: '#9FDCFF', roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.22, depthWrite: false }));
  glass.renderOrder = 6;
  group.add(glass);
  const at = (r: number, y: number, tube: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 40), m); o.rotation.x = Math.PI / 2; o.position.y = y; group.add(o); };
  at(0.87, 0.1, 0.05, trim); at(0.62, 1.98, 0.045, trim);
  for (const s of [-1, 1]) {
    const pts = line.slice(2, 6).map((v) => new THREE.Vector3(Math.sin(s * open) * v.x, v.y, Math.cos(s * open) * v.x));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.045, 8), trim));
  }
  const nozzle = new THREE.Mesh(new THREE.LatheGeometry([[0.3, -0.24], [0.28, -0.4], [0.46, -0.72], [0.42, -0.72], [0.2, -0.44]].map(([x, y]) => new THREE.Vector2(x, y)), 24), steel);
  group.add(nozzle);
  for (let i = 0; i < 3; i += 1) { const a = (i / 3) * Math.PI * 2 + Math.PI; const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.6, 0.42), trim); fin.position.set(Math.sin(a) * 0.95, 0.05, Math.cos(a) * 0.95); fin.rotation.set(0.25, a, 0, 'YXZ'); group.add(fin); }
  const flame = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.05, 2.6, 18, 4, true), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, near: { value: near }, far: { value: far }, water: { value: water ? 1 : 0 } }, vertexShader: 'varying vec2 u; varying float rim; void main() { u = uv; vec4 q = modelViewMatrix * vec4(position, 1.0); rim = abs(dot(normalize(normalMatrix * normal), normalize(q.xyz))); gl_Position = projectionMatrix * q; }', // i18n-ignore: shader code
    fragmentShader: 'varying vec2 u; varying float rim; uniform float t; uniform vec3 near; uniform vec3 far; uniform float water; void main() { float k = u.y; float f = pow(k, 1.8) * pow(rim, 2.2) * (0.85 + 0.2 * sin(k * 26.0 + t * 40.0)); vec2 q = vec2(u.x * 14.0, k * 9.0 + t * 6.0); vec2 c = fract(q) - 0.5; float drop = smoothstep(0.1, 0.0, abs(length(c) - 0.28)) * step(0.4, fract(sin(dot(floor(q), vec2(12.98, 78.23))) * 43758.5)); f = mix(f, (pow(k, 0.8) * 0.25 + drop * 0.9) * pow(rim, 0.7), water); gl_FragColor = vec4(mix(far, near, k * k * rim) * f * 0.95, 1.0); }', // i18n-ignore: shader code
  }));
  flame.position.y = -2.0;
  flame.renderOrder = 5;
  group.add(flame);
  return { group, update(time: number) { (flame.material as THREE.ShaderMaterial).uniforms.t!.value = time; flame.scale.set(1, 1 + Math.sin(time * 31) * 0.08, 1); } };
}

const QUAD = 'varying vec2 p; void main() { p = position.xy; gl_Position = vec4(position.xy, 0.99999, 1.0); }';
const NOISE = /* i18n-ignore: shader code */ `
  float h(vec2 q) { q = fract(q * vec2(123.34, 456.21)); q += dot(q, q + 45.32); return fract(q.x * q.y); }
  float n(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }`;

/** What lies behind the place: space, the polar night with its lights over a field of snow, or the deep sea. */
export function createBackdrop(place: number, tone: readonly [string, string], detail: number): { mesh: THREE.Mesh; update(time: number, aspect: number, x: number, z: number, fast: number, planet: readonly [number, number, number]): void } {
  if (place === 0) return createSpace(tone, detail);
  const uniforms = { t: { value: 0 }, aspect: { value: 1 }, off: { value: new THREE.Vector2() }, low: { value: new THREE.Color(tone[0]) }, high: { value: new THREE.Color(tone[1]) }, deep: { value: 0 } };
  const polar = /* i18n-ignore: shader code */ `
    varying vec2 p; uniform float t; uniform float aspect; uniform vec2 off; uniform vec3 low; uniform vec3 high; uniform float deep; ${NOISE}
    float curtain(vec2 q, float k) { float w = n(vec2(q.x * 1.4 + k, t * 0.06 + k)) * 0.9 + n(vec2(q.x * 4.0 - t * 0.05, k)) * 0.25; float d = q.y - w * 0.8 + 0.25; return smoothstep(0.0, 0.06, d) * exp(-d * 2.6) * (0.55 + 0.45 * n(vec2(q.x * 16.0 + k * 3.0, t * 0.35))); }
    void main() {
      vec2 q = vec2(p.x * aspect, p.y);
      // around the station there is only snow in the blue light of the night
      vec2 s = q * 2.0 + off * 6.0; float drift = n(s * vec2(1.2, 2.6)) * 0.6 + n(s * vec2(3.0, 7.0)) * 0.4;
      vec3 field = mix(vec3(0.035, 0.07, 0.15), vec3(0.11, 0.18, 0.32), drift);
      vec3 sky = mix(vec3(0.012, 0.03, 0.085), vec3(0.003, 0.006, 0.02), clamp(p.y * 0.6 + 0.5, 0.0, 1.0));
      vec2 g = q * 16.0; vec2 f = fract(g) - 0.5; float r = h(floor(g)); sky += vec3(0.8, 0.9, 1.0) * step(0.72, r) * smoothstep(0.09, 0.0, length(f)) * (0.6 + 0.4 * sin(t * (1.0 + r * 3.0) + r * 40.0));
      sky += (low * 2.2 + vec3(0.04, 0.5, 0.3)) * curtain(q, 1.0) * 0.9 + (high * 1.6 + vec3(0.02, 0.25, 0.3)) * curtain(q * 0.8 + 0.4, 5.0) * 0.7;
      float ridge = -0.5 + n(vec2(q.x * 2.1, 3.0)) * 0.34 + n(vec2(q.x * 6.0, 8.0)) * 0.1; float snow = n(vec2(q.x * 12.0, q.y * 14.0));
      sky = mix(mix(vec3(0.07, 0.12, 0.24), vec3(0.3, 0.42, 0.6), smoothstep(0.35, 0.75, snow + (q.y - ridge) * 1.5)), sky, smoothstep(0.0, 0.012, q.y - ridge));
      gl_FragColor = vec4(mix(field, sky, deep), 1.0);
      #include <colorspace_fragment>
    }`;
  const sea = /* i18n-ignore: shader code */ `
    varying vec2 p; uniform float t; uniform float aspect; uniform vec2 off; uniform vec3 low; uniform vec3 high; uniform float deep; ${NOISE}
    void main() {
      vec2 q = vec2(p.x * aspect, p.y) + off * 2.0;
      float up = clamp(p.y * 0.5 + 0.5, 0.0, 1.0);
      vec3 c = mix(vec3(0.002, 0.018, 0.04), vec3(0.01, 0.13, 0.2), up * up) + low * 0.12 * n(q * 1.4 + t * 0.03) + high * 0.05 * n(q * 2.6 - t * 0.02);
      // light from far above, in slow beams
      float a = q.x + q.y * 0.35; float beams = pow(n(vec2(a * 3.0 + t * 0.05, 1.0)), 3.0) + pow(n(vec2(a * 7.0 - t * 0.07, 6.0)), 4.0); c += vec3(0.05, 0.3, 0.36) * beams * (0.2 + up * 0.9) * mix(0.5, 1.2, deep);
      // what swims by: small lights, and bubbles
      vec2 g = vec2(q.x * 9.0, q.y * 9.0 - t * 0.35); vec2 f = fract(g) - 0.5; float r = h(floor(g)); vec2 o = vec2(h(floor(g) + 3.1), h(floor(g) + 8.7)) - 0.5; float d = length(f - o * 0.6);
      c += vec3(0.3, 0.75, 0.8) * step(0.78, r) * (smoothstep(0.02, 0.0, abs(d - 0.05 - r * 0.03)) * 0.5 + smoothstep(0.03, 0.0, d) * 0.3);
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthWrite: false, uniforms, vertexShader: QUAD, fragmentShader: place === 1 ? polar : sea }));
  mesh.frustumCulled = false;
  return {
    mesh,
    // the planet of the ship stands left of the middle while the pod flies and while the winners stand: then the open sky is seen
    update(time, aspect, x, z, _fast, planet) { const deep = planet[0] < 0 ? 1 : 0; uniforms.t.value = time; uniforms.aspect.value = aspect; uniforms.off.value.set(x * 0.05, -z * 0.05); uniforms.deep.value = deep; },
  };
}

/** Snow over the station and its yard, bubbles around the submarine: points that wrap around what the camera looks at, never inside a room. */
export function createWeather(place: number, w: World, detail: number): { mesh: THREE.Points; update(time: number, x: number, z: number, storm: boolean): void; dispose(): void } | null {
  if (place === 0) return null;
  const many = Math.round((place === 1 ? 900 : 320) * (detail < 1 ? 0.5 : 1));
  const [spanX, spanZ, tall] = [26, 22, place === 1 ? 7 : 9];
  const at = new Float32Array(many * 3);
  for (let i = 0; i < many; i += 1) { const r = (k: number) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); }; at.set([r(1) * spanX, r(2) * tall, r(3) * spanZ], i * 3); }
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3));
  // where there is a roof: one point of the picture is one metre
  const roof = new Uint8Array(w.w * w.h * 4);
  for (let z = 0; z < w.h; z += 1) for (let x = 0; x < w.w; x += 1) { const r = w.roomAt(x + 0.5, z + 0.5); roof[(z * w.w + x) * 4] = r >= 0 && w.ids[r] !== w.open ? 255 : 0; }
  const map = new THREE.DataTexture(roof, w.w, w.h, THREE.RGBAFormat);
  map.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: place === 1 ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: { t: { value: 0 }, at: { value: new THREE.Vector2() }, roof: { value: map }, storm: { value: 0 } },
    vertexShader: /* i18n-ignore: shader code */ `uniform float t; uniform vec2 at; uniform sampler2D roof; uniform float storm; varying float on;
      void main() {
        vec3 q = position; float k = fract(q.x * 7.31 + q.z * 3.17);
        ${place === 1 ? `q.y = mod(q.y - t * (0.9 + k * 0.7), ${tall.toFixed(1)}); q.x += t * (0.5 + storm) + sin(t * 0.8 + k * 20.0) * 0.3; q.z += sin(t * 0.6 + k * 30.0) * 0.3;` : `q.y = mod(q.y + t * (0.5 + k * 0.6), ${tall.toFixed(1)}) - 5.0; q.x += sin(t * 1.3 + k * 30.0) * 0.12; q.z += cos(t * 1.1 + k * 30.0) * 0.12;`}
        vec2 o = at - vec2(${(spanX / 2).toFixed(1)}, ${(spanZ / 2).toFixed(1)}); q.xz = mod(q.xz - o, vec2(${spanX.toFixed(1)}, ${spanZ.toFixed(1)})) + o;
        vec2 c = q.xz / vec2(${w.w.toFixed(1)}, ${w.h.toFixed(1)}); float inside = step(0.0, c.x) * step(c.x, 1.0) * step(0.0, c.y) * step(c.y, 1.0) * texture2D(roof, c).r;
        on = 1.0 - step(0.5, inside);
        vec4 e = viewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * e; gl_PointSize = on * ${place === 1 ? '(26.0 + k * 34.0)' : '(20.0 + k * 60.0)'} / max(1.0, -e.z);
      }`,
    fragmentShader: place === 1
      ? 'varying float on; void main() { float d = length(gl_PointCoord - 0.5); if (on < 0.5 || d > 0.5) discard; gl_FragColor = vec4(0.86, 0.93, 1.0, smoothstep(0.5, 0.1, d) * 0.8); }' // i18n-ignore: shader code
      : 'varying float on; void main() { float d = length(gl_PointCoord - 0.5); if (on < 0.5 || d > 0.5) discard; float k = smoothstep(0.12, 0.0, abs(d - 0.38)) * 0.55 + smoothstep(0.14, 0.0, length(gl_PointCoord - vec2(0.36, 0.34))) * 0.6; gl_FragColor = vec4(vec3(0.45, 0.85, 0.95) * k, 1.0); }', // i18n-ignore: shader code
  });
  const mesh = new THREE.Points(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 9;
  return { mesh, update(time, x, z, storm) { const u = mat.uniforms; u.t!.value = time; (u.at!.value as THREE.Vector2).set(x, z); u.storm!.value = storm ? 1 : 0; }, dispose() { map.dispose(); } };
}
