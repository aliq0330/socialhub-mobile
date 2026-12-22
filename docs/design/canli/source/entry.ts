import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { buildScene, cutAwayWalls } from '/home/user/socialhub-mobile/src/features/world/rendering/three/buildScene';
import { buildSceneSpec } from '/home/user/socialhub-mobile/src/features/world/rendering/three/sceneSpec';
import { buildAtmosphere } from '/home/user/socialhub-mobile/src/features/world/rendering/three/atmosphere';
import { BUILT_IN_LAYOUTS } from '/home/user/socialhub-mobile/src/features/world/engine/layouts/index';

const load = (u: string) => new GLTFLoader().loadAsync(u);
const tex = async (u: string, srgb: boolean) => { const t = await new THREE.TextureLoader().loadAsync(u); t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

async function avatar(sex: 'female'|'male', garment: string, clip: string, time: number) {
  const [b, c, g, base, nor, mr, gb, gn] = await Promise.all([load('/a/'+sex+'.glb'), load('/a/clips.glb'), load('/a/clothes/'+garment+'.glb'),
    tex('/a/'+sex+'_base.jpg', true), tex('/a/'+sex+'_normal.jpg', false), tex('/a/'+sex+'_mr.jpg', false),
    tex('/a/clothes/'+garment+'_base.jpg', true), tex('/a/clothes/'+garment+'_normal.jpg', false)]);
  let body: any = null; b.scene.traverse((n: any) => { if (n.isSkinnedMesh && !body) body = n; });
  body.material = new THREE.MeshStandardMaterial({ map: base, normalMap: nor, metalnessMap: mr, roughnessMap: mr, metalness: 1, roughness: 1 });
  body.frustumCulled = false;
  let src: any = null; g.scene.traverse((n: any) => { if (n.isSkinnedMesh && !src) src = n; });
  const look = src.userData.look ?? src.userData.garmentLook ?? {};
  for (const t of [gb, gn]) { t.wrapS = t.wrapT = look.wrap === 'clamp' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; }
  const m = new THREE.SkinnedMesh(src.geometry, new THREE.MeshStandardMaterial({ map: gb, normalMap: gn, roughness: 0.85, metalness: 0, side: THREE.DoubleSide }));
  m.frustumCulled = false; body.parent.add(m); m.bind(body.skeleton, body.bindMatrix);
  const root = new THREE.Group(); b.scene.scale.setScalar((sex === 'female' ? 1.68 : 1.8) / 1.9); root.add(b.scene);
  let hips: any = null; b.scene.traverse((n: any) => { if (!hips && /Hips$/.test(n.name)) hips = n; });
  let ch: any = null; c.scene.traverse((n: any) => { if (!ch && /Hips$/.test(n.name)) ch = n; });
  const ratio = hips && ch ? hips.position.y / ch.position.y : 1;
  const a = c.animations.find((x) => x.name === clip)!.clone();
  for (const t of a.tracks) if (/Hips\.position$/.test(t.name)) t.values = t.values.map((v: number) => v * ratio) as any;
  const mixer = new THREE.AnimationMixer(root); mixer.clipAction(a).play(); mixer.update(time);
  return root;
}

(window as any).shot = async (o: any) => {
  const W = o.w, H = o.h;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(W, H); document.body.innerHTML = ''; document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight(o.sky ?? '#ffffff', o.gnd ?? '#5a5f6e', o.hemi ?? 1.3); scene.add(hemi);
  const sun = new THREE.DirectionalLight(o.sunColor ?? '#fff4e8', o.sunI ?? 1.6); sun.position.set(6, 12, 8); scene.add(sun);
  if (o.rim) { const r = new THREE.DirectionalLight(o.rim, 1.6); r.position.set(-8, 5, -6); scene.add(r); }
  const camera = new THREE.PerspectiveCamera(o.fov ?? 35, W / H, 0.1, 400);
  if (o.venue) {
    const layout = BUILT_IN_LAYOUTS.find((l) => l.venueId === o.venue)!;
    const spec: any = buildSceneSpec(layout);
    const built = buildScene(spec); scene.add(built.group);
    scene.background = new THREE.Color(o.bg ?? spec.palette.sky);
    scene.fog = new THREE.Fog(o.bg ?? spec.palette.fog, o.fogNear ?? 60, o.fogFar ?? 160);
    const air = o.diorama ? null : spec.decor?.atmosphere;
    if (o.diorama) { scene.background = null; scene.fog = null; built.ground[1].visible = false; }
    camera.position.set(o.cam[0], o.cam[1], -o.cam[2]); camera.lookAt(o.at[0], o.at[1], -o.at[2]);
    if (air) { const at = buildAtmosphere(air); for (const x of at.objects) scene.add(x); if (at.ground) for (const g of built.ground) g.material = at.ground; at.follow(camera.position);
      if (air.sun) sun.position.set(air.sun.x ?? 6, air.sun.y ?? 12, air.sun.z ?? 8); }
    const xs = spec.floor; const bounds = { minX: xs.cx - xs.w/2, maxX: xs.cx + xs.w/2, minZ: xs.cz - xs.d/2, maxZ: xs.cz + xs.d/2 };
    cutAwayWalls(built, bounds, o.cam[0], o.cam[2], o.cam[1]);
  } else {
    camera.position.set(o.cam[0], o.cam[1], o.cam[2]); camera.lookAt(o.at[0], o.at[1], o.at[2]);
  }
  for (const p of o.people ?? []) {
    const a = await avatar(p.sex, p.sex === 'female' ? (p.g ?? 'female_top_navy_puffer_coat') : 'male_sweater_taupe_knit', p.clip ?? 'Idle_11', p.t ?? 1);
    a.position.set(p.x, p.y ?? 0, o.venue ? -p.z : p.z); a.rotation.y = p.rot ?? 0; scene.add(a);
  }
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL('image/png');
};
(window as any).info = () => BUILT_IN_LAYOUTS.map((l: any) => { const s = buildSceneSpec(l); return { id: l.venueId, floor: s.floor, spawn: l.spawnPoints?.[0] }; });
