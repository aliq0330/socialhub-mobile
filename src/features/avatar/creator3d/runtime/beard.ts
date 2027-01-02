import * as THREE from 'three';

import { beardHair, type BeardHair } from '../engine/beard';
import type { FaceExtras } from '../engine/extras';
import type { FaceLandmarks } from '../engine/faceLandmarks';
import type { HeadSkin } from './faceLook';
import { HAIR_DIFFUSE, HAIR_LIGHT, newHairUniforms, type HairUniforms } from './hairShade';
import { STUDIO_ENV, studioStrength, swap } from './studioShade';

/**
 * Beard and moustache on a head: the strips of `engine/beard.ts` as a mesh of their own, bound to the body's skeleton like the head. Every point goes where the
 * skin it grows from goes: with the face sliders (`follow`), with a smile and an opening mouth (the head's own uniform), with the bones.
 * The single hairs are drawn by the shader, without a picture.
 *
 * STATUS: rendered in a desktop browser (headless Chromium, software WebGL); never run on a phone (Expo Go / expo-gl).
 */
export interface BeardHandle {
  readonly mesh: THREE.SkinnedMesh;
  readonly uniforms: HairUniforms;
  /** The sliders have moved the skin. */
  follow(): void;
  dispose(): void;
}

const DIRECT_SPECULAR = 'reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );';
const DIRECT_DIFFUSE = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';

function shade(material: THREE.MeshStandardMaterial, uniforms: HairUniforms, mood: THREE.IUniform): void {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uStudio: studioStrength, uMood: mood });
    let v = swap(shader.vertexShader, '#include <common>', '#include <common>\nattribute vec3 aAlong;\nattribute vec4 aLock;\nattribute vec3 aSmile;\nattribute vec3 aJaw;\nuniform vec4 uMood;\nvarying vec4 vLock;\nvarying vec3 vAlong;');
    v = swap(v, '#include <begin_vertex>', '#include <begin_vertex>\n\ttransformed += aSmile * uMood.x + aJaw * uMood.y;\n\tvLock = aLock;');
    v = swap(
      v,
      '#include <skinnormal_vertex>',
      /* glsl */ `#include <skinnormal_vertex>
	vec4 runs = vec4( aAlong, 0.0 );
	#ifdef USE_SKINNING
		runs = bindMatrixInverse * skinMatrix * bindMatrix * runs;
	#endif
	vAlong = normalMatrix * runs.xyz;`,
    );
    shader.vertexShader = v;
    let f = swap(shader.fragmentShader, '#include <common>', `#include <common>\nvarying vec4 vLock;\nvarying vec3 vAlong;\nuniform vec3 uHairRoot;\nuniform vec3 uHairTip;\nvec3 hairAlong = vec3( 0.0, 1.0, 0.0 );\nfloat hairShift = 0.0;\nfloat hairLight = 1.0;\n${STUDIO_ENV}`);
    f = swap(
      f,
      '#include <map_fragment>',
      /* glsl */ `
	{
		// a lock of hairs beside each other: closed at the skin, then it parts, and each hair ends in a point where it likes to
		float n = vLock.x * 4.0 + sin( vLock.y * 2.6 + vLock.z * 40.0 ) * 0.30 * vLock.y;
		float hair = floor( n );
		float own = fract( sin( hair * 12.9898 + floor( vLock.z * 997.0 ) * 0.7391 ) * 43758.5453 );
		float off = abs( fract( n ) - 0.5 );
		float reach = 0.55 + 0.45 * own;
		float thick = 0.58 * ( 1.0 - smoothstep( 0.15 * reach, reach, vLock.y ) );
		float fine = max( fwidth( n ), 0.02 );
		// seen from afar the hairs are finer than a point of the screen: they close into one soft lock
		float blur = smoothstep( 0.35, 1.0, fine );
		float single = smoothstep( -0.5, 0.5, ( thick - off ) / fine );
		float edge = 0.5 - 0.24 * vLock.y * vLock.y - abs( vLock.x - 0.5 );
		float whole = smoothstep( 0.0, max( fwidth( vLock.x ), 0.05 ), edge );
		diffuseColor.a = mix( single, 1.0 - smoothstep( 0.62, 0.95, vLock.y ), blur ) * whole * smoothstep( 0.20 * own, 0.20 * own + 0.16, vLock.y );
		if ( diffuseColor.a < 0.12 ) discard;
		hairLight = vLock.w;
		hairShift = ( own - 0.5 ) * 0.22;
		// white and blonde beards are as light as the hair on the head, whose roots are hardly seen
		float pale = smoothstep( 0.12, 0.55, dot( uHairTip, vec3( 0.2126, 0.7152, 0.0722 ) ) );
		vec3 tone = mix( uHairRoot, uHairTip, min( 1.0, 0.20 + 0.42 * pale + 0.34 * vLock.y + 0.30 * vLock.z ) );
		diffuseColor.rgb = tone * mix( 0.80, 1.18, mix( own, 0.5, blur ) ) * mix( 1.0 - 0.35 * off, 0.92, blur ) * mix( 0.55, 1.0, hairLight );
	}`,
    );
    f = swap(f, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n\tif ( ! gl_FrontFacing ) normal = - normal;\n\thairAlong = normalize( vAlong );');
    f = swap(f, '#include <lights_physical_pars_fragment>', swap(swap(THREE.ShaderChunk.lights_physical_pars_fragment, DIRECT_SPECULAR, HAIR_LIGHT), DIRECT_DIFFUSE, BEARD_DIFFUSE));
    f = swap(
      f,
      '#include <lights_fragment_end>',
      /* glsl */ `
	{
		vec3 around = studioEnv( normalize( reflect( - geometryViewDir, geometryNormal ) ), 0.8 );
		reflectedLight.indirectSpecular += around * hairLight * ( vec3( 0.006 ) + material.diffuseColor * 0.12 );
	}
	#include <lights_fragment_end>`,
    );
    shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => 'avatar-beard';
  material.userData.hair = uniforms;
}

