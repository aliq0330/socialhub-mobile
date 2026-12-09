import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

import { makeTexture, parseGlb, readBytes } from './loadCharacter';
import { SOCIALHUB_FILES } from './socialHubAssets';
import { SOCIALHUB_EYE_MATERIAL, isSocialHubPartVisible, type SocialHubId, type SocialHubOutfit } from './socialHubSpec';

/**
 * Loads a SocialHub original character (Blender-built, vertex-coloured skinned GLB with its own animation clips).
 *
 * STATUS: verified in a desktop browser only; never run on a phone. The GLB carries no textures (React Native cannot decode
 * embedded images); the eye texture is a separate PNG attached by material name. If that texture cannot be made the eyes
 * fall back to a plain light colour and the character still loads.
 */
export interface SocialHubTemplate {
  id: SocialHubId;
  scene: THREE.Object3D;
  clips: Map<string, THREE.AnimationClip>;
  trianglesByMesh: Map<string, number>;
  eyeTextureOk: boolean;
}

export interface SocialHubInstance {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  setOutfit(outfit: SocialHubOutfit): number;
  play(clip: string, opts?: { loop?: boolean; timeScale?: number }): void;
  update(dt: number): void;
  readonly current: string | null;
}

export async function loadSocialHub(id: SocialHubId): Promise<SocialHubTemplate> {
  const files = SOCIALHUB_FILES[id];
  const gltf = await parseGlb(await readBytes(files.glb));
  let eye: THREE.Texture | null = null;
  try {
    eye = await makeTexture(files.eye);
  } catch {
    eye = null;
  }
  const trianglesByMesh = new Map<string, number>();
  gltf.scene.traverse((n) => {
    const mesh = n as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry;
    trianglesByMesh.set(mesh.name, (g.index ? g.index.count : g.attributes.position!.count) / 3);
    const old = mesh.material as THREE.MeshStandardMaterial;
    const isEye = old.name === SOCIALHUB_EYE_MATERIAL[id];
    // Lambert is much cheaper than the glTF standard material on a phone; colour comes from the vertex colours or the material colour.
    mesh.material = new THREE.MeshLambertMaterial({
      color: isEye && !eye ? new THREE.Color('#EDE6DC') : isEye ? new THREE.Color('#FFFFFF') : old.color.clone(),
      vertexColors: Boolean(g.attributes.color),
      map: isEye ? eye : null,
      side: old.side === THREE.DoubleSide ? THREE.DoubleSide : THREE.FrontSide,
    });
    mesh.frustumCulled = false; // skinned bounds are unreliable
  });
  const clips = new Map<string, THREE.AnimationClip>();
  for (const c of gltf.animations) clips.set(c.name, c);
  return { id, scene: gltf.scene, clips, trianglesByMesh, eyeTextureOk: eye !== null };
}

/** Makes one standing instance from a loaded template. Instances share geometry and materials. */
export function instantiateSocialHub(template: SocialHubTemplate): SocialHubInstance {
  const model = cloneSkinned(template.scene);
  const root = new THREE.Group();
  root.add(model);
  const mixer = new THREE.AnimationMixer(model);
  let current: string | null = null;
  let action: THREE.AnimationAction | null = null;
  return {
    root,
    mixer,
    get current() {
      return current;
    },
    setOutfit(outfit) {
      let triangles = 0;
      model.traverse((n) => {
        const mesh = n as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.visible = isSocialHubPartVisible(template.id, mesh.name, outfit);
        if (mesh.visible) triangles += template.trianglesByMesh.get(mesh.name) ?? 0;
      });
      return triangles;
    },
    play(name, opts) {
      if (current === name) return;
      const clip = template.clips.get(name);
      if (!clip) throw new Error(`No animation clip "${name}"`);
      const next = mixer.clipAction(clip);
      next.reset();
      if (opts?.loop === false) {
        next.setLoop(THREE.LoopOnce, 1);
        next.clampWhenFinished = true;
      } else {
        next.setLoop(THREE.LoopRepeat, Infinity);
        next.clampWhenFinished = false;
      }
      next.timeScale = opts?.timeScale ?? 1;
      next.play();
      if (action) action.crossFadeTo(next, 0.25, false);
      action = next;
      current = name;
    },
    update(dt) {
      mixer.update(dt);
    },
  };
}
