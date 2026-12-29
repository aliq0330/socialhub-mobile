import * as THREE from 'three';

import type { SkyLook } from '../skins';

/** Where the sun stands: the same in `tools/games/balloons/{sky,isles}.py`. */
export const SUN = new THREE.Vector3(0.45, 0.66, 0.6).normalize();
/** Colours that sky, isles and people share. */
export function airOf(look: SkyLook) {
  const c = (v: string) => new THREE.Color(v);
  return { uTop: { value: c(look.top) }, uMiddle: { value: c(look.middle) }, uFoot: { value: c(look.foot) }, uSun: { value: c(look.sun).multiplyScalar(look.power) }, uSky: { value: c(look.fill).multiplyScalar(look.fillPower) }, uLit: { value: c(look.lit) }, uShade: { value: c(look.shade) }, uHaze: { value: c(look.haze) }, uStars: { value: look.stars }, uTime: { value: 0 } };
}
export type Air = ReturnType<typeof airOf>;
const CLOUD = /* i18n-ignore: shader code */ 'vec3 cloudTone(float sun, float sky) { return mix(uShade, uLit, clamp(sun * 0.85 + sky * 0.3 - 0.05, 0.0, 1.0)); }';

/** The dome with its clouds (one drawn picture, painted here in the colours of the hour) and two soft layers of cloud under the isles. */
export function createSky(air: Air, clouds: THREE.Texture, noise: THREE.Texture, detail: number) {
  // the picture closes behind the viewer: a smaller copy of it would show a line there
  clouds.generateMipmaps = false; clouds.minFilter = THREE.LinearFilter; clouds.wrapS = THREE.RepeatWrapping; clouds.needsUpdate = true;
  const group = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { ...air, uClouds: { value: clouds }, uWay: { value: SUN } },
    vertexShader: /* i18n-ignore: shader code */ 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; gl_Position.z *= 0.99999; }',
    fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D uClouds; uniform vec3 uTop, uMiddle, uFoot, uSun, uLit, uShade, uHaze, uWay; uniform float uStars, uTime; varying vec3 d; ${CLOUD}
      float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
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
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dome.frustumCulled = false; dome.renderOrder = 4;
  group.add(dome);
  const layers = (detail < 1 ? [-15] : [-13, -17.5]).map((y, i) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(150, 40).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...air, uNoise: { value: noise }, uSeed: { value: i * 0.37 }, uThick: { value: i === 0 && detail >= 1 ? 0.75 : 1 } },
      vertexShader: /* i18n-ignore: shader code */ 'varying vec3 w; void main() { w = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }',
      fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D uNoise; uniform vec3 uLit, uShade; uniform float uTime, uSeed, uThick; varying vec3 w; ${CLOUD}
        void main() {
          vec2 p = w.xz * 0.006 + uSeed;
          float a = texture2D(uNoise, p + vec2(uTime * 0.0021, uTime * 0.0013)).b; float b = texture2D(uNoise, p * 2.7 - vec2(uTime * 0.0036, 0.0)).b;
          float n = a * 0.62 + b * 0.38;
          float thick = smoothstep(0.4, 0.62, n) * uThick * smoothstep(150.0, 60.0, length(w.xz)) * smoothstep(3.0, 16.0, distance(w, cameraPosition));
          float c = texture2D(uNoise, p + vec2(uTime * 0.0021, uTime * 0.0013) + vec2(0.012, 0.016)).b;
          gl_FragColor = vec4(cloudTone(clamp(0.55 + (n - c) * 3.0, 0.0, 1.0), 0.8), thick * 0.92);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    m.position.y = y; m.renderOrder = 5 - i * 0.1; m.frustumCulled = false; group.add(m);
    return m;
  });
  return { group, lighten() { for (const l of layers.slice(1)) l.visible = false; } };
}
