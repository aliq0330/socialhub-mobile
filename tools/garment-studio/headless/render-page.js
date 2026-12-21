// The page of render.mjs (bundled by it with esbuild): a body with its registered garments, put together the way
// creator3d/runtime/avatarRig.ts does (the garment's geometry bound to the BODY's skeleton, the covered body triangles left out,
// the garments' arm clearance applied after the clip).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { outfitArmSpread, readArmSpread } from '../../../src/features/avatar/creator3d/engine/armSpread.ts';
import { createArmSpread } from '../../../src/features/avatar/creator3d/runtime/armSpread.ts';
import { DEFAULT_GARMENT_LOOK, maskBodyIndexAll, readBodyMask, readGarmentLook } from '../../../src/features/avatar/creator3d/runtime/bodyMask.ts';

const A = '/a/';
const loader = new GLTFLoader();
const textures = new THREE.TextureLoader();
const picture = (u, srgb) => textures.loadAsync(A + u).then((t) => {
  t.flipY = false;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
});

window.setup = async (sex, garments) => {
  const [body, clips, base, normal, mr] = await Promise.all([
    loader.loadAsync(`${A}${sex}.glb`), loader.loadAsync(`${A}clips.glb`), picture(`${sex}_base.jpg`, true), picture(`${sex}_normal.jpg`, false), picture(`${sex}_mr.jpg`, false),
  ]);
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe4e6ea);
  // the lights of CreatorViewport.tsx
  scene.add(new THREE.HemisphereLight('#ffffff', '#5a5f6e', 1.15));
  const key = new THREE.DirectionalLight('#fff4e8', 1.9);
  key.position.set(1.6, 3, 2.4);
  const rim = new THREE.DirectionalLight('#dfe8ff', 1.1);
  rim.position.set(-2, 2.4, -2.2);
  const fill = new THREE.DirectionalLight('#ffffff', 0.45);
  fill.position.set(-1.8, 1.2, 2);
  scene.add(key, rim, fill);
  const model = body.scene;
  scene.add(model);
  let bm = null;
  model.traverse((n) => { if (n.isSkinnedMesh && !bm) bm = n; });
  bm.frustumCulled = false;
  bm.material = new THREE.MeshStandardMaterial({ map: base, normalMap: normal, metalnessMap: mr, roughnessMap: mr, metalness: 1, roughness: 1, side: THREE.DoubleSide });
  const masks = [];
  const spreads = [];
  for (const [i, id] of garments.entries()) {
    const [g, gb, gn] = await Promise.all([loader.loadAsync(`${A}clothes/${id}.glb`), picture(`clothes/${id}_base.jpg`, true), picture(`clothes/${id}_normal.jpg`, false)]);
    let src = null;
    g.scene.traverse((n) => { if (n.isSkinnedMesh && !src) src = n; });
    const look = readGarmentLook(src.userData) ?? readGarmentLook(src.parent?.userData) ?? DEFAULT_GARMENT_LOOK;
    const wrap = look.wrap === 'clamp' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    for (const t of [gb, gn]) { t.wrapS = wrap; t.wrapT = wrap; t.needsUpdate = true; }
    const mesh = new THREE.SkinnedMesh(src.geometry, new THREE.MeshStandardMaterial({ map: gb, normalMap: gn, roughness: look.roughness, metalness: look.metalness, side: THREE.DoubleSide }));
    mesh.frustumCulled = false;
    mesh.renderOrder = i + 1;
    (bm.parent ?? model).add(mesh);
    mesh.bind(bm.skeleton, bm.bindMatrix);
    const mask = readBodyMask(src.userData) ?? readBodyMask(src.parent?.userData);
    if (mask) masks.push(mask);
    spreads.push(Math.max(readArmSpread(src.userData), readArmSpread(src.parent?.userData)));
  }
  // the arm clearance of the worn garments, as avatarRig.ts applies it after the mixer (made in the rest pose)
  const spread = outfitArmSpread(spreads) > 0 ? createArmSpread(model, outfitArmSpread(spreads)) : null;
  window.armSpread = spread?.degrees ?? 0;
  const kept = masks.length ? maskBodyIndexAll(bm.geometry.index.array, masks) : null;
  if (kept) bm.geometry.setIndex(new THREE.BufferAttribute(kept, 1));
  const box = new THREE.Box3().setFromObject(model);
  const h = box.max.y - box.min.y;
  const cam = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.01, 100);
  const mixer = new THREE.AnimationMixer(model);
  // view: front | side | back | three (45°); close: the upper two thirds, near
  window.shot = (clip, time, view, close) => {
    spread?.restore();
    mixer.stopAllAction();
    const c = clip && (clips.animations.find((a) => a.name === `${clip}.${sex === 'female' ? 'f' : 'm'}`) ?? clips.animations.find((a) => a.name === clip));
    if (c) {
      mixer.clipAction(c).play();
      mixer.setTime(time);
      spread?.apply();
    } else {
      bm.skeleton.pose();
    }
    const ang = { front: 0, side: Math.PI / 2, back: Math.PI, three: Math.PI / 4 }[view] ?? 0;
    const dist = close ? h * 0.9 : h * 2;
    const y = close ? box.min.y + h * 0.65 : box.min.y + h / 2;
    cam.position.set(Math.sin(ang) * dist, y, Math.cos(ang) * dist);
    cam.lookAt(0, y, 0);
    renderer.render(scene, cam);
    return clips.animations.map((a) => a.name);
  };
};
