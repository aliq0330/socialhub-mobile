import * as THREE from 'three';

import type { SurfaceKind, VenueFinish } from './decor/types.ts';
import { NOISE } from './shaderNoise.ts';

/**
 * The finish of a dressed hall: the one shared lit material that turns flat vertex colours into surfaces, with no textures and no UVs.
 *
 * Every vertex of a dressed hall carries a small material id (`aSurf`, see `SURFACE_IDS`). In the fragment shader the id picks a pattern that is computed from the
 * world position: wood grain and figure, tile grout, plaster mottling, fabric weave, brick pitting. On top of that, for the whole room:
 *  - a baked-look darkening (ambient occlusion by formula) where the floor meets the walls, where walls meet the floor, the ceiling and each other, and at the feet of furniture;
 *  - a glancing-angle sheen on polished floors (wood and tile), the one thing a Lambert material cannot do.
 * It costs no extra draw call (the hall's lit mesh keeps its single draw) and no texture memory; it costs a few noise lookups per pixel, which fade out with distance.
 * Not measured on a phone.
 */

/** The ids written into the `aSurf` attribute; 0 means "no pattern". */
export const SURFACE_IDS: Readonly<Record<SurfaceKind, number>> = { wood: 1, tile: 2, plaster: 3, fabric: 4, brick: 5 };

const VERTEX_COMMON = /* glsl */ `
attribute float aSurf;
varying float vSurf;
varying vec3 vFinWP;
varying vec3 vFinWN;
`;

const FRAGMENT_COMMON = /* glsl */ `
varying float vSurf;
varying vec3 vFinWP;
varying vec3 vFinWN;
uniform vec4 uFinRoom;    // half width, half depth, height, strength of the corner darkening
uniform vec2 uFinTile;    // where the tile grid starts (engine x, z)
uniform vec4 uFinSheen;   // colour, strength
${NOISE}

// The brightness factor of one material at a point (1.0 = the vertex colour unchanged); n is the world normal, p the world position (scene coordinates).
float finTone(int s, vec3 p, vec3 n) {
  float flat1 = step(0.5, abs(n.y));        // 1 on floors and ceilings, 0 on walls and the sides of furniture
  float h = p.x + p.z;                       // along a wall (walls run along x or z)
  if (s == 1) {                              // wood: grain runs along the planks (floor: along z) or up the boards (walls, furniture: along y)
    vec2 g = mix(vec2(h * 40.0, p.y * 1.5), vec2(p.x * 46.0, p.z * 1.7), flat1);
    float streak = shNoise(g);
    float figure = shNoise(g * vec2(0.16, 0.45) + 7.3);
    float pores = shHash(floor(g * vec2(2.0, 14.0)));
    return 1.0 + 0.15 * (streak - 0.5) * 2.0 + 0.1 * (figure - 0.5) * 2.0 + 0.03 * (pores - 0.5) * 2.0;
  }
  if (s == 2) {                              // tile: grout on a 0.5 m grid (the tile boxes' seams), a little tone change from tile to tile
    vec2 q = mix(vec2(h, p.y), vec2(p.x, -p.z), flat1);
    vec2 o = mix(vec2(0.0), uFinTile, flat1);
    vec2 cell = (q - o) / 0.5;
    vec2 f = abs(fract(cell + 0.5) - 0.5) * 0.5;
    float grout = 1.0 - smoothstep(0.004, 0.012, min(f.x, f.y));
    float tint = shHash(floor(cell + 0.5)) - 0.5;
    return (1.0 + 0.07 * tint) * (1.0 - 0.3 * grout);
  }
  if (s == 3) {                              // plaster: soft cloudy patches, a faint grain
    vec2 q = mix(vec2(h, p.y), p.xz, flat1);
    float cloud = shNoise(q * 0.9) * 0.65 + shNoise(q * 3.1 + 4.0) * 0.35;
    float grain = shHash(floor(q * 160.0));
    return 1.0 + 0.07 * (cloud - 0.5) * 2.0 + 0.02 * (grain - 0.5) * 2.0;
  }
  if (s == 4) {                              // fabric: a woven cross-hatch with soft wear
    vec2 q = p.xz * 62.0;
    float weave = abs(sin(q.x)) * abs(sin(q.y));
    float wear = shNoise(p.xz * 2.6);
    return 1.0 - 0.09 * (1.0 - weave) + 0.07 * (wear - 0.5) * 2.0;
  }
  if (s == 5) {                              // brick: rough, pitted faces
    vec2 q = vec2(h, p.y);
    float lump = shNoise(q * vec2(7.0, 15.0));
    float pit = shHash(floor(q * 70.0));
    return 1.0 + 0.1 * (lump - 0.5) * 2.0 + 0.07 * (pit - 0.5) * 2.0;
  }
  return 1.0;
}

// Ambient occlusion by formula, for a rectangular room centred on the origin.
float finOcclusion(vec3 p, vec3 n) {
  float strength = uFinRoom.w;
  float ao = 1.0;
  vec2 e = vec2(uFinRoom.x - abs(p.x), uFinRoom.y - abs(p.z));   // distance to the nearest wall on each axis
  float edge = min(e.x, e.y);
  if (n.y > 0.5) {
    if (p.y < 0.3) ao -= strength * 0.4 * (1.0 - smoothstep(0.0, 1.2, edge));          // the floor darkens towards the walls
  } else if (n.y < -0.5) {
    ao -= strength * 0.3 * (1.0 - smoothstep(0.0, 1.3, edge));                         // so does the underside of the ceiling
  } else {
    ao -= strength * 0.42 * (1.0 - smoothstep(0.0, 0.85, p.y));                        // walls and furniture sides darken at the floor
    ao -= strength * 0.28 * smoothstep(uFinRoom.z - 0.8, uFinRoom.z, p.y);             // and under the ceiling
    ao -= strength * 0.3 * (1.0 - smoothstep(0.0, 0.9, e.x)) * (1.0 - smoothstep(0.0, 0.9, e.y));   // and in the corners
  }
  return max(ao, 0.35);
}
`;

