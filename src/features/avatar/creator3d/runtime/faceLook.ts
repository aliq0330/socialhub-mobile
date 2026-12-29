import * as THREE from 'three';

import { lidHeight } from '../engine/blink';
import type { Expression } from '../engine/expression';
import { expressionTargets, faceDeform, faceLookKey, faceShaderParams, faceTargets, type FaceLook } from '../engine/face';
import type { EyeSpot, FaceLandmarks } from '../engine/faceLandmarks';
import { skinFactor } from '../engine/skin';
import type { Sex } from '../engine/types';
import { shadeSkin, SKIN_GRADE } from './studioShade';

/**
 * The head of an avatar (`assets/avatars/heads/`, built by `tools/avatars/heads/`): one smooth sculpted mesh with its skin colour per
 * vertex (blood tones and soft shade included, alpha = no stubble). Its shader lays the painted eyes, brows and mouth over the skin,
 * read straight from the front view (`<id>_face.jpg` with `<id>_mask.png`: red = between the lids 0.5, iris and lips 1; green = the brows; blue = what is
 * drawn of an eye and of the mouth), gives the eyes a wet, curved front, and can close them.
 * A closing eye is drawn, not pulled: the ball stays where it is, a lid of plain skin comes down over it along the painted curves
 * (`EyeLid`) and takes the lashes with it. Moving the mesh instead smeared the painted crease and lashes over the whole eye.
 * The face sliders move the mesh itself (and its paint with it); only the brows are moved as paint.
 *
 * STATUS: rendered in a desktop browser (headless Chromium, software WebGL); never run on a phone (Expo Go / expo-gl).
 */
export interface FaceController {
  apply(look: FaceLook): void;
  /** 0 = open, 1 = closed. */
  blink(amount: number): void;
  /** What the face does now. */
  express(e: Expression): void;
}

/** sRGB 0..1 to linear (what the shader works in: the pictures are decoded to linear when sampled). */
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

/** Above this height of the rest pose the picture shows eyes, below it the mouth. */
const EYES_ABOVE = 1.72;

const VERTEX_HEAD = /* glsl */ `
attribute vec3 aRest;
attribute vec4 aSkin;
attribute vec3 aSmile;
attribute vec3 aJaw;
uniform vec4 uMood;
varying vec3 vRest;
varying float vRestNz;
varying vec4 vSkin;
varying vec3 vAcross;
varying vec3 vUpward;
`;

const VERTEX_AXES = /* glsl */ `
#include <skinnormal_vertex>
	mat4 toHead = mat4( 1.0 );
	#ifdef USE_SKINNING
		toHead = bindMatrixInverse * skinMatrix * bindMatrix;
	#endif
	vAcross = normalMatrix * ( toHead * vec4( 1.0, 0.0, 0.0, 0.0 ) ).xyz;
	vUpward = normalMatrix * ( toHead * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz;
`;

const VERTEX_MOVE = /* glsl */ `
#include <begin_vertex>
	transformed += aSmile * uMood.x + aJaw * uMood.y;
	vRest = aRest;
	vRestNz = normalize( normal ).z;
	vSkin = aSkin;
`;

