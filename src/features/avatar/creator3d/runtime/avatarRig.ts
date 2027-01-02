import * as THREE from 'three';

import { onShortMemory } from '@/core/gl';
import { large } from '@/core/gl/halve';
import { quickPose } from '@/core/gl/quickPose';

import { AVATAR_HEIGHT_CM } from '../engine/config';
import { beardColorOf, seenExtras } from '../engine/extras';
import { faceDeform, faceLookKey, type FaceLook } from '../engine/face';
import { FACE_LANDMARKS } from '../engine/faceLandmarks';
import { hairColorOf, slotOf, wornClothes } from '../engine/clothes';
import { landmarksFor } from '../engine/faceModels';
import type { HairColorId } from '../engine/hairColor';
import { isPairClip } from '../engine/pairs';
import type { AvatarCreatorConfig, ClothId, ClothSlot, FaceId, Sex, WingId } from '../engine/types';
import { wingMotionFor } from '../engine/wings';
import { AVATAR_FILES, CLIPS_FILE, CLOTH_FILES, HEAD_FILES, PAIRS_FILE, STRANDS, WING_FILES } from './avatarAssets';
import { DEFAULT_GARMENT_LOOK, HEM_OVERLAP, indexBelow, maskBodyIndexAll, readBodyMask, readGarmentLook, readTriangleSource, type BodyMask } from './bodyMask';
import { createBlinker } from '../engine/blink';
import { createFaceMover, expressionOf, type Expression } from '../engine/expression';
import { createBeard, type BeardHandle } from './beard';
import { createCapeMotion, newCapeUniforms, type CapeMotion } from './capeMotion';
import { createFaceController, createHeadMaterial, type FacePictures } from './faceLook';
import { createGlasses, type GlassesHandle } from './glasses';
import { loadTexture, parseGlb, readBytes, type FileRef } from './files';
import { standIns } from '../engine/standIn';
import { reportStage } from './stage';
import { createHairMotion, type HairMotion } from './hairMotion';
import { newHairUniforms, setHairColor, shadeHair, type HairUniforms } from './hairShade';
import { straighten } from './posture';
import { shadeCloth, shadeSkin } from './studioShade';
import { moveWith, rimOf, skinAtHem, tubeOf, tuckUnder, type Skin, type Tube } from './tuck';
import { holdTextures } from './textureUse';
import { attachWings, type WingsHandle } from './wings';

/**
 * The live 3D character: one skinned Meshy body with its pictures (base colour, normal map, metallic/roughness), its head (the one it
 * was made with or one of the face models, `engine/faceModels.ts`) with the face settings and the blinking (`faceLook.ts`), the garments it wears (one per slot: each a skinned mesh that shares the body's skeleton, so every clip moves them all), the wings on its back (hung on the upper-back bone, `wings.ts`) and the shared clips. The models are 1.9 m tall as exported and are scaled to a fixed height per sex (`AVATAR_HEIGHT_CM`).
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
  /** A garment could not be fetched and a plain one stands in for it: building the rig again later may bring it. */
  readonly incomplete: boolean;
  /** Plays a clip by name (a name of `AVATAR_CLIPS` or `PAIR_CLIPS`); an unknown name is ignored. It glides in from whatever is seen now. False: not here yet (a pair's clip is fetched when it is first asked for), ask again. */
  play(clip: string): boolean;
  /** Holds the clip that plays at this second: two people who do something together are at the same moment of it on every phone. */
  seek(seconds: number): void;
  /** What is seen now is the clip that plays, all of it: no gliding (somebody was moved to another place, like a cut in a film). */
  cut(): void;
  /** Fetches a clip that is not among the everyday ones; answers how long it is. */
  ready(clip: string): Promise<number>;
  /** More movements for this body, from another file of the same skeleton (`staff.glb`: who works in a venue). */
  learn(file: FileRef): Promise<void>;
  /** The head turns this far (radians, left is positive), softly; 0 looks ahead. */
  look(yaw: number): void;
  /** Where a hand is, in the world, in the pose of the last picture. False without a skeleton. */
  hand(side: 'left' | 'right', out: THREE.Vector3): boolean;
  /** One of its clips, for a game that moves the body with its own mixer (`games/kit/stage/mover.ts`); such a game never calls `play`. */
  clip(name: string): THREE.AnimationClip | null;
  /** How fast the clip plays (1 = as recorded): keeps walking feet on the floor (`clipPace`). */
  pace(rate: number): void;
  /** The face settings (eyes, brows, mouth, shape, colours); cheap when they did not change, so it can be called every frame. */
  applyLook(look: FaceLook): void;
  /** Per frame: the animation. */
  /** A game says what the face does (null: what goes with the clip again). */
  mood(e: Expression | null): void;
  /** Somebody is heard: the mouth moves. */
  talk(on: boolean): void;
  /** Seen from afar, as one mesh (`games/kit/stage/oneFigure.ts`): blinking, smiling and swinging hair are not worked out. */
  afar(on: boolean): void;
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

