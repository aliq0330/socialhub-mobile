import * as THREE from 'three';

import { EXPRESSIONS, blinkWeight, isExpressionId, talkWeights } from '../engine/expressions';
import { applyShapes, decodeShapes, followBody, inflateRestPositions, jointOffsets, tuckRestPositions, targetWeights, visibleTriangles, type DecodedShape, type TargetWeights } from '../engine/morphEngine';
import type { AvatarCreatorConfig, CreatorManifest, ManifestMaterial, PartId, Sex } from '../engine/types';
import { BROW_NONE } from '../engine/config';
import { BEARD_SHADE, SCALP_SHADE, SCALP_SHADE_HAIR, freckleRegion, irisScale, scalpMask } from '../engine/skinDetails';
import { BOTTOM_INFLATE_M, CLOTH_LAYER, TUCK_KEEP, bottomWaistShows, TUCK_RINGS, clothLayer, dilateMask, coverMaskFor, hiddenBodyMask, tuckMaskFor, underwearVisible, visibleItemTriangles, wornItems } from '../engine/wardrobe';
import { loadTexture, parseGlb, readBytes } from './files';
import { installIrisScale, installSkinDetails } from './shaderDetails';
import { CREATOR_FILES } from './generatedAssets';
import { reportStage } from './stage';

/**
 * The live 3D character of the creator: the base model, its shape morphs, bones, wardrobe items, materials, expressions and
 * clips. `apply(config)` makes the 3D model match a creator config; only what changed is redone.
 *
 * STATUS: rendered in a desktop browser (headless Chromium, software WebGL); never run on a phone (Expo Go / expo-gl).
 */

interface PartState {
  meshes: THREE.SkinnedMesh[];
  position: THREE.BufferAttribute;
  normal: THREE.BufferAttribute | null;
  basePositions: Float32Array;
  baseNormals: Float32Array | null;
  shapes: DecodedShape[];
}

interface ItemState {
  meshes: THREE.SkinnedMesh[];
  /** Original triangle list of each mesh (before hiding what an outer garment covers). */
  indices: Uint32Array[];
  position: THREE.BufferAttribute;
  /** Rest shape the item follows the body from: `restPositions`, or a tucked copy of it while a bottom is worn. */
  basePositions: Float32Array;
  /** The item's rest shape as baked. */
  restPositions: Float32Array;
  /** Bottoms only: the rest shape lifted off the skin (`inflateRestPositions`), made on first use. */
  inflated?: Float32Array;
  bindIndex: Uint16Array;
  bindWeight: Float32Array;
}

export interface CreatorStats {
  loadMs: number;
  triangles: number;
  heightCm: number;
  items: number;
  missingTextures: number;
}

export interface AvatarRig {
  readonly sex: Sex;
  /** `classic`: the MakeHuman creator model (looks saved before the stylized avatars); `stylized`: the app's own man and woman. */
  readonly kind: 'classic' | 'stylized';
  /** The bake manifest (classic rigs only). */
  readonly manifest?: CreatorManifest;
  readonly root: THREE.Group;
  /** Matches the model to the config. Resolves when every item and picture it needs is loaded. */
  apply(config: AvatarCreatorConfig): Promise<void>;
  play(clip: string): void;
  /** Per frame: animation, blinking, talking. */
  update(dt: number, time: number): void;
  /** Current measured height in metres (top of the head to the soles). */
  height(): number;
  /** Where the hips are in the model's own space (metres, before the model is moved or turned), in the pose of the last `update`. Null without a skeleton. */
  hipsLocal(): { x: number; y: number; z: number } | null;
  stats(): CreatorStats;
  dispose(): void;
}

const tmp = new THREE.Vector3();

/**
 * Depth priority per slot (polygon offset): inside the last millimetres where two surfaces meet, the outer one is drawn. The
 * big overlaps are removed geometrically (`coverMaskFor` / `visibleItemTriangles`).
 */
const OFFSET_LAYER: Readonly<Record<string, number>> = { ...CLOTH_LAYER, hair: 0, beard: 0, necklace: 6, wrist: 6, ring: 6, earrings: 6, glasses: 6, hat: 7 };
const LAYER_UNITS = 1000;

function sharedAttr(meshes: THREE.SkinnedMesh[], name: string): THREE.BufferAttribute | null {
  const a = meshes[0]?.geometry.getAttribute(name);
  return a && (a as THREE.BufferAttribute).isBufferAttribute ? (a as THREE.BufferAttribute) : null;
}

