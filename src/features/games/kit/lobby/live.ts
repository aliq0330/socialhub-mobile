import * as THREE from 'three';

/** What lives in several of the waiting halls: flames, dust in the light, water. Each is one drawing call and needs no simulation. */

const QUAD = new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0]);
const NOISE = /* i18n-ignore: shader code */ `
  float dot2(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(dot2(i), dot2(i + vec2(1.0, 0.0)), f.x), mix(dot2(i + vec2(0.0, 1.0)), dot2(i + vec2(1.0, 1.0)), f.x), f.y); }`;

export interface Flame { x: number; y: number; z: number; /** Half its width, and its height, in metres. */ wide: number; tall: number }
/** Flames that always turn to the viewer. */
export function createFlames(list: readonly Flame[], edge = '#FF3A08', heart = '#FFD873'): { mesh: THREE.Object3D; update(time: number): void } {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(QUAD, 3));
  geo.setAttribute('foot', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((f, i) => [f.x, f.y, f.z, i * 3.7])), 4));
  geo.setAttribute('size', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((f) => [f.wide, f.tall])), 2));
  geo.instanceCount = list.length;
  const time = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { time, edge: { value: new THREE.Color(edge) }, heart: { value: new THREE.Color(heart) } },
    vertexShader: /* i18n-ignore: shader code */ `
      attribute vec4 foot; attribute vec2 size; varying vec2 u; varying float seed;
      void main() { u = position.xy; seed = foot.w; vec3 to = cameraPosition - foot.xyz; vec3 side = normalize(vec3(to.z, 0.0, -to.x) + vec3(0.0001));
        gl_Position = projectionMatrix * viewMatrix * vec4(foot.xyz + side * position.x * size.x + vec3(0.0, position.y * size.y, 0.0), 1.0); }`,
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform float time; uniform vec3 edge; uniform vec3 heart; varying vec2 u; varying float seed; ${NOISE}
      void main() {
        float t = time * 1.9 + seed; float n = soft(vec2(u.x * 2.2 + seed, u.y * 2.6 - t)) * 0.65 + soft(vec2(u.x * 5.0 - seed, u.y * 5.5 - t * 1.7)) * 0.35;
        float bend = (soft(vec2(seed, u.y * 1.4 - t * 0.7)) - 0.5) * 0.9 * u.y; float x = abs(u.x + bend);
        float shape = (1.0 - u.y) * smoothstep(-0.06, 0.16, u.y) * 0.92; float k = smoothstep(0.0, 0.42, shape - x + (n - 0.55) * 0.75 * (0.35 + u.y)) * smoothstep(0.0, 0.05, u.y) * smoothstep(1.0, 0.8, u.y) * smoothstep(1.0, 0.8, x);
        vec3 c = mix(edge, heart, smoothstep(0.35, 0.95, k * (1.15 - u.y * 0.6))); gl_FragColor = vec4(c * k * 1.35, k * 0.6);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  return { mesh, update(t) { time.value = t; } };
}

/** Dust, embers or gold in the air of a box: `rise` metres a second upwards (or down). */
export function createMotes(count: number, box: readonly [number, number, number, number, number, number], look: { color: string; size: number; rise: number; power?: number }): { mesh: THREE.Object3D; update(time: number): void } {
  const [x0, y0, z0, x1, y1, z1] = box;
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geo.setAttribute('own', new THREE.InstancedBufferAttribute(new Float32Array(count * 4).map(() => Math.random()), 4));
  geo.instanceCount = count;
  const time = { value: 0 };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time, low: { value: new THREE.Vector3(x0, y0, z0) }, span: { value: new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0) }, tone: { value: new THREE.Color(look.color).multiplyScalar(look.power ?? 1) }, size: { value: look.size }, rise: { value: look.rise } },
    vertexShader: /* i18n-ignore: shader code */ `
      attribute vec4 own; uniform float time; uniform vec3 low; uniform vec3 span; uniform float size; uniform float rise; varying vec2 u; varying float on;
      void main() {
        u = position.xy; float y = fract(own.y + time * rise * (0.6 + own.w * 0.8) / span.y);
        vec3 p = low + span * vec3(own.x, y, own.z) + vec3(sin(time * 0.5 + own.w * 40.0), 0.0, cos(time * 0.4 + own.x * 40.0)) * 0.22;
        on = smoothstep(0.0, 0.12, y) * smoothstep(1.0, 0.75, y) * (0.55 + 0.45 * sin(time * (1.0 + own.w * 2.0) + own.z * 30.0)); vec4 v = viewMatrix * vec4(p, 1.0); on *= smoothstep(0.6, 1.8, -v.z); v.xy += position.xy * size * (0.5 + own.w); gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: 'uniform vec3 tone; varying vec2 u; varying float on; void main() { float k = max(0.0, 1.0 - length(u)); gl_FragColor = vec4(tone * k * k * on, 1.0); }',
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return { mesh, update(t) { time.value = t; } };
}

/** Water of a fountain: still basins with rings, and the curtain that falls from one into the other. */
export function createWater(at: { x: number; z: number }, basins: readonly { y: number; r: number }[], fall: { r: number; r1: number; y0: number; y1: number }, tone: { low: string; high: string }): { group: THREE.Group; update(time: number): void } {
  const group = new THREE.Group();
  group.position.set(at.x, 0, at.z);
  const shared = { time: { value: 0 }, low: { value: new THREE.Color(tone.low) }, high: { value: new THREE.Color(tone.high) } };
  const still = new THREE.ShaderMaterial({
    uniforms: { ...shared, ring: { value: fall.r1 } },
    vertexShader: 'varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform float time; uniform vec3 low; uniform vec3 high; uniform float ring; varying vec2 p;
      void main() {
        float d = length(p); float rings = sin((d - ring) * 34.0 - time * 6.0) * exp(-abs(d - ring) * 5.0); vec2 q = p * 7.0; float web = 0.0;
        for (int i = 0; i < 3; i++) { q += vec2(sin(q.y * 1.3 + time * 0.9), cos(q.x * 1.2 - time * 0.7)); web += abs(sin(q.x + q.y)); }
        float glint = pow(1.0 - web / 3.0, 3.0) * 1.5 + max(0.0, rings) * 0.55 + smoothstep(0.07, 0.0, abs(d - ring)) * 0.5;
        gl_FragColor = vec4(mix(low, high, clamp(glint, 0.0, 0.9)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  for (const b of basins) { const m = new THREE.Mesh(new THREE.CircleGeometry(b.r, 40).rotateX(-Math.PI / 2), still); m.position.y = b.y; group.add(m); }
  const steps = 8;
  const line = Array.from({ length: steps + 1 }, (_, i) => { const t = i / steps; return new THREE.Vector2(fall.r + (fall.r1 - fall.r) * Math.sqrt(t), fall.y0 + (fall.y1 - fall.y0) * t); });
  const curtain = new THREE.Mesh(new THREE.LatheGeometry(line, 44), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: shared,
    vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform float time; uniform vec3 high; varying vec2 u; ${NOISE}
      void main() {
        float s = fract(u.x * 16.0); float jet = smoothstep(0.34, 0.06, abs(s - 0.5)); float n = soft(vec2(floor(u.x * 16.0) * 7.0 + s * 3.0, u.y * 5.0 - time * 5.5));
        float k = jet * (0.30 + 0.70 * n) * smoothstep(0.0, 0.05, u.y); gl_FragColor = vec4(high * (0.75 + 0.5 * n), k * 0.72);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  curtain.renderOrder = 5;
  group.add(curtain);
  return { group, update(t) { shared.time.value = t; } };
}
