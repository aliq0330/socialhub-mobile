import * as THREE from 'three';

import type { SkyLook } from '../skins';

import type { Below } from './worlds';

/** Where the sun stands: the same in `tools/games/balloons/{sky,kit}.py`. */
export const SUN = new THREE.Vector3(0.45, 0.66, 0.6).normalize();
/** Height of the sea: the same in `tools/games/balloons/pirate.py`. */
export const SEA = -14.5;
/** Colours that sky, isles and people share. */
export function airOf(look: SkyLook, fog: number) {
  const c = (v: string) => new THREE.Color(v);
  return { uTop: { value: c(look.top) }, uMiddle: { value: c(look.middle) }, uFoot: { value: c(look.foot) }, uSun: { value: c(look.sun).multiplyScalar(look.power) }, uSky: { value: c(look.fill).multiplyScalar(look.fillPower) }, uLit: { value: c(look.lit) }, uShade: { value: c(look.shade) }, uHaze: { value: c(look.haze) }, uStars: { value: look.stars }, uFog: { value: fog }, uTime: { value: 0 } };
}
export type Air = ReturnType<typeof airOf>;
const CLOUD = /* i18n-ignore: shader code */ 'vec3 cloudTone(float sun, float sky) { return mix(uShade, uLit, clamp(sun * 0.85 + sky * 0.3 - 0.05, 0.0, 1.0)); }';
const HASH = /* i18n-ignore: shader code */ 'float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }';
const FLAT = /* i18n-ignore: shader code */ 'varying vec3 w; void main() { w = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }';
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
/** The dome stays round the eye and behind everything. */
const DOME = /* i18n-ignore: shader code */ 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; gl_Position.z *= 0.99999; }';
export interface Sky { group: THREE.Group; update(time: number): void; lighten(): void }

/** The dome with its clouds (one drawn picture, painted here in the colours of the hour), and under the arena two soft layers of cloud or the sea. */
export function createSky(air: Air, below: Exclude<Below, 'space'>, clouds: THREE.Texture, noise: THREE.Texture, detail: number): Sky {
  // the picture closes behind the viewer: a smaller copy of it would show a line there
  clouds.generateMipmaps = false; clouds.minFilter = THREE.LinearFilter; clouds.wrapS = THREE.RepeatWrapping; clouds.needsUpdate = true;
  const group = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { ...air, uClouds: { value: clouds }, uWay: { value: SUN } }, defines: below === 'sea' ? { SEA: '1' } : {},
    vertexShader: DOME,
    fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D uClouds; uniform vec3 uTop, uMiddle, uFoot, uSun, uLit, uShade, uHaze, uWay; uniform float uStars, uTime; varying vec3 d; ${CLOUD} ${HASH}
      void main() {
        vec3 n = normalize(d);
        float h = max(n.y, 0.0);
        vec3 col = mix(uFoot, uMiddle, smoothstep(0.0, 0.3, h)); col = mix(col, uTop, smoothstep(0.18, 0.85, h));
        float s = max(dot(n, uWay), 0.0);
        col += uSun * (pow(s, 6.0) * 0.07 + pow(s, 60.0) * 0.16 + smoothstep(0.9988, 0.9994, s) * 3.0);
        if (uStars > 0.0) { vec3 q = n * 90.0; vec3 c = floor(q); float r = hash(c); vec3 f = fract(q) - 0.5; col += vec3(0.9, 0.95, 1.0) * uStars * step(0.985, r) * smoothstep(0.28, 0.0, length(f)) * smoothstep(0.05, 0.4, h) * (0.7 + 0.3 * sin(uTime * 2.0 + r * 900.0)); }
        vec2 uv = vec2(0.5 + atan(n.x, -n.z) / 6.2831853, 0.5 - asin(clamp(n.y, -1.0, 1.0)) / 3.14159265);
        vec3 t = texture2D(uClouds, uv).rgb;
        vec3 cloud = cloudTone(t.r * t.r, t.g * t.g) + uSun * pow(s, 10.0) * 0.1;
        // far heaps melt into the air
        cloud = mix(cloud, uFoot, smoothstep(0.16, -0.02, n.y) * smoothstep(-0.34, -0.04, n.y) * 0.45);
        col = mix(col, cloud, smoothstep(0.1, 0.9, t.b));
        #ifdef SEA
        // where air and water meet there is only light
        col = mix(col, uHaze, smoothstep(0.075, -0.005, n.y));
        #endif
        gl_FragColor = vec4(col, 1.0);${END}`,
  }));
  dome.frustumCulled = false; dome.renderOrder = 4;
  group.add(dome);
  if (below === 'sea') { group.add(createSea(air, noise, detail)); return { group, update() {}, lighten() {} }; }
  const layers = (detail < 1 ? [-15] : [-13, -17.5]).map((y, i) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(150, 40).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...air, uNoise: { value: noise }, uSeed: { value: i * 0.37 }, uThick: { value: i === 0 && detail >= 1 ? 0.75 : 1 } },
      vertexShader: FLAT,
      fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D uNoise; uniform vec3 uLit, uShade; uniform float uTime, uSeed, uThick; varying vec3 w; ${CLOUD}
        void main() {
          vec2 p = w.xz * 0.006 + uSeed;
          float a = texture2D(uNoise, p + vec2(uTime * 0.0021, uTime * 0.0013)).b; float b = texture2D(uNoise, p * 2.7 - vec2(uTime * 0.0036, 0.0)).b;
          float n = a * 0.62 + b * 0.38;
          float thick = smoothstep(0.4, 0.62, n) * uThick * smoothstep(150.0, 60.0, length(w.xz)) * smoothstep(3.0, 16.0, distance(w, cameraPosition));
          float c = texture2D(uNoise, p + vec2(uTime * 0.0021, uTime * 0.0013) + vec2(0.012, 0.016)).b;
          gl_FragColor = vec4(cloudTone(clamp(0.55 + (n - c) * 3.0, 0.0, 1.0), 0.8), thick * 0.92);${END}`,
    }));
    m.position.y = y; m.renderOrder = 5 - i * 0.1; m.frustumCulled = false; group.add(m);
    return m;
  });
  return { group, update() {}, lighten() { for (const l of layers.slice(1)) l.visible = false; } };
}

