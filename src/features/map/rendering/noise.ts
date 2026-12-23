import * as THREE from 'three';

import { dice } from '../engine/terrain.ts';

/** Points along each side of the picture: the pattern comes again after so many hills, far beyond what one sees at once. */
const SIDE = 256;

/** Four fields of even random numbers. The graphics chip blends between them by itself, which is many times cheaper than working every value out. */
export function noisePicture(): THREE.DataTexture {
  const r = dice(4711);
  const d = new Uint8Array(SIDE * SIDE * 4);
  for (let i = 0; i < d.length; i++) d[i] = r() * 256;
  const t = new THREE.DataTexture(d, SIDE, SIDE, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  // smaller pictures of it: a pattern finer than the pixels turns into its average instead of glittering
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

const CELL = `vec2 cellOf(vec2 p) { vec2 i = floor(p), f = p - i; return (i + f * f * (3.0 - 2.0 * f) + 0.5) / ${SIDE}.0; }`;
/** Soft hills, 0..1, one about every unit: `vn4` four at once, `vn` one, `fbm` three sizes of them. */
export const NOISE = /* glsl */ `
uniform sampler2D tNoise;
${CELL}
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec4 vn4(vec2 p) { return texture2D(tNoise, cellOf(p)); }
float vn(vec2 p) { return texture2D(tNoise, cellOf(p)).r; }
float fbm(vec2 p) { return vn4(p).r * 0.55 + vn4(p * 2.13 + 7.1).g * 0.29 + vn4(p * 4.41 - 3.7).b * 0.16; }
#ifdef FINE
  float vf(vec2 p) { return vn(p); }
#else
  float vf(vec2 p) { return 0.5; }
#endif
`;
const SHADE = (field: string) => `float shade(vec2 p, float t) { return smoothstep(0.5, 0.74, ${field}(p * 0.0085 + vec2(t * 0.012, t * 0.005))); }`;
/** The shadows of clouds that nobody sees: a hundred metres wide, so they are worked out for corners, not for pixels. */
export const SHADE_CORNERS = /* glsl */ `
uniform sampler2D tNoise;
${CELL}
float far4(vec2 p, int k) { return textureLod(tNoise, cellOf(p), 0.0)[k]; }
#ifdef FINE
  float broad(vec2 p) { return far4(p, 0) * 0.65 + far4(p * 2.13 + 7.1, 1) * 0.35; }
#else
  float broad(vec2 p) { return far4(p, 0); }
#endif
${SHADE('broad')}`;
export const SHADE_PIXELS = SHADE('vn');

/** The end of every material: light over its full range, or packed into eight bits (0..4, its root) where the picture is kept in bytes. */
export const PACK = '#ifdef BYTES\n\tgl_FragColor.rgb = sqrt(clamp(gl_FragColor.rgb * 0.25, 0.0, 1.0)) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;\n#endif';
