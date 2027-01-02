import * as THREE from 'three';

/** What burns: a strip that a head of fire runs along, or a field that burns all over. */
export interface Blaze {
  /** Middle of the field and half its size. */
  x: number; z: number; hx: number; hz: number;
  /** A strip: z of the head of the fire, and how many metres of flames it draws behind it; a field: `run` = 0. */
  head: number; run: number;
  /** 0..1. */
  power: number;
}
export interface Fire {
  group: THREE.Group;
  update(time: number, blaze: Blaze | null, breath: { from: THREE.Vector3; to: THREE.Vector3; power: number } | null): void;
}

/** What burns: dark edge, body, heart, and how much it covers what lies behind it. */
export interface Flame { low: THREE.ColorRepresentation; mid: THREE.ColorRepresentation; core: THREE.ColorRepresentation; thick: number }
export const FIRE: Flame = { low: new THREE.Color().setRGB(0.75, 0.05, 0.01), mid: new THREE.Color().setRGB(1, 0.42, 0.04), core: new THREE.Color().setRGB(1, 0.86, 0.42), thick: 1 };
/** Hot steam out of the clockwork owl; the venom of the snake. */
export const STEAM: Flame = { low: '#5A6478', mid: '#B8C4D8', core: '#FFFFFF', thick: 1.5 };
export const VENOM: Flame = { low: '#0A5A12', mid: '#3CD81E', core: '#E8FF8C', thick: 1.1 };
const LOOK = /* i18n-ignore: shader code */ `
  uniform vec3 low; uniform vec3 mid; uniform vec3 core; uniform float thick; uniform sampler2D heat; varying vec2 u; varying float life; varying float seed; varying float on;
  void main() {
    float r = length(u) ;
    float a = texture2D(heat, u * 0.17 + vec2(seed * 7.3, seed * 3.1 - life * 0.22)).g;
    float body = smoothstep(1.0, 0.15, r + (a - 0.5) * 1.15);
    float hot = clamp(body * 1.45 - life * 1.05, 0.0, 1.0);
    vec3 c = mix(low, mid, smoothstep(0.05, 0.45, hot));
    c = mix(c, core, smoothstep(0.42, 0.95, hot));
    float k = body * smoothstep(1.0, 0.72, r) * smoothstep(1.0, 0.55, life) * smoothstep(0.0, 0.08, life) * on;
    // light first, smoke at the end: the picture is multiplied beforehand
    // what lies behind is covered in part, so that many flames in a row stay orange instead of turning white
    gl_FragColor = vec4(c * k * (1.02 - life * 0.5), min(1.0, k * thick * (0.42 + 0.22 * smoothstep(0.35, 0.95, life))));
  }`;

/** Fire without a simulation: every flame knows from its number and the time where it is. Two draws for a dragon. */
export function createFire(heat: THREE.Texture, quality: { detail: number }, flame: Flame = FIRE, bend = 'vec3 way(vec3 c) { return c; }'): Fire {
  const group = new THREE.Group();
  const quad = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]);
  const make = (n: number, uniforms: Record<string, THREE.IUniform>, place: string) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(quad, 3));
    g.setAttribute('own', new THREE.InstancedBufferAttribute(new Float32Array(n * 4).map(() => Math.random()), 4));
    g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { heat: { value: heat }, time: { value: 0 }, power: { value: 0 }, low: { value: new THREE.Color(flame.low) }, mid: { value: new THREE.Color(flame.mid) }, core: { value: new THREE.Color(flame.core) }, thick: { value: flame.thick }, ...uniforms }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* i18n-ignore: shader code */ `
        attribute vec4 own; uniform float time; uniform float power; varying vec2 u; varying float life; varying float seed; varying float on;
        ${place}
        void main() {
          vec3 c; float size; seed = own.w; on = 1.0; at(c, size);
          float a = own.z * 6.283 + life * (own.w - 0.5) * 3.0; u = position.xy;
          vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * size;
          vec4 p = viewMatrix * vec4(c, 1.0); p.xy += q; gl_Position = projectionMatrix * p; if (on < 0.01) gl_Position = vec4(0.0, 0.0, 9.0, 1.0);
        }`,
      fragmentShader: LOOK,
    }));
    m.frustumCulled = false;
    m.renderOrder = 8;
    group.add(m);
    return m;
  };
  const few = quality.detail < 0.7 ? 0.42 : quality.detail < 1 ? 0.6 : 1;
  const field = make(Math.round(150 * few), { spot: { value: new THREE.Vector4() }, run: { value: new THREE.Vector2() }, big: { value: 1 / Math.sqrt(few) } }, /* i18n-ignore: shader code */ `
    ${bend} uniform vec4 spot; uniform vec2 run; uniform float big;
    void at(out vec3 c, out float size) {
      float x = spot.x + (own.x - 0.5) * 2.0 * spot.z; float z;
      if (run.y > 0.0) { // each flame stands still, is lit when the head passes and burns down behind it
        float back = mod(run.x - own.y * run.y, run.y); z = run.x - back; life = back / run.y; on = step(abs(z - spot.y), spot.w) * power;
      } else { float t = time * (0.95 + own.w * 0.5) + own.y * 9.0; life = fract(t); z = spot.y + (fract(own.y * 13.7 + floor(t) * 0.37) - 0.5) * 2.0 * spot.w; on = power; }
      size = (0.42 + own.w * 0.4 + life * 0.75) * big; c = way(vec3(x, 0.15 + life * (1.5 + own.w * 1.3), z));
    }`);
  const breath = make(Math.round(64 * few), { from: { value: new THREE.Vector3() }, to: { value: new THREE.Vector3() }, big: { value: 1 / Math.sqrt(few) } }, /* i18n-ignore: shader code */ `
    uniform vec3 from; uniform vec3 to; uniform float big;
    void at(out vec3 c, out float size) {
      float t = fract(own.y + time * 1.9); life = t * 0.72; float wide = 0.12 + t * 1.25; float a = own.x * 6.283;
      vec3 d = to - from; vec3 s = normalize(cross(d, vec3(0.13, 1.0, 0.07))); vec3 w = normalize(cross(s, d));
      c = from + d * t + (s * cos(a) + w * sin(a)) * wide * own.w * 0.8; size = (0.2 + t * 1.0) * big; on = power;
    }`);
  return {
    group,
    update(time, b, s) {
      const f = field.material.uniforms as Record<string, { value: number }> & { spot: { value: THREE.Vector4 }; run: { value: THREE.Vector2 } };
      field.visible = !!b && b.power > 0.01;
      f.time!.value = time;
      if (b) { f.power!.value = b.power; f.spot.value.set(b.x, b.z, b.hx, b.hz); f.run.value.set(b.head, b.run); }
      const m = breath.material.uniforms as Record<string, { value: number }> & { from: { value: THREE.Vector3 }; to: { value: THREE.Vector3 } };
      breath.visible = !!s && s.power > 0.01;
      m.time!.value = time;
      if (s) { m.power!.value = s.power; m.from.value.copy(s.from); m.to.value.copy(s.to); }
    },
  };
}