/** Turquoise water: two patterns drift over each other, the sun glitters on it, far out it melts into the light. */
function createSea(air: Air, noise: THREE.Texture, detail: number): THREE.Mesh {
  const sea = new THREE.Mesh(new THREE.CircleGeometry(560, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { ...air, uNoise: { value: noise }, uWay: { value: SUN } }, defines: detail < 0.7 ? { PLAIN: '1' } : {},
    vertexShader: FLAT,
    fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D uNoise; uniform vec3 uTop, uMiddle, uFoot, uSun, uSky, uHaze, uWay; uniform float uTime; varying vec3 w;
      void main() {
        float far = distance(w, cameraPosition); vec3 e = (cameraPosition - w) / far;
        vec2 p = w.xz;
        vec2 a = texture2D(uNoise, p * 0.043 + vec2(uTime * 0.011, uTime * 0.007)).gb; vec2 b = texture2D(uNoise, p * 0.021 - vec2(uTime * 0.008, -uTime * 0.005)).bg;
        vec2 slope = a + b - 1.0;
        #ifndef PLAIN
        slope += (texture2D(uNoise, p * 0.16 + vec2(-uTime * 0.02, uTime * 0.027)).gb - 0.5) * 0.7;
        #endif
        // far waves are too small to be seen one by one
        slope *= 0.5 / (1.0 + far * 0.008);
        vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
        float wide = texture2D(uNoise, p * 0.0037 + 0.3).b;
        float swell = a.x * 0.5 + b.y * 0.5;
        vec3 body = mix(vec3(0.006, 0.17, 0.33), vec3(0.03, 0.52, 0.55), smoothstep(0.3, 0.7, wide + slope.x * 0.6)) * (uSun * 0.22 + uSky * 0.42);
        // the light comes through the crests
        body += vec3(0.02, 0.34, 0.3) * smoothstep(0.5, 0.75, swell) * uSun * 0.12;
        vec3 r = reflect(-e, n); r.y = abs(r.y);
        vec3 air = mix(mix(uFoot, uMiddle, smoothstep(0.0, 0.3, r.y)), uTop, smoothstep(0.18, 0.85, r.y));
        float edge = 0.03 + 0.75 * pow(1.0 - max(dot(e, n), 0.0), 4.0);
        vec3 col = mix(body, air, edge);
        float glint = max(dot(r, uWay), 0.0);
        col += uSun * (pow(glint, 420.0) * 2.4 + pow(glint, 24.0) * 0.1);
        float foam = smoothstep(0.66, 0.8, a.y * 0.6 + b.x * 0.55) * smoothstep(170.0, 40.0, far);
        col = mix(col, vec3(0.92, 0.98, 1.0) * (uSun * 0.3 + uSky * 0.4), foam * 0.55);
        col = mix(col, uHaze, 1.0 - exp(-max(0.0, far - 40.0) * 0.0062));
        gl_FragColor = vec4(col, 1.0);${END}`,
  }));
  sea.position.y = SEA; sea.renderOrder = 3; sea.frustumCulled = false;
  return sea;
}

/** Space: stars and mist of many colours, a blue world far below the station, another one with a ring, and its moon. Nothing of it is a picture. */
export function createSpace(air: Air, noise: THREE.Texture, detail: number): Sky {
  const group = new THREE.Group();
  const low = detail < 0.7;
  const uniforms = { ...air, uNoise: { value: noise }, uWay: { value: SUN } };
  // the edge of the world below, seen from its middle: used by the dome for the glow of its air
  const [R, DOWN] = [300, 372];
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms, defines: { EDGE: Math.asin(R / DOWN).toFixed(4), ...(low ? { PLAIN: '1' } : {}) },
    vertexShader: DOME,
    fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D uNoise; uniform vec3 uTop, uMiddle, uFoot, uSun, uWay; uniform float uTime; varying vec3 d; ${HASH}
      // the pattern is sand; from its smaller pictures it is soft like mist
      float mist(vec3 p, float soft) { vec3 a = abs(normalize(p)); a = a * a * a; a /= a.x + a.y + a.z; return dot(a, vec3(textureLod(uNoise, p.yz, soft).b, textureLod(uNoise, p.xz + 0.31, soft).b, textureLod(uNoise, p.xy + 0.67, soft).b)); }
      vec3 stars(vec3 n, float many, float rare, float size) { vec3 q = n * many; vec3 c = floor(q); float r = hash(c); vec3 f = fract(q) - 0.5; float t = fract(r * 731.0); vec3 tone = mix(vec3(0.7, 0.82, 1.0), vec3(1.0, 0.86, 0.68), t); return tone * step(rare, r) * smoothstep(size, 0.0, length(f)) * (0.65 + 0.35 * sin(uTime * (1.0 + t * 2.0) + r * 900.0)); }
      void main() {
        vec3 n = normalize(d);
        vec3 col = mix(uFoot, uMiddle, smoothstep(-0.5, 0.25, n.y)) * 0.45; col = mix(col, uTop, smoothstep(0.1, 0.9, n.y));
        float a = mist(n * 0.31, 3.4);
        #ifdef PLAIN
        float m = a; float fine = 0.5;
        #else
        float fine = mist(n * 0.83 + 0.2, 2.6); float m = a * 0.65 + fine * 0.35;
        #endif
        // a band of mist across the whole sky
        float band = exp(-pow(dot(n, normalize(vec3(0.42, 0.72, -0.55))) * 2.1 + (a - 0.5) * 0.9, 2.0));
        float veil = smoothstep(0.34, 0.72, m) * band;
        vec3 hue = mix(vec3(0.16, 0.3, 0.95), vec3(0.95, 0.2, 0.62), smoothstep(-0.5, 0.6, n.x + (a - 0.5) * 1.4)); hue = mix(hue, vec3(0.12, 0.85, 0.9), smoothstep(0.35, 0.9, n.z - 0.2) * 0.7);
        col += hue * veil * 0.62 + mix(hue, vec3(1.0, 0.75, 0.9), 0.45) * pow(veil, 3.0) * 0.4;
        // dark lanes in the mist
        col *= 1.0 - 0.4 * band * smoothstep(0.5, 0.8, fine);
        col += stars(n, 62.0, 0.988, 0.2) * 1.5 + stars(n, 130.0, 0.975 - band * 0.02, 0.3) * 0.75;
        float s = max(dot(n, uWay), 0.0);
        col += uSun * (pow(s, 14.0) * 0.05 + pow(s, 180.0) * 0.45 + smoothstep(0.9991, 0.9996, s) * 4.0);
        // the air of the world below, just over its edge
        float over = acos(clamp(-n.y, -1.0, 1.0)) - EDGE;
        col += vec3(0.18, 0.55, 1.0) * exp(-max(over, 0.0) * 17.0) * (0.35 + 0.65 * smoothstep(-0.8, 0.7, dot(normalize(vec3(n.x, 0.0, n.z) + 0.0001), normalize(vec3(uWay.x, 0.0, uWay.z))))) * 0.95;
        gl_FragColor = vec4(col, 1.0);${END}`,
  }));
  dome.frustumCulled = false; dome.renderOrder = 4; group.add(dome);

  const globe = /* i18n-ignore: shader code */ 'varying vec3 n; varying vec3 w; varying vec3 q; void main() { q = position; n = normalize(mat3(modelMatrix) * normal); vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }';
  // ---- the blue world: it is so far that it never moves under one's feet; it turns
  const below = new THREE.Mesh(new THREE.SphereGeometry(R, low ? 48 : 72, low ? 28 : 40, 0, Math.PI * 2, 0, Math.PI * 0.42), new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uR: { value: R } }, defines: low ? { PLAIN: '1' } : {}, vertexShader: globe,
    fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D uNoise; uniform vec3 uSun, uWay; uniform float uR; varying vec3 n; varying vec3 w; varying vec3 q; uniform float uTime;
      void main() {
        vec3 e = normalize(cameraPosition - w); vec2 p = q.xz / uR;
        float a = texture2D(uNoise, p * 0.52 + 0.11).b; float b = texture2D(uNoise, p * 1.9 + 0.4).b;
        float land = smoothstep(0.525, 0.56, a * 0.72 + b * 0.28);
        vec3 ground = mix(vec3(0.07, 0.24, 0.09), vec3(0.42, 0.36, 0.17), smoothstep(0.4, 0.62, b)); 
        vec3 water = mix(vec3(0.006, 0.06, 0.2), vec3(0.02, 0.3, 0.45), smoothstep(0.4, 0.53, a * 0.72 + b * 0.28));
        vec3 col = mix(water, ground, land);
        vec2 way = vec2(uTime * 0.0006, uTime * 0.0002);
        float c = texture2D(uNoise, p * 0.9 + way + (a - 0.5) * 0.1).g * 0.55 + texture2D(uNoise, p * 2.3 - way).b * 0.45;
        #ifndef PLAIN
        c = c * 0.8 + texture2D(uNoise, p * 6.1 + way * 2.0).b * 0.2;
        #endif
        float cloud = smoothstep(0.47, 0.64, c);
        col = mix(col, vec3(0.93, 0.96, 1.0), cloud * 0.9);
        float day = smoothstep(-0.12, 0.55, dot(n, uWay));
        float gleam = pow(max(dot(reflect(-e, n), uWay), 0.0), 26.0) * (1.0 - land) * (1.0 - cloud);
        col = col * (day * uSun * 0.42 + vec3(0.03, 0.045, 0.1)) + uSun * gleam * 0.3;
        // towns on the dark side
        col += vec3(1.0, 0.66, 0.28) * land * (1.0 - cloud) * smoothstep(0.62, 0.7, b) * (1.0 - smoothstep(0.0, 0.2, day)) * 0.8;
        float rim = pow(1.0 - max(dot(n, e), 0.0), 2.4);
        col = mix(col, vec3(0.3, 0.66, 1.0) * (0.25 + 0.95 * day), clamp(rim * 1.1, 0.0, 0.92));
        gl_FragColor = vec4(col, 1.0);${END}`,
  }));
  below.position.set(0, -DOWN, 0); below.renderOrder = 5; below.frustumCulled = false; group.add(below);

  // ---- the world with the ring, and a moon
  const [far, moon] = ([[-150, 96, -265, 52], [205, 74, -190, 11]] as const).map(([x, y, z, r], i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, low ? 28 : 44, low ? 18 : 28), new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uR: { value: r } }, defines: i ? { MOON: '1' } : {}, vertexShader: globe,
      fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D uNoise; uniform vec3 uSun, uWay; uniform float uR; varying vec3 n; varying vec3 w; varying vec3 q;
        void main() {
          vec3 p = q / uR; vec3 e = normalize(cameraPosition - w);
          #ifdef MOON
          float a = texture2D(uNoise, p.xy * 0.4 + p.z * 0.2).g; vec3 col = vec3(0.62, 0.6, 0.72) * (0.55 + a * 0.9);
          #else
          float t = texture2D(uNoise, vec2(p.x * 0.35 + p.z * 0.35, p.y * 0.55)).b; float y = p.y * 5.2 + (t - 0.5) * 1.5;
          vec3 col = mix(vec3(0.95, 0.55, 0.34), vec3(1.0, 0.86, 0.66), 0.5 + 0.5 * sin(y * 2.0)); col = mix(col, vec3(0.86, 0.36, 0.5), smoothstep(0.55, 1.0, sin(y * 1.1 + 1.0)) * 0.7);
          #endif
          float day = smoothstep(-0.15, 0.7, dot(n, uWay));
          col *= uSun * day * 0.45 + vec3(0.035, 0.03, 0.09);
          float rim = pow(1.0 - max(dot(n, e), 0.0), 3.0);
          #ifndef MOON
          // the shade of the ring falls on it
          float cut = abs(dot(p + uWay * 0.32, normalize(vec3(0.33, 0.9, 0.28)))); col *= 1.0 - 0.45 * smoothstep(0.07, 0.03, cut);
          col += vec3(1.0, 0.62, 0.5) * rim * day * 0.55;
          #endif
          gl_FragColor = vec4(col, 1.0);${END}`,
    }));
    m.position.set(x, y, z); m.renderOrder = 5; m.frustumCulled = false; group.add(m);
    return m;
  }) as unknown as [THREE.Mesh, THREE.Mesh];
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.32, 2.25, low ? 60 : 110, 1), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { ...uniforms, uMid: { value: far.position }, uR: { value: 52 } },
    vertexShader: /* i18n-ignore: shader code */ 'varying float r; varying vec3 w; void main() { r = length(position.xy); vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D uNoise; uniform vec3 uSun, uWay, uMid; uniform float uR; varying float r; varying vec3 w;
      void main() { float k = (r - 1.32) / 0.93; float t = texture2D(uNoise, vec2(k * 0.55, 0.37)).b * 0.6 + texture2D(uNoise, vec2(k * 2.1, 0.71)).g * 0.4;
        float a = smoothstep(0.0, 0.06, k) * smoothstep(1.0, 0.86, k) * smoothstep(0.3, 0.62, t) * (1.0 - 0.9 * smoothstep(0.03, 0.0, abs(k - 0.62)));
        // behind the world it lies in its shade
        vec3 v = w - uMid; float along = dot(v, uWay); float off = length(v - uWay * along); float lit = 1.0 - 0.88 * step(along, 0.0) * smoothstep(uR * 1.02, uR * 0.92, off);
        gl_FragColor = vec4(mix(vec3(0.98, 0.76, 0.6), vec3(0.78, 0.66, 0.95), k) * uSun * 0.4 * lit, a * 0.88);${END}`,
  }));
  ring.position.copy(far.position); ring.scale.setScalar(52); ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0.33, 0.9, 0.28).normalize()); ring.renderOrder = 5.5; ring.frustumCulled = false; group.add(ring);
  return {
    group,
    update(time) { below.rotation.y = time * 0.004; far.rotation.y = time * 0.01; moon.rotation.y = time * 0.02; },
    lighten() { ring.visible = !low; },
  };
}
