import * as THREE from 'three';

import { GI, LAMPS, OUT, SHADOW } from './glsl.ts';
import type { HomeQuality } from './levels.ts';
import type { HomeUniforms } from './materials.ts';

/** The light of the home for materials made by others (the avatars' own three.js materials): rooms, lamps, sun with its shadow. */
const PARS = /* glsl */ `
varying vec3 vHomeW;
uniform float uRoom;
uniform vec3 uSunDir, uSunColor;
float homeGlow = 0.0;
${GI}
${LAMPS}
#define SHADOW_TAPS 4
#define SHADOW_SOFT 0.04
${SHADOW}
${OUT}
`;

/** `lamps`: how many of the nearest lamps shine from their own direction; 0 = the light of the room and the sun only. */
const lightOf = (lamps: number) => /* glsl */ `#include <lights_fragment_begin>
  {
    vec3 homeN = inverseTransformDirection(geometryNormal, viewMatrix);
    vec3 homeGi = gi(vHomeW, homeN, uRoom);
    vec3 homeV = geometryViewDir;
    ${lamps ? /* glsl */ `irradiance += (homeGi + lampLight(vHomeW, homeN, uRoom, 14) * 0.35) * PI;
    radiance += gi(vHomeW, normalize(mix(inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix), homeN, 0.4)), uRoom);
    homeGlow = min(1.0, dot(gi(vHomeW, vec3(0.0, 1.0, 0.0), uRoom), vec3(0.33)) * 1.2);
    int many = min(int(roomTexel(uRoom, 2).w + 0.5), ${lamps});
    for (int i = 0; i < ${lamps}; i++) {
      if (i >= many) break;
      vec4 l = roomTexel(uRoom, 6 + i * 2);
      vec3 d = l.xyz - vHomeW;
      float r2 = dot(d, d);
      directLight.direction = normalize((viewMatrix * vec4(d, 0.0)).xyz);
      directLight.color = roomTexel(uRoom, 7 + i * 2).rgb / (r2 + l.w * l.w + 0.25) * 2.0;
      directLight.visible = true;
      RE_Direct(directLight, geometryPosition, geometryNormal, homeV, geometryClearcoatNormal, material, reflectedLight);
    }` : /* glsl */ `homeGi += lampLight(vHomeW, homeN, uRoom, 4);
    irradiance += homeGi * PI;
    radiance += homeGi;
    homeGlow = min(1.0, dot(homeGi, vec3(0.33)) * 1.2);`}
    float homeS = sunShadow(vHomeW, normalize(homeN + uSunDir * 0.7));
    if (homeS > 0.0) {
      directLight.direction = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
      directLight.color = uSunColor * 0.32 * PI * homeS;
      directLight.visible = true;
      RE_Direct(directLight, geometryPosition, geometryNormal, homeV, geometryClearcoatNormal, material, reflectedLight);
    }
  }
`;
const LAMPS_OF: Record<HomeQuality, number> = { low: 0, medium: 2, high: 3 };

export interface LitPerson {
  /** The room (its number in the plan, 0 = outside) whose light the person stands in. */
  room: { value: number };
}

/**
 * Makes a person part of the house: their materials keep their own look (skin, cloth, hair) and take the light of the room they stand in. Also writes the
 * distance into the picture as every material of the home does, so that shading of corners and mirrors know about them.
 */
export function lightPerson(root: THREE.Object3D, u: HomeUniforms, eight: boolean, quality: HomeQuality): LitPerson {
  const light = lightOf(LAMPS_OF[quality]);
  const room = { value: 0 };
  const done = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (done.has(m) || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) continue;
      done.add(m);
      const before = m.onBeforeCompile.bind(m);
      const key = m.customProgramCacheKey.bind(m);
      m.onBeforeCompile = (shader, renderer) => {
        before(shader, renderer);
        const { uSunDir, uSunColor, tRooms, tGi, uGiSize, tShadow, uShadow, uShadowInfo, uTime2, uDirect, tEye } = u;
        Object.assign(shader.uniforms, { uSunDir, uSunColor, tRooms, tGi, uGiSize, tShadow, uShadow, uShadowInfo, uTime2, uDirect, tEye, uRoom: room });
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vHomeW;')
          .replace('#include <project_vertex>', '#include <project_vertex>\n  vHomeW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>\n${eight ? '#define GI8\n' : ''}${PARS}`)
          // the avatar's studio shine follows the light of the room
          .replace('uniform float uStudio;', '')
          .replaceAll('uStudio', '(homeGlow * 0.6)')
          .replace('#include <lights_fragment_begin>', light)
          .replace('#include <opaque_fragment>', 'gl_FragColor = shown(outgoingLight, distance(vHomeW, cameraPosition));')
          .replace('#include <tonemapping_fragment>', '')
          .replace('#include <colorspace_fragment>', '');
      };
      m.customProgramCacheKey = () => `home-${eight ? 8 : 16}-${quality}-${key()}`;
      m.transparent = false;
      m.needsUpdate = true;
    }
  });
  return { room };
}

/** Soft dark spot under the feet, and a ring where something can be used. Alpha keeps the distance that is there. */
export function spotMaterial(color: THREE.Color, strength: number, ring = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: color }, uStrength: { value: strength } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `precision highp float; varying vec2 vUv; uniform vec3 uColor; uniform float uStrength; void main() { float d = length(vUv); float a = ${ring ? 'smoothstep(0.74, 0.8, d) * (1.0 - smoothstep(0.92, 1.0, d))' : '(1.0 - smoothstep(0.1, 1.0, d))'}; a *= ${ring ? '1.0' : 'a'} * uStrength; gl_FragColor = vec4(uColor * a, a); }`,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}