function collectMeshes(root: THREE.Object3D, name: string): THREE.SkinnedMesh[] {
  const node = root.getObjectByName(name);
  const out: THREE.SkinnedMesh[] = [];
  node?.traverse((n) => {
    if ((n as THREE.SkinnedMesh).isSkinnedMesh) out.push(n as THREE.SkinnedMesh);
  });
  return out;
}

function makeMaterial(entry: ManifestMaterial | undefined): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: entry?.roughness ?? 0.8, metalness: entry?.metalness ?? 0 });
  if (entry) {
    m.name = entry.name;
    m.color.setRGB(entry.color[0], entry.color[1], entry.color[2], THREE.SRGBColorSpace);
    m.side = entry.doubleSided ? THREE.DoubleSide : THREE.FrontSide;
    if (entry.alphaMode === 'MASK') m.alphaTest = entry.alphaCutoff;
    if (entry.alphaMode === 'BLEND') {
      m.transparent = true;
      m.depthWrite = false;
      m.opacity = entry.color[3];
    }
    if (entry.tintable) {
      // hair cards and brows: cut-out instead of blending, so they sort correctly
      m.transparent = false;
      m.depthWrite = true;
      m.alphaTest = 0.35;
      // with MSAA the cut-out edge is smoothed over the samples instead of a hard pixel step
      m.alphaToCoverage = true;
    }
  }
  return m;
}

/**
 * File bytes and decoded morph deltas are the same for every avatar of one sex: read and decode them once (a 3D room shows several
 * avatars). The parsed scene is not shared: each avatar changes its own copy.
 */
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
const sharedShapes = new Map<Sex, Promise<Map<PartId, DecodedShape[]>>>();
function shapesOnce(sex: Sex): Promise<Map<PartId, DecodedShape[]>> {
  let p = sharedShapes.get(sex);
  if (!p) {
    const files = CREATOR_FILES[sex];
    p = bytesOnce(files.shapes).then((bytes) => decodeShapes(bytes, files.manifest.shapes.entries) as Map<PartId, DecodedShape[]>);
    sharedShapes.set(sex, p);
    p.catch(() => sharedShapes.delete(sex));
  }
  return p;
}

