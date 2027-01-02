import * as THREE from 'three';

import type { Drake } from '../engine/drakes';
import type { Hide } from '../skins';

import { OUT, RANGE } from './bake';

/** Who guards a passage: shows where it will strike, strikes along the lines of the rules, and looks at people in between. */
export interface Guard {
  /** Over which place of the way it is, for its shade; `high` above everything = no shade. */
  at: THREE.Vector3;
  /** Returns how much its strike lights the place, 0..1. `wide` = 0 on an upright screen, 1 on a long one. `seen` = who it looks at. */
  update(dt: number, time: number, d: Drake | null, wide: number, seen: THREE.Vector3): number;
  /** What the tiles have to show: 0 = nothing, up to 1 = now. */
  soon(d: Drake | null): number;
}

export type { Hide } from '../skins';

const SKIN = /* i18n-ignore: shader code */ `
  uniform sampler2D map; uniform vec3 tone; uniform float dye; uniform vec3 rim; uniform vec3 air; uniform vec3 key; uniform float gain; uniform vec3 hot; uniform float rage; varying vec2 u; varying vec3 n; varying vec3 e; varying float far;
  void main() {
    vec3 c = texture2D(map, u).rgb; float l = dot(c, vec3(0.3, 0.55, 0.15)); c = mix(c, tone * l * 1.9, dye * smoothstep(0.02, 0.10, max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)) + 0.03));
    vec3 m = normalize(n); vec3 v = normalize(e);
    float lit = 0.42 + 0.85 * max(0.0, dot(m, normalize(vec3(-0.35, 0.75, 0.55)))) + 0.25 * max(0.0, -m.y);
    c *= gain * lit * key;
    float edge = pow(1.0 - abs(dot(m, v)), 2.8); c += rim * edge * 0.55;
    c += vec3(0.8, 0.9, 1.0) * pow(max(0.0, dot(reflect(-v, m), normalize(vec3(-0.3, 0.8, 0.5)))), 24.0) * 0.16;
    c += hot * rage * (0.05 + edge * 0.5);
    c = mix(c, air, smoothstep(18.0, 70.0, far) * 0.55);
    gl_FragColor = vec4(c, 1.0); ${OUT}
  }`;

/**
 * The hide of a creature. With `bent` the mesh stands along +y and is laid by the graphics chip along a curve of four points: one draw for all the arms of
 * the kraken or the body of the snake, no bones and no work for the processor.
 */
