import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import type { TrackLook } from '../engine/tracks';

/**
 * Shared rendering helpers of SocialHub Racing: colour conversion, vertex-coloured merged geometry (few draw calls) and the
 * fog and noise snippets the custom shaders use so they match `scene.fog`.
 */

export type RGB = readonly [number, number, number];
export const rgb = (c: RGB): T.Color => new T.Color(c[0], c[1], c[2]);

/** Gives a geometry a flat vertex colour and drops its uv, so pieces of any origin can be merged into one mesh. */
export function colored(g: T.BufferGeometry, c: RGB): T.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  if (geo !== g) g.dispose();
  geo.deleteAttribute('uv');
  const n = geo.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    col[i * 3] = c[0];
    col[i * 3 + 1] = c[1];
    col[i * 3 + 2] = c[2];
  }
  geo.setAttribute('color', new T.BufferAttribute(col, 3));
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  return geo;
}

/** Merges pieces made with `colored` (and disposes them). */
export function merge(parts: T.BufferGeometry[]): T.BufferGeometry {
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!g) throw new Error('merge failed');
  return g;
}

/** A box piece placed at (x, y, z) with optional yaw / pitch. */
export function box(w: number, h: number, d: number, x: number, y: number, z: number, c: RGB, rotX = 0, rotY = 0): T.BufferGeometry {
  const g = new T.BoxGeometry(w, h, d);
  if (rotX) g.rotateX(rotX);
  if (rotY) g.rotateY(rotY);
  g.translate(x, y, z);
  return colored(g, c);
}

/** Uniforms + GLSL for exp² fog in custom shaders (same formula as THREE.FogExp2). */
export function fogUniforms(look: TrackLook, densityScale = 1): Record<string, T.IUniform> {
  return { fogColor: { value: rgb(look.fog) }, fogDensity: { value: look.fogDensity * densityScale } };
}
export const FOG_GLSL = `uniform vec3 fogColor; uniform float fogDensity;
vec3 applyFog(vec3 c, float dist){ float f = 1.0 - exp(-fogDensity * fogDensity * dist * dist); return mix(c, fogColor, clamp(f, 0.0, 1.0)); }`;

/** Cheap hash / value noise for shaders. */
export const NOISE_GLSL = `float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
 return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y); }`;

/** Disposes every geometry and material under `root` (textures passed in `extra` too). */
export function disposeTree(root: T.Object3D, extra: { dispose(): void }[] = []): void {
  root.traverse((o) => {
    const m = o as T.Mesh;
    m.geometry?.dispose();
    const mat = m.material;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else mat?.dispose();
  });
  for (const e of extra) e.dispose();
}