const FRAGMENT_HEAD = /* glsl */ `
varying vec3 vRest;
varying float vRestNz;
varying vec4 vSkin;
varying vec3 vAcross;
varying vec3 vUpward;
uniform float uFrontZ;
uniform vec3 uView;
uniform vec4 uBrowA[2];
uniform vec4 uBrowB[2];
uniform vec4 uBrowC[2];
uniform vec4 uIris[2];
uniform float uBlink;
uniform vec4 uLidEnds[2];
uniform vec4 uLidUpper[2];
uniform vec4 uLidLower[2];
uniform vec2 uLashes;
uniform vec4 uEyeForm[2];
uniform vec3 uLidSkin[2];
uniform vec4 uIrisTint;
uniform vec4 uBrowTint;
uniform vec4 uLipTint;
uniform vec4 uLum;
uniform vec4 uMood;
uniform vec4 uLipLine;
uniform vec3 uPictureSkin[2];
uniform sampler2D uFaceMap;
uniform sampler2D uFaceMask;
float eyeWet = 0.0;
float lipWet = 0.0;
float lidOver = 0.0;
vec2 eyeSlope = vec2( 0.0 );
vec2 eyeTilt = vec2( 0.0 );
vec2 faceUv( vec2 q ) {
	return vec2( ( q.x - uView.x ) / uView.z, 1.0 - ( q.y - uView.y ) / uView.z );
}
// how much a colour (relative to the skin) is lash: far darker than the painted crease and shade
float lashOf( vec3 c ) { return 1.0 - smoothstep( 0.12, 0.22, dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ); }
// the paint at q if it is no lash (rgb times weight, weight)
vec4 besideLash( vec2 q ) {
	vec3 c = clamp( texture2D( uFaceMap, faceUv( q ) ).rgb / uPictureSkin[ 0 ], 0.0, 1.0 );
	float w = 1.0 - lashOf( c );
	return vec4( c * w, w );
}
float lumOf( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
float grain( vec3 p ) {
	vec3 i = floor( p );
	vec3 f = fract( p );
	f = f * f * ( 3.0 - 2.0 * f );
	vec4 h = vec4( dot( i, vec3( 12.99, 78.23, 37.72 ) ) ) + vec4( 0.0, 12.99, 78.23, 91.22 );
	vec4 a = fract( sin( h ) * 43758.5453 );
	vec4 b = fract( sin( h + 37.72 ) * 43758.5453 );
	vec4 m = mix( a, b, f.z );
	return mix( mix( m.x, m.y, f.x ), mix( m.z, m.w, f.x ), f.y );
}
`;