// The bytes are only kept so that the next avatar is quick; a figure that stands already has its own.
onShortMemory(() => sharedBytes.clear());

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

/** The movements for two (`assets/avatars/pairs.glb`): fetched when somebody first does one. Every half was made for each of the two bodies. */
const sharedPairs = new Map<Sex, Promise<ReadonlyMap<string, THREE.AnimationClip>>>();
export function pairsOnce(sex: Sex): Promise<ReadonlyMap<string, THREE.AnimationClip>> {
  let p = sharedPairs.get(sex);
  if (!p) {
    p = bytesOnce(PAIRS_FILE).then(parseGlb).then((gltf) => clipsFor(sex, gltf, 0));
    sharedPairs.set(sex, p);
    p.catch(() => sharedPairs.delete(sex));
  }
  return p;
}

/** Both bodies play the shared set; the woman's own standing, walking and running ("<name>.f") replace the shared ones for her, and "<name>.a" lays her own turn of the upper arms over a shared clip (her hands lie on the hip, not in it: tools/avatars/body/arms.py). The clips were made on the man's skeleton: the hips' height follows the body (ratio of the two rest heights). */
function clipsFor(sex: Sex, gltf: Awaited<ReturnType<typeof parseGlb>>, hipsY: number): ReadonlyMap<string, THREE.AnimationClip> {
  const from = findHips(gltf.scene);
  const ratio = from && from.position.y > 0 && hipsY > 0 ? hipsY / from.position.y : 1;
  const clips = new Map<string, THREE.AnimationClip>();
  for (const own of [false, true]) {
    for (const c of gltf.animations) {
      if (c.name.endsWith('.a') || c.name.endsWith('.f') !== own || (own && sex !== 'female')) continue;
      const clip = c.clone();
      clip.name = own ? c.name.slice(0, -2) : c.name;
      if (!own && ratio !== 1) for (const t of clip.tracks) if (/Hips\.position$/.test(t.name)) t.values = t.values.map((v) => v * ratio);
      clips.set(clip.name, clip);
    }
  }
  if (sex === 'male') straighten(gltf.scene, clips);
  else {
    for (const arms of gltf.animations) {
      const clip = arms.name.endsWith('.a') ? clips.get(arms.name.slice(0, -2)) : undefined;
      if (clip) clip.tracks = clip.tracks.map((t) => arms.tracks.find((own) => own.name === t.name)?.clone() ?? t);
    }
  }
  return clips;
}

const tmp = new THREE.Vector3();
/** How fast one clip gives way to the next: about a third of a second. */
const GLIDE = 9;
const STEP_CLIPS: ReadonlySet<string> = new Set(['Walk', 'Run']); // i18n-ignore: clip names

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
  /** The hair under a crown, a hat or a helmet, and its two pictures of strands. */
  under: { gltf: Awaited<ReturnType<typeof parseGlb>>; base: THREE.Texture; normal: THREE.Texture } | null;
}

async function loadGarment(id: ClothId): Promise<LoadedGarment> {
  const files = CLOTH_FILES[id];
  const [gltf, base, normal, alpha, under] = await Promise.all([
    bytesOnce(files.mesh).then(parseGlb),
    loadTexture(files.base, true),
    loadTexture(files.normal, false),
    files.alpha === undefined ? null : loadTexture(files.alpha, false),
    files.under === undefined ? null : Promise.all([bytesOnce(files.under).then(parseGlb), loadTexture(STRANDS.base, true), loadTexture(STRANDS.normal, false)]),
  ]);
  return { gltf, base: large(base), normal: large(normal), alpha, under: under && { gltf: under[0], base: large(under[1]), normal: large(under[2]) } };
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
  return { gltf, base: large(base), normal: large(normal), mr: large(mr) };
}

