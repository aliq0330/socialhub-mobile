import * as THREE from 'three';

import { AVATAR_HEIGHT_CM } from '../engine/config';
import type { FaceLook } from '../engine/face';
import { FACE_LANDMARKS } from '../engine/faceLandmarks';
import { slotOf, wornClothes } from '../engine/clothes';
import { landmarksFor } from '../engine/faceModels';
import type { AvatarCreatorConfig, ClothId, ClothSlot, FaceId, Sex, WingId } from '../engine/types';
import { wingMotionFor } from '../engine/wings';
import { AVATAR_FILES, CLIPS_FILE, CLOTH_FILES, FACE_FILES, WING_FILES } from './avatarAssets';
import { DEFAULT_GARMENT_LOOK, HEM_OVERLAP, indexBelow, maskBodyIndexAll, readBodyMask, readGarmentLook, type BodyMask } from './bodyMask';
import { createFaceController, type FacePictures } from './faceLook';
import { loadTexture, parseGlb, readBytes, type FileRef } from './files';
import { reportStage } from './stage';
import { holdTextures } from './textureUse';
import { attachWings, type WingsHandle } from './wings';

/**
 * The live 3D character: one skinned Meshy body with its pictures (base colour, normal map, metallic/roughness) and its face
 * settings (`faceLook.ts`), the face model that replaces the front of its head (`engine/faceModels.ts`), the garments it wears (one per slot: each a skinned mesh that shares the body's skeleton, so every clip moves them all), the wings on its back (hung on the upper-back bone, `wings.ts`) and the shared clips. The models are 1.9 m tall as exported and are scaled to a fixed height per sex (`AVATAR_HEIGHT_CM`).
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
  /** What this rig draws (`rigKeyOf` of the config it was built for): the sex, the face model, the garments and the wings. */
  readonly key: string;
  readonly root: THREE.Group;
  /** Plays a clip by name (a name of `AVATAR_CLIPS`); an unknown name is ignored. */
  play(clip: string): void;
  /** How fast the clip plays (1 = as recorded): keeps walking feet on the floor (`clipPace`). */
  pace(rate: number): void;
  /** The face settings (eyes, brows, mouth, shape, colours); cheap when they did not change, so it can be called every frame. */
  applyLook(look: FaceLook): void;
  /** Per frame: the animation. */
  update(dt: number, time: number): void;
  /** Standing height in metres. */
  height(): number;
  /** Height of the eyes in the model's own space (metres), in the pose of the last `update`: for the face close-up. */
  eyeHeight(): number;
  /** Where the hips are in the model's own space (metres, before the model is moved or turned), in the pose of the last `update`. Null without a skeleton. */
  hipsLocal(): { x: number; y: number; z: number } | null;
  stats(): CreatorStats;
  dispose(): void;
}

/** The exported height of both models. */
const SOURCE_HEIGHT_M = 1.9;

const sharedBytes = new Map<FileRef, Promise<ArrayBuffer>>();
function bytesOnce(module: FileRef): Promise<ArrayBuffer> {
  let p = sharedBytes.get(module);
  if (!p) {
    p = readBytes(module);
    sharedBytes.set(module, p);
    p.catch(() => sharedBytes.delete(module));
  }
  return p;
}

/** The clips of a body, read once for the whole app: every avatar on the screen plays the same ones. */
const sharedClips = new Map<Sex, Promise<ReadonlyMap<string, THREE.AnimationClip>>>();
function clipsOnce(sex: Sex, hipsY: number): Promise<ReadonlyMap<string, THREE.AnimationClip>> {
  let p = sharedClips.get(sex);
  if (!p) {
    p = bytesOnce(CLIPS_FILE).then(parseGlb).then((gltf) => clipsFor(sex, gltf, hipsY));
    sharedClips.set(sex, p);
    p.catch(() => sharedClips.delete(sex));
  }
  return p;
}