// uLum: mean linear brightness of the painted iris, brows, lips and skin
const FRAGMENT_PAINT = /* glsl */ `
	vec3 skin = uSkinTone * ${SKIN_GRADE.replace('COLOR', 'vSkin.rgb * vSkin.rgb')};
	#ifdef STUBBLE
		float hairs = 1.0 - vSkin.a;
		float cut = 0.35 + 0.65 * grain( vRest * vec3( 1500.0, 800.0, 1500.0 ) );
		skin *= mix( vec3( 1.0 ), mix( vec3( 0.52, 0.44, 0.40 ), vec3( 0.16, 0.115, 0.09 ), cut * cut ), hairs * 0.80 );
	#endif
	vec3 face = skin;
	if ( vRestNz > 0.05 && vRest.z > uFrontZ ) {
		vec2 p = vRest.xy;
		float seen = smoothstep( 0.05, 0.22, vRestNz );
		for ( int i = 0; i < 2; i ++ ) {
			vec2 r = p - uBrowA[ i ].xy - uBrowB[ i ].xy - vec2( 0.0, uMood.z * 0.0042 );
			float lean = uBrowC[ i ].x + ( i == 0 ? 0.20 : -0.20 ) * uMood.w;
			float cs = cos( - lean );
			float sn = sin( - lean );
			vec2 src = uBrowA[ i ].xy + vec2( cs * r.x - sn * r.y, sn * r.x + cs * r.y ) / uBrowB[ i ].zw;
			float own = 1.0 - smoothstep( 0.9, 1.0, length( ( src - uBrowA[ i ].xy ) / uBrowC[ i ].yz ) );
			if ( own > 0.0 ) {
				vec3 hair = texture2D( uFaceMap, faceUv( src ) ).rgb;
				float lum = lumOf( hair );
				float dark = clamp( ( uLum.w - lum ) / max( uLum.w - uLum.y, 0.02 ), 0.0, 1.0 );
				// the soft rim of the paint holds the picture's own skin: taken out, or a pale line stands round the brows of a dark skin
				hair = clamp( ( hair - ( 1.0 - dark ) * uPictureSkin[ 0 ] ) / max( dark, 0.2 ), 0.0, 1.0 );
				float painted = lumOf( hair );
				hair *= clamp( lumOf( uSkinTone ) * 1.25, 0.12, 1.0 ); // the hair of a dark skin is black, unless a colour was chosen
				hair = mix( hair, clamp( uBrowTint.rgb * mix( 1.0, min( painted / uLum.y, 1.5 ), 0.35 ), 0.0, 1.0 ), uBrowTint.a );
				face = mix( face, hair, texture2D( uFaceMask, faceUv( src ) ).g * own * seen * smoothstep( 0.03, 0.75, dark ) );
			}
		}
		vec4 mask = texture2D( uFaceMask, faceUv( p ) );
		if ( p.y > ${EYES_ABOVE.toFixed(2)} ) {
			float open = clamp( mask.r * 2.0, 0.0, 1.0 );
			vec4 eye = p.x < 0.0 ? uIris[ 0 ] : uIris[ 1 ];
			vec2 d = ( p - eye.xy ) / eye.z;
			// the iris lies behind the clear front of the eye: seen from the side it shifts a little
			vec3 v = normalize( vViewPosition );
			vec2 deep = vec2( dot( v, normalize( vAcross ) ), dot( v, normalize( vUpward ) ) ) * eye.z * 0.16 * ( 1.0 - smoothstep( 0.6, 1.5, length( d ) ) ) * open;
			vec3 eyePaint = texture2D( uFaceMap, faceUv( p - deep ) ).rgb;
			float iris = clamp( texture2D( uFaceMask, faceUv( p - deep ) ).r * 2.0 - 1.0, 0.0, 1.0 ) * open;
			float lum = lumOf( eyePaint );
			float top = max( eyePaint.r, max( eyePaint.g, eyePaint.b ) );
			float sat = ( top - min( eyePaint.r, min( eyePaint.g, eyePaint.b ) ) ) / max( top, 0.001 );
			float keep = smoothstep( 0.35, 0.6, lum ) * ( 1.0 - smoothstep( 0.2, 0.45, sat ) );
			eyePaint = mix( eyePaint, clamp( uIrisTint.rgb * lum / uLum.x, 0.0, 1.0 ), iris * uIrisTint.a * ( 1.0 - keep ) );
			// a deeper ring and a lit lower half: the look of a real iris
			float ring = length( d );
			eyePaint *= mix( 1.0, 1.0 + 0.45 * smoothstep( 0.1, -0.8, d.y ) * ( 1.0 - keep ), iris );
			eyePaint *= mix( 1.0, mix( 1.0, 0.45, smoothstep( 0.78, 1.0, ring ) ), iris * ( 1.0 - keep ) );
			// round the opening the paint (lashes, folds) darkens the skin that is there
			vec4 form = p.x < 0.0 ? uEyeForm[ 0 ] : uEyeForm[ 1 ];
			eyeSlope = vec2( form.x * d.x + form.y, form.z * d.y + form.w );
			vec3 shade = clamp( eyePaint / uPictureSkin[ 0 ], 0.0, 1.06 );
			float drawn = max( mask.b, open );
			// the lids of the open eye, as painted
			vec4 ends = p.x < 0.0 ? uLidEnds[ 0 ] : uLidEnds[ 1 ];
			vec4 upper = p.x < 0.0 ? uLidUpper[ 0 ] : uLidUpper[ 1 ];
			vec4 lower = p.x < 0.0 ? uLidLower[ 0 ] : uLidLower[ 1 ];
			float lashes = p.x < 0.0 ? uLashes.x : uLashes.y;
			float t = clamp( ( p.x - ends.x ) * ends.y, 0.0, 1.0 );
			float s = t - 0.5;
			float arch = sin( 3.14159265 * t );
			vec4 powers = vec4( 1.0, s, s * s, s * s * s ) * arch;
			float chord = ends.z + ends.w * t;
			float upY = chord + dot( upper, powers );
			float lowY = chord + dot( lower, powers );
			float high = p.y - upY;
			float ball = smoothstep( - 0.0004, 0.0004, - high ) * smoothstep( - 0.0004, 0.0004, p.y - lowY ) * step( 0.0001, arch );
			// the upper lid is smooth skin: its small creases are painted, the triangles are too few to shade them
			float lid = smoothstep( 0.0, 0.12, arch ) * smoothstep( - 0.0035, 0.0005, p.y - lowY );
			lidOver = 0.65 * lid * smoothstep( - 0.0005, 0.0015, high ) * ( 1.0 - smoothstep( 0.0045, 0.0125, high ) ) * seen;
			if ( uBlink > 0.0 ) {
				vec3 lidSkin = uSkinTone * ${SKIN_GRADE.replace('COLOR', '( p.x < 0.0 ? uLidSkin[ 0 ] : uLidSkin[ 1 ] )')};
				// the lids meet in one round line close to the lower lid
				float meet = mix( lowY, chord + dot( lower.xy, powers.xy ), 0.7 );
				float edge = mix( upY, meet, uBlink );
				float rise = mix( lowY, meet, uBlink );
				float begun = min( uBlink * 6.0, 1.0 );
				float fine = fwidth( p.y ) * 0.75 + 0.00012;
				float over = p.y - edge;
				// what was painted round the open eye: the lashes leave their place (their soft rim too), the crease grows softer as the lid unfolds
				float above = smoothstep( - 0.0004, 0.0004, p.y - lowY );
				vec4 beside = besideLash( p + vec2( 0.0011, 0.0 ) ) + besideLash( p - vec2( 0.0011, 0.0 ) ) + besideLash( p + vec2( 0.0, 0.0011 ) ) + besideLash( p - vec2( 0.0, 0.0011 ) );
				vec3 bare = ( beside.rgb + 0.7 ) / ( beside.a + 0.7 );
				shade = min( shade, vec3( mix( 1.06, 1.0, begun ) ) );
				shade = mix( shade, bare, above * begun * max( 1.0 - smoothstep( 0.25, 0.6, lumOf( shade ) ), clamp( 3.0 - beside.a * 0.75, 0.0, 1.0 ) ) );
				shade = mix( shade, vec3( 1.0 ), above * begun * ( 1.0 - smoothstep( lashes + 0.0006, lashes + 0.0026, high ) ) );
				float corner = length( vec2( ( step( 0.5, t ) - ( p.x - ends.x ) * ends.y ) / ends.y, p.y - chord ) );
				shade = mix( shade, vec3( 1.0 ), uBlink * mix( 0.6 * smoothstep( 0.0015, 0.005, corner ), 0.7, above ) );
				// the lashes ride on the edge of the lid; a thick band turns away from us on the way and looks thinner
				float thin = mix( 1.0, max( lashes / 0.0022, 1.0 ), uBlink );
				vec2 from = vec2( p.x, upY + over * thin );
				vec4 there = texture2D( uFaceMask, faceUv( from ) );
				vec3 lash = clamp( texture2D( uFaceMap, faceUv( from ) ).rgb / uPictureSkin[ 0 ], 0.0, 1.0 );
				// inside the band a lighter hair is lash too; above it only what is dark
				float inBand = ( 1.0 - smoothstep( 0.5, 0.75, ( from.y - upY ) / lashes ) ) * smoothstep( 0.3, 0.6, arch );
				float isLash = lashOf( lash - 0.14 * inBand ) * max( there.b, clamp( there.r * 2.0, 0.0, 1.0 ) ) * ( 1.0 - there.g ) * smoothstep( - 0.0012, - 0.0003, over );
				shade = min( shade, mix( vec3( 1.0 ), lash, isLash ) );
				// their roots: one unbroken line from corner to corner, thinner towards the nose
				vec3 root = clamp( texture2D( uFaceMap, faceUv( vec2( p.x, upY + lashes * 0.45 ) ) ).rgb / uPictureSkin[ 0 ], 0.0, 0.16 );
				float outer = p.x < 0.0 ? 1.0 - t : t;
				float thick = ( 0.0010 + 0.0004 * outer ) * smoothstep( 0.0, mix( 0.10, 0.02, outer ), arch );
				float isRoot = begun * smoothstep( - 0.0006 - fine, - 0.0006 + fine, over ) * ( 1.0 - smoothstep( thick - fine, thick + fine, over ) ) * step( 0.001, arch );
				shade = min( shade, mix( vec3( 1.0 ), root, isRoot ) );
				drawn = max( drawn, max( isLash, isRoot ) );
				// the lid itself, and its shadow on the ball
				float cover = max( smoothstep( - fine, fine, over ), 1.0 - smoothstep( - fine, fine, p.y - rise ) * ( 1.0 - smoothstep( 0.92, 1.0, uBlink ) ) );
				eyePaint *= mix( 1.0, mix( 0.55, 1.0, smoothstep( 0.0, 0.0045, - over ) ), begun );
				open *= 1.0 - cover * begun;
				// a closed lid is one smooth round form: the hollow and the rim of the open eye are not seen on it
				float closed = lid * ( 1.0 - smoothstep( 0.002, 0.0095, high ) ) * mix( uBlink, begun * cover, 1.0 - smoothstep( - 0.001, 0.001, high ) ) * seen;
				skin = mix( skin, lidSkin, closed * 0.8 );
				lidOver = max( lidOver, closed );
				ball *= 1.0 - cover * begun;
			}
			face = mix( face, mix( skin * shade, eyePaint, open ), drawn * seen );
			eyeWet = ball * seen;
			skinDry = eyeWet;
			eyeTilt = d * ( 1.0 - smoothstep( 1.0, 2.2, ring ) );
		} else {
			// an open mouth: the lips are drawn further apart, most of it downwards, and between them it is dark
			float xx = p.x * p.x;
			float part = p.y - ( uLipLine.x + uLipLine.y * xx + uLipLine.z * xx * xx );
			float wide = clamp( 1.0 - xx / ( uLipLine.w * uLipLine.w * 0.86 ), 0.0, 1.0 );
			float up = uMood.y * 0.0026 * sqrt( wide );
			float down = uMood.y * 0.0072 * wide;
			float gap = part > 0.0 ? part - up : - part - down;
			vec2 from = p;
			from.y += part > 0.0 ? - up * exp( - max( gap, 0.0 ) / 0.006 ) : down * exp( - max( gap, 0.0 ) / 0.009 );
			mask = texture2D( uFaceMask, faceUv( from ) );
			vec3 lips = texture2D( uFaceMap, faceUv( from ) ).rgb;
			float lum = lumOf( lips );
			vec3 own = skin * clamp( lips / uPictureSkin[ 1 ], 0.0, 1.1 );
			own = mix( own, clamp( uLipTint.rgb * lum / uLum.z, 0.0, 1.0 ) * mix( 1.0, lumOf( skin ) / uLum.w, 0.5 ), mask.r * uLipTint.a * 0.88 );
			face = mix( face, own, max( mask.b, mask.r * uLipTint.a ) * seen );
			lipWet = mask.r * seen;
			if ( up + down > 0.0003 ) {
				float fine = fwidth( part ) * 0.75 + 0.00015;
				float inside = ( 1.0 - smoothstep( - fine, fine, gap ) ) * smoothstep( 0.0, 0.0008, up + down );
				vec3 deepMouth = vec3( 0.085, 0.014, 0.014 );
				// the upper teeth follow the lip, the tongue lies at the bottom
				float teeth = smoothstep( - 0.0002, 0.0002, part + 0.0022 * wide - up * 0.4 ) * smoothstep( 0.0018, 0.0035, up + down ) * smoothstep( 0.12, 0.35, wide );
				float tongue = 1.0 - smoothstep( 0.75, 1.0, length( vec2( p.x / ( uLipLine.w * 0.62 ), ( part + down ) / max( down * 0.62, 0.0002 ) ) ) );
				vec3 mouth = mix( deepMouth, vec3( 0.42, 0.115, 0.105 ), tongue * smoothstep( 0.35, 0.7, uMood.y ) );
				mouth = mix( mouth, vec3( 0.80, 0.77, 0.72 ), teeth );
				mouth *= mix( 0.55, 1.0, smoothstep( 0.0, 0.0022, up - part ) );
				face = mix( face, mouth, inside * seen );
				lipWet *= 1.0 - inside;
			}
		}
	}
	diffuseColor.rgb = face * diffuse;
`;