export async function createAvatarRig(sex: Sex): Promise<AvatarRig> {
  const started = Date.now();
  reportStage('rig:files');
  const files = CREATOR_FILES[sex];
  const manifest = files.manifest;
  const [baseGltf, animGltf, decoded] = await Promise.all([bytesOnce(files.base).then(parseGlb), bytesOnce(files.anims).then(parseGlb), shapesOnce(sex)]);
  reportStage('rig:parsed');
  const root = new THREE.Group();
  root.name = 'AvatarCreatorRoot';
  const model = baseGltf.scene;
  root.add(model);

  // one skeleton for every mesh (body parts and wardrobe items share the bone order, checked at bake time)
  let skeleton: THREE.Skeleton | null = null;
  model.traverse((n) => {
    const m = n as THREE.SkinnedMesh;
    if (m.isSkinnedMesh && !skeleton) skeleton = m.skeleton;
  });
  if (!skeleton) throw new Error('base model has no skeleton');
  const sk: THREE.Skeleton = skeleton;
  const bones = new Map<string, THREE.Bone>();
  for (const b of sk.bones) bones.set(b.name, b);
  const rest = new Map<string, { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 }>();
  for (const b of sk.bones) rest.set(b.name, { p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() });
  const hips = bones.get('Hips');
  const hipsRestY = hips ? hips.position.y : 1;

  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const materialFor = (key: string) => {
    let m = materials.get(key);
    if (!m) {
      m = makeMaterial(manifest.materials[key]);
      materials.set(key, m);
    }
    return m;
  };

  const parts = new Map<PartId, PartState>();
  const bodyIndex = new Map<THREE.SkinnedMesh, THREE.BufferAttribute>();
  for (const part of Object.keys(manifest.parts) as PartId[]) {
    const meshes = collectMeshes(model, part);
    const position = sharedAttr(meshes, 'position');
    if (!meshes.length || !position) continue;
    const normal = sharedAttr(meshes, 'normal');
    for (const m of meshes) {
      m.bind(sk, m.bindMatrix);
      m.frustumCulled = false;
      const key = (m.material as THREE.Material).name;
      m.material = materialFor(key);
      if (part === 'body' && m.geometry.index) bodyIndex.set(m, m.geometry.index.clone());
    }
    parts.set(part, {
      meshes,
      position,
      normal,
      basePositions: new Float32Array(position.array as Float32Array),
      baseNormals: normal ? new Float32Array(normal.array as Float32Array) : null,
      shapes: decoded.get(part) ?? [],
    });
  }

  // eyes: left and right eyeball get their own material (separate eye colours)
  const eyeMats = [materialFor('Eyes'), materialFor('Eyes').clone()] as const;
  for (const m of parts.get('eyes')?.meshes ?? []) {
    const g = m.geometry;
    const idx = g.index;
    if (!idx) continue;
    const pos = g.getAttribute('position');
    const left: number[] = [];
    const right: number[] = [];
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i);
      const x = pos.getX(a) + pos.getX(idx.getX(i + 1)) + pos.getX(idx.getX(i + 2));
      (x > 0 ? left : right).push(a, idx.getX(i + 1), idx.getX(i + 2));
    }
    g.setIndex([...left, ...right]);
    g.clearGroups();
    g.addGroup(0, left.length, 0);
    g.addGroup(left.length, right.length, 1);
    m.material = [eyeMats[0], eyeMats[1]];
  }

  // skin details (freckles, moles, scalp shade) and iris size: shader terms, see shaderDetails.ts
  const skinDetails = installSkinDetails(materialFor('Skin'));
  const irisScales = [installIrisScale(eyeMats[0]), installIrisScale(eyeMats[1])] as const;
  const bodyPart = parts.get('body');
  let scalpAttr: THREE.BufferAttribute | null = null;
  let beardAttr: THREE.BufferAttribute | null = null;
  if (bodyPart) {
    const count = bodyPart.basePositions.length / 3;
    const freckleAttr = new THREE.BufferAttribute(freckleRegion(bodyPart.basePositions, manifest.baseHeight), 1);
    scalpAttr = new THREE.BufferAttribute(new Float32Array(count), 1);
    beardAttr = new THREE.BufferAttribute(new Float32Array(count), 1);
    for (const m of bodyPart.meshes) {
      m.geometry.setAttribute('freckleMask', freckleAttr);
      m.geometry.setAttribute('scalpMask', scalpAttr);
      m.geometry.setAttribute('beardMask', beardAttr);
    }
  }

  const clips = new Map<string, THREE.AnimationClip>();
  const clipHasHips = new Set<string>();
  for (const c of animGltf.animations) {
    c.tracks = c.tracks.filter((t) => !t.name.endsWith('.morphTargetInfluences'));
    clips.set(c.name, c);
    if (c.tracks.some((t) => t.name === 'Hips.position')) clipHasHips.add(c.name);
  }
  const mixer = new THREE.AnimationMixer(root);
  let action: THREE.AnimationAction | null = null;
  let currentClip = '';

  const items = new Map<string, ItemState>();
  const itemLoads = new Map<string, Promise<ItemState | null>>();
  let missingTextures = 0;

  const loadItem = (id: string): Promise<ItemState | null> => {
    let p = itemLoads.get(id);
    if (p) return p;
    p = (async () => {
      const mod = files.items[id];
      if (mod === undefined) return null;
      const gltf = await parseGlb(await readBytes(mod));
      const meshes: THREE.SkinnedMesh[] = [];
      gltf.scene.traverse((n) => {
        if ((n as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(n as THREE.SkinnedMesh);
      });
      const position = sharedAttr(meshes, 'position');
      const bi = meshes[0]?.geometry.getAttribute('_bindidx') as THREE.BufferAttribute | undefined;
      const bw = meshes[0]?.geometry.getAttribute('_bindw') as THREE.BufferAttribute | undefined;
      if (!position || !bi || !bw) throw new Error(`item ${id} is incomplete`);
      const bindWeight = new Float32Array(bw.count * 4);
      for (let i = 0; i < bw.count; i++) for (let k = 0; k < 4; k++) bindWeight[i * 4 + k] = bw.getComponent(i, k);
      const state: ItemState = {
        meshes,
        indices: meshes.map((m) => new Uint32Array(m.geometry.index ? (m.geometry.index.array as ArrayLike<number>) : [])),
        position,
        basePositions: new Float32Array(position.array as Float32Array),
        restPositions: new Float32Array(position.array as Float32Array),
        bindIndex: new Uint16Array(bi.array as Uint16Array),
        bindWeight,
      };

      for (const m of meshes) {
        m.geometry.deleteAttribute('_bindidx');
        m.geometry.deleteAttribute('_bindw');
        m.removeFromParent();
        m.position.set(0, 0, 0);
        m.quaternion.identity();
        m.scale.set(1, 1, 1);
        m.bind(sk, new THREE.Matrix4());
        m.frustumCulled = false;
        const mat = materialFor((m.material as THREE.Material).name);
        const layer = clothLayer(id, manifest) ?? OFFSET_LAYER[manifest.items[id]?.slot ?? ''] ?? 0;
        if (layer) {
          mat.polygonOffset = true;
          mat.polygonOffsetFactor = -layer;
          mat.polygonOffsetUnits = -layer * LAYER_UNITS;
        }
        m.material = mat;
        m.visible = false;
        model.add(m);
      }
      items.set(id, state);
      return state;
    })().catch((e: unknown) => {
      itemLoads.delete(id);
      throw e;
    });
    itemLoads.set(id, p);
    return p;
  };

  const textureFor = async (file: string | null | undefined): Promise<THREE.Texture | null> => {
    if (!file) return null;
    const mod = files.textures[file];
    if (mod === undefined) return null;
    try {
      return await loadTexture(mod);
    } catch {
      missingTextures += 1;
      return null;
    }
  };

  const setMap = async (mat: THREE.MeshStandardMaterial, file: string | null | undefined) => {
    const tex = await textureFor(file);
    if (mat.map !== tex) {
      mat.map = tex;
      mat.needsUpdate = true;
    }
  };

  // ---- shape state
  let lastShapeKey = '';
  let lastWornKey = '';
  let weights: TargetWeights = new Map();
  let shown: string[] = [];
  let measuredHeight = manifest.baseHeight;
  let hipsRatio = 1;

  const followItems = (ids: readonly string[]) => {
    const body = parts.get('body');
    if (!body) return;
    const now = body.position.array as Float32Array;
    for (const id of ids) {
      const it = items.get(id);
      if (!it) continue;
      followBody(it.basePositions, it.bindIndex, it.bindWeight, body.basePositions, now, it.position.array as Float32Array);
      it.position.needsUpdate = true;
    }
  };

  const recomputeBones = () => {
    const offsets = jointOffsets(weights, manifest);
    for (const [name, b] of bones) {
      const r = rest.get(name)!;
      const o = offsets.get(name);
      b.position.copy(r.p);
      if (o) b.position.add(tmp.set(o[0], o[1], o[2]));
      b.quaternion.copy(r.q);
      b.scale.copy(r.s);
    }
    const saved = { p: root.position.clone(), q: root.quaternion.clone(), s: root.scale.clone() };
    root.position.set(0, 0, 0);
    root.quaternion.identity();
    root.scale.set(1, 1, 1);
    root.updateMatrixWorld(true);
    sk.calculateInverses();
    root.position.copy(saved.p);
    root.quaternion.copy(saved.q);
    root.scale.copy(saved.s);
    root.updateMatrixWorld(true);
    hipsRatio = hips ? hips.position.y / hipsRestY : 1;
  };

  const applyShape = (config: AvatarCreatorConfig) => {
    weights = targetWeights(config, manifest);
    for (const p of parts.values()) {
      applyShapes(p.basePositions, p.position.array as Float32Array, p.shapes, weights, p.baseNormals, p.normal ? (p.normal.array as Float32Array) : null);
      p.position.needsUpdate = true;
      if (p.normal) p.normal.needsUpdate = true;
    }
    const body = parts.get('body');
    if (body) {
      const a = body.position.array as Float32Array;
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 1; i < a.length; i += 3) {
        lo = Math.min(lo, a[i]!);
        hi = Math.max(hi, a[i]!);
      }
      measuredHeight = hi - lo;
    }
    recomputeBones();
    if (action && currentClip) action.reset().play();
  };

  let bodyTris: Uint32Array | null = null;
  /** All body triangles (before hiding), for growing masks over the body mesh. */
  const bodyTriangles = (): Uint32Array => {
    if (!bodyTris) {
      const all: number[] = [];
      for (const original of bodyIndex.values()) {
        const a = original.array as ArrayLike<number>;
        for (let i = 0; i < a.length; i++) all.push(a[i]!);
      }
      bodyTris = Uint32Array.from(all);
    }
    return bodyTris;
  };

  const applyWorn = async (config: AvatarCreatorConfig) => {
    const wanted = wornItems(config, manifest);
    await Promise.all(wanted.map((id) => loadItem(id).catch(() => null)));
    shown = wanted.filter((id) => items.has(id));
    for (const [id, it] of items) for (const m of it.meshes) m.visible = shown.includes(id);
    for (const id of shown) {
      const it = items.get(id)!;
      const cover = coverMaskFor(id, shown, manifest);
      const tuckCore = tuckMaskFor(id, shown, manifest);
      const tuck = tuckCore ? dilateMask(tuckCore, bodyTriangles(), TUCK_RINGS) : null;
      const body = parts.get('body');
      let rest = it.restPositions;
      if (body?.baseNormals && bottomWaistShows(id, shown, manifest)) {
        it.inflated ??= inflateRestPositions(it.restPositions, it.bindIndex, it.bindWeight, body.baseNormals, BOTTOM_INFLATE_M);
        rest = it.inflated;
      }
      it.basePositions = tuck && body ? tuckRestPositions(rest, it.bindIndex, it.bindWeight, body.basePositions, tuck, TUCK_KEEP) : rest;
      it.meshes.forEach((m, k) => {
        const original = it.indices[k]!;
        if (original.length) m.geometry.setIndex(new THREE.BufferAttribute(cover ? visibleItemTriangles(original, it.bindIndex, cover) : original, 1));
      });
    }
    const mask = hiddenBodyMask(shown, manifest);
    for (const [mesh, original] of bodyIndex) {
      mesh.geometry.setIndex(new THREE.BufferAttribute(visibleTriangles(original.array as ArrayLike<number>, mask), 1));
    }
    const under = parts.get('underwear');
    if (under) for (const m of under.meshes) m.visible = underwearVisible(config);
    const hairId = config.hair.styleId;
    const hair = hairId && SCALP_SHADE_HAIR.has(hairId) && shown.includes(hairId) ? items.get(hairId) : undefined;
    if (scalpAttr) {
      const arr = scalpAttr.array as Float32Array;
      arr.set(hair ? scalpMask(hair.bindIndex, hair.bindWeight, arr.length, bodyTriangles()) : new Float32Array(arr.length));
      scalpAttr.needsUpdate = true;
    }
    skinDetails.scalp.value = hair ? SCALP_SHADE : 0;
    const beardId = config.beard.styleId;
    const beard = beardId && shown.includes(beardId) ? items.get(beardId) : undefined;
    if (beardAttr) {
      const arr = beardAttr.array as Float32Array;
      arr.set(beard ? scalpMask(beard.bindIndex, beard.bindWeight, arr.length, bodyTriangles()) : new Float32Array(arr.length));
      beardAttr.needsUpdate = true;
    }
    skinDetails.beard.value = beard ? BEARD_SHADE : 0;
  };

  const applyLook = async (config: AvatarCreatorConfig) => {
    const a = config.appearance;
    const skin = materialFor('Skin');
    skin.color.set(a.skinTint);
    skin.roughness = 1 - 0.6 * a.skinGloss;
    skinDetails.freckles.value = a.freckles;
    skinDetails.moles.value = a.moles;
    skinDetails.scalpColor.value.set(a.hairColor);
    skinDetails.beardColor.value.set(a.beardColor);
    irisScales[0].value = irisScale(a.irisSize);
    irisScales[1].value = irisScale(a.irisSize);
    const tasks: Promise<void>[] = [setMap(skin, manifest.variants.skins[a.skinTexture] ?? manifest.materials.Skin?.texture)];
    eyeMats[0].color.set('#FFFFFF');
    eyeMats[1].color.set('#FFFFFF');
    tasks.push(setMap(eyeMats[0], manifest.variants.eyes[a.eyeColorLeft] ?? manifest.materials.Eyes?.texture));
    tasks.push(setMap(eyeMats[1], manifest.variants.eyes[a.eyeColorRight] ?? manifest.materials.Eyes?.texture));
    const brows = materialFor('Eyebrows');
    brows.color.set(a.browColor);
    const browCards = a.browStyle !== BROW_NONE;
    for (const m of parts.get('brows')?.meshes ?? []) m.visible = browCards;
    if (browCards) tasks.push(setMap(brows, manifest.variants.brows[a.browStyle] ?? manifest.materials.Eyebrows?.texture));
    for (const key of ['Skin details', 'Mouth', 'Eyelashes', 'Teeth', 'Tongue', 'Briefs']) {
      if (manifest.materials[key]) tasks.push(setMap(materialFor(key), manifest.materials[key]!.texture));
    }
    for (const id of shown) {
      const item = manifest.items[id];
      if (!item) continue;
      for (const key of item.materials) {
        const mat = materialFor(key);
        const entry = manifest.materials[key];
        if (item.slot === 'hair') mat.color.set(a.hairColor);
        else if (item.slot === 'beard') mat.color.set(a.beardColor);
        else {
          const tint = new THREE.Color(config.clothingColors[id] ?? '#FFFFFF');
          if (entry) tint.multiply(new THREE.Color().setRGB(entry.color[0], entry.color[1], entry.color[2], THREE.SRGBColorSpace));
          mat.color.copy(tint);
        }
        tasks.push(setMap(mat, entry?.texture));
      }
    }
    await Promise.all(tasks);
  };

  let expression: Record<string, number> = {};
  let talking = false;
  const faceMeshes = [...(parts.get('body')?.meshes ?? []), ...(parts.get('brows')?.meshes ?? []), ...(parts.get('lashes')?.meshes ?? []), ...(parts.get('mouth')?.meshes ?? []), ...(parts.get('eyes')?.meshes ?? [])];

  const setFace = (w: Record<string, number>) => {
    for (const m of faceMeshes) {
      const dict = m.morphTargetDictionary;
      const inf = m.morphTargetInfluences;
      if (!dict || !inf) continue;
      inf.fill(0);
      for (const [k, v] of Object.entries(w)) {
        const i = dict[k];
        if (i !== undefined) inf[i] = v;
      }
    }
  };

  const rig: AvatarRig = {
    sex,
    kind: 'classic',
    manifest,
    root,
    async apply(config) {
      const shapeKey = JSON.stringify([config.morphs, config.heightCm]);
      const wornKey = JSON.stringify([config.clothing, config.hair, config.beard]);
      if (shapeKey !== lastShapeKey) {
        reportStage('apply:shape');
        lastShapeKey = shapeKey;
        applyShape(config);
        followItems(shown);
      }
      if (wornKey !== lastWornKey) {
        reportStage('apply:worn');
        lastWornKey = wornKey;
        await applyWorn(config);
        followItems(shown);
      }
      expression = isExpressionId(config.expression) ? { ...EXPRESSIONS[config.expression] } : {};
      talking = config.expression === 'talk';
      reportStage('apply:look');
      await applyLook(config);
      reportStage('apply:done');
    },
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
    update(dt, time) {
      mixer.update(dt);
      if (hips && clipHasHips.has(currentClip) && hipsRatio !== 1) hips.position.multiplyScalar(hipsRatio);
      const w: Record<string, number> = { ...expression };
      if (talking) Object.assign(w, talkWeights(time));
      const blink = blinkWeight(time);
      if (blink > 0 && w.eyeBlinkLeft === undefined) {
        w.eyeBlinkLeft = blink;
        w.eyeBlinkRight = blink;
      }
      setFace(w);
    },
    height: () => measuredHeight,
    hipsLocal() {
      if (!hips) return null;
      root.updateMatrixWorld(true);
      hips.getWorldPosition(tmp);
      root.worldToLocal(tmp);
      return { x: tmp.x, y: tmp.y, z: tmp.z };
    },
    stats() {
      let triangles = 0;
      root.traverse((n) => {
        const m = n as THREE.Mesh;
        if (m.isMesh && m.visible && m.geometry.index) triangles += m.geometry.index.count / 3;
      });
      return { loadMs: Date.now() - started, triangles: Math.round(triangles), heightCm: Math.round(measuredHeight * 100), items: shown.length, missingTextures };
    },
    dispose() {
      mixer.stopAllAction();
      root.traverse((n) => {
        const m = n as THREE.Mesh;
        if (m.isMesh) m.geometry.dispose();
      });
      for (const m of materials.values()) m.dispose();
      eyeMats[1].dispose();
      root.removeFromParent();
    },
  };
  reportStage('rig:built');
  return rig;
}