export function hideOf(picture: THREE.Texture, hide: Hide, air: THREE.Color, opts: { gain: number; key?: THREE.ColorRepresentation; bent?: number; both?: boolean; hot?: THREE.ColorRepresentation }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: picture }, tone: { value: new THREE.Color(hide.tone) }, dye: { value: hide.dye }, rim: { value: new THREE.Color(hide.rim) }, air: { value: air }, key: { value: new THREE.Color(opts.key ?? '#FFFFFF') }, gain: { value: opts.gain * RANGE }, hot: { value: new THREE.Color(opts.hot ?? hide.eye) }, rage: { value: 0 }, time: { value: 0 } },
    side: opts.both ? THREE.DoubleSide : THREE.FrontSide,
    vertexShader: opts.bent === undefined ? /* i18n-ignore: shader code */ `
      varying vec2 u; varying vec3 n; varying vec3 e; varying float far;
      void main() { u = uv; vec4 w = modelMatrix * vec4(position, 1.0); n = mat3(modelMatrix) * normal; e = cameraPosition - w.xyz; vec4 p = viewMatrix * w; far = -p.z; gl_Position = projectionMatrix * p; }` : /* i18n-ignore: shader code */ `
      attribute vec4 a0; attribute vec4 a1; attribute vec4 a2; attribute vec4 a3; uniform float time; varying vec2 u; varying vec3 n; varying vec3 e; varying float far;
      void main() {
        u = uv; float t = position.y / ${opts.bent.toFixed(2)}; float s = 1.0 - t;
        vec3 c = a0.xyz * s * s * s + a1.xyz * 3.0 * s * s * t + a2.xyz * 3.0 * s * t * t + a3.xyz * t * t * t;
        vec3 d = normalize((a1.xyz - a0.xyz) * s * s + (a2.xyz - a1.xyz) * 2.0 * s * t + (a3.xyz - a2.xyz) * t * t + vec3(0.0, 1e-4, 0.0));
        vec3 x = cross(a1.xyz - a0.xyz, a3.xyz - a0.xyz); x = normalize(x - d * dot(x, d) + vec3(1e-5, 0.0, 0.0)); vec3 z = cross(x, d);
        // a wave runs along it, and a slow twist
        float wave = sin(time * 2.1 + a1.w * 9.0 - t * 7.0) * a2.w * t; c += x * wave + z * cos(time * 1.7 + a1.w * 5.0 - t * 6.0) * a2.w * 0.6 * t;
        float q = a3.w * t; vec2 r = vec2(position.x * cos(q) - position.z * sin(q), position.x * sin(q) + position.z * cos(q)) * a0.w; vec2 m = vec2(normal.x * cos(q) - normal.z * sin(q), normal.x * sin(q) + normal.z * cos(q));
        vec3 w = c + x * r.x + z * r.y; n = x * m.x + d * normal.y + z * m.y; e = cameraPosition - w; vec4 p = viewMatrix * vec4(w, 1.0); far = -p.z; gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: SKIN,
  });
}

/** One limb: where it comes from, two points that pull at it, where its end is; how thick, how much it waves, its twist. */
export interface Limb { on: boolean; p: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]; thick: number; wave: number; twist: number; seed: number }
export const limb = (seed: number): Limb => ({ on: true, p: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], thick: 1, wave: 0.25, twist: 0, seed });
export function createLimbs(shape: THREE.BufferGeometry, mat: THREE.ShaderMaterial, limbs: readonly Limb[]): { mesh: THREE.Mesh; update(time: number): void } {
  const g = new THREE.InstancedBufferGeometry();
  g.index = shape.index;
  for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, shape.attributes[k]!);
  const at = [0, 1, 2, 3].map(() => new THREE.InstancedBufferAttribute(new Float32Array(limbs.length * 4), 4).setUsage(THREE.DynamicDrawUsage));
  at.forEach((a, i) => g.setAttribute(`a${i}`, a));
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  return {
    mesh,
    update(time) {
      mat.uniforms.time!.value = time;
      let n = 0;
      for (const l of limbs) {
        if (!l.on) continue;
        const own = [l.thick, l.seed, l.wave, l.twist];
        l.p.forEach((v, i) => at[i]!.setXYZW(n, v.x, v.y, v.z, own[i]!));
        n += 1;
      }
      g.instanceCount = n;
      mesh.visible = n > 0;
      for (const a of at) a.needsUpdate = true;
    },
  };
}

/** Two eyes that see: a glowing iris, a pupil (`slit`: width and height of it), and the wet light on them. They sit in the head's own space. */
export function createEyes(places: readonly (readonly [number, number, number, number])[], color: string, slit: readonly [number, number]): { mesh: THREE.InstancedMesh; look(x: number, y: number): void; glow(on: number): void } {
  const mat = new THREE.ShaderMaterial({
    uniforms: { iris: { value: new THREE.Color(color) }, aim: { value: new THREE.Vector2() }, glow: { value: 0 } },
    vertexShader: 'varying vec3 q; varying vec3 n; varying vec3 e; void main() { q = position; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); n = normalize(mat3(modelMatrix) * normal); e = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform vec3 iris; uniform vec2 aim; uniform float glow; varying vec3 q; varying vec3 n; varying vec3 e;
      void main() {
        vec2 p = q.xy - aim; float d = length(p); float ray = 0.75 + 0.25 * sin(atan(p.y, p.x) * 22.0) * smoothstep(0.1, 0.5, d);
        vec3 c = mix(iris * 1.5 * ray, iris * 0.35, smoothstep(0.30, 0.62, d)); c = mix(c, vec3(0.10, 0.03, 0.04), smoothstep(0.62, 0.72, d));
        float pupil = length(p / vec2(${slit[0].toFixed(3)}, ${slit[1].toFixed(3)})); c = mix(vec3(0.0), c, smoothstep(0.82, 1.06, pupil));
        c += iris * glow * (1.0 - smoothstep(0.1, 0.7, d)) * 1.2;
        c += vec3(1.0) * pow(max(0.0, dot(reflect(-e, n), normalize(vec3(-0.4, 0.75, 0.5)))), 40.0) * 1.4;
        gl_FragColor = vec4(c, 1.0); ${OUT}
      }`,
  });
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), mat, places.length);
  places.forEach(([x, y, z, r], i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(r, r, r).setPosition(x, y, z)));
  mesh.frustumCulled = false;
  return { mesh, look(x, y) { (mat.uniforms.aim!.value as THREE.Vector2).set(THREE.MathUtils.clamp(x, -0.3, 0.3), THREE.MathUtils.clamp(y, -0.25, 0.25)); }, glow(on) { mat.uniforms.glow!.value = on; } };
}
/** Softly towards a goal. */
export const near = (now: number, want: number, rate: number, dt: number): number => now + (want - now) * (1 - Math.exp(-dt * rate));
export function wrap(a: number): number { const b = (a + Math.PI) % (Math.PI * 2); return (b < 0 ? b + Math.PI * 2 : b) - Math.PI; }
