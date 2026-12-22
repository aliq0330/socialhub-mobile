import * as THREE from 'three';

import { MOUTH_SLIDERS, REGION_CORE, SHAPE_SLIDERS, faceIsAsMade, faceLookKey, faceShaderParams, faceShapeInfluences, faceShapeTargets, faceValue, mouthShapeTargets, type FaceLook } from '../engine/face';
import type { FaceLandmarks } from '../engine/faceLandmarks';
import type { Sex } from '../engine/types';

/**
 * The face settings on a live body (see `engine/face.ts`):
 *  - the body material's shader redraws the front of the face in layers: the bare skin (`<sex>_face_skin.jpg`), then each eye,
 *    the mouth and each brow at its new place, taken from the baked front view (`<sex>_face.jpg`) with its own mask
 *    (`<sex>_face_mask.png`: blue the eye and mouth layers, green the brow hairs, red the iris and the lips); the iris, brows
 *    and lips can take a new colour;
 *  - the face's shape (and, on a face model, the mouth) is morph targets, made from the landmarks the first time such a slider is not 0.
 * A face as made costs nothing: the shader skips the face (`uFaceOn` = 0) and no morph targets exist. The front of the head and
 * neck ignores the body's normal map (it has a seam down the middle of the face).
 *
 * STATUS: rendered in a desktop browser (headless Chromium, software WebGL); never run on a phone (Expo Go / expo-gl).
 */
export interface FaceController {
  apply(look: FaceLook): void;
}

/** sRGB 0..1 to linear (what the shader works in: the pictures are decoded to linear when sampled). */
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

const VERTEX_HEAD = /* glsl */ `
varying vec3 vFaceRest;
varying float vFaceNz;
`;

const FRAGMENT_HEAD = /* glsl */ `
varying vec3 vFaceRest;
varying float vFaceNz;
uniform float uFaceOn;
uniform float uFaceFrontZ;
uniform vec3 uFaceView;
uniform vec4 uFeatA[5];
uniform vec4 uFeatB[5];
uniform vec4 uFeatC[5];
uniform vec4 uIrisTint;
uniform vec4 uBrowTint;
uniform vec4 uLipTint;
uniform float uLipLum;
uniform float uIrisLum;
uniform float uIrisExact;
uniform float uBrowLum;
uniform float uSkinLum;
uniform float uNeckY;
uniform sampler2D uFaceMap;
uniform sampler2D uFaceSkin;
uniform sampler2D uFaceMask;
vec2 faceUv( vec2 q ) {
	return vec2( ( q.x - uFaceView.x ) / uFaceView.z, 1.0 - ( q.y - uFaceView.y ) / uFaceView.z );
}
`;

// The Meshy normal maps have a hard seam down the middle of the face and neck (one half lit darker than the other). The face and
// neck are smooth, so there the shading uses the mesh's own normal (always, whatever the face settings).
const FRAGMENT_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
	float smoothFront = smoothstep( 0.0, 0.25, vFaceNz ) * smoothstep( uNeckY, uNeckY + 0.06, vFaceRest.y ) * ( 1.0 - smoothstep( 0.12, 0.16, abs( vFaceRest.x ) ) );
	normal = normalize( mix( normal, nonPerturbedNormal, smoothFront ) );