interface LoadedHead extends FacePictures {
  source: THREE.SkinnedMesh;
  /** The pictures only this head uses. */
  own: THREE.Texture[];
}

async function loadHead(sex: Sex, faceId?: FaceId): Promise<LoadedHead> {
  const files = HEAD_FILES[faceId ?? sex];
  try {
    const [gltf, map, mask] = await Promise.all([bytesOnce(files.mesh).then(parseGlb), loadTexture(files.face, true), loadTexture(files.mask, false)]);
    const source = skinnedMeshOf(gltf.scene);
    if (!source) throw new Error('head has no skinned mesh');
    return { source, map, mask, lm: landmarksFor(sex, faceId), own: [map, mask] };
  } catch (e) {
    // a face model that cannot be loaded leaves the avatar with the head it was made with
    if (faceId) return loadHead(sex);
    throw e;
  }
}

/** A costume whose `_SURFACE` gives some vertices a place on a cape. */
function hasCape(surface: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): boolean {
  for (let i = 0; i < surface.count; i += 1) if (surface.getW(i) > 0) return true;
  return false;
}

function skinnedMeshOf(root: THREE.Object3D): THREE.SkinnedMesh | null {
  let found: THREE.SkinnedMesh | null = null;
  root.traverse((n) => {
    if (!found && (n as THREE.SkinnedMesh).isSkinnedMesh) found = n as THREE.SkinnedMesh;
  });
  return found;
}

interface Dressed {
  /** What is worn in the end, in the order of the slots. */
  ids: readonly ClothId[];
  files: (LoadedGarment | null)[];
  /** Something could not be fetched: a plain garment stands in for it. */
  incomplete: boolean;
}

/** The garments, with the plain outfit for what cannot be fetched (`engine/standIn.ts`): the body is never lost for a garment, and never undressed. */
async function loadOutfit(asked: readonly ClothId[]): Promise<Dressed> {
  const loaded = new Map<ClothId, LoadedGarment>();
  const lost = new Set<ClothId>();
  await Promise.all(asked.map((id) => loadGarment(id).then((g) => loaded.set(id, g), () => lost.add(id))));
  if (!lost.size) return { ids: asked, files: asked.map((id) => loaded.get(id) ?? null), incomplete: false };
  const ids = standIns(asked, lost);
  return { ids, files: await Promise.all(ids.map((id) => loaded.get(id) ?? loadGarment(id).catch(() => null))), incomplete: true };
}

