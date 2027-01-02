import * as THREE from 'three';

import { loadModel, loadPicture, meshGeometry, packed, type FileRef } from '../../../kit/stage/assets';
import { large } from '@/core/gl/halve';

/** What the worlds of `tools/games/dragon/worlds/` are made of: geometry and a picture that already holds the light. */
export const RANGE = 1.8;
export const OUT = /* i18n-ignore: shader code */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

export type WorldId = 'dragonkraken' | 'dragonclock' | 'dragontemple';
export interface Part { model: THREE.Object3D; picture: THREE.Texture; shape(name: string): THREE.BufferGeometry }
/** Triangles an old phone draws of a model: its pieces lie from the largest to the smallest (`tools/games/dragon/worlds/order.py`), the rivets and leaves at the end stay out. */
const FEW: Readonly<Record<WorldId, Readonly<Record<string, number>>>> = {
  dragonclock: { tower: 30284, tile: 760, start: 5478, nest: 4262 },
  dragontemple: { city: 34712, tile: 734, start: 5614 },
  dragonkraken: { nest: 10156, start: 7232, tile: 392 },
};
export async function loadPart(world: WorldId, name: 'near' | 'far' | 'guard', few = false): Promise<Part> {
  const file = (end: string): FileRef => packed(world, `${name}.${end}`);
  const [model, picture] = await Promise.all([loadModel(file('glb')), loadPicture(file('jpg'))]);
  if (name !== 'guard') large(picture);
  return { model, picture, shape: (part) => {
    const g = meshGeometry(model, part);
    g.setDrawRange(0, few && FEW[world][part] ? FEW[world][part] * 3 : Infinity);
    return g;
  } };
}
export interface Air { /** What far things fade into, from and until how many metres, and how much at most. */ color: THREE.Color; from: number; to: number; most: number }
/** One look into the picture, haze, and the light of a strike. `gain` lifts the picture; `flash` is shared with the whole world. */
export function bakedMaterial(picture: THREE.Texture, air: Air, flash: { value: THREE.Color }, gain: number, opts: { both?: boolean; instanced?: boolean; shade?: THREE.ColorRepresentation } = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: picture }, air: { value: air.color }, flash, shade: { value: new THREE.Color(opts.shade ?? '#FFFFFF').multiplyScalar(gain * RANGE) } },
    side: opts.both ? THREE.DoubleSide : THREE.FrontSide,
    vertexShader: /* i18n-ignore: shader code */ `varying vec2 u; varying float far; void main() { u = uv; vec4 w = ${opts.instanced ? 'instanceMatrix * ' : 'modelMatrix * '}vec4(position, 1.0); vec4 p = viewMatrix * w; far = -p.z; gl_Position = projectionMatrix * p; }`,
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform sampler2D map; uniform vec3 shade; uniform vec3 flash; uniform vec3 air; varying vec2 u; varying float far;
      void main() { vec3 c = texture2D(map, u).rgb * shade; c *= 1.0 + flash; c = mix(c, air, smoothstep(${air.from.toFixed(1)}, ${air.to.toFixed(1)}, far) * ${air.most.toFixed(2)}); gl_FragColor = vec4(c, 1.0); ${OUT} }`,
  });
}

/** What floats in the air of a place: moved by the graphics chip alone. `box` = x, y, z, width, height, depth. */
export function createMotes(n: number, box: readonly [number, number, number, number, number, number], look: { color: THREE.ColorRepresentation; size: number; rise: number; sway: number; blink: number }, time: { value: number }): THREE.Points {
  const at = new Float32Array(n * 3);
  const seed = new Float32Array(n);
  for (let i = 0; i < n; i += 1) { for (let k = 0; k < 3; k += 1) at[i * 3 + k] = Math.random(); seed[i] = Math.random(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const v = (q: readonly number[]): string => `vec3(${q.map((x) => x.toFixed(2)).join(', ')})`; // i18n-ignore: shader code
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { time, tone: { value: new THREE.Color(look.color) }, tall: { value: 900 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* i18n-ignore: shader code */ `
      attribute float seed; uniform float time; uniform float tall; varying float k;
      void main() {
        float up = fract(position.y + time * ${look.rise.toFixed(4)} * (0.5 + seed));
        vec3 p = ${v(box.slice(0, 3))} + vec3(position.x - 0.5, up, position.z - 0.5) * ${v(box.slice(3))} + vec3(sin(time * (0.3 + seed * 0.6) + seed * 40.0), 0.0, cos(time * (0.25 + seed * 0.5) + seed * 23.0)) * ${look.sway.toFixed(2)};
        k = smoothstep(0.0, 0.12, up) * smoothstep(1.0, 0.7, up) * (1.0 - ${look.blink.toFixed(2)} * (0.5 + 0.5 * sin(time * (1.5 + seed * 4.0) + seed * 60.0)));
        vec4 q = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * q; gl_PointSize = clamp(${look.size.toFixed(3)} * (0.6 + seed * 0.8) * tall / -q.z, 1.5, 15.0);
      }`,
    fragmentShader: /* i18n-ignore: shader code */ 'uniform vec3 tone; varying float k; void main() { float a = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0); gl_FragColor = vec4(tone * a * a * k, 1.0); }',
  }));
  m.frustumCulled = false; m.renderOrder = 6;
  m.onBeforeRender = (r) => { (m.material as THREE.ShaderMaterial).uniforms.tall!.value = r.getContext().drawingBufferHeight; };
  return m;
}

/** Everything of a world that never moves keeps its matrix. */
export function rest(group: THREE.Object3D): void { group.traverse((o) => { if (o === group) return; o.updateMatrix(); o.matrixAutoUpdate = false; }); }
