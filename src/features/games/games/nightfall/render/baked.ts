import * as THREE from 'three';

import { LIGHT_CELL, LIGHT_COLS, LIGHT_MAX, LIGHT_SLICES } from '../engine/lightGrid.ts';
import type { MapDef } from '../engine/map.ts';
import { INDUSTRIAL_DISTRICT } from '../engine/map.ts';
import { MAP_FILES, PICTURES } from './assetFiles.ts';
import { loadPicture } from './loader.ts';
import { lookOf } from './looks.ts';
import type { MapLook } from './looks.ts';

/**
 * Baked light on ordinary three.js materials. The two pictures of `tools/nightfall/bake_light.mts` hold what every lamp, the open sky
 * and the moon do to each place of the map, so a phone gets soft light pools, dark interiors and moon shadows for a few texture
 * reads instead of dozens of lights and a shadow pass. The same patch adds dirt to walls, turns wet ground into a mirror that shows
 * the lamps and the roof line, lets rain ripple in it, and draws the moonlit edge on people. On a map with a sun the shadows come
 * from one sharp picture of the whole map (`sunShadow.ts`), and snow or sand lies on what is open to the sky.
 *
 * One map at a time: `setBakedMap` before its materials are made. Shaders are written for that map, and the map is part of their key.
 */
export type BakedKind = 'wall' | 'ground' | 'object' | 'person' | 'hand';

const rows = Math.ceil(LIGHT_SLICES.length / LIGHT_COLS);
let MAP: MapDef = INDUSTRIAL_DISTRICT;
let look: MapLook = lookOf(MAP);

const uniforms = {
  nfLamp: { value: null as THREE.Texture | null },
  nfSky: { value: null as THREE.Texture | null },
  nfGrime: { value: null as THREE.Texture | null },
  /** 1 once the pictures are there. */
  nfOn: { value: 0 },
  nfTime: { value: 0 },
  /** Where the first-person hands are (they are drawn in their own space). */
  nfEye: { value: new THREE.Vector3() },
  /** 0 when the moon has a real shadow map. */
  nfMoonBaked: { value: 1 },
  /** Shadows of the sun over the whole map (`sunShadow.ts`). */
  nfSunMap: { value: null as THREE.Texture | null },
  nfSunMatrix: { value: new THREE.Matrix4() },
  /** Side of one point of that picture, and the distance (0..1) that still counts as lit. */
  nfSunStep: { value: new THREE.Vector2(1 / 2048, 0.001) },
};
export type BakedUniforms = typeof uniforms;

let asked = '';
function load(): void {
  const id = MAP.id;
  if (asked === id) return;
  asked = id;
  uniforms.nfOn.value = 0;
  const own = id === 'bazaar' || id === 'glacier' ? MAP_FILES[id] : PICTURES;
  Promise.all([loadPicture(own.lamp, false), loadPicture(own.sky, false), loadPicture(PICTURES.grime, true)])
    .then(([lamp, sky, grime]) => {
      if (asked !== id) return;
      uniforms.nfLamp.value = lamp;
      uniforms.nfSky.value = sky;
      uniforms.nfGrime.value = grime;
      uniforms.nfOn.value = 1;
    })
    .catch(() => {
      if (asked === id) asked = '';
    });
}

/** The map whose light the next materials show. */
export function setBakedMap(map: MapDef): void {
  MAP = map;
  look = lookOf(map);
  uniforms.nfSunMap.value = null;
  load();
}

export function setSunShadow(sun: { texture: THREE.Texture; matrix: THREE.Matrix4; range: number }, size: number): void {
  uniforms.nfSunMap.value = sun.texture;
  uniforms.nfSunMatrix.value.copy(sun.matrix);
  uniforms.nfSunStep.value.set(1 / size, 0.05 / sun.range);
}

const f = (x: number) => (Number.isInteger(x) ? `${x}.0` : `${x}`);
/** GLSL: height → slice index with a fraction. */
const sliceCode = LIGHT_SLICES.slice(1)
  .map((y, i) => {
    const y0 = LIGHT_SLICES[i] as number;
    // Between the trench and the street the change is quick: the ground belongs to the street slice.
    return i === 0 ? `clamp((y - ${f(y0)}) / ${f(-0.3 - y0)}, 0.0, 1.0)` : `clamp((y - ${f(y0)}) / ${f(y - y0)}, 0.0, 1.0)`;
  })
  .join(' + ');