export async function createAvatarRig(sex: Sex, asked: readonly ClothId[] = [], look: FaceLook = {}, wingsId?: WingId, faceId?: FaceId): Promise<AvatarRig> {
  const started = Date.now();
  reportStage('rig:files');
  const files = AVATAR_FILES[sex];
  // whoever wears a top wears no visible straps (what cannot be fetched is replaced by a top too)
  const skin = files.under && asked.some((id) => slotOf(id) === 'top') ? files.under : files;
  const [bodyGltf, , base, normal, mr, headFiles, wingFiles, outfit] = await Promise.all([
    bytesOnce(files.body).then(parseGlb),
    bytesOnce(CLIPS_FILE),
    loadTexture(skin.base, true),
    loadTexture(skin.normal, false),
    loadTexture(skin.mr, false),
    loadHead(sex, faceId),
    // wings that cannot be loaded leave the avatar without them; the body is never lost for them
    wingsId ? loadWings(wingsId).catch(() => null) : Promise.resolve(null),
    loadOutfit(asked),
  ]);
  const { ids: worn, files: garmentFiles } = outfit;
  // Skin, cloth and wings may be halved on a weak phone, the face never.
  for (const t of [base, normal, mr]) large(t);
  reportStage('rig:parsed');

  const root = new THREE.Group();
  root.name = 'AvatarRoot';
  const model = bodyGltf.scene;
  const scale = AVATAR_HEIGHT_CM[sex] / 100 / SOURCE_HEIGHT_M;
  model.scale.setScalar(scale);
  root.add(model);

  const bodyMesh = skinnedMeshOf(model);
  if (!bodyMesh) throw new Error('avatar has no skinned mesh');
  bodyMesh.frustumCulled = false;
  // metalness and roughness come from one picture (glTF: roughness in green, metalness in blue); the factors multiply it; the vertex colours are the soft shade of the hollows
  const bodyMaterial = new THREE.MeshStandardMaterial({ map: base, normalMap: normal, normalScale: new THREE.Vector2(0.3, 0.3), metalnessMap: mr, roughnessMap: mr, metalness: 1, roughness: 1, vertexColors: true });
  // the body and the head share one skin tone; the face settings set it
  const skinTone = { value: new THREE.Vector3(1, 1, 1) };
  bodyMaterial.onBeforeCompile = (shader) => shadeSkin(shader, skinTone);
  bodyMaterial.customProgramCacheKey = () => 'avatar-body';
  bodyMesh.material = bodyMaterial;
  const masks: BodyMask[] = [];

  // ---- the head: a mesh of its own, bound to the body's skeleton like a garment; below the jaw it slips under the body's neck
  const headMaterial = createHeadMaterial(faceId === 'male_stubble');
  (headFiles.source.material as THREE.Material).dispose();
  const headMesh = new THREE.SkinnedMesh(headFiles.source.geometry, headMaterial);
  headMesh.name = `Head:${faceId ?? sex}`;
  headMesh.frustumCulled = false;
  (bodyMesh.parent ?? model).add(headMesh);
  headMesh.bind(bodyMesh.skeleton, bodyMesh.bindMatrix);
  const face = createFaceController(sex, headMesh, headMaterial, headFiles, skinTone);
  const hairWorn = asked.find((id) => slotOf(id) === 'hair');
  const ownHair = hairWorn ? hairColorOf(hairWorn) : undefined;
  let beard: BeardHandle | null = null;
  let glasses: GlassesHandle | null = null;
  const seen = { look: '', beard: '', glasses: '', shape: '' };
  /** Everything of the look: the face itself, the hair on it and the glasses; each part is built again only when it changed. */
  const wear = (asIs: FaceLook) => {
    const next = seenExtras(asIs, asked);
    const key = faceLookKey(next);
    if (key === seen.look) return;
    seen.look = key;
    const beardColor = beardColorOf(next, ownHair);
    face.apply({ ...next, beardColor });
    const shape = faceDeform(next).join(',');
    const style = `${next.beard ?? ''}|${next.mustache ?? ''}`;
    if (style !== seen.beard) {
      beard?.dispose();
      beard = sex === 'male' ? createBeard(headMesh, face.skin, headFiles.lm, next) : null;
      if (beard) {
        headMesh.parent!.add(beard.mesh);
        beard.mesh.bind(headMesh.skeleton, headMesh.bindMatrix);
      }
    } else if (shape !== seen.shape) beard?.follow();
    if (beard) setHairColor(beard.uniforms, beardColor);
    const frames = `${next.glasses ?? ''}|${next.frameColor ?? ''}|${next.lensColor ?? ''}`;
    if (frames !== seen.glasses || (glasses && shape !== seen.shape)) {
      glasses?.dispose();
      glasses = createGlasses(headMesh, face.skin, headFiles.lm, next);
    }
    Object.assign(seen, { beard: style, glasses: frames, shape });
  };
  wear(look);
  const blinker = createBlinker();
  const moveFace = createFaceMover();
  let talking = false;
  let wanted: Expression | null = null;
  let distant = false;

  // ---- the garments: each its own geometry (joint indexes are those of the body's skin: same 52 joints, same order), bound to the
  // BODY's skeleton, so the animation that moves the body moves them (checked by `__tests__/avatars.test.ts`).
  const garments: THREE.SkinnedMesh[] = [];
  const capes: CapeMotion[] = [];
  let hair: { uniforms: HairUniforms; motion: HairMotion | null; own: HairColorId } | null = null;
  const colourHair = (look: FaceLook) => {
    if (hair) setHairColor(hair.uniforms, look.hairColor ?? hair.own);
  };
  // every picture of this figure, the skin and the wings too: one that is forgotten here keeps each closed 3D view in memory (three.js listens on it)
  const pictures: THREE.Texture[] = [base, normal, mr, ...headFiles.own, ...(wingFiles ? [wingFiles.base, wingFiles.normal, wingFiles.mr] : [])];
  // the hem of the trousers worn (the slots come in order: the bottom before the shoes)
  let hem: number | null = null;
  // the inside of the garment worn above: a top for the trousers, trousers for the shoes (`tuck.ts`)
  let over: (Tube | null)[] = [];
  let topSkin: Skin | null = null;
  let waist: { top: Tube; rim: Float32Array } | null = null;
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
    const material = new THREE.MeshStandardMaterial({
      map: files.base,
      normalMap: files.normal,
      normalScale: new THREE.Vector2(0.7, 0.7), // soft folds, no hard lines
      roughness: look.roughness,
      metalness: look.metalness,
      side: THREE.DoubleSide,
      // cut out, not blended: no sorting between hair cards, and the depth buffer stays right
      ...(files.alpha ? { alphaMap: files.alpha, alphaTest: look.alphaTest ?? 0.4 } : null),
    });
    const surface = src.geometry.getAttribute('_surface');
    const strands = src.geometry.getAttribute('_hair') ? newHairUniforms() : undefined;
    const cape = surface && hasCape(surface) ? newCapeUniforms() : undefined;
    if (strands) shadeHair(material, strands);
    else shadeCloth(material, !!surface, cape, !cape && !surface && capes.length > 0 && slotOf(worn[i]!) === 'hair');
    const mesh = new THREE.SkinnedMesh(src.geometry, material);
    const slot = slotOf(worn[i]!);
    const corners = src.geometry.getAttribute('position');
    const skinned: Skin = { joints: src.geometry.getAttribute('skinIndex').array as Skin['joints'], weights: src.geometry.getAttribute('skinWeight').array as Skin['weights'] };
    // before it is drawn in: a corner and the one above it are found by their places
    if (slot === 'bottom' && over[0] && topSkin) moveWith(corners.array, skinned, over[0], topSkin);
    if (slot === 'bottom' || slot === 'shoes') {
      for (const tube of over) {
        const left = tube && src.geometry.index ? tuckUnder(corners.array as Float32Array, src.geometry.index.array as Uint16Array | Uint32Array, tube) : null;
        if (left) src.geometry.setIndex(new THREE.BufferAttribute(left, 1));
      }
    }
    if (slot === 'top') {
      over = [tubeOf(corners.array, 'trunk', src.geometry.index?.array)];
      topSkin = skinned;
    }
    if (slot === 'bottom' && over[0]) waist = { top: over[0], rim: rimOf(corners.array, over[0]) };
    if (slot === 'bottom') over = look.hem !== undefined ? [tubeOf(corners.array, 'left', src.geometry.index?.array), tubeOf(corners.array, 'right', src.geometry.index?.array)] : [];
    if (look.hem !== undefined) hem = look.hem;
    if (hem !== null && slot === 'shoes' && src.geometry.index) {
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
    if (strands) hair = { uniforms: strands, motion: createHairMotion(mesh, root, strands), own: hairColorOf(worn[i]!) };
    if (cape) {
      const motion = createCapeMotion(mesh, root, cape);
      if (motion) capes.push(motion);
    }
    const mask = readBodyMask(src.userData) ?? readBodyMask(src.parent?.userData);
    if (mask) masks.push(mask);
    const below = files.under && skinnedMeshOf(files.under.gltf.scene);
    if (files.under && below) {
      const { base: map, normal: normalMap } = files.under;
      for (const t of [map, normalMap]) {
        pictures.push(t);
        if (t.wrapS === THREE.RepeatWrapping && t.wrapT === THREE.RepeatWrapping) continue;
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
        t.needsUpdate = true;
      }
      const lookBelow = readGarmentLook(below.userData) ?? readGarmentLook(below.parent?.userData) ?? DEFAULT_GARMENT_LOOK;
      const uniforms = newHairUniforms();
      const hairMaterial = new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(0.7, 0.7), roughness: lookBelow.roughness, metalness: lookBelow.metalness, side: THREE.DoubleSide });
      shadeHair(hairMaterial, uniforms);
      (below.material as THREE.Material).dispose();
      const locks = new THREE.SkinnedMesh(below.geometry, hairMaterial);
      locks.name = `Under:${worn[i]}`;
      locks.frustumCulled = false;
      locks.renderOrder = i + 1;
      (bodyMesh.parent ?? model).add(locks);
      locks.bind(bodyMesh.skeleton, bodyMesh.bindMatrix);
      garments.push(locks);
      hair = { uniforms, motion: createHairMotion(locks, root, uniforms), own: hairColorOf(worn[i]!) };
      const hides = readBodyMask(below.userData) ?? readBodyMask(below.parent?.userData);
      if (hides) masks.push(hides);
    }
  });
  colourHair(look);
  const releasePictures = holdTextures(pictures);
  // the skin under the garments is not drawn (the geometries are this rig's own: every rig parses its GLBs)
  for (const [mesh, from] of [[bodyMesh, bodyMesh], [headMesh, headFiles.source]] as const) {
    const index = mesh.geometry.index;
    const source = readTriangleSource(from.userData) ?? readTriangleSource(from.parent?.userData);
    const kept = masks.length && index ? maskBodyIndexAll(index.array as Uint16Array | Uint32Array, masks, source) : null;
    if (kept) mesh.geometry.setIndex(new THREE.BufferAttribute(kept, 1));
    const skin = waist as { top: Tube; rim: Float32Array } | null; // set in the callback above, which the compiler does not see
    const drawn = mesh.geometry.index;
    const left = skin && drawn && mesh === bodyMesh ? skinAtHem(mesh.geometry.getAttribute('position').array, drawn.array as Uint16Array | Uint32Array, skin.top, skin.rim) : null;
    if (left) mesh.geometry.setIndex(new THREE.BufferAttribute(left, 1));
  }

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
  const hands: { left: THREE.Object3D | null; right: THREE.Object3D | null; neck: THREE.Object3D | null } = { left: null, right: null, neck: null };
  model.traverse((n) => {
    if (!headBone && /Head$/.test(n.name)) headBone = n;
    if (/LeftHand$/.test(n.name)) hands.left = n;
    if (/RightHand$/.test(n.name)) hands.right = n;
    if (/Neck$/.test(n.name)) hands.neck = n;
  });
  let lookYaw = 0;
  let looksTo = 0;
  const lm = FACE_LANDMARKS[sex];
  const eyeAboveHead = (lm.head.eyeY - lm.head.jointY) * scale;
  let clips = await clipsOnce(sex, hips?.position.y ?? 0);
  let pairs: ReadonlyMap<string, THREE.AnimationClip> | null = null;
  let fetching: Promise<void> | null = null;
  const fetchPairs = (): Promise<void> => {
    fetching ??= pairsOnce(sex).then(
      (p) => {
        pairs = p;
      },
      () => {
        setTimeout(() => { fetching = null; }, 4000); // asked again a little later, not with every picture
      },
    );
    return fetching;
  };

  quickPose(root, bodyMesh);

  const mixer = new THREE.AnimationMixer(root);
  let action: THREE.AnimationAction | null = null;
  let currentClip = '';
  /** How much of each clip is seen. Every change starts from what is on the screen, also one in the middle of another change: nothing jumps. */
  const shares = new Map<THREE.AnimationAction, number>();

  const rig: AvatarRig = {
    sex,
    incomplete: outfit.incomplete,
    key: rigKeyOfWorn(sex, asked, wingsId, faceId), // what was asked for, even if a garment, the wings or the face could not load: the world compares it with the config and must not rebuild for ever
    root,
    play(clip) {
      if (clip === currentClip) return true;
      const c = clips.get(clip) ?? pairs?.get(clip);
      if (!c) {
        if (isPairClip(clip) && !pairs) {
          void fetchPairs();
          return false;
        }
        return true;
      }
      const next = mixer.clipAction(c);
      if (!shares.has(next)) {
        // a walk becomes a run in the middle of the step (both clips begin with the same foot, `STEP_CLIPS`)
        const step = action && STEP_CLIPS.has(clip) && STEP_CLIPS.has(currentClip) ? action.time / action.getClip().duration : 0;
        next.reset();
        next.setLoop(THREE.LoopRepeat, Infinity);
        next.play();
        next.time = step * c.duration;
        shares.set(next, action ? 0 : 1);
      }
      next.timeScale = 1;
      action = next;
      currentClip = clip;
      wings?.setMotion(wingMotionFor(clip));
      return true;
    },
    seek(seconds) {
      if (!action) return;
      action.timeScale = 0;
      action.time = Math.max(0, Math.min(action.getClip().duration - 1e-3, seconds));
    },
    cut() {
      for (const a of [...shares.keys()]) {
        if (a === action) continue;
        a.stop();
        shares.delete(a);
      }
      if (!action) return;
      shares.set(action, 1);
      action.setEffectiveWeight(1);
    },
    async ready(clip) {
      if (!clips.has(clip)) await fetchPairs();
      return (clips.get(clip) ?? pairs?.get(clip))?.duration ?? 0;
    },
    pace(rate) {
      if (action) action.timeScale = rate;
    },
    applyLook(next) {
      wear(next);
      colourHair(next);
    },
    mood(e) {
      wanted = e;
    },
    talk(on) {
      talking = on;
    },
    afar(on) {
      // its picture is painted now: with open eyes, not in the middle of a blink
      if (on && !distant) face.blink(0);
      distant = on;
    },
    async learn(file) {
      const gltf = await parseGlb(await bytesOnce(file));
      clips = new Map([...clips, ...clipsFor(sex, gltf, hips?.position.y ?? 0)]);
    },
    look(yaw) {
      looksTo = Math.max(-1.1, Math.min(1.1, yaw));
    },
    hand(side, out) {
      const bone = hands[side];
      if (!bone) return false;
      bone.updateWorldMatrix(true, false);
      bone.getWorldPosition(out);
      return true;
    },
    clip: (name) => clips.get(name) ?? null,
    update(dt, time) {
      if (action && shares.size > 1) {
        let sum = 0;
        for (const [a, was] of shares) {
          const share = was + ((a === action ? 1 : 0) - was) * (1 - Math.exp(-GLIDE * dt));
          if (a !== action && share < 0.01) {
            a.stop();
            shares.delete(a);
          } else {
            shares.set(a, share);
            sum += share;
          }
        }
        const steps = STEP_CLIPS.has(currentClip);
        for (const [a, share] of shares) {
          a.setEffectiveWeight(shares.size === 1 ? 1 : share / sum);
          if (steps && a !== action && STEP_CLIPS.has(a.getClip().name)) a.time = (action.time / action.getClip().duration) * a.getClip().duration;
        }
      }
      mixer.update(dt);
      if (!distant) face.express(moveFace(wanted ?? expressionOf(currentClip, sex, time, talking), dt));
      lookYaw += (looksTo - lookYaw) * (1 - Math.exp(-5 * dt));
      if (Math.abs(lookYaw) > 0.002) {
        // the clips have just written both bones, so the turn is added afresh every picture
        const head = headBone as THREE.Object3D | null;
        hands.neck?.rotateY(lookYaw * 0.4);
        head?.rotateY(lookYaw * (hands.neck ? 0.6 : 1));
      }
      if (!distant) face.blink(blinker(dt));
      wings?.update(time);
      for (const cape of capes) cape.update(dt, time);
      if (!distant) hair?.motion?.update(dt);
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
      return { loadMs: Date.now() - started, triangles: garments.reduce((n, g) => n + triangles(g), triangles(bodyMesh) + triangles(headMesh)) + wingTriangles, heightCm: AVATAR_HEIGHT_CM[sex] };
    },
    dispose() {
      mixer.stopAllAction();
      wings?.dispose();
      bodyMesh.geometry.dispose();
      bodyMaterial.dispose();
      beard?.dispose();
      glasses?.dispose();
      headMesh.geometry.dispose();
      headMaterial.dispose();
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
export function createRigFor(config: Pick<AvatarCreatorConfig, 'sex' | ClothSlot | 'wings' | 'faceId'> & FaceLook): Promise<AvatarRig> {
  return createAvatarRig(config.sex, wornClothes(config), config, config.wings, config.faceId);
}
