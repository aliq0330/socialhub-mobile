import * as THREE from 'three';

const HAZE = 0.03;

type Loose = Record<string, unknown> & { version: number };

/**
 * Turns a material that is worked out from the light of the whole room (MeshStandard / MeshPhysical) into one that only knows the lamps
 * (MeshPhong when it is polished, MeshLambert when it is dull): on an old phone's graphics chip that is most of the cost of a picture. It is changed
 * in place, not replaced, so every scene that kept the material can go on changing its colour, light or opacity as before.
 */
export function plainMaterial(m: THREE.Material, haze = 0): boolean {
  const s = m as unknown as THREE.MeshPhysicalMaterial;
  if (!s.isMeshStandardMaterial) return false;
  // The avatars' own skin, face and cloth are written into the full material (`studioShade.ts`); they are few and small in the picture.
  if (Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') && m.customProgramCacheKey().startsWith('avatar-')) return false;
  const rough = s.roughness;
  const metal = s.metalness;
  const x = m as unknown as Loose;
  if (s.isMeshPhysicalMaterial) {
    s.clearcoat = 0; s.sheen = 0; s.transmission = 0; s.iridescence = 0; s.anisotropy = 0;
    x.isMeshPhysicalMaterial = false;
  }
  // The faint shine of the room that lies on everything: without it dark wood turns black.
  if (haze > 0 && !m.transparent && s.envMapIntensity > 0 && s.emissive.getHex() === 0 && s.emissiveIntensity > 0) s.emissive.setScalar(haze * (1 - 0.5 * rough));
  for (const k of ['roughnessMap', 'metalnessMap', 'normalMap', 'bumpMap', 'envMap']) x[k] = null;
  x.isMeshStandardMaterial = false;
  x.defines = undefined;
  // What only the simple materials have.
  Object.assign(x, { specularMap: null, combine: THREE.MultiplyOperation, reflectivity: 1, refractionRatio: 0.98 });
  if (rough < 0.5 || metal > 0.5) {
    x.isMeshPhongMaterial = true;
    x.type = 'MeshPhongMaterial'; // i18n-ignore: three.js name
    const a = Math.max(0.12, rough) ** 2;
    x.shininess = Math.min(140, Math.max(6, 2 / (a * a) - 2));
    x.specular = metal > 0.5 ? s.color.clone().multiplyScalar(0.5) : new THREE.Color(0.16, 0.16, 0.16).multiplyScalar(1 - rough);
  } else {
    x.isMeshLambertMaterial = true;
    x.type = 'MeshLambertMaterial'; // i18n-ignore: three.js name
  }
  m.needsUpdate = true;
  return true;
}

const eachMaterial = (scene: THREE.Object3D, use: (m: THREE.Material) => void): void => {
  const seen = new Set<THREE.Material>();
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    for (const x of Array.isArray(m) ? m : m ? [m] : []) if (!seen.has(x)) { seen.add(x); use(x); }
  });
};

/** The whole scene in simple materials. Only behind the loading screen: every shader is compiled again. */
export function plainScene(scene: THREE.Scene): void {
  // `lightStudio` and `lightRoom` say how their lamps make up for the missing light of the room; other scenes never had one.
  const room = scene.userData.withoutRoom as (() => void) | undefined;
  eachMaterial(scene, (m) => { plainMaterial(m, room ? HAZE : 0); });
  room?.();
  scene.environment = null;
}

/** Without the second polished layer: it is worked out like a whole second material. */
export function uncoated(scene: THREE.Scene): void {
  eachMaterial(scene, (m) => { const p = m as THREE.MeshPhysicalMaterial; if (p.isMeshPhysicalMaterial && p.clearcoat > 0) { p.clearcoat = 0; p.needsUpdate = true; } });
}
