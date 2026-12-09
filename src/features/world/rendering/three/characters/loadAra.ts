import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

import { applyAraLook, createAraMaterial } from './araMaterial';
import { ARA_FILES } from './araAssets';
import type { AraId, AraLook, AraManifest } from './araSpec';
import { makeTexture, parseGlb, readBytes } from './loadCharacter';

/**
 * Loads an Ara realistic character (skinned GLB with its own clips). The GLB carries no textures (React Native cannot decode
 * embedded images): each material's picture is a separate JPEG/PNG attached through the graphics context, like the other characters.
 *
 * STATUS: verified in a desktop browser only; never run on a phone. A texture that cannot be made is skipped (that part shows its
 * plain colour) and counted in `missingTextures`, so the character still loads.
 */
export interface AraTemplate {
  id: AraId;
  scene: THREE.Object3D;
  clips: Map<string, THREE.AnimationClip>;
  materials: THREE.MeshLambertMaterial[];
  triangles: number;
  missingTextures: number;
}

export interface AraInstance {
  root: THREE.Group;
  play(clip: string, opts?: { loop?: boolean; timeScale?: number }): void;
  update(dt: number): void;
}

export async function loadAra(id: AraId, look: AraLook): Promise<AraTemplate> {
  const files = ARA_FILES[id];
  const manifest = files.manifest as AraManifest;
  const gltf = await parseGlb(await readBytes(files.glb));
  const textures = new Map<string, THREE.Texture | null>();
  let missing = 0;
  await Promise.all(
    Object.entries(files.textures).map(async ([name, mod]) => {
      try {
        textures.set(name, await makeTexture(mod));
      } catch {
        textures.set(name, null);
        missing += 1;
      }
    }),
  );
  const made = new Map<string, THREE.MeshLambertMaterial>();
  let triangles = 0;
  gltf.scene.traverse((n) => {
    const mesh = n as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry;
    triangles += (g.index ? g.index.count : g.attributes.position!.count) / 3;
    const name = (mesh.material as THREE.Material).name;
    const entry = manifest.materials[name];
    if (entry) {
      let m = made.get(name);
      if (!m) {
        m = createAraMaterial(name, entry, textures.get(name) ?? null, look);
        made.set(name, m);
      }
      mesh.material = m;
    }
    mesh.frustumCulled = false; // skinned bounds are unreliable
  });
  const clips = new Map<string, THREE.AnimationClip>();
  for (const c of gltf.animations) clips.set(c.name, c);
  return { id, scene: gltf.scene, clips, materials: [...made.values()], triangles, missingTextures: missing };
}

export function recolorAra(template: AraTemplate, look: AraLook): void {
  applyAraLook(template.materials, look);
}

/** One standing instance. Instances share geometry and materials (so a re-colour applies to all of them). */
export function instantiateAra(template: AraTemplate): AraInstance {
  const model = cloneSkinned(template.scene);
  const root = new THREE.Group();
  root.add(model);
  const mixer = new THREE.AnimationMixer(model);
  let current: string | null = null;
  let action: THREE.AnimationAction | null = null;
  return {
    root,
    play(name, opts) {
      if (current === name) return;
      const clip = template.clips.get(name);
      if (!clip) throw new Error(`No animation clip "${name}"`);
      const next = mixer.clipAction(clip);
      next.reset();
      next.setLoop(opts?.loop === false ? THREE.LoopOnce : THREE.LoopRepeat, opts?.loop === false ? 1 : Infinity);
      next.clampWhenFinished = opts?.loop === false;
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