/** Shadow of the sun: 1 lit, 0 dark. Four neighbours mixed by the place between them. */
const SUN = `
uniform sampler2D nfSunMap; uniform mat4 nfSunMatrix; uniform vec2 nfSunStep;
float nfTap(vec2 uv, float z) { vec3 e = texture2D(nfSunMap, uv).rgb; return step(z, e.r + e.g / 255.0 + e.b / 65025.0); }
float nfSunAt(vec3 p) {
  vec3 q = (nfSunMatrix * vec4(p, 1.0)).xyz; q.z -= nfSunStep.y;
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 1.0;
  vec2 g = q.xy / nfSunStep.x - 0.5; vec2 i = floor(g); vec2 k = g - i;
  #define nfT(nfA, nfB) nfTap((i + vec2(nfA, nfB) + 0.5) * nfSunStep.x, q.z)
  return mix(mix(nfT(0.0, 0.0), nfT(1.0, 0.0), k.x), mix(nfT(0.0, 1.0), nfT(1.0, 1.0), k.x), k.y);
}
`;

const common = (): string => {
  const sizeX = MAP.bounds.x1 - MAP.bounds.x0;
  const sizeZ = MAP.bounds.z1 - MAP.bounds.z0;
  return ` // i18n-ignore: shader code
uniform sampler2D nfLamp; uniform sampler2D nfSky; uniform float nfOn; uniform float nfTime; uniform float nfMoonBaked;
varying vec3 nfPos; varying vec3 nfNor;
float nfVis = 1.0; float nfMoon = 1.0; float nfWet = 0.0;
vec2 nfUv(vec2 xz, float s) {
  vec2 q = vec2((xz.x - ${f(MAP.bounds.x0)}) / ${f(sizeX)}, (xz.y - ${f(MAP.bounds.z0)}) / ${f(sizeZ)});
  q = clamp(q, vec2(${f(LIGHT_CELL)} * 0.75) / vec2(${f(sizeX)}, ${f(sizeZ)}), 1.0 - vec2(${f(LIGHT_CELL)} * 0.75) / vec2(${f(sizeX)}, ${f(sizeZ)}));
  return (q + vec2(mod(s, ${f(LIGHT_COLS)}), floor(s / ${f(LIGHT_COLS)}))) / vec2(${f(LIGHT_COLS)}, ${f(rows)});
}
float nfSlice(float y) { return ${sliceCode}; }
vec3 nfLampAt(vec2 xz, float s) { vec3 c = texture2D(nfLamp, nfUv(xz, s)).rgb; return c * c * ${f(LIGHT_MAX)}; }
void nfRead(vec3 p, out vec3 lamp, out vec3 sky) {
  float s = nfSlice(p.y); float a = floor(min(s, ${f(LIGHT_SLICES.length - 2)})); float k = s - a;
  lamp = mix(nfLampAt(p.xz, a), nfLampAt(p.xz, a + 1.0), k) * nfOn;
  sky = mix(vec3(1.0, 0.0, 1.0), mix(texture2D(nfSky, nfUv(p.xz, a)).rgb, texture2D(nfSky, nfUv(p.xz, a + 1.0)).rgb, k), nfOn);
}
vec3 nfLampLight; vec3 nfSkyLight;
${MAP.sun ? SUN : ''}`;
};

const RIPPLE = `
vec2 nfRipple(vec2 p, float t) {
  vec2 i = floor(p); vec2 q = fract(p) - 0.5;
  float h = fract(sin(dot(i, vec2(12.9898, 78.233))) * 43758.5453);
  float k = fract(t + h);
  vec2 d = q - (vec2(fract(h * 7.3), fract(h * 13.7)) * 0.5 - 0.25);
  float l = length(d);
  return d / max(l, 0.001) * sin((l - k * 0.45) * 42.0) * smoothstep(0.07, 0.0, abs(l - k * 0.45)) * (1.0 - k);
}
`;

export interface BakedOptions {
  /** Dirt and wet reflections (off on the lowest presets). */
  rich?: boolean;
  /** Average of the colour picture (linear) and how much of its contrast to keep: strong pictures stay calm on big walls. */
  flatten?: { mean: number; keep: number };
  /** Snow or sand of the map settles here (things that belong to the map, not people and weapons). */
  cover?: boolean;
  /** The picture has its mask in the right half (trees). */
  cut?: boolean;
  /** The normal picture keeps the way in R and G and the roughness in B. */
  packed?: boolean;
  /** Cloth: light shines through. */
  cloth?: boolean;
}