/** Both bodies play the shared set; the woman's own standing, walking and running ("<name>.f") replace the shared ones for her. The clips were made on the man's skeleton: the hips' height follows the body (ratio of the two rest heights). */
function clipsFor(sex: Sex, gltf: Awaited<ReturnType<typeof parseGlb>>, hipsY: number): ReadonlyMap<string, THREE.AnimationClip> {
  const from = findHips(gltf.scene);
  const ratio = from && from.position.y > 0 && hipsY > 0 ? hipsY / from.position.y : 1;
  const clips = new Map<string, THREE.AnimationClip>();
  for (const own of [false, true]) {
    for (const c of gltf.animations) {
      if (c.name.endsWith('.f') !== own || (own && sex !== 'female')) continue;
      const clip = c.clone();
      clip.name = own ? c.name.slice(0, -2) : c.name;
      if (!own && ratio !== 1) for (const t of clip.tracks) if (/Hips\.position$/.test(t.name)) t.values = t.values.map((v) => v * ratio);
      clips.set(clip.name, clip);
    }
  }
  return clips;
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

interface LoadedGarment {
  gltf: Awaited<ReturnType<typeof parseGlb>>;
  base: THREE.Texture;
  normal: THREE.Texture;
  /** What is cut out of the garment (hair cards); null for a garment without holes. */
  alpha: THREE.Texture | null;
}

async function loadGarment(id: ClothId): Promise<LoadedGarment> {
  const files = CLOTH_FILES[id];
  const [gltf, base, normal, alpha] = await Promise.all([
    bytesOnce(files.mesh).then(parseGlb),
    loadTexture(files.base, true),
    loadTexture(files.normal, false),
    files.alpha === undefined ? null : loadTexture(files.alpha, false),
  ]);
  return { gltf, base, normal, alpha };
}

interface LoadedWings {
  gltf: Awaited<ReturnType<typeof parseGlb>>;
  base: THREE.Texture;
  normal: THREE.Texture;
  mr: THREE.Texture;
}

async function loadWings(id: WingId): Promise<LoadedWings> {
  const files = WING_FILES[id];
  const [gltf, base, normal, mr] = await Promise.all([bytesOnce(files.mesh).then(parseGlb), loadTexture(files.base, true), loadTexture(files.normal, false), loadTexture(files.mr, false)]);
  return { gltf, base, normal, mr };
}

interface LoadedFace extends FacePictures {
  /** The face model; null: the face the body was made with. */
  gltf: Awaited<ReturnType<typeof parseGlb>> | null;
  /** The pictures only this face model uses. */
  own: THREE.Texture[];
}

async function loadFace(sex: Sex, faceId?: FaceId): Promise<LoadedFace> {
  const body = AVATAR_FILES[sex];
  if (faceId) {
    const files = FACE_FILES[faceId];
    try {
      const [gltf, map, skin, mask] = await Promise.all([bytesOnce(files.mesh).then(parseGlb), loadTexture(files.face, true), loadTexture(files.skin ?? body.faceSkin, true), loadTexture(files.mask, false)]);
      // a file without a usable mesh or mask must not leave a hole in the head
      if (faceMeshOf(gltf)) return { gltf, map, skin, mask, lm: landmarksFor(sex, faceId), own: files.skin === undefined ? [map, mask] : [map, mask, skin] };
    } catch {
      // a face model that cannot be loaded leaves the avatar with the face it was made with
    }
  }
  const [map, skin, mask] = await Promise.all([loadTexture(body.face, true), loadTexture(body.faceSkin, true), loadTexture(body.faceMask, false)]);
  return { gltf: null, map, skin, mask, lm: landmarksFor(sex), own: [] };
}

/** The skinned mesh of a face model and the body triangles it replaces. */
function faceMeshOf(gltf: LoadedFace['gltf']): { mesh: THREE.SkinnedMesh; mask: BodyMask } | null {
  let found: { mesh: THREE.SkinnedMesh; mask: BodyMask } | null = null;
  gltf?.scene.traverse((n) => {
    const mesh = n as THREE.SkinnedMesh;
    if (found || !mesh.isSkinnedMesh) return;
    const mask = readBodyMask(mesh.userData) ?? readBodyMask(mesh.parent?.userData);
    if (mask) found = { mesh, mask };
  });
  return found;
}

export async function createAvatarRig(sex: Sex, worn: readonly ClothId[] = [], look: FaceLook = {}, wingsId?: WingId, faceId?: FaceId): Promise<AvatarRig> {
  const started = Date.now();
  reportStage('rig:files');
  const files = AVATAR_FILES[sex];
  const [bodyGltf, , base, normal, mr, faceFiles, wingFiles, ...garmentFiles] = await Promise.all([
    bytesOnce(files.body).then(parseGlb),
    bytesOnce(CLIPS_FILE),
    loadTexture(files.base, true),
    loadTexture(files.normal, false),
    loadTexture(files.mr, false),
    loadFace(sex, faceId),
    // wings that cannot be loaded leave the avatar without them; the body is never lost for them
    wingsId ? loadWings(wingsId).catch(() => null) : Promise.resolve(null),
    // a garment that cannot be loaded leaves the avatar without it; the body is never lost for it
    ...worn.map((id) => loadGarment(id).catch(() => null)),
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
  const bodyMaterial = new THREE.MeshStandardMaterial({ map: base, normalMap: normal, metalnessMap: mr, roughnessMap: mr, metalness: 1, roughness: 1, side: THREE.DoubleSide });
  bodyMesh.material = bodyMaterial;
  const faces = [createFaceController(sex, bodyMesh, bodyMaterial, faceFiles)];
  const masks: BodyMask[] = [];

  // ---- the face model: the front of the head as a finer mesh, bound to the body's skeleton like a garment
  let faceMesh: THREE.SkinnedMesh | null = null;
  const faceSource = faceMeshOf(faceFiles.gltf);
  if (faceSource) {
    const src = faceSource.mesh;
    const material = new THREE.MeshStandardMaterial({ map: faceFiles.map, roughness: (src.material as THREE.MeshStandardMaterial).roughness, metalness: 0, side: THREE.DoubleSide });
    (src.material as THREE.Material).dispose();
    faceMesh = new THREE.SkinnedMesh(src.geometry, material);
    faceMesh.name = `Face:${faceId}`;
    faceMesh.frustumCulled = false;
    (bodyMesh.parent ?? model).add(faceMesh);
    faceMesh.bind(bodyMesh.skeleton, bodyMesh.bindMatrix);
    masks.push(faceSource.mask);
    faces.push(createFaceController(sex, faceMesh, material, faceFiles));
  }
  for (const f of faces) f.apply(look);

  // ---- the garments: each its own geometry (joint indexes are those of the body's skin: same 52 joints, same order), bound to the
  // BODY's skeleton, so the animation that moves the body moves them (checked by `__tests__/avatars.test.ts`).
  const garments: THREE.SkinnedMesh[] = [];
  const pictures: THREE.Texture[] = [...faceFiles.own];
  // the hem of the trousers worn (the slots come in order: the bottom before the shoes)
  let hem: number | null = null;
  garmentFiles.forEach((files, i) => {
    if (!files) return;
    const found: THREE.SkinnedMesh[] = [];
    files.gltf.scene.traverse((n) => {
      if ((n as THREE.SkinnedMesh).isSkinnedMesh) found.push(n as THREE.SkinnedMesh);
    });
    const src = found[0];
    if (!src) return;
    // how the pictures lie: a knit repeats over the garment's UVs in tiles of a few centimetres; a garment painted by Meshy (the
    // garment studio keeps its own picture) has one picture over [0, 1]
    const look = readGarmentLook(src.userData) ?? readGarmentLook(src.parent?.userData) ?? DEFAULT_GARMENT_LOOK;
    const wrap = look.wrap === 'clamp' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    const own = files.alpha ? [files.base, files.normal, files.alpha] : [files.base, files.normal];
    pictures.push(...own);
    for (const t of own) {
      if (t.wrapS !== wrap || t.wrapT !== wrap) {
        t.wrapS = wrap;
        t.wrapT = wrap;
        t.needsUpdate = true;
      }
    }
    const mesh = new THREE.SkinnedMesh(
      src.geometry,
      new THREE.MeshStandardMaterial({
        map: files.base,
        normalMap: files.normal,
        roughness: look.roughness,
        metalness: look.metalness,
        side: THREE.DoubleSide,
        // cut out, not blended: no sorting between hair cards, and the depth buffer stays right
        ...(files.alpha ? { alphaMap: files.alpha, alphaTest: look.alphaTest ?? 0.4 } : null),
      }),
    );
    if (look.hem !== undefined) hem = look.hem;
    if (hem !== null && slotOf(worn[i]!) === 'shoes' && src.geometry.index) {
      const position = src.geometry.getAttribute('position');
      const below = indexBelow(src.geometry.index.array as Uint16Array | Uint32Array, (v) => position.getY(v), hem + HEM_OVERLAP);
      if (below) src.geometry.setIndex(new THREE.BufferAttribute(below, 1));
    }
    (src.material as THREE.Material).dispose();
    mesh.name = `Garment:${worn[i]}`;
    mesh.frustumCulled = false;
    // later slots (shoes, hair) draw over earlier ones where they meet; the top lies over the bottom's waist by its own clearance
    mesh.renderOrder = i + 1;
    (bodyMesh.parent ?? model).add(mesh);
    mesh.bind(bodyMesh.skeleton, bodyMesh.bindMatrix);
    garments.push(mesh);
    const mask = readBodyMask(src.userData) ?? readBodyMask(src.parent?.userData);
    if (mask) masks.push(mask);
  });
  const releasePictures = holdTextures(pictures);
  // the body under the garments and the face model is not drawn (the body's geometry is this rig's own: every rig parses its GLB)
  const index = bodyMesh.geometry.index;
  const kept = masks.length && index ? maskBodyIndexAll(index.array as Uint16Array | Uint32Array, masks) : null;
  if (kept) bodyMesh.geometry.setIndex(new THREE.BufferAttribute(kept, 1));

  // ---- the wings: not skinned to the body; they hang on its upper-back bone (`runtime/wings.ts`), so every clip carries them
  let wings: WingsHandle | null = null;
  if (wingFiles) {
    try {
      wings = attachWings(model, wingFiles.gltf, wingFiles);
    } catch {
      wings = null;
    }
  }
  const wingTriangles = (() => {
    let n = 0;
    wings?.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry.index) n += Math.round(m.geometry.index.count / 3);
    });
    return n;
  })();

  // ---- clips
  const hips = findHips(model);
  let headBone: THREE.Object3D | null = null;
  model.traverse((n) => {
    if (!headBone && /Head$/.test(n.name)) headBone = n;
  });
  const lm = FACE_LANDMARKS[sex];
  const eyeAboveHead = (lm.head.eyeY - lm.head.jointY) * scale;
  const clips = await clipsOnce(sex, hips?.position.y ?? 0);

  const mixer = new THREE.AnimationMixer(root);
  let action: THREE.AnimationAction | null = null;
  let currentClip = '';

  const rig: AvatarRig = {
    sex,
    key: rigKeyOfWorn(sex, worn, wingsId, faceId), // what was asked for, even if the wings or the face could not load: the world compares it with the config and must not rebuild for ever
    root,
    play(clip) {
      if (clip === currentClip) return;
      const c = clips.get(clip);
      if (!c) return;
      const next = mixer.clipAction(c);
      next.reset();
      next.timeScale = 1;
      next.setLoop(THREE.LoopRepeat, Infinity);
      next.play();
      if (action) action.crossFadeTo(next, 0.3, false);
      action = next;
      currentClip = clip;
      wings?.setMotion(wingMotionFor(clip));
    },
    pace(rate) {
      if (action) action.timeScale = rate;
    },
    applyLook(next) {
      for (const f of faces) f.apply(next);
    },
    update(dt, time) {
      mixer.update(dt);
      wings?.update(time);
    },
    height: () => AVATAR_HEIGHT_CM[sex] / 100,
    eyeHeight() {
      const head = headBone as THREE.Object3D | null;
      if (!head) return lm.head.eyeY * scale;
      root.updateMatrixWorld(true);
      head.getWorldPosition(tmp);
      root.worldToLocal(tmp);
      return tmp.y + eyeAboveHead;
    },
    hipsLocal() {
      if (!hips) return null;
      root.updateMatrixWorld(true);
      hips.getWorldPosition(tmp);
      root.worldToLocal(tmp);
      return { x: tmp.x, y: tmp.y, z: tmp.z };
    },
    stats(): CreatorStats {
      const triangles = (m: THREE.Mesh | null) => (m?.geometry.index ? Math.round(m.geometry.index.count / 3) : 0);
      return { loadMs: Date.now() - started, triangles: garments.reduce((n, g) => n + triangles(g), triangles(bodyMesh) + triangles(faceMesh)) + wingTriangles, heightCm: AVATAR_HEIGHT_CM[sex] };
    },
    dispose() {
      mixer.stopAllAction();
      wings?.dispose();
      bodyMesh.geometry.dispose();
      (bodyMesh.material as THREE.Material).dispose();
      faceMesh?.geometry.dispose();
      (faceMesh?.material as THREE.Material | undefined)?.dispose();
      for (const g of garments) {
        g.geometry.dispose();
        (g.material as THREE.Material).dispose();
      }
      releasePictures();
      root.removeFromParent();
    },
  };
  reportStage('rig:built');
  return rig;
}

function rigKeyOfWorn(sex: Sex, worn: readonly ClothId[], wings?: WingId, faceId?: FaceId): string {
  const head = faceId ?? sex; // a face id names its body too
  const body = worn.length ? `${head}:${worn.join('+')}` : head;
  return wings ? `${body}|${wings}` : body;
}

/** A rig is reused for a new config only when the body, the face model and every garment are the same. */
export function rigKeyOf(config: Pick<AvatarCreatorConfig, 'sex' | ClothSlot | 'wings' | 'faceId'>): string {
  return rigKeyOfWorn(config.sex, wornClothes(config), config.wings, config.faceId);
}

export function rigKeyOfRig(rig: AvatarRig): string {
  return rig.key;
}

/** Builds the rig that draws this config (its face included; later face changes go through `applyLook`, without a rebuild). */
export function createRigFor(config: Pick<AvatarCreatorConfig, 'sex' | ClothSlot | 'wings' | 'faceId' | 'face' | 'eyeColor' | 'browColor' | 'lipColor'>): Promise<AvatarRig> {
  return createAvatarRig(config.sex, wornClothes(config), config, config.wings, config.faceId);
}