/** Thin hair lets the light through: what hangs free from the chin is never black from behind. */
const BEARD_DIFFUSE = HAIR_DIFFUSE.replace('+ 0.35 ) / 1.35, 0.0, 1.0 )', '+ 0.75 ) / 1.75, 0.34, 1.0 )');

/** Worked out once per head and style: a room full of beards grows each of them once. */
const grown = new Map<string, BeardHair | null>();
const MOST_KEPT = 6;
function hairOnce(key: string, make: () => BeardHair | null): BeardHair | null {
  const had = grown.get(key);
  if (had !== undefined) return had;
  const hair = make();
  if (grown.size >= MOST_KEPT) grown.delete(grown.keys().next().value!);
  grown.set(key, hair);
  return hair;
}

/** Null when this look has no hair on the face (a shadow is painted by the head itself). */
export function createBeard(head: THREE.SkinnedMesh, skin: HeadSkin, lm: FaceLandmarks, look: FaceExtras): BeardHandle | null {
  const hair = hairOnce(`${head.name}|${look.beard ?? ''}|${look.mustache ?? ''}`, () => beardHair(skin.rest, skin.restNormal, skin.index, lm, look.beard, look.mustache));
  if (!hair || hair.index.length === 0) return null;
  const n = hair.position.length / 3;
  /** What the three points of the skin say, mixed as the hair's root lies between them. */
  const fromSkin = (values: ArrayLike<number>, into: Float32Array, add: boolean, less?: ArrayLike<number>) => {
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < 3; j += 1) {
        let v = 0;
        for (let k = 0; k < 3; k += 1) {
          const at = hair.root[i * 3 + k]! * 3 + j;
          v += (values[at]! - (less ? less[at]! : 0)) * hair.share[i * 3 + k]!;
        }
        into[i * 3 + j] = (add ? hair.position[i * 3 + j]! : 0) + v;
      }
    }
  };
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(hair.position.slice(), 3);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', new THREE.BufferAttribute(hair.normal, 3));
  geometry.setAttribute('aAlong', new THREE.BufferAttribute(hair.along, 3));
  geometry.setAttribute('aLock', new THREE.BufferAttribute(hair.lock, 4));
  for (const [name, values] of [['aSmile', skin.smile], ['aJaw', skin.jaw]] as const) {
    const to = new Float32Array(n * 3);
    fromSkin(values, to, false);
    geometry.setAttribute(name, new THREE.BufferAttribute(to, 3));
  }
  // the bones of the nearest of the three points
  for (const name of ['skinIndex', 'skinWeight'] as const) {
    const from = head.geometry.getAttribute(name);
    const to = name === 'skinIndex' ? new Uint16Array(n * 4) : new Float32Array(n * 4);
    for (let i = 0; i < n; i += 1) {
      let best = 0;
      for (let k = 1; k < 3; k += 1) if (hair.share[i * 3 + k]! > hair.share[i * 3 + best]!) best = k;
      for (let j = 0; j < 4; j += 1) to[i * 4 + j] = from.getComponent(hair.root[i * 3 + best]!, j);
    }
    geometry.setAttribute(name, new THREE.BufferAttribute(to, 4));
  }
  geometry.setIndex(new THREE.BufferAttribute(hair.index, 1));
  const uniforms = newHairUniforms();
  // soft edges without sorting: the share of a point that is hair becomes the share of its samples (no smoothing on a weak phone: a clean cut)
  const material = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, side: THREE.DoubleSide, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
  shade(material, uniforms, skin.mood);
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = 'Beard';
  mesh.frustumCulled = false;
  const follow = () => {
    fromSkin(skin.moved(), position.array as Float32Array, true, skin.rest);
    position.needsUpdate = true;
  };
  follow();
  return {
    mesh,
    uniforms,
    follow,
    dispose() {
      geometry.dispose();
      material.dispose();
      mesh.removeFromParent();
    },
  };
}
