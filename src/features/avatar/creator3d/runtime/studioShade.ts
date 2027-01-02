import * as THREE from 'three';

import { CAPE_NORMAL, CAPE_VERTEX, type CapeUniforms } from './capeMotion';

/**
 * What makes the avatars' skin and clothes look alive, added to three.js' own material:
 *  - `studioEnv`: the reflection of a photo studio (a large soft window, two light strips at the sides, a bright ceiling) worked out
 *    in the shader from the direction alone. It needs no environment picture and no half-float target, so it costs a phone almost nothing;
 *  - skin (`shadeSkin`): light bleeds through the skin's edge of the shadow in red, and a soft sheen lies on the outline;
 *  - cloth (`shadeCloth`): the fibres catch light on the outline, and metal has something to reflect.
 *
 * STATUS: rendered in a desktop browser (headless Chromium, software WebGL); never run on a phone (Expo Go / expo-gl).
 */
/** How strong the studio's reflections are (one value for every avatar on screen: 1 in the creator, less in a room with lamps of its own). */
export const studioStrength = { value: 1 };

/** For a shader outside this module that lights a whole figure the way this one lights its parts (`games/kit/stage/oneFigure.ts`). */
export const avatarStudio = { strength: studioStrength, get env() { return STUDIO_ENV; } };

/** View space: x right, y up, z towards the viewer; the studio goes round with the camera, as the creator's lamps do. */
export const STUDIO_ENV = /* glsl */ `
uniform float uStudio;
vec3 studioEnv( vec3 r, float rough ) {
	float soft = 0.05 + 0.75 * rough;
	vec3 room = mix( vec3( 0.075, 0.062, 0.055 ), vec3( 0.42, 0.41, 0.42 ), smoothstep( -0.55 - soft, 1.0, r.y ) );
	float front = smoothstep( -0.35, 0.25, r.z );
	float pane = mix( 0.13, 0.26, smoothstep( 0.05, 0.4, rough ) );
	float window = ( 1.0 - smoothstep( pane, pane + soft, abs( r.x + 0.42 ) ) ) * ( 1.0 - smoothstep( pane, pane + soft, abs( r.y - 0.50 ) ) ) * front;
	float strips = smoothstep( 0.80 - soft * 0.6, 0.98, abs( r.x ) ) * smoothstep( -0.75, 0.1, r.y );
	return uStudio * ( room + vec3( 1.0, 0.965, 0.92 ) * window * ( 3.0 / ( 1.0 + 5.0 * rough ) ) + mix( vec3( 1.0, 0.86, 0.74 ), vec3( 0.88, 0.92, 1.0 ), step( 0.0, r.x ) ) * strips * ( 1.1 / ( 1.0 + 1.5 * rough ) ) );
}
`;

const REFLECT = /* glsl */ `
	radiance += studioEnv( reflect( - geometryViewDir, geometryNormal ), material.roughness );
	#include <lights_fragment_end>
`;

/** The light that crosses the edge of the shadow: far for red, short for blue. */
const SKIN_LIGHT = /* glsl */ `
	vec3 skinWrap = vec3( 0.23, 0.17, 0.14 );
	vec3 skinNL = clamp( ( vec3( dot( geometryNormal, directLight.direction ) ) + skinWrap ) / ( 1.0 + skinWrap ), 0.0, 1.0 );
	skinNL = mix( skinNL, vec3( dotNL ), skinDry );
	reflectedLight.directDiffuse += skinNL * directLight.color * BRDF_Lambert( material.diffuseColor );
`;

/** Cloth lets a little light round the edge of the shadow too: without it a white shirt has dark stains in its folds. */
const CLOTH_LIGHT = /* glsl */ `
	reflectedLight.directDiffuse += clamp( ( dot( geometryNormal, directLight.direction ) + 0.2 ) / 1.2, 0.0, 1.0 ) * directLight.color * BRDF_Lambert( material.diffuseColor );
`;
const DIRECT = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';

/** The painted skin is a pale peach: a little deeper and warmer (white and black stay as they are). */
export const SKIN_GRADE = /* glsl */ `pow( max( COLOR, vec3( 0.0 ) ), vec3( 1.04, 1.20, 1.27 ) )`;

const EDGE = (color: string, power: string) => /* glsl */ `
	float edgeLight = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), ${power} );
	reflectedLight.indirectDiffuse += uStudio * edgeLight * ( 0.35 + 0.65 * smoothstep( -0.6, 0.6, geometryNormal.y ) ) * ${color};
`;

/** Under the chin and the ear lobe light comes back from the chest and the shoulders: warm, never a brown stain. */
const SKIN_BOUNCE = /* glsl */ `
	reflectedLight.indirectDiffuse += uStudio * ( 1.0 - skinDry ) * material.diffuseColor * vec3( 0.36, 0.25, 0.21 ) * smoothstep( 0.25, -0.75, geometryNormal.y );
`;

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];

export function swap(source: string, from: string, to: string): string {
  if (!source.includes(from)) throw new Error(`shader chunk not found: ${from.slice(0, 40)}`);
  return source.replace(from, to);
}

function addStudio(shader: Shader, edge: string): void {
  shader.uniforms.uStudio = studioStrength;
  shader.fragmentShader = swap(shader.fragmentShader, '#include <common>', `#include <common>\n${STUDIO_ENV}`);
  shader.fragmentShader = swap(shader.fragmentShader, '#include <lights_fragment_end>', `${REFLECT}\n#ifndef FLAT_EDGE\n${edge}\n#endif`);
}

