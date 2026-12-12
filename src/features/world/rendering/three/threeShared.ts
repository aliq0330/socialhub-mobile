import * as THREE from 'three';

import { disposeFinishMaterials } from './finish.ts';

/**
 * Shared geometries and materials. Every avatar and every scene piece reuses these, so adding a player allocates no
 * new GPU buffers (a big saver on low-end phones). Materials are cached per colour.
 */
export const geo = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(1, 10, 8),
  cap: new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.58),
  cylinder: new THREE.CylinderGeometry(1, 1, 1, 12),
  cone: new THREE.CylinderGeometry(0.55, 1, 1, 12, 1, true),
  disc: new THREE.CircleGeometry(1, 14),
  ring: new THREE.RingGeometry(0.88, 1, 24),
};

const lambert = new Map<string, THREE.MeshLambertMaterial>();
const basic = new Map<string, THREE.MeshBasicMaterial>();

export function lambertMaterial(hex: string, doubleSided = false): THREE.MeshLambertMaterial {
  const key = `${hex}|${doubleSided ? 2 : 1}`;
  let m = lambert.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color: hex, side: doubleSided ? THREE.DoubleSide : THREE.FrontSide });
    lambert.set(key, m);
  }
  return m;
}

export function basicMaterial(hex: string, opacity = 1): THREE.MeshBasicMaterial {
  const key = `${hex}|${opacity}`;
  let m = basic.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: hex, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
    basic.set(key, m);
  }
  return m;
}

let lambertVertex: THREE.MeshLambertMaterial | null = null;
let unlitVertex: THREE.MeshBasicMaterial | null = null;

/** Lit material that takes its colour from the geometry (merged decoration: many colours, one draw call). */
export function lambertVertexMaterial(): THREE.MeshLambertMaterial {
  lambertVertex ??= new THREE.MeshLambertMaterial({ vertexColors: true });
  return lambertVertex;
}

/** Unlit counterpart for glass, bulbs and neon. */
export function unlitVertexMaterial(): THREE.MeshBasicMaterial {
  unlitVertex ??= new THREE.MeshBasicMaterial({ vertexColors: true });
  return unlitVertex;
}

/**
 * The scene's clock (seconds), shared by every material that moves on its own: the wind on palms, grass and flags, and the sky, sea, sand and gulls of an
 * open-air venue. The render loop sets `value` once per frame; nothing else changes it.
 */
export const sceneClock = { value: 0 };

/** How a swaying part moves, by its index in the `aSwayKind` attribute. */
export const SWAY_KINDS = ['tree', 'grass', 'flag'] as const;

/** The wind blows from the sea inland: towards scene +z (engine -z), with a little sideways drift. */
const WIND_SHADER = /* glsl */ `
attribute vec3 aSwayBase;
attribute float aSwayKind;
uniform float uClock;
`;
const WIND_MOVE = /* glsl */ `
#include <begin_vertex>
{
  float ph = aSwayBase.x * 0.71 + aSwayBase.z * 0.37;
  if (aSwayKind < 1.5) {
    // tree (0) or grass (1): bends with the square of the height above the base, leaning inland and rocking in gusts
    float h = max(transformed.y - aSwayBase.y, 0.0);
    float k = aSwayKind < 0.5 ? 0.0105 : 0.17;
    float gust = 0.55 + 0.35 * sin(uClock * 1.05 + ph) + 0.12 * sin(uClock * 2.9 + ph * 1.9);
    float bend = h * h * k * gust;
    transformed.z += bend;
    transformed.x += bend * 0.35 * sin(uClock * 1.6 + ph * 1.3);
    // the leaves of a palm flutter on their own, more towards their tips
    if (aSwayKind < 0.5) transformed.y += 0.035 * smoothstep(2.2, 3.6, h) * sin(uClock * 4.3 + ph * 3.0 + (transformed.x + transformed.z) * 2.3);
  } else {
    // flag (2): a ripple that runs from the pole along the cloth, growing towards the free edge
    vec2 off = transformed.xz - aSwayBase.xz;
    float d = length(off);
    vec2 n = d > 0.001 ? vec2(-off.y, off.x) / d : vec2(1.0, 0.0);
    float w = sin(uClock * 7.0 - d * 11.0 + ph) * 0.11 * d + sin(uClock * 3.1 + ph) * 0.04 * d;
    transformed.xz += n * w;
  }
}
`;

let windVertex: THREE.MeshLambertMaterial | null = null;

/** Lit vertex-coloured material whose vertices move in the wind (palms, grass, flags); the motion is all on the GPU, driven by `sceneClock`. */
export function windMaterial(): THREE.MeshLambertMaterial {
  if (windVertex) return windVertex;
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uClock = sceneClock;
    shader.vertexShader = WIND_SHADER + shader.vertexShader.replace('#include <begin_vertex>', WIND_MOVE);
  };
  m.customProgramCacheKey = () => 'socialhub-wind-1';
  windVertex = m;
  return m;
}

let shadeVertex: THREE.MeshBasicMaterial | null = null;
let glowVertex: THREE.MeshBasicMaterial | null = null;

/**
 * Painted shadow: dark, soft-edged shapes lying on the floor (the colour carries an alpha per vertex). Does not write depth, so it never hides anything.
 * Double-sided: the soft shapes are wound facing down, so a one-sided material culled every painted shadow seen from above (fixed with the beach's atmosphere).
 */
export function shadeMaterial(): THREE.MeshBasicMaterial {
  shadeVertex ??= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return shadeVertex;
}

/** Painted light: additive, so it can only brighten (light patches on the floor, beams through the windows). */
export function glowMaterial(): THREE.MeshBasicMaterial {
  glowVertex ??= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  return glowVertex;
}

export function disposeShared(): void {
  disposeFinishMaterials();
  for (const g of Object.values(geo)) g.dispose();
  for (const m of lambert.values()) m.dispose();
  for (const m of basic.values()) m.dispose();
  lambert.clear();
  basic.clear();
  lambertVertex?.dispose();
  unlitVertex?.dispose();
  shadeVertex?.dispose();
  windVertex?.dispose();
  windVertex = null;
  glowVertex?.dispose();
  lambertVertex = null;
  unlitVertex = null;
  shadeVertex = null;
  glowVertex = null;
}