const FRAGMENT_COLOR = /* glsl */ `#include <color_fragment>
float finSheen = 0.0;
{
  int fs = int(vSurf + 0.5);
  vec3 fn = normalize(vFinWN);
  float fd = length(cameraPosition - vFinWP);
  float near = 1.0 - smoothstep(9.0, 22.0, fd);
  float tone = 1.0;
  if (fs > 0 && near > 0.0) tone = mix(1.0, finTone(fs, vFinWP, fn), near);
  float ao = uFinRoom.w > 0.0 ? finOcclusion(vFinWP, fn) : 1.0;
  diffuseColor.rgb *= tone * ao;
  finSheen = (fs == 1 || fs == 2) && fn.y > 0.5 ? 1.0 : 0.0;
}`;

const FRAGMENT_OUT = /* glsl */ `
outgoingLight += uFinSheen.rgb * uFinSheen.a * finSheen * pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
#include <opaque_fragment>`;

const finishes = new Map<string, THREE.MeshLambertMaterial>();

/**
 * The lit material of a dressed hall with a finish. One per venue (the room's size is in its uniforms); the geometry that uses it must carry the `aSurf` attribute
 * and a vertex colour. `key` is the venue id.
 */
export function finishMaterial(key: string, finish: VenueFinish): THREE.MeshLambertMaterial {
  const cached = finishes.get(key);
  if (cached) return cached;
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  const sheen = new THREE.Color(finish.sheen.color);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uFinRoom = { value: new THREE.Vector4(finish.half[0], finish.half[1], finish.height, finish.ao) };
    shader.uniforms.uFinTile = { value: new THREE.Vector2(finish.tileOrigin[0], finish.tileOrigin[1]) };
    shader.uniforms.uFinSheen = { value: new THREE.Vector4(sheen.r, sheen.g, sheen.b, finish.sheen.amount) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_COMMON}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvFinWN = objectNormal;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvFinWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvSurf = aSurf;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_COMMON}`)
      .replace('#include <color_fragment>', FRAGMENT_COLOR)
      .replace('#include <opaque_fragment>', FRAGMENT_OUT);
  };
  m.customProgramCacheKey = () => `socialhub-finish-1-${key}`;
  finishes.set(key, m);
  return m;
}

/** Gives a plain box-like geometry a vertex colour and one material id, so it can use a finish material (the outer walls of a dressed hall). */
export function paintGeometry(g: THREE.BufferGeometry, hex: string, surface: SurfaceKind): THREE.BufferGeometry {
  const count = g.getAttribute('position').count;
  const c = new THREE.Color(hex);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('aSurf', new THREE.BufferAttribute(new Float32Array(count).fill(SURFACE_IDS[surface]), 1));
  return g;
}

export function disposeFinishMaterials(): void {
  for (const m of finishes.values()) m.dispose();
  finishes.clear();
}