/** `skinDry` (0 skin, 1 anything else: the white of an eye) is a variable of the fragment shader; the head sets it, a body leaves it at 0. */
export function shadeSkin(shader: Shader, tone: { value: THREE.Vector3 }): void {
  shader.uniforms.uSkinTone = tone;
  addStudio(shader, EDGE('( 1.0 - skinDry ) * material.diffuseColor * vec3( 0.34, 0.24, 0.20 )', '3.0') + SKIN_BOUNCE);
  shader.fragmentShader = swap(shader.fragmentShader, '#include <common>', '#include <common>\nuniform vec3 uSkinTone;\nfloat skinDry = 0.0;');
  if (shader.fragmentShader.includes('#include <map_fragment>')) shader.fragmentShader = swap(shader.fragmentShader, '#include <map_fragment>', `#include <map_fragment>\n\tdiffuseColor.rgb = uSkinTone * ${SKIN_GRADE.replace('COLOR', 'diffuseColor.rgb')};`);
  // the painted roughness has wet spots: skin is never glossier than this
  shader.fragmentShader = swap(shader.fragmentShader, '#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = max( roughnessFactor, 0.46 );');
  const chunk = swap(THREE.ShaderChunk.lights_physical_pars_fragment, DIRECT, SKIN_LIGHT);
  shader.fragmentShader = swap(shader.fragmentShader, '#include <lights_physical_pars_fragment>', chunk);
}

/** What a costume's parts are made of, per vertex (`_SURFACE` of `tools/avatars/polish/`: metal, roughness, place on the cape). */
const SURFACE_VERTEX = 'attribute vec4 _surface;\nvarying vec2 vMade;';

/**
 * Long hair and the mail of a hood hang over the cape. They follow the neck and the cape does not, so in a stride the two come up to 4 cm
 * into each other: below the neck they are drawn as if they lay that much nearer (the depth only; nothing moves on the screen).
 */
const OVER_CAPE = /* glsl */ `#include <project_vertex>
	if ( position.y < 1.60 ) {
		vec4 nearer = projectionMatrix * vec4( mvPosition.xy, mvPosition.z + 0.075, 1.0 );
		gl_Position.z = nearer.z / nearer.w * gl_Position.w;
	}
`;

/** The same for the outer side of a cape over the shoulder blades and the sleeves, which come up to 2.5 cm out through it in a run. */
const CAPE_OVER = /* glsl */ `#include <project_vertex>
	if ( _surface.w > 0.0 && normal.z < normal.y ) {
		vec4 nearer = projectionMatrix * vec4( mvPosition.xy, mvPosition.z + 0.025 * ( 1.0 - smoothstep( 0.45, 0.75, _surface.w ) ), 1.0 );
		gl_Position.z = nearer.z / nearer.w * gl_Position.w;
	}
`;

/** Fabric, leather, metal and hair. `parts`: the mesh has `_SURFACE`; `cape`: and some of it is a cape. `over`: hair or a hood worn with a cape. */
export function shadeCloth(material: THREE.MeshStandardMaterial, parts = false, cape?: CapeUniforms, over = false): void {
  material.onBeforeCompile = (shader) => {
    if (over) shader.vertexShader = swap(shader.vertexShader, '#include <project_vertex>', OVER_CAPE);
    addStudio(shader, EDGE('( 1.0 - metalnessFactor ) * ( material.diffuseColor * 0.45 + vec3( 0.006 ) )', '2.5'));
    shader.fragmentShader = swap(shader.fragmentShader, '#include <lights_physical_pars_fragment>', swap(THREE.ShaderChunk.lights_physical_pars_fragment, DIRECT, CLOTH_LIGHT));
    // the inside of a collar or a hem takes light from above: turned away from every lamp it was a black stain beside the neck
    shader.fragmentShader = swap(shader.fragmentShader, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n\tif ( ! gl_FrontFacing ) normal = normalize( normal + vec3( 0.0, 1.3, 0.7 ) );');
    if (!parts) return;
    shader.vertexShader = swap(shader.vertexShader, '#include <common>', `#include <common>\n${SURFACE_VERTEX}`);
    shader.vertexShader = swap(shader.vertexShader, '#include <begin_vertex>', '#include <begin_vertex>\n\tvMade = _surface.xy;');
    if (cape) {
      Object.assign(shader.uniforms, cape);
      shader.vertexShader = swap(shader.vertexShader, SURFACE_VERTEX, `${SURFACE_VERTEX}\n${CAPE_VERTEX}`);
      shader.vertexShader = swap(shader.vertexShader, '#include <skinnormal_vertex>', `#include <skinnormal_vertex>\n${CAPE_NORMAL}`);
      shader.vertexShader = swap(shader.vertexShader, '#include <skinning_vertex>', '#include <skinning_vertex>\n\ttransformed += capeMove;\n\tvCape = step( 0.001, _surface.w );');
      shader.vertexShader = swap(shader.vertexShader, 'varying vec2 vMade;', 'varying vec2 vMade;\nvarying float vCape;');
      shader.vertexShader = swap(shader.vertexShader, '#include <project_vertex>', CAPE_OVER);
      // cloth and lining are two sheets that each show their own face, so they never flicker through each other
      shader.fragmentShader = swap(shader.fragmentShader, '#include <common>', '#include <common>\nvarying float vCape;');
      shader.fragmentShader = swap(shader.fragmentShader, '#include <map_fragment>', '\tif ( vCape > 0.5 && ! gl_FrontFacing ) discard;\n#include <map_fragment>');
    }
    shader.fragmentShader = swap(shader.fragmentShader, '#include <common>', '#include <common>\nvarying vec2 vMade;');
    shader.fragmentShader = swap(shader.fragmentShader, '#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n\tmetalnessFactor = vMade.x;\n\troughnessFactor = vMade.y;');
  };
  material.customProgramCacheKey = () => (over ? 'avatar-over-cape' : cape ? 'avatar-cape' : parts ? 'avatar-costume' : 'avatar-cloth');
}