const FRAGMENT_ROUGH = /* glsl */ `
#include <roughnessmap_fragment>
	roughnessFactor = mix( roughnessFactor, 0.36, lipWet );
	roughnessFactor = mix( roughnessFactor, 0.07, eyeWet );
`;

const FRAGMENT_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
	// ball and closed lid: one smooth round form (the triangles there are too few for a wet, shining surface)
	if ( max( lidOver, eyeWet ) > 0.0 ) {
		vec3 across = normalize( vAcross );
		vec3 upward = normalize( vUpward );
		normal = normalize( mix( normal, normalize( cross( across, upward ) - eyeSlope.x * across - eyeSlope.y * upward ), max( lidOver, eyeWet ) ) );
	}
	normal = normalize( normal + eyeWet * 0.42 * ( eyeTilt.x * normalize( vAcross ) + eyeTilt.y * normalize( vUpward ) ) );
`;

/** The pictures of the face shown and where its features are. */
export interface FacePictures {
  lm: FaceLandmarks;
  map: THREE.Texture;
  mask: THREE.Texture;
}

export function createHeadMaterial(stubble: boolean): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 });
  if (stubble) material.defines = { ...material.defines, STUBBLE: '' };
  return material;
}

export function createFaceController(sex: Sex, mesh: THREE.Mesh, material: THREE.MeshStandardMaterial, { lm, map, mask }: FacePictures, skinTone: { value: THREE.Vector3 }): FaceController {
  const geometry = mesh.geometry;
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
  // where each point of the skin was before the sliders moved it: that is where its paint is
  const rest = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 1) {
    rest[i * 3] = position.getX(i);
    rest[i * 3 + 1] = position.getY(i);
    rest[i * 3 + 2] = position.getZ(i);
  }
  const restNormal = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 1) {
    restNormal[i * 3] = normal.getX(i);
    restNormal[i * 3 + 1] = normal.getY(i);
    restNormal[i * 3 + 2] = normal.getZ(i);
  }
  geometry.setAttribute('aRest', new THREE.BufferAttribute(rest, 3));
  // under another name: three.js would multiply the paint by an attribute called color
  geometry.setAttribute('aSkin', geometry.getAttribute('color'));
  geometry.deleteAttribute('color');

  const lids = lm.eyes.map((eye) => lidOf(eye, rest, restNormal, geometry.getAttribute('aSkin') as THREE.BufferAttribute));
  const pair = (make: () => THREE.Vector4) => ({ value: [make(), make()] });
  const { smile, jaw } = expressionTargets(rest, lm);
  geometry.setAttribute('aSmile', new THREE.BufferAttribute(smile, 3));
  geometry.setAttribute('aJaw', new THREE.BufferAttribute(jaw, 3));
  let lidsDown = 0;
  const uniforms = {
    uMood: { value: new THREE.Vector4() },
    uLipLine: { value: new THREE.Vector4(lm.lipLine.at, lm.lipLine.two, lm.lipLine.four, lm.lipLine.half) },
    uBlink: { value: 0 },
    uFrontZ: { value: lm.frontZ + 0.02 },
    uView: { value: new THREE.Vector3() },
    uBrowA: pair(() => new THREE.Vector4()),
    uBrowB: pair(() => new THREE.Vector4(0, 0, 1, 1)),
    uBrowC: pair(() => new THREE.Vector4(0, 1, 1, 0)),
    uIris: { value: lm.eyes.map((e) => new THREE.Vector4(e.irisX, e.irisY, e.iris, 0)) },
    uLidEnds: { value: lm.eyes.map(({ lid }) => new THREE.Vector4(lid.x[0], 1 / (lid.x[1] - lid.x[0]), lid.y[0], lid.y[1] - lid.y[0])) },
    uLidUpper: { value: lm.eyes.map(({ lid }) => new THREE.Vector4(...lid.upper)) },
    uLidLower: { value: lm.eyes.map(({ lid }) => new THREE.Vector4(...lid.lower)) },
    uLashes: { value: new THREE.Vector2(lm.eyes[0].lid.lashes, lm.eyes[1].lid.lashes) },
    uEyeForm: { value: lids.map((l) => new THREE.Vector4(...l.form)) },
    uLidSkin: { value: lids.map((l) => new THREE.Vector3(...l.skin)) },
    uIrisTint: { value: new THREE.Vector4() },
    uBrowTint: { value: new THREE.Vector4() },
    uLipTint: { value: new THREE.Vector4() },
    uLum: { value: new THREE.Vector4() },
    uPictureSkin: { value: lm.pictureSkin.map(([r, g, b]) => new THREE.Vector3(toLinear(r), toLinear(g), toLinear(b))) },
    uFaceMap: { value: map },
    uFaceMask: { value: mask },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`).replace('#include <skinnormal_vertex>', VERTEX_AXES).replace('#include <begin_vertex>', VERTEX_MOVE);
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', FRAGMENT_PAINT);
    shadeSkin(shader, skinTone);
    shader.fragmentShader = shader.fragmentShader
      .replace('float skinDry = 0.0;', `float skinDry = 0.0;\n${FRAGMENT_HEAD}`)
      .replace('#include <roughnessmap_fragment>', FRAGMENT_ROUGH)
      .replace('#include <normal_fragment_maps>', FRAGMENT_NORMAL);
  };
  material.customProgramCacheKey = () => 'avatar-head';
  material.needsUpdate = true;

  let key = '';
  let shape = '';
  let targets: Float32Array[] | null = null;

  /** The sliders move the mesh here, not in the shader: it happens rarely, and a phone needs no morph pictures for it. */
  const move = (look: FaceLook) => {
    const amounts = faceDeform(look);
    const next = amounts.join(',');
    if (next === shape) return;
    if (!shape && amounts.every((v) => v === 0)) return;
    shape = next;
    targets ??= faceTargets(sex, rest, lm);
    const p = rest.slice();
    targets.forEach((t, k) => {
      const w = amounts[k]!;
      if (w !== 0) for (let i = 0; i < p.length; i += 1) p[i]! += w * t[i]!;
    });
    const index = geometry.index!.array;
    const before = areaNormals(rest, index);
    const after = areaNormals(p, index);
    const n = new Float32Array(p.length);
    for (let i = 0; i < n.length; i += 3) {
      // the fine shading of the sculpt, turned as much as the surface under it
      const x = restNormal[i]! + after[i]! - before[i]!;
      const y = restNormal[i + 1]! + after[i + 1]! - before[i + 1]!;
      const z = restNormal[i + 2]! + after[i + 2]! - before[i + 2]!;
      const l = Math.hypot(x, y, z) || 1;
      n[i] = x / l;
      n[i + 1] = y / l;
      n[i + 2] = z / l;
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(p, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  };

  return {
    blink(amount) {
      uniforms.uBlink.value = Math.max(amount, lidsDown);
    },
    express(e) {
      uniforms.uMood.value.set(e.smile, e.open, e.brows, e.worry);
      lidsDown = e.lids;
    },
    apply(look) {
      const next = faceLookKey(look);
      if (next === key) return;
      key = next;
      skinTone.value.set(...skinFactor(look.skinTone));
      const p = faceShaderParams(sex, look, lm);
      uniforms.uView.value.set(p.view.x0, p.view.y0, p.view.span);
      p.brows.forEach((f, i) => {
        uniforms.uBrowA.value[i]!.set(f.center[0], f.center[1], 0, 0);
        uniforms.uBrowB.value[i]!.set(f.shift[0], f.shift[1], f.scale[0], f.scale[1]);
        uniforms.uBrowC.value[i]!.set(f.turn, f.own[0], f.own[1], 0);
      });
      const tint = (to: THREE.Vector4, c: readonly [number, number, number, number]) => to.set(toLinear(c[0]), toLinear(c[1]), toLinear(c[2]), c[3]);
      tint(uniforms.uIrisTint.value, p.irisTint);
      tint(uniforms.uBrowTint.value, p.browTint);
      tint(uniforms.uLipTint.value, p.lipTint);
      const lum = (v: number) => Math.max(0.02, toLinear(v));
      uniforms.uLum.value.set(lum(p.irisLuminance), lum(p.browLuminance), lum(p.lipLuminance), lum(p.skinLuminance));
      move(look);
    },
  };
}

/**
 * The form of the ball and of a closed lid, read from the skin round the eye: how its slope changes across and up (per iris radius from the iris'
 * middle, the shader's `d`), and the colour of that skin.
 */
function lidOf(eye: EyeSpot, rest: Float32Array, normals: Float32Array, colour: THREE.BufferAttribute): { form: [number, number, number, number]; skin: [number, number, number] } {
  const across: Array<[number, number]> = [];
  const up: Array<[number, number]> = [];
  const sum = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < rest.length / 3; i += 1) {
    const [x, y, z] = [rest[i * 3]!, rest[i * 3 + 1]!, rest[i * 3 + 2]!];
    const nz = normals[i * 3 + 2]!;
    if (z < 0 || nz < 0.3 || Math.abs(x - eye.x) > 0.026) continue;
    const gap = Math.max(y - lidHeight(eye.lid, x, 'upper'), lidHeight(eye.lid, x, 'lower') - y);
    if (gap > 0.012 || gap < 0.005) continue;
    // rims and folds are part of it: only the mean slope across the eye counts
    across.push([(x - eye.irisX) / eye.iris, -normals[i * 3]! / nz]);
    up.push([(y - eye.irisY) / eye.iris, -normals[i * 3 + 1]! / nz]);
    for (let k = 0; k < 3; k += 1) sum[k]! += colour.getComponent(i, k) ** 2; // stored as a square root
    n += 1;
  }
  return { form: [...line(across), ...line(up)], skin: [sum[0]! / n, sum[1]! / n, sum[2]! / n] };
}

