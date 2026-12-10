import * as THREE from 'three';

import { IRIS_UV } from '../engine/skinDetails';

/**
 * Shader additions for the creator: freckles, moles and a scalp / beard shade on the skin, and the iris size on the eyes. They change
 * the real material (no overlay picture): freckles and moles are spots placed by a hash of the skin picture's UV cell, so they
 * stay put on the skin when the body changes shape. Verified in desktop Chromium (WebGL2); on a phone (expo-gl) not yet.
 */
export interface SkinDetailUniforms {
  freckles: { value: number };
  moles: { value: number };
  scalp: { value: number };
  scalpColor: { value: THREE.Color };
  beard: { value: number };
  beardColor: { value: THREE.Color };
}

const HASH = /* glsl */ `
float shHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float shSpot(vec2 uv, float cells, float density, float radius, float salt) {
  vec2 g = uv * cells;
  vec2 cell = floor(g);
  if (shHash(cell + salt) >= density) return 0.0;
  vec2 o = vec2(shHash(cell + salt + 17.1), shHash(cell + salt + 31.7)) * 0.6 + 0.2;
  float d = length(fract(g) - o);
  return (1.0 - smoothstep(radius * 0.45, radius, d)) * (0.55 + 0.45 * shHash(cell + salt + 5.3));
}
`;

/** Adds the freckle / mole / scalp terms to the skin material; the body geometry carries `freckleMask` and `scalpMask`. */
export function installSkinDetails(mat: THREE.MeshStandardMaterial): SkinDetailUniforms {
  const uniforms: SkinDetailUniforms = {
    freckles: { value: 0 },
    moles: { value: 0 },
    scalp: { value: 0 },
    scalpColor: { value: new THREE.Color('#000000') },
    beard: { value: 0 },
    beardColor: { value: new THREE.Color('#000000') },
  };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFreckles = uniforms.freckles;
    shader.uniforms.uMoles = uniforms.moles;
    shader.uniforms.uScalp = uniforms.scalp;
    shader.uniforms.uScalpColor = uniforms.scalpColor;
    shader.uniforms.uBeard = uniforms.beard;
    shader.uniforms.uBeardColor = uniforms.beardColor;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float freckleMask;\nattribute float scalpMask;\nattribute float beardMask;\nvarying float vFreckle;\nvarying float vScalp;\nvarying float vBeard;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFreckle = freckleMask;\nvScalp = scalpMask;\nvBeard = beardMask;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform float uFreckles;\nuniform float uMoles;\nuniform float uScalp;\nuniform vec3 uScalpColor;\nuniform float uBeard;\nuniform vec3 uBeardColor;\nvarying float vFreckle;\nvarying float vScalp;\nvarying float vBeard;\n${HASH}`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
#ifdef USE_MAP
  if (uFreckles > 0.0 && vFreckle > 0.0) {
    float f = (shSpot(vMapUv, 420.0, uFreckles * 0.55, 0.36, 0.0) + shSpot(vMapUv, 300.0, uFreckles * 0.25, 0.3, 7.0)) * vFreckle;
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.78, 0.58, 0.44), clamp(f, 0.0, 1.0) * 0.8);
  }
  if (uMoles > 0.0) {
    float m = shSpot(vMapUv, 160.0, uMoles * 0.012, 0.3, 91.0);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.32, 0.2, 0.15), clamp(m, 0.0, 1.0));
  }
#endif
  if (uScalp > 0.0 && vScalp > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, uScalpColor * 0.85, vScalp * uScalp);
  if (uBeard > 0.0 && vBeard > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, uBeardColor * 0.85, vBeard * uBeard);`,
      );
  };
  mat.customProgramCacheKey = () => 'creator-skin-details';
  return uniforms;
}

/** Scales the iris (and pupil) of an eye picture around its centre; `scale` > 1 makes it bigger. */
export function installIrisScale(mat: THREE.MeshStandardMaterial): { value: number } {
  const scale = { value: 1 };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uIrisScale = scale;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uIrisScale;').replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
  vec2 irisUv = vMapUv;
  vec2 irisC = irisUv.x > irisUv.y ? vec2(${IRIS_UV.a[0]}, ${IRIS_UV.a[1]}) : vec2(${IRIS_UV.b[0]}, ${IRIS_UV.b[1]});
  vec2 irisD = irisUv - irisC;
  float irisK = 1.0 - smoothstep(${IRIS_UV.radius} * 1.05, ${IRIS_UV.radius} * 1.7, length(irisD));
  irisUv = irisC + irisD / mix(1.0, uIrisScale, irisK);
  diffuseColor *= texture2D(map, irisUv);
#endif`,
    );
  };
  mat.customProgramCacheKey = () => 'creator-iris-scale';
  return scale;
}
