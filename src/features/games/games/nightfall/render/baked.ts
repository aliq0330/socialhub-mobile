import * as THREE from 'three';

import { LIGHT_CELL, LIGHT_COLS, LIGHT_MAX, LIGHT_SLICES } from '../engine/lightGrid.ts';
import { INDUSTRIAL_DISTRICT as MAP } from '../engine/map.ts';
import { PICTURES } from './assetFiles.ts';
import { loadPicture } from './loader.ts';

/**
 * Baked light on ordinary three.js materials. The two pictures of `tools/nightfall/bake_light.mts` hold what every lamp, the open sky
 * and the moon do to each place of the map, so a phone gets soft light pools, dark interiors and moon shadows for a few texture
 * reads instead of dozens of lights and a shadow pass. The same patch adds dirt to walls, turns wet ground into a mirror that shows
 * the lamps and the roof line, lets rain ripple in it, and draws the moonlit edge on people.
 */
export type BakedKind = 'wall' | 'ground' | 'object' | 'person' | 'hand';

const rows = Math.ceil(LIGHT_SLICES.length / LIGHT_COLS);
const sizeX = MAP.bounds.x1 - MAP.bounds.x0;
const sizeZ = MAP.bounds.z1 - MAP.bounds.z0;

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
};
export type BakedUniforms = typeof uniforms;

let asked = false;
function load(): void {
  if (asked) return;
  asked = true;
  Promise.all([loadPicture(PICTURES.lamp, false), loadPicture(PICTURES.sky, false), loadPicture(PICTURES.grime, true)])
    .then(([lamp, sky, grime]) => {
      uniforms.nfLamp.value = lamp;
      uniforms.nfSky.value = sky;
      uniforms.nfGrime.value = grime;
      uniforms.nfOn.value = 1;
    })
    .catch(() => {
      asked = false;
    });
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

const COMMON = ` // i18n-ignore: shader code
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
`;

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
}

/** Adds the baked light to a Standard or Lambert material. Safe to call once per material. */
export function bake<T extends THREE.MeshStandardMaterial | THREE.MeshLambertMaterial>(mat: T, kind: BakedKind, opts: BakedOptions = {}): T {
  load();
  const rich = !!opts.rich && (kind === 'wall' || kind === 'ground');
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
    let fs = sh.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}${rich ? `uniform sampler2D nfGrime;${kind === 'ground' ? RIPPLE : ''}` : ''}`); // i18n-ignore: shader code
    const off = kind === 'wall' || kind === 'ground' ? '0.3' : '0.05';
    const flat = opts.flatten;
    let start = `#include <map_fragment>
      ${flat ? `#ifdef USE_MAP // i18n-ignore: shader code
        diffuseColor.rgb = diffuse * mix(vec3(dot(sampledDiffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * 0.5 + ${f(flat.mean)} * 0.5), sampledDiffuseColor.rgb, ${f(flat.keep)});
      #endif` : ''}
      nfRead(nfPos + nfNor * ${off}, nfLampLight, nfSkyLight);
      nfVis = nfSkyLight.r; nfMoon = mix(1.0, nfSkyLight.b, nfMoonBaked);`;
    if (rich)
      start += `
      {
        vec3 nfA = abs(nfNor);
        vec2 nfG = nfA.y > 0.5 ? nfPos.xz : (nfA.x > 0.5 ? nfPos.zy : nfPos.xy);
        vec3 g = texture2D(nfGrime, nfG * vec2(0.11, -0.11)).rgb;
        vec3 g2 = texture2D(nfGrime, nfG * vec2(0.031, -0.031) + 0.37).rgb;
        ${
          kind === 'wall'
            ? `float side = 1.0 - step(0.5, nfA.y);
        float foot = side * (1.0 - smoothstep(0.0, 1.5 + g.r, nfPos.y)) * step(-0.05, nfPos.y);
        diffuseColor.rgb *= mix(0.72, 1.16, g2.r) * mix(0.86, 1.08, g.b);
        diffuseColor.rgb *= 1.0 - side * g.g * 0.34;
        diffuseColor.rgb *= 1.0 - foot * 0.42;`
            : `nfWet = max(smoothstep(0.3, 0.7, nfSkyLight.g), 0.16 + smoothstep(0.45, 0.8, g2.r) * 0.42) * smoothstep(0.12, 0.4, nfVis) * step(0.5, nfNor.y) * step(-0.05, nfPos.y);
        diffuseColor.rgb *= mix(0.7, 1.2, g2.r) * mix(0.85, 1.1, g.b);
        diffuseColor.rgb *= 1.0 - nfWet * 0.62;`
        }
      }`;
    fs = fs.replace('#include <map_fragment>', start);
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
        irradiance *= mix(0.62, 1.0, nfVis);
        iblIrradiance *= mix(0.5, 1.0, nfVis);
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
            : 'radiance *= mix(0.12, 1.0, nfVis); radiance += nfLampLight * 0.12;'
        }`
            : ''
        }
      }`,
    );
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
  mat.customProgramCacheKey = () => `nf-${kind}-${rich ? 1 : 0}-${opts.flatten ? `${opts.flatten.mean}/${opts.flatten.keep}` : ''}`;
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
