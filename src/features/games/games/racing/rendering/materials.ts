import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import type { TrackLook } from '../engine/tracks';

/**
 * Shared rendering helpers of SocialHub Racing: colour conversion, vertex-coloured merged geometry (few draw calls), a tiny
 * procedural reflection cube (no texture files, no PMREM pass: Phong materials read it directly) and the fog snippet the custom
 * shaders use so they match `scene.fog`.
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

/**
 * A 6-face reflection cube painted from the track's sky: zenith above, horizon band with a warm glow toward the sun, dark ground.
 * 16×16 per face is plenty for a glossy car body and costs nothing to build.
 */
export function skyCube(look: TrackLook): T.CubeTexture {
  const N = 16;
  const top = rgb(look.skyTop),
    hor = rgb(look.skyHorizon),
    gnd = rgb(look.ground).multiplyScalar(0.6);
  const sun = new T.Vector3(...look.sun).normalize();
  const faces: T.DataTexture[] = [];
  // Face order +x, −x, +y, −y, +z, −z; direction of texel (u, v) per face.
  const dir = (f: number, u: number, v: number): T.Vector3 => {
    const a = 2 * u - 1,
      b = 2 * v - 1;
    switch (f) {
      case 0: return new T.Vector3(1, -b, -a);
      case 1: return new T.Vector3(-1, -b, a);
      case 2: return new T.Vector3(a, 1, b);
      case 3: return new T.Vector3(a, -1, -b);
      case 4: return new T.Vector3(a, -b, 1);
      default: return new T.Vector3(-a, -b, -1);
    }
  };
  const c = new T.Color();
  for (let f = 0; f < 6; f++) {
    const data = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const d = dir(f, (x + 0.5) / N, (y + 0.5) / N).normalize();
        if (d.y >= 0) c.copy(hor).lerp(top, Math.pow(d.y, 0.6));
        else c.copy(hor).lerp(gnd, Math.min(1, -d.y * 4));
        const glow = Math.pow(Math.max(0, d.dot(sun)), 8);
        c.r += glow * look.sunColor[0];
        c.g += glow * look.sunColor[1];
        c.b += glow * look.sunColor[2];
        const i = (y * N + x) * 4;
        data[i] = Math.min(255, Math.round(Math.pow(Math.min(1, c.r), 1 / 2.2) * 255));
        data[i + 1] = Math.min(255, Math.round(Math.pow(Math.min(1, c.g), 1 / 2.2) * 255));
        data[i + 2] = Math.min(255, Math.round(Math.pow(Math.min(1, c.b), 1 / 2.2) * 255));
        data[i + 3] = 255;
      }
    }
    const t = new T.DataTexture(data, N, N, T.RGBAFormat);
    t.needsUpdate = true;
    faces.push(t);
  }
  const cube = new T.CubeTexture(faces as unknown as HTMLImageElement[]);
  cube.colorSpace = T.SRGBColorSpace;
  cube.needsUpdate = true;
  return cube;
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
