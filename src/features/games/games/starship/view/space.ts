import * as THREE from 'three';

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
export function createPod(paint: readonly [string, string]) {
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
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 u; varying float rim; void main() { u = uv; vec4 q = modelViewMatrix * vec4(position, 1.0); rim = abs(dot(normalize(normalMatrix * normal), normalize(q.xyz))); gl_Position = projectionMatrix * q; }', // i18n-ignore: shader code
    fragmentShader: 'varying vec2 u; varying float rim; uniform float t; void main() { float k = u.y; float f = pow(k, 1.8) * pow(rim, 2.2) * (0.85 + 0.2 * sin(k * 26.0 + t * 40.0)); gl_FragColor = vec4(mix(vec3(1.0, 0.28, 0.03), vec3(1.0, 0.86, 0.5), k * k * rim) * f * 0.95, 1.0); }', // i18n-ignore: shader code
  }));
  flame.position.y = -2.0;
  flame.renderOrder = 5;
  group.add(flame);
  return { group, update(time: number) { (flame.material as THREE.ShaderMaterial).uniforms.t!.value = time; flame.scale.set(1, 1 + Math.sin(time * 31) * 0.08, 1); } };
}
