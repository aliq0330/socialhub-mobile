import * as THREE from 'three';

import {
  browHex,
  eyeHex,
  faceInfluence,
  hiddenBodyTriangles,
  itemColor,
  paletteHex,
  skinHex,
  stylizedData,
  visibleBodyIndex,
  wearsHat,
  wornItems,
  type StylizedItemData,
  type StylizedLook,
} from '../engine/stylized';
import { isDanceClip } from '../engine/dances';
import { defaultStylizedLook } from '../engine/stylized';
import type { AvatarCreatorConfig, Sex } from '../engine/types';
import type { AvatarRig, CreatorStats } from './avatarRig';
import { loadTexture, parseGlb, readBytes } from './files';
import { reportStage } from './stage';
import { STYLIZED_FILES } from './stylizedAssets';

/** The share of a clip's toe bend (ToeBase) that is shown: see `toeBones` in createStylizedRig. */
export const TOE_BEND_KEEP = 0.35;

/**
 * The live 3D character of a stylized avatar: one fixed skinned body (with six face morph targets), a skin / iris / brow
 * shader over its picture, and wardrobe items bound to the body's skeleton. Item colours are tints of each item's detail
 * map (R shade, G thread / accent mask, B second-colour mask). `apply(config)` makes it match `config.stylized`.
 *
 * STATUS: rendered in a desktop browser (headless Chromium, software WebGL); never run on a phone (Expo Go / expo-gl).
 */

interface ItemState {
  mesh: THREE.SkinnedMesh;
  uniforms: { tint: { value: THREE.Color }; trimC: { value: THREE.Color }; secondC: { value: THREE.Color } };
}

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
const TRIM_LIGHT = new THREE.Color(0.85, 0.85, 0.82);

/** A palette colour as a working (linear) colour. */
function colour(hex: string): THREE.Color {
  return new THREE.Color().setStyle(hex, THREE.SRGBColorSpace);
}

const BODY_FRAGMENT = `#include <map_fragment>
  vec3 shMask = texture2D(maskMap, vMapUv).rgb;
  vec4 shBrow = texture2D(browMap, vMapUv);
  diffuseColor.rgb *= mix(vec3(1.0), skinTint, shMask.r);
  float shLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.rgb = mix(diffuseColor.rgb, irisColor * (shLum / irisLum), shMask.g);
  float shB = clamp(dot(shBrow, browSel), 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, browColor, shB * 0.95);`;

const ITEM_FRAGMENT = `vec4 shDetail = texture2D(map, vMapUv);
  float shShade = shDetail.r * 1.25 / 0.8;
  vec3 shCol = mix(tint, secondC, shDetail.b);
  shCol = mix(shCol, trimC, shDetail.g);
  diffuseColor.rgb *= shCol * shShade;`;

