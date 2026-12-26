import * as THREE from 'three';

/** What lies on the ground, in one draw call: shadows of people (a dark spot at the feet and, in the sun, the figure stretched away from it), footprints in the snow, rings of drops in the rain. */
export const MARK = { spot: 0, figure: 1, foot: 2, ripple: 3 } as const;
const PRINTS = 220;

export function createMarks(haze: { color: THREE.Vector3; thick: number }, people: number) {
  const count = people * 2 + PRINTS;
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 0, 1, -0.5, 0, 1]), 3));
  geo.setIndex([0, 3, 2, 0, 2, 1]);
  const make = () => new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const [at, size, tone] = [make(), make(), make()];
  geo.setAttribute('at', at); geo.setAttribute('size', size); geo.setAttribute('tone', tone);
  geo.instanceCount = count;
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { haze: { value: haze.color }, thick: { value: haze.thick } },
    vertexShader: /* i18n-ignore: shader code */ `
      attribute vec4 at; attribute vec4 size; attribute vec4 tone; varying vec2 u; varying vec4 c; varying vec2 k; varying float far;
      void main() { u = vec2(position.x + 0.5, position.z); c = tone; k = size.zw; float s = sin(at.w), o = cos(at.w); vec2 p = vec2(position.x * size.x, position.z * size.y); vec3 w = vec3(at.x + p.x * o + p.y * s, at.y, at.z - p.x * s + p.y * o); far = distance(w, cameraPosition); gl_Position = tone.a <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform vec3 haze; uniform float thick; varying vec2 u; varying vec4 c; varying vec2 k; varying float far;
      float bar(vec2 p, vec2 a, vec2 b, float r) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)) - r; }
      void main() {
        float a;
        if (k.x < 0.5) { float d = length(u - 0.5) * 2.0; a = 1.0 - smoothstep(0.0, 1.0, d); a *= a; }
        else if (k.x < 1.5) {
          // the feet at the near end, the head at the far one; the legs swing
          vec2 p = vec2((u.x - 0.5) * 0.9, u.y * 1.95); float s = 0.012 + 0.07 * u.y; float g = k.y * 0.20;
          float d = bar(p, vec2(0.0, 1.0), vec2(0.0, 1.32), 0.19); d = min(d, bar(p, vec2(0.05, 0.92), vec2(0.07 + g, 0.05), 0.075)); d = min(d, bar(p, vec2(-0.05, 0.92), vec2(-0.07 - g, 0.05), 0.075));
          d = min(d, bar(p, vec2(0.18, 1.38), vec2(0.27 - g, 0.92), 0.05)); d = min(d, bar(p, vec2(-0.18, 1.38), vec2(-0.27 + g, 0.92), 0.05)); d = min(d, length(p - vec2(0.0, 1.70)) - 0.135);
          a = (1.0 - smoothstep(-s, s, d)) * (1.0 - 0.35 * u.y);
        } else if (k.x < 2.5) { vec2 p = (u - 0.5) * 2.0; float w = 0.62 - 0.16 * smoothstep(-0.2, 0.1, p.y) * smoothstep(0.5, 0.2, p.y); float d = length(vec2(p.x / w, p.y)); a = 1.0 - smoothstep(0.75, 1.0, d); }
        else { float d = length(u - 0.5) * 2.0; a = smoothstep(0.16, 0.02, abs(d - 0.8)); }
        float f = 1.0 - exp(-max(0.0, far - 7.0) * thick);
        gl_FragColor = vec4(mix(c.rgb, haze, f * step(1.5, k.x)), a * c.a * (1.0 - f * 0.8));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 1;
  const life = new Float32Array(PRINTS);
  const span = new Float32Array(PRINTS);
  let next = 0;
  /** Seconds until the last print is gone. */
  let live = 0;
  const put = (i: number, x: number, y: number, z: number, a: number, w: number, l: number, kind: number, swing: number, r: number, g: number, b: number, k: number) => { at.setXYZW(i, x, y, z, a); size.setXYZW(i, w, l, kind, swing); tone.setXYZW(i, r, g, b, k); };
  return {
    mesh,
    /** `sun`: 0..1; `dir` = where the shadow falls, `long` metres of it; `up` = metres over the ground. */
    person(i: number, x: number, y: number, z: number, up: number, sun: number, dir: number, long: number, swing: number, flat: boolean) {
      const k = Math.max(0, 1 - up * 0.3);
      const w = flat ? 1.5 : 0.95 - up * 0.08;
      put(i * 2, x, y + 0.02, z - w / 2, 0, w, w, MARK.spot, 0, 0, 0, 0, (0.62 - sun * 0.12) * k);
      const push = (up * long) / 1.8;
      put(i * 2 + 1, x + Math.sin(dir) * (push - 0.06), y + 0.024, z + Math.cos(dir) * (push - 0.06), dir, 0.95, long * (flat ? 0.45 : 1), MARK.figure, swing, 0, 0, 0, flat ? 0 : 0.5 * sun);
    },
    none(i: number) { tone.setW(i * 2, 0); tone.setW(i * 2 + 1, 0); },
    foot(x: number, y: number, z: number, a: number) { const i = people * 2 + next; put(i, x - Math.sin(a) * 0.15, y + 0.016, z - Math.cos(a) * 0.15, a, 0.125, 0.3, MARK.foot, 0, 0.36, 0.43, 0.60, 0.6); life[next] = span[next] = 26; next = (next + 1) % PRINTS; live = 26; },
    ripple(x: number, y: number, z: number, s: number) { const i = people * 2 + next; put(i, x, y + 0.018, z - s / 2, 0, s, s, MARK.ripple, 0, 0.8, 0.88, 1, 0.5); life[next] = 0.4; span[next] = -s; next = (next + 1) % PRINTS; live = Math.max(live, 0.4); },
    clear() { life.fill(0); for (let i = 0; i < PRINTS; i += 1) tone.setW(people * 2 + i, 0); },
    update(dt: number) {
      const any = live > 0;
      live -= dt;
      if (any) for (let n = 0; n < PRINTS; n += 1) {
        if (life[n]! <= 0) continue;
        const i = people * 2 + n;
        life[n] = life[n]! - dt;
        if (span[n]! < 0) { const p = 1 - Math.max(0, life[n]!) / 0.4; const s = -span[n]! * (0.35 + p); size.setXYZW(i, s, s, MARK.ripple, 0); tone.setW(i, (1 - p) * 0.5); }
        else tone.setW(i, Math.min(1, Math.max(0, life[n]!) / 6) * 0.6);
      }
      at.needsUpdate = size.needsUpdate = tone.needsUpdate = true;
    },
  };
}