`;

const FRAGMENT_MAP = /* glsl */ `
#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	if ( uFaceOn > 0.5 && vFaceNz > 0.2 && vFaceRest.z > uFaceFrontZ ) {
		vec2 p = vFaceRest.xy;
		float wmax = 0.0;
		vec3 col = texture2D( uFaceSkin, faceUv( p ) ).rgb;
		for ( int i = 0; i < 5; i ++ ) {
			vec4 a = uFeatA[ i ]; // centre, region half sizes
			vec4 b = uFeatB[ i ]; // shift, scale
			vec4 c = uFeatC[ i ]; // turn, own half sizes, layer
			float e = length( ( p - a.xy ) / a.zw );
			if ( e < 1.0 ) {
				float w = 1.0 - smoothstep( REGION_CORE, 1.0, e );
				wmax = max( wmax, w );
				vec2 r = p - a.xy - b.xy;
				float cs = cos( - c.x );
				float sn = sin( - c.x );
				vec2 src = a.xy + vec2( cs * r.x - sn * r.y, sn * r.x + cs * r.y ) / b.zw;
				float own = 1.0 - smoothstep( 0.9, 1.0, length( ( src - a.xy ) / c.yz ) );
				vec2 suv = faceUv( src );
				vec4 mask = texture2D( uFaceMask, suv );
				vec3 layer = texture2D( uFaceMap, suv ).rgb;
				float lum = dot( layer, vec3( 0.2126, 0.7152, 0.0722 ) );
				float alpha;
				if ( i == 2 ) {
					// the mouth; red is the lips: a lip colour keeps their shading (on the man, whose mouth is a line, it colours the
					// usual lip shape round the line)
					float lip = mask.r * uLipTint.a;
					alpha = max( mask.b, lip );
					vec3 lips = clamp( uLipTint.rgb * lum / uLipLum, 0.0, 1.0 );
					layer = mix( layer, lips, lip * 0.8 );
				} else if ( c.w < 0.5 ) {
					// an eye; a new eye colour keeps the painted shading (pupil, rim), the white highlight stays white
					alpha = mask.b;
					// only what is darker than the skin is iris (not the lids round it); the white highlight stays white
					float dark = clamp( ( uSkinLum - lum ) / max( uSkinLum - uIrisLum, 0.02 ), 0.0, 1.0 );
					float keep = smoothstep( 0.45, 0.8, lum );
					if ( uIrisExact > 0.5 ) {
						// a face model's mask is the iris itself, light ones too: only the white highlight stays
						float top = max( layer.r, max( layer.g, layer.b ) );
						float sat = ( top - min( layer.r, min( layer.g, layer.b ) ) ) / max( top, 0.001 );
						dark = 1.0;
						keep = smoothstep( 0.35, 0.6, lum ) * ( 1.0 - smoothstep( 0.2, 0.45, sat ) );
					}
					vec3 iris = clamp( uIrisTint.rgb * lum / uIrisLum, 0.0, 1.0 );
					layer = mix( layer, iris, mask.r * uIrisTint.a * dark * ( 1.0 - keep ) );
				} else {
					alpha = mask.g;
					// the brow's own hairs take the colour, as much as they are darker than the skin (no halo, no stray specks)
					float dark = smoothstep( 0.2, 0.7, ( uSkinLum - lum ) / max( uSkinLum - uBrowLum, 0.02 ) );
					vec3 brow = clamp( uBrowTint.rgb * mix( 1.0, lum / uBrowLum, 0.35 ), 0.0, 1.0 );
					layer = mix( layer, brow, uBrowTint.a * dark );
				}
				col = mix( col, layer, alpha * own * w );
			}
		}
		if ( wmax > 0.0 ) sampledDiffuseColor = vec4( mix( sampledDiffuseColor.rgb, col, wmax ), sampledDiffuseColor.a );
	}
	diffuseColor *= sampledDiffuseColor;