export async function createStylizedRig(sex: Sex): Promise<AvatarRig> {
  const started = Date.now();
  reportStage('rig:files');
  const files = STYLIZED_FILES[sex];
  const data = stylizedData(sex);
  const [bodyGltf, animGltf, skinTex, maskTex, browTex] = await Promise.all([
    bytesOnce(files.body).then(parseGlb),
    bytesOnce(files.anims).then(parseGlb),
    loadTexture(files.skin, true),
    loadTexture(files.mask, false),
    loadTexture(files.brows, false),
  ]);
  reportStage('rig:parsed');
  const root = new THREE.Group();
  root.name = 'StylizedAvatarRoot';
  const model = bodyGltf.scene;
  root.add(model);

  let body: THREE.SkinnedMesh | null = null;
  model.traverse((n) => {
    const m = n as THREE.SkinnedMesh;
    if (m.isSkinnedMesh && !body) body = m;
  });
  if (!body) throw new Error('stylized body has no skinned mesh');
  const bodyMesh: THREE.SkinnedMesh = body;
  bodyMesh.frustumCulled = false;
  const skeleton = bodyMesh.skeleton;
  const hips = skeleton.bones.find((b) => b.name === 'Hips') ?? null;
  const hipsRatio = data.body.clipHipsY > 0 ? data.body.hipsRestY / data.body.clipHipsY : 1;
  // The clips bend the toes at the ball of the foot as far as a bare foot goes (dances: up to about 60 degrees). A shoe's sole bends far
  // less, and at the full angle the shoe's toe box (and the foot's front) folds over like a hinge. Only part of the bend is kept.
  const toeBones = skeleton.bones
    .filter((b) => b.name === 'LeftToeBase' || b.name === 'RightToeBase')
    .map((bone) => ({ bone, rest: bone.quaternion.clone() }));
  const fullIndex = bodyMesh.geometry.index ? Uint32Array.from(bodyMesh.geometry.index.array as ArrayLike<number>) : new Uint32Array(0);

  // ---- the skin shader
  const base = new THREE.Color().setRGB(data.body.skinBase[0]!, data.body.skinBase[1]!, data.body.skinBase[2]!, THREE.SRGBColorSpace);
  const bodyUniforms = {
    skinTint: { value: new THREE.Color(1, 1, 1) },
    irisColor: { value: new THREE.Color(1, 1, 1) },
    browColor: { value: new THREE.Color(0.08, 0.05, 0.035) },
    browSel: { value: new THREE.Vector4(0, 1, 0, 0) },
    maskMap: { value: maskTex },
    browMap: { value: browTex },
    irisLum: { value: data.body.irisBaseLum },
  };
  const skinMat = new THREE.MeshStandardMaterial({ map: skinTex, roughness: 0.75, metalness: 0 });
  skinMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, bodyUniforms);
    sh.fragmentShader =
      'uniform vec3 skinTint;\nuniform vec3 irisColor;\nuniform vec3 browColor;\nuniform vec4 browSel;\nuniform sampler2D maskMap;\nuniform sampler2D browMap;\nuniform float irisLum;\n' +
      sh.fragmentShader.replace('#include <map_fragment>', BODY_FRAGMENT);
  };
  bodyMesh.material = skinMat;

  // ---- clips (the creator's clips: same skeleton; the root height is scaled to this body)
  const clips = new Map<string, THREE.AnimationClip>();
  const clipHasHips = new Set<string>();
  const addClips = (list: readonly THREE.AnimationClip[]) => {
    for (const c of list) {
      c.tracks = c.tracks.filter((t) => !t.name.endsWith('.morphTargetInfluences'));
      clips.set(c.name, c);
      if (c.tracks.some((t) => t.name === 'Hips.position')) clipHasHips.add(c.name);
    }
  };
  addClips(animGltf.animations);
  // the dances are a second file, read the first time a dance is played
  let dancesLoad: Promise<void> | null = null;
  let disposed = false;
  let wantedClip = '';
  const loadDances = (): Promise<void> => {
    if (!dancesLoad) {
      dancesLoad = bytesOnce(files.dances)
        .then(parseGlb)
        .then((g) => addClips(g.animations))
        .catch((e: unknown) => {
          dancesLoad = null;
          throw e;
        });
    }
    return dancesLoad;
  };
  const mixer = new THREE.AnimationMixer(root);
  let action: THREE.AnimationAction | null = null;
  let currentClip = '';

  // ---- items
  const items = new Map<string, ItemState>();
  const loads = new Map<string, Promise<ItemState | null>>();
  let missingTextures = 0;

  const loadItem = (item: StylizedItemData): Promise<ItemState | null> => {
    let p = loads.get(item.id);
    if (p) return p;
    p = (async () => {
      const f = files.items[item.id];
      if (!f) return null;
      const [gltf, detail, normal] = await Promise.all([
        bytesOnce(f.glb).then(parseGlb),
        loadTexture(f.detail, false),
        loadTexture(f.normal, false).catch(() => {
          missingTextures += 1;
          return null;
        }),
      ]);
      let mesh: THREE.SkinnedMesh | null = null;
      gltf.scene.traverse((n) => {
        const m = n as THREE.SkinnedMesh;
        if (m.isSkinnedMesh && !mesh) mesh = m;
      });
      if (!mesh) throw new Error(`item ${item.id} has no skinned mesh`);
      const m: THREE.SkinnedMesh = mesh;
      const uniforms = { tint: { value: new THREE.Color(1, 1, 1) }, trimC: { value: new THREE.Color(1, 1, 1) }, secondC: { value: new THREE.Color(1, 1, 1) } };
      const mat = new THREE.MeshStandardMaterial({ map: detail, normalMap: normal, roughness: item.roughness, metalness: item.metalness, side: THREE.DoubleSide });
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, uniforms);
        sh.fragmentShader = 'uniform vec3 tint;\nuniform vec3 trimC;\nuniform vec3 secondC;\n' + sh.fragmentShader.replace('#include <map_fragment>', ITEM_FRAGMENT);
      };
      m.removeFromParent();
      m.position.set(0, 0, 0);
      m.quaternion.identity();
      m.scale.set(1, 1, 1);
      m.material = mat;
      m.frustumCulled = false;
      m.bind(skeleton, bodyMesh.bindMatrix);
      m.visible = false;
      model.add(m);
      const state: ItemState = { mesh: m, uniforms };
      items.set(item.id, state);
      return state;
    })().catch((e: unknown) => {
      loads.delete(item.id);
      throw e;
    });
    loads.set(item.id, p);
    return p;
  };

  let shown: string[] = [];
  let lastWorn = '';

  const applyWorn = async (look: StylizedLook) => {
    const wanted = wornItems(look, sex);
    await Promise.all(wanted.map((it) => loadItem(it).catch(() => null)));
    shown = wanted.filter((it) => items.has(it.id)).map((it) => it.id);
    for (const [id, st] of items) st.mesh.visible = shown.includes(id);
    const hidden = hiddenBodyTriangles(
      wanted.filter((it) => shown.includes(it.id)),
      data.body.triangles,
    );
    bodyMesh.geometry.setIndex(new THREE.BufferAttribute(visibleBodyIndex(fullIndex, hidden), 1));
    // a cap lays the hair flat under it
    const hat = wearsHat(look);
    for (const it of wanted) {
      if (!it.hatMorph) continue;
      const m = items.get(it.id)?.mesh;
      const k = m?.morphTargetDictionary?.hat;
      if (m?.morphTargetInfluences && k !== undefined) m.morphTargetInfluences[k] = hat ? 1 : 0;
    }
  };

  const applyLook = (look: StylizedLook) => {
    const tint = colour(skinHex(look));
    bodyUniforms.skinTint.value.setRGB(tint.r / base.r, tint.g / base.g, tint.b / base.b);
    bodyUniforms.irisColor.value.copy(colour(eyeHex(look)));
    bodyUniforms.browColor.value.copy(colour(browHex(look)));
    const shapes = data.body.browShapes;
    const k = Math.max(0, shapes.indexOf(look.brow));
    bodyUniforms.browSel.value.set(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0, k === 3 ? 1 : 0);
    const dict = bodyMesh.morphTargetDictionary;
    const inf = bodyMesh.morphTargetInfluences;
    if (dict && inf) {
      for (const [name, value] of Object.entries(look.face)) {
        const i = dict[name];
        if (i !== undefined) inf[i] = faceInfluence(value);
      }
    }
    for (const id of shown) {
      const item = data.items.find((i) => i.id === id);
      const st = items.get(id);
      if (!item || !st) continue;
      const c = colour(paletteHex(item.slot === 'hair' ? look.hairColor : itemColor(look, item)));
      st.uniforms.tint.value.copy(c);
      st.uniforms.trimC.value.copy(item.trim === 'auto' ? c.clone().lerp(TRIM_LIGHT, 0.5) : colour(paletteHex(item.trim)));
      st.uniforms.secondC.value.copy(item.second === 'auto' ? c : colour(paletteHex(item.second)));
    }
  };

  const rig: AvatarRig = {
    sex,
    kind: 'stylized',
    root,
    async apply(config: AvatarCreatorConfig) {
      const look = config.stylized ?? defaultStylizedLook(sex);
      const wornKey = JSON.stringify(look.worn);
      if (wornKey !== lastWorn) {
        reportStage('apply:worn');
        lastWorn = wornKey;
        await applyWorn(look);
      }
      reportStage('apply:look');
      applyLook(look);
      reportStage('apply:done');
    },
    play(clip) {
      wantedClip = clip;
      if (clip === currentClip) return;
      const c = clips.get(clip);
      if (!c) {
        // a dance whose file is not read yet: the idle animation goes on, the dance starts when the file is in
        if (isDanceClip(clip)) {
          void loadDances()
            .then(() => {
              if (!disposed && wantedClip === clip && clips.has(clip)) rig.play(clip);
            })
            .catch(() => undefined);
        }
        return;
      }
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
      if (hips && clipHasHips.has(currentClip) && hipsRatio !== 1) hips.position.multiplyScalar(hipsRatio);
      for (const t of toeBones) t.bone.quaternion.slerp(t.rest, 1 - TOE_BEND_KEEP);
    },
    height: () => data.body.height,
    hipsLocal() {
      if (!hips) return null;
      root.updateMatrixWorld(true);
      hips.getWorldPosition(tmp);
      root.worldToLocal(tmp);
      return { x: tmp.x, y: tmp.y, z: tmp.z };
    },
    stats(): CreatorStats {
      let triangles = 0;
      root.traverse((n) => {
        const m = n as THREE.Mesh;
        if (m.isMesh && m.visible && m.geometry.index) triangles += m.geometry.index.count / 3;
      });
      return { loadMs: Date.now() - started, triangles: Math.round(triangles), heightCm: Math.round(data.body.height * 100), items: shown.length, missingTextures };
    },
    dispose() {
      disposed = true;
      mixer.stopAllAction();
      root.traverse((n) => {
        const m = n as THREE.Mesh;
        if (m.isMesh) {
          m.geometry.dispose();
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mt of mats) mt.dispose();
        }
      });
      root.removeFromParent();
    },
  };
  reportStage('rig:built');
  return rig;
}
