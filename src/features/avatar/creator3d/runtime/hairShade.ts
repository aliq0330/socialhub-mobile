import * as THREE from 'three';

import { HAIR_COLORS, type HairColorId } from '../engine/hairColor';
import { STUDIO_ENV, studioStrength, swap } from './studioShade';

/**
 * Hair (`tools/avatars/hair/`): one grey picture of strands for every style, coloured here from root to tip. `_hair` of a vertex: how far down the
 * hair it is, a number of its lock, how much light reaches it, and how freely it swings.
 * Light on hair is two bands across the strands (a pale one, and a deeper one in the colour of the hair), not a round spot as on skin or cloth.
 *
 * STATUS: rendered in a desktop browser (headless Chromium, software WebGL); never run on a phone (Expo Go / expo-gl).
 */
export interface HairUniforms {
  [name: string]: THREE.IUniform;
  uHairRoot: { value: THREE.Color };
  uHairTip: { value: THREE.Color };
  /** How far the free end of the hair hangs behind the head, in the mesh's own metres. */
  uSway: { value: THREE.Vector3 };
}

export const newHairUniforms = (): HairUniforms => ({ uHairRoot: { value: new THREE.Color() }, uHairTip: { value: new THREE.Color() }, uSway: { value: new THREE.Vector3() } });

export function setHairColor(uniforms: HairUniforms, id: HairColorId): void {
  const [root, tip] = HAIR_COLORS[id];
  uniforms.uHairRoot.value.set(root);
  uniforms.uHairTip.value.set(tip);
}

const DIRECT_SPECULAR = 'reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );';
const DIRECT_DIFFUSE = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';

export const HAIR_LIGHT = /* glsl */ `
	{
		vec3 halfway = normalize( directLight.direction + geometryViewDir );
		vec2 along = vec2( dot( normalize( hairAlong + geometryNormal * ( hairShift + 0.10 ) ), halfway ), dot( normalize( hairAlong + geometryNormal * ( hairShift - 0.16 ) ), halfway ) );
		vec2 across = sqrt( max( vec2( 1.0 ) - along * along, 0.0 ) );
		float lit = smoothstep( -0.15, 0.55, dot( geometryNormal, directLight.direction ) ) * hairLight;
		reflectedLight.directSpecular += directLight.color * lit * ( vec3( 0.045 ) * pow( across.x, 110.0 ) + material.diffuseColor * 0.34 * pow( across.y, 22.0 ) );
	}
`;

export const HAIR_DIFFUSE = /* glsl */ `
	reflectedLight.directDiffuse += clamp( ( dot( geometryNormal, directLight.direction ) + 0.35 ) / 1.35, 0.0, 1.0 ) * mix( 0.45, 1.0, hairLight ) * directLight.color * BRDF_Lambert( material.diffuseColor );
`;

export function shadeHair(material: THREE.MeshStandardMaterial, uniforms: HairUniforms): void {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uStudio: studioStrength });
    shader.vertexShader = swap(shader.vertexShader, '#include <common>', '#include <common>\nattribute vec4 _hair;\nvarying vec3 vHair;\nuniform vec3 uSway;');
    shader.vertexShader = swap(shader.vertexShader, '#include <begin_vertex>', '#include <begin_vertex>\n\tvHair = _hair.xyz;');
    // it swings after the bones have moved it, and hangs a little lower the further it swings (its length stays)
    shader.vertexShader = swap(shader.vertexShader, '#include <skinning_vertex>', '#include <skinning_vertex>\n\ttransformed += uSway * _hair.w * ( 0.85 + 0.3 * _hair.y );');
    let f = swap(shader.fragmentShader, '#include <common>', `#include <common>\nvarying vec3 vHair;\nuniform vec3 uHairRoot;\nuniform vec3 uHairTip;\nvec3 hairAlong = vec3( 0.0, 1.0, 0.0 );\nfloat hairShift = 0.0;\nfloat hairLight = 1.0;\n${STUDIO_ENV}`);
    f = swap(
      f,
      '#include <map_fragment>',
      /* glsl */ `
	vec2 lock = texture2D( map, vMapUv ).rg;
	// a lock ends in points, and begins without a straight line too
	if ( vMapUv.y > 0.86 + 0.15 * lock.r ) discard;
	float strand = lock.g;
	hairLight = vHair.z;
	hairShift = ( strand - 0.32 ) * 0.55 + ( vHair.y - 0.5 ) * 0.08;
	vec3 tone = mix( uHairRoot, uHairTip, smoothstep( 0.02, 0.85, vHair.x + ( vHair.y - 0.5 ) * 0.22 ) );
	diffuseColor.rgb = tone * mix( 0.91, 1.09, vHair.y ) * mix( 1.0, clamp( strand / 0.32, 0.4, 1.8 ), 0.8 ) * mix( 0.45, 1.0, hairLight );`,
    );
    // the way the strands run is the picture's own "down"
    f = swap(f, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n\thairAlong = normalize( tbn[ 1 ] );');
    f = swap(f, '#include <lights_physical_pars_fragment>', swap(swap(THREE.ShaderChunk.lights_physical_pars_fragment, DIRECT_SPECULAR, HAIR_LIGHT), DIRECT_DIFFUSE, HAIR_DIFFUSE));
    f = swap(
      f,
      '#include <lights_fragment_end>',
      /* glsl */ `
	{
		vec3 around = studioEnv( normalize( reflect( - geometryViewDir, geometryNormal ) ), 0.75 );
		reflectedLight.indirectSpecular += around * hairLight * ( vec3( 0.010 ) + material.diffuseColor * 0.16 );
		float edge = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 );
		reflectedLight.indirectDiffuse += uStudio * edge * hairLight * material.diffuseColor * 0.7;
	}
	#include <lights_fragment_end>`,
    );
    shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => 'avatar-hair';
  material.userData.hair = uniforms; // who paints the whole figure into one picture (`games/kit/stage/oneFigure.ts`) asks for the colours
}