#endif
`.replace('REGION_CORE', REGION_CORE.toFixed(2));

/** The pictures of the face shown and where its features are. */
export interface FacePictures {
  lm: FaceLandmarks;
  map: THREE.Texture;
  skin: THREE.Texture;
  mask: THREE.Texture;
}

/**
 * With a face model (`engine/faceModels.ts`) the body and the model each get a controller with the SAME pictures and landmarks: their
 * shared border then moves and is painted alike.
 */
export function createFaceController(sex: Sex, mesh: THREE.Mesh, material: THREE.MeshStandardMaterial, { lm, map: faceMap, skin: faceSkin, mask: faceMask }: FacePictures): FaceController {
  const uniforms = {
    uFaceOn: { value: 0 },
    uFaceFrontZ: { value: 0 },
    uFaceView: { value: new THREE.Vector3() },
    uFeatA: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) },
    uFeatB: { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, 1, 1)) },
    uFeatC: { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, 1, 1, 0)) },
    uIrisTint: { value: new THREE.Vector4() },
    uBrowTint: { value: new THREE.Vector4() },
    uLipTint: { value: new THREE.Vector4() },
    uLipLum: { value: 0.3 },
    uIrisLum: { value: 0.2 },
    uIrisExact: { value: lm.mouthSurface ? 1 : 0 },
    uBrowLum: { value: 0.2 },
    uSkinLum: { value: 0.6 },
    uNeckY: { value: lm.chin.bottomY - 0.2 },
    uFaceMap: { value: faceMap },
    uFaceSkin: { value: faceSkin },
    uFaceMask: { value: faceMask },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvFaceRest = position;\n\tvFaceNz = normalize( normal ).z;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`).replace('#include <map_fragment>', FRAGMENT_MAP).replace('#include <normal_fragment_maps>', FRAGMENT_NORMAL);
  };
  material.customProgramCacheKey = () => 'avatar-face';
  material.needsUpdate = true;

  let key = '';
  let morphs = false;
  const sliders = lm.mouthSurface ? [...SHAPE_SLIDERS, ...MOUTH_SLIDERS] : SHAPE_SLIDERS;

  const addMorphs = () => {
    const geometry = mesh.geometry;
    const position = geometry.getAttribute('position');
    const rest = position.array as ArrayLike<number>;
    const targets = [...faceShapeTargets(sex, rest, lm), ...mouthShapeTargets(rest, lm)];
    geometry.morphAttributes.position = targets.map((t, i) => {
      const attr = new THREE.BufferAttribute(t, 3);
      attr.name = sliders[i]!;
      return attr;
    });
    geometry.morphTargetsRelative = true;
    mesh.updateMorphTargets();
    morphs = true;
  };

  return {
    apply(look) {
      const next = faceLookKey(look);
      if (next === key) return;
      key = next;
      const p = faceShaderParams(sex, look, lm);
      uniforms.uFaceOn.value = faceIsAsMade(p) ? 0 : 1;
      uniforms.uFaceFrontZ.value = p.frontZ;
      uniforms.uFaceView.value.set(p.view.x0, p.view.y0, p.view.span);
      p.features.forEach((f, i) => {
        uniforms.uFeatA.value[i]!.set(f.center[0], f.center[1], f.radii[0], f.radii[1]);
        uniforms.uFeatB.value[i]!.set(f.shift[0], f.shift[1], f.scale[0], f.scale[1]);
        uniforms.uFeatC.value[i]!.set(f.turn, f.own[0], f.own[1], f.layer);
      });
      uniforms.uIrisTint.value.set(toLinear(p.irisTint[0]), toLinear(p.irisTint[1]), toLinear(p.irisTint[2]), p.irisTint[3]);
      uniforms.uBrowTint.value.set(toLinear(p.browTint[0]), toLinear(p.browTint[1]), toLinear(p.browTint[2]), p.browTint[3]);
      uniforms.uLipTint.value.set(toLinear(p.lipTint[0]), toLinear(p.lipTint[1]), toLinear(p.lipTint[2]), p.lipTint[3]);
      uniforms.uLipLum.value = Math.max(0.02, toLinear(p.lipLuminance));
      uniforms.uIrisLum.value = Math.max(0.02, toLinear(p.irisLuminance));
      uniforms.uBrowLum.value = Math.max(0.02, toLinear(p.browLuminance));
      uniforms.uSkinLum.value = toLinear(p.skinLuminance);

      const influences = lm.mouthSurface ? [...faceShapeInfluences(look), ...MOUTH_SLIDERS.map((id) => faceValue(look, id))] : faceShapeInfluences(look);
      if (!morphs && influences.some((v) => v !== 0)) addMorphs();
      if (morphs && mesh.morphTargetInfluences) influences.forEach((v, i) => (mesh.morphTargetInfluences![i] = v));
    },
  };
}
