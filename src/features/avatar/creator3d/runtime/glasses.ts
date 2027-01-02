import * as THREE from 'three';

import { glassesColorsOf, LENS_COLORS, type FaceExtras, type LensColorId } from '../engine/extras';
import type { FaceLandmarks } from '../engine/faceLandmarks';
import { buildGlasses, type Shape } from '../engine/glasses';
import type { HeadSkin } from './faceLook';
import { shadeCloth, STUDIO_ENV, studioStrength, swap } from './studioShade';

/**
 * The glasses on a head (`engine/glasses.ts`): a frame and two lenses that hang on the head's bone, so every movement carries them. The lens shows what is behind it
 * through its tint, and the studio's window on top of it.
 *
 * STATUS: rendered in a desktop browser (headless Chromium, software WebGL); never run on a phone (Expo Go / expo-gl).
 */
export interface GlassesHandle {
  readonly root: THREE.Group;
  dispose(): void;
}

function geometryOf(shape: Shape, more: Readonly<Record<string, readonly [Float32Array, number]>>): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(shape.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(shape.normal, 3));
  for (const [name, [values, size]] of Object.entries(more)) g.setAttribute(name, new THREE.BufferAttribute(values, size));
  g.setIndex(new THREE.BufferAttribute(shape.index, 1));
  return g;
}

function lensMaterial(id: LensColorId): THREE.MeshBasicMaterial {
  const { hex, top, bottom, mirror } = LENS_COLORS[id];
  // a plain material: what a lens does with light is the reflection below; the colour lets through what is behind it
  const material = new THREE.MeshBasicMaterial({ color: hex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const look = { uLens: { value: new THREE.Vector3(bottom, top, mirror) } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, look, { uStudio: studioStrength });
    shader.vertexShader = swap(shader.vertexShader, '#include <common>', '#include <common>\nattribute vec2 aPlace;\nvarying vec2 vPlace;\nvarying vec3 vLensNormal;\nvarying vec3 vLensView;');
    shader.vertexShader = swap(shader.vertexShader, '#include <project_vertex>', '#include <project_vertex>\n\tvPlace = aPlace;\n\tvLensNormal = normalMatrix * normal;\n\tvLensView = - mvPosition.xyz;');
    shader.fragmentShader = swap(shader.fragmentShader, '#include <common>', `#include <common>\nvarying vec2 vPlace;\nvarying vec3 vLensNormal;\nvarying vec3 vLensView;\nuniform vec3 uLens;\n${STUDIO_ENV}`);
    shader.fragmentShader = swap(
      shader.fragmentShader,
      '#include <opaque_fragment>',
      /* glsl */ `
	{
		vec3 n = normalize( vLensNormal );
		vec3 eye = normalize( vLensView );
		if ( dot( n, eye ) < 0.0 ) n = - n;
		float fresnel = 0.05 + 0.95 * pow( 1.0 - saturate( dot( n, eye ) ), 5.0 );
		vec3 back = studioEnv( reflect( - eye, n ), 0.12 ) * mix( vec3( 1.0 ), diffuseColor.rgb * 2.2 + 0.25, uLens.z );
		float much = mix( fresnel, 0.75, uLens.z * 0.55 );
		float tint = mix( uLens.x, uLens.y, smoothstep( 0.1, 0.95, vPlace.x ) );
		// the cut edge of the glass
		float rim = smoothstep( 0.955, 0.99, vPlace.y );
		tint = mix( tint, max( tint, 0.42 ), rim );
		vec3 lit = diffuseColor.rgb * mix( 0.35 + 0.65 * uStudio, 1.0, 0.3 ) * mix( 1.0, 0.75, rim );
		vec3 shine = back * much;
		float a = clamp( tint + dot( shine, vec3( 0.33 ) ) * ( 1.0 - tint ), 0.0, 1.0 );
		outgoingLight = ( lit * tint + shine ) / max( a, 0.02 );
		diffuseColor.a = a;
	}
	#include <opaque_fragment>`,
    );
  };
  material.customProgramCacheKey = () => 'avatar-lens';
  return material;
}

/** Null without glasses, or without a head bone to hang them on. */
export function createGlasses(head: THREE.SkinnedMesh, skin: HeadSkin, lm: FaceLandmarks, look: FaceExtras): GlassesHandle | null {
  const colors = glassesColorsOf(look);
  const at = head.skeleton.bones.findIndex((b) => b.name.endsWith('Head'));
  const bone = head.skeleton.bones[at];
  if (!colors || !look.glasses || !bone) return null;
  const built = buildGlasses(look.glasses, colors.frame, skin.moved(), skin.index, lm);
  const frame = geometryOf(built.frame, { color: [built.frame.color, 3], _surface: [built.frame.made, 4] });
  const lens = geometryOf(built.lens, { aPlace: [built.lens.place, 2] });
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  shadeCloth(metal, true);
  const glass = lensMaterial(colors.lens);
  const root = new THREE.Group();
  root.name = 'Glasses';
  const parts = [new THREE.Mesh(frame, metal), new THREE.Mesh(lens, glass)];
  parts[0]!.name = 'GlassesFrame';
  parts[1]!.name = 'GlassesLens';
  // after hair and lashes: they are seen through it
  parts[1]!.renderOrder = 20;
  for (const p of parts) p.frustumCulled = false;
  root.add(...parts);
  // drawn in the head's own metres: the bone's rest pose is taken off
  new THREE.Matrix4().multiplyMatrices(head.skeleton.boneInverses[at]!, head.bindMatrix).decompose(root.position, root.quaternion, root.scale);
  bone.add(root);
  return {
    root,
    dispose() {
      frame.dispose();
      lens.dispose();
      metal.dispose();
      glass.dispose();
      root.removeFromParent();
    },
  };
}