/** Adds the baked light to a Standard or Lambert material. Safe to call once per material. */
export function bake<T extends THREE.MeshStandardMaterial | THREE.MeshLambertMaterial>(mat: T, kind: BakedKind, opts: BakedOptions = {}): T {
  load();
  const rich = !!opts.rich && (kind === 'wall' || kind === 'ground');
  const cover = opts.cover ? look.cover : null;
  const sunlit = MAP.sun !== undefined;
  const std = (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial === true;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    const hand = kind === 'hand';
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 nfPos; varying vec3 nfNor;${hand ? ' uniform vec3 nfEye;' : ''}`) // i18n-ignore: shader code
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex> // i18n-ignore: shader code
        {
          vec4 nfP = vec4(transformed, 1.0); vec3 nfN = objectNormal;
          #ifdef USE_INSTANCING
            nfP = instanceMatrix * nfP; nfN = mat3(instanceMatrix) * nfN;
          #endif
          nfPos = ${hand ? 'nfEye' : '(modelMatrix * nfP).xyz'}; nfNor = normalize(mat3(modelMatrix) * nfN);
        }`,
      );
    let fs = sh.fragmentShader.replace('#include <common>', `#include <common>\n${common()}${cover && !rich ? 'uniform sampler2D nfGrime;' : ''}${rich ? `uniform sampler2D nfGrime;${kind === 'ground' ? RIPPLE : ''}` : ''}`); // i18n-ignore: shader code
    const off = kind === 'wall' || kind === 'ground' ? '0.3' : '0.05';
    const flat = opts.flatten;
    let start = `#include <map_fragment>
      ${opts.cut ? '#ifdef USE_MAP\n if (texture2D(map, vMapUv + vec2(0.5, 0.0)).g < 0.5) discard;\n #endif' : ''}
      ${flat ? `#ifdef USE_MAP // i18n-ignore: shader code
        diffuseColor.rgb = diffuse * mix(vec3(dot(sampledDiffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * 0.5 + ${f(flat.mean)} * 0.5), sampledDiffuseColor.rgb, ${f(flat.keep)});
      #endif` : ''}
      nfRead(nfPos + nfNor * ${off}, nfLampLight, nfSkyLight);
      nfVis = nfSkyLight.r; nfMoon = ${sunlit ? 'nfSunAt(nfPos + nfNor * 0.05)' : 'mix(1.0, nfSkyLight.b, nfMoonBaked)'};`;
    if (rich)
      start += `
      {
        vec3 nfA = abs(nfNor);
        vec2 nfG = nfA.y > 0.5 ? nfPos.xz : (nfA.x > 0.5 ? nfPos.zy : nfPos.xy);
        vec3 g = texture2D(nfGrime, nfG * vec2(0.11, -0.11)).rgb;
        vec3 g2 = texture2D(nfGrime, nfG * vec2(0.031, -0.031) + 0.37).rgb;
        ${
          kind === 'wall'
            ? `float side = 1.0 - step(0.5, nfA.y); // i18n-ignore: shader code
        float foot = side * (1.0 - smoothstep(0.0, 1.5 + g.r, nfPos.y)) * step(-0.05, nfPos.y);
        diffuseColor.rgb *= mix(0.72, 1.16, g2.r) * mix(0.86, 1.08, g.b);
        diffuseColor.rgb *= 1.0 - side * g.g * ${f(0.34 * look.dirt)};
        diffuseColor.rgb *= 1.0 - foot * ${f(0.42 * look.dirt)};`
            : `nfWet = max(smoothstep(0.3, 0.7, nfSkyLight.g), 0.16 + smoothstep(0.45, 0.8, g2.r) * 0.42) * smoothstep(0.12, 0.4, nfVis) * step(0.5, nfNor.y) * step(-0.05, nfPos.y);
        diffuseColor.rgb *= mix(0.7, 1.2, g2.r) * mix(0.85, 1.1, g.b);
        diffuseColor.rgb *= 1.0 - nfWet * 0.62;`
        }
      }`;
    if (cover) {
      const c = cover.color.map(f).join(', ');
      start += `
      {
        vec3 k = texture2D(nfGrime, nfPos.xz * 0.17 + nfPos.y * 0.13).rgb;
        ${
          cover.kind === 'snow'
            ? `float nfC = smoothstep(0.42, 0.72, nfNor.y + (k.r - 0.5) * 0.45) * smoothstep(0.2, 0.42, nfVis) * step(-0.05, nfPos.y);
        if (abs(nfPos.y) < 0.02) nfC *= smoothstep(0.52, 0.78, texture2D(nfGrime, nfPos.xz * 0.043).r + (k.g - 0.3) * 0.12 + (k.b - 0.5) * 0.2);
        float nfB = (1.0 - smoothstep(0.02, 0.2 + k.b * 0.5, nfPos.y)) * step(-0.05, nfPos.y) * smoothstep(0.2, 0.5, nfVis) * 0.85;`
            : `float nfC = smoothstep(0.7, 0.95, nfNor.y + (k.r - 0.5) * 0.5) * smoothstep(0.3, 0.6, nfVis) * step(0.02, nfPos.y) * 0.6;
        float nfB = (1.0 - smoothstep(0.02, 0.25 + k.r * 0.9, nfPos.y)) * step(-0.05, nfPos.y) * 0.75;`
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${c}) * (0.9 + 0.2 * k.b), max(nfC, nfB * (1.0 - step(0.5, nfNor.y))));
      }`;
    }
    fs = fs.replace('#include <map_fragment>', start);
    if (opts.packed && std)
      fs = fs.replace(
        '#include <normal_fragment_maps>',
        THREE.ShaderChunk.normal_fragment_maps.replace(
          'mapN.xy *= normalScale;',
          'roughnessFactor = clamp(mapN.z * 0.5 + 0.5, 0.2, 1.0); mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy))); mapN.xy *= normalScale;',
        ) + '\n if (!(dot(normal, normal) > 0.5)) normal = vec3(0.0, 0.0, 1.0);',
      );
    if (rich && kind === 'ground' && std) {
      fs = fs
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.09, smoothstep(0.0, 0.6, nfWet));')
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          if (nfNor.y > 0.5) {
            float nfT = nfTime;
            vec2 r = nfWet > 0.4 ? (nfRipple(nfPos.xz * 3.1, nfT * 1.1) + nfRipple(nfPos.xz * 2.3 + 0.41, nfT * 0.83)) * 0.055 * smoothstep(16.0, 4.0, length(vViewPosition)) : vec2(0.0);
            normal = normalize(mix(normal, normalize((viewMatrix * vec4(r.x, 1.0, r.y, 0.0)).xyz), smoothstep(0.02, 0.3, nfWet) * 0.985));
          }`,
        );
    }
    // The moon only reaches what it can see.
    fs = fs.replace(
      '#include <lights_fragment_begin>',
      THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= nfMoon;'),
    );
    const lampDir =
      kind === 'wall' || kind === 'ground'
        ? 'clamp(dot(nfWN, normalize(nfNor * 0.7 + vec3(0.0, 0.5, 0.0))), 0.0, 1.0) * (nfNor.y < -0.5 ? 0.4 : 0.92)'
        : '(0.42 + 0.58 * clamp(nfWN.y * 0.5 + 0.6, 0.0, 1.0))';
    fs = fs.replace(
      '#include <lights_fragment_maps>',
      `#include <lights_fragment_maps>
      {
        vec3 nfWN = inverseTransformDirection(normal, viewMatrix);
        irradiance *= mix(${f(look.dark[0])}, 1.0, nfVis);
        iblIrradiance *= mix(${f(look.dark[1])}, 1.0, nfVis);
        irradiance += nfLampLight * ${lampDir};
        ${
          std
            ? `
        ${
          rich && kind === 'ground'
            ? `if (nfWet > 0.05) {
          // What a wet street shows: the lamps, and the sky only where no building stands in the way.
          vec3 nfR = reflect(normalize(nfPos - cameraPosition), normalize(mix(nfWN, vec3(0.0, 1.0, 0.0), 0.82)));
          float nfUp = max(nfR.y, 0.06);
          vec2 nfFar = nfPos.xz + nfR.xz / nfUp * 4.6;
          vec3 nfL = nfLampAt(nfFar, 3.0);
          float nfOpen = texture2D(nfSky, nfUv(nfPos.xz + nfR.xz / nfUp * 8.0, 4.0)).r;
          radiance = radiance * mix(1.0, mix(0.16, 1.0, smoothstep(0.15, 0.55, nfOpen)), nfWet) + min(nfL * nfL * 0.9, vec3(6.0)) * nfWet;
        } else radiance *= nfVis;`
            : `radiance *= mix(${f(look.dark[2])}, 1.0, nfVis); radiance += nfLampLight * 0.12;`
        }`
            : ''
        }
      }`,
    );
    if (opts.cloth) fs = fs.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n totalEmissiveRadiance += diffuseColor.rgb * nfLampLight * 0.35;');
    if (kind === 'person')
      fs = fs.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          float nfF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.2);
          vec3 nfWN = inverseTransformDirection(normal, viewMatrix);
          totalEmissiveRadiance += (vec3(0.085, 0.12, 0.2) * mix(0.25, 1.0, nfVis) + nfLampLight * 0.12) * nfF * (0.4 + 0.6 * clamp(nfWN.y * 0.5 + 0.6, 0.0, 1.0));
        }`,
      );
    sh.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => `nf-${MAP.id}-${cover ? 1 : 0}${opts.cut ? 1 : 0}${opts.packed ? 1 : 0}${opts.cloth ? 1 : 0}-${kind}-${rich ? 1 : 0}-${opts.flatten ? `${opts.flatten.mean}/${opts.flatten.keep}` : ''}`;
  mat.needsUpdate = true;
  return mat;
}

export function bakedFrame(time: number, eye: THREE.Vector3): void {
  uniforms.nfTime.value = time % 1000;
  uniforms.nfEye.value.copy(eye);
}

export function bakedMoonShadow(realShadow: boolean): void {
  uniforms.nfMoonBaked.value = realShadow ? 0 : 1;
}