/** Least squares line through [t, value]: slope and value at 0. */
function line(points: ReadonlyArray<readonly [number, number]>): [number, number] {
  let [n, x, y, xx, xy] = [0, 0, 0, 0, 0];
  for (const [a, b] of points) {
    n += 1;
    x += a;
    y += b;
    xx += a * a;
    xy += a * b;
  }
  const d = n * xx - x * x;
  if (n < 3 || Math.abs(d) < 1e-9) return [0, n ? y / n : 0];
  const slope = (n * xy - x * y) / d;
  return [slope, (y - slope * x) / n];
}

function areaNormals(p: Float32Array, index: ArrayLike<number>): Float32Array {
  const n = new Float32Array(p.length);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t]! * 3;
    const b = index[t + 1]! * 3;
    const c = index[t + 2]! * 3;
    const ux = p[b]! - p[a]!;
    const uy = p[b + 1]! - p[a + 1]!;
    const uz = p[b + 2]! - p[a + 2]!;
    const vx = p[c]! - p[a]!;
    const vy = p[c + 1]! - p[a + 1]!;
    const vz = p[c + 2]! - p[a + 2]!;
    const x = uy * vz - uz * vy;
    const y = uz * vx - ux * vz;
    const z = ux * vy - uy * vx;
    for (const v of [a, b, c]) {
      n[v]! += x;
      n[v + 1]! += y;
      n[v + 2]! += z;
    }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i]!, n[i + 1]!, n[i + 2]!) || 1;
    n[i]! /= l;
    n[i + 1]! /= l;
    n[i + 2]! /= l;
  }
  return n;
}
