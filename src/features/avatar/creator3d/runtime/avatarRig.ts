import * as THREE from 'three';

import { AVATAR_HEIGHT_CM } from '../engine/config';
import type { AvatarCreatorConfig, Sex } from '../engine/types';
import { AVATAR_FILES, CLIPS_FILE } from './avatarAssets';
import { loadTexture, parseGlb, readBytes } from './files';
import { reportStage } from './stage';

/**
 * The live 3D character: one skinned Meshy body with its pictures (base colour, normal map, metallic/roughness) and the shared
 * clips. The models are 1.9 m tall as exported and are scaled to a fixed height per sex (`AVATAR_HEIGHT_CM`).
 *
 * STATUS: rendered in a desktop browser (headless Chromium, software WebGL); never run on a phone (Expo Go / expo-gl).
 */
export interface CreatorStats {
  loadMs: number;
  triangles: number;
  heightCm: number;
}

export interface AvatarRig {
  readonly sex: Sex;
  readonly root: THREE.Group;
  /** Plays a clip by name (a name of `AVATAR_CLIPS`); an unknown name is ignored. */
  play(clip: string): void;
  /** Per frame: the animation. */
  update(dt: number, time: number): void;
  /** Standing height in metres. */
  height(): number;
  /** Where the hips are in the model's own space (metres, before the model is moved or turned), in the pose of the last `update`. Null without a skeleton. */
  hipsLocal(): { x: number; y: number; z: number } | null;
  stats(): CreatorStats;
  dispose(): void;
}

/** The exported height of both models. */
const SOURCE_HEIGHT_M = 1.9;

const sharedBytes = new Map<number, Promise<ArrayBuffer>>();
function bytesOnce(module: number): Promise<ArrayBuffer> {
  let p = sharedBytes.get(module);
  if (!p) {
    p = readBytes(module);
    sharedBytes.set(module, p);
    p.catch(() => sharedBytes.delete(module));
  }
  return p;
}

const tmp = new THREE.Vector3();

function findHips(root: THREE.Object3D): THREE.Object3D | null {
  let hips: THREE.Object3D | null = null;
  root.traverse((n) => {
    // three.js drops the ":" of "mixamorig:Hips" from node names
    if (!hips && /Hips$/.test(n.name)) hips = n;
  });
  return hips;
}

export async function createAvatarRig(sex: Sex): Promise<AvatarRig> {
  const started = Date.now();
  reportStage('rig:files');
  const files = AVATAR_FILES[sex];
  const [bodyGltf, clipsGltf, base, normal, mr] = await Promise.all([
    bytesOnce(files.body).then(parseGlb),
    bytesOnce(CLIPS_FILE).then(parseGlb),
    loadTexture(files.base, true),
    loadTexture(files.normal, false),
    loadTexture(files.mr, false),
  ]);
  reportStage('rig:parsed');

  const root = new THREE.Group();
  root.name = 'AvatarRoot';
  const model = bodyGltf.scene;
  const scale = AVATAR_HEIGHT_CM[sex] / 100 / SOURCE_HEIGHT_M;
  model.scale.setScalar(scale);
  root.add(model);

  let body: THREE.SkinnedMesh | null = null;
  model.traverse((n) => {
    const m = n as THREE.SkinnedMesh;
    if (m.isSkinnedMesh && !body) body = m;
  });
  if (!body) throw new Error('avatar has no skinned mesh');
  const bodyMesh: THREE.SkinnedMesh = body;
  bodyMesh.frustumCulled = false;
  // metalness and roughness come from one picture (glTF: roughness in green, metalness in blue); the factors multiply it
  bodyMesh.material = new THREE.MeshStandardMaterial({ map: base, normalMap: normal, metalnessMap: mr, roughnessMap: mr, metalness: 1, roughness: 1, side: THREE.DoubleSide });

  // ---- clips. The man's clips are the shared set; the woman's own walking and running ("<name>.f") replace his for her. The
  // clips were recorded on the man's skeleton: the hips' height follows the body (ratio of the two rest heights).
  const hips = findHips(model);
  const clipsHips = findHips(clipsGltf.scene);
  const ratio = hips && clipsHips && clipsHips.position.y > 0 ? hips.position.y / clipsHips.position.y : 1;
  const clips = new Map<string, THREE.AnimationClip>();
  for (const c of clipsGltf.animations) {
    const own = c.name.endsWith('.f');
    if (own && sex !== 'female') continue;
    const clip = c.clone();
    clip.name = own ? c.name.slice(0, -2) : c.name;
    if (!own && ratio !== 1) {
      for (const t of clip.tracks) if (/Hips\.position$/.test(t.name)) t.values = t.values.map((v) => v * ratio);
    }
    clips.set(clip.name, clip);
  }

  const mixer = new THREE.AnimationMixer(root);
  let action: THREE.AnimationAction | null = null;
  let currentClip = '';

  const rig: AvatarRig = {
    sex,
    root,
    play(clip) {
      if (clip === currentClip) return;
      const c = clips.get(clip);
      if (!c) return;
      const next = mixer.clipAction(c);
      next.reset();
      next.setLoop(THREE.LoopRepeat, Infinity);
      next.play();
      if (action) action.crossFadeTo(next, 0.3, false);
      action = next;
      currentClip = clip;
    },
    update(dt) {
      mixer.update(dt);
    },
    height: () => AVATAR_HEIGHT_CM[sex] / 100,
    hipsLocal() {
      if (!hips) return null;
      root.updateMatrixWorld(true);
      hips.getWorldPosition(tmp);
      root.worldToLocal(tmp);
      return { x: tmp.x, y: tmp.y, z: tmp.z };
    },
    stats(): CreatorStats {
      const index = bodyMesh.geometry.index;
      return { loadMs: Date.now() - started, triangles: index ? Math.round(index.count / 3) : 0, heightCm: AVATAR_HEIGHT_CM[sex] };
    },
    dispose() {
      mixer.stopAllAction();
      bodyMesh.geometry.dispose();
      (bodyMesh.material as THREE.Material).dispose();
      root.removeFromParent();
    },
  };
  reportStage('rig:built');
  return rig;
}

/** The look is the sex alone, so a rig is reused for a new config whenever the sex is the same. */
export function rigKeyOf(config: Pick<AvatarCreatorConfig, 'sex'>): string {
  return config.sex;
}

export function rigKeyOfRig(rig: AvatarRig): string {
  return rig.sex;
}

/** Builds the rig that draws this config. */
export function createRigFor(config: Pick<AvatarCreatorConfig, 'sex'>): Promise<AvatarRig> {
  return createAvatarRig(config.sex);
}
