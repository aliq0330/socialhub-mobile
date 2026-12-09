import * as THREE from 'three';

import { araGainFor, araTintFor, type AraLook, type AraManifestEntry } from './araSpec';

/**
 * Builds the cheap (Lambert) material for one Ara material. `texture` is the material's own picture (or null: the colour alone is used).
 * Kept free of React Native and Expo so a desktop browser can run exactly the same code for checks.
 */
export function createAraMaterial(name: string, entry: AraManifestEntry, texture: THREE.Texture | null, look: AraLook): THREE.MeshLambertMaterial {
  const base = new THREE.Color(entry.color[0], entry.color[1], entry.color[2]);
  const tint = araTintFor(name, look);
  const color = tint ? new THREE.Color(tint).multiplyScalar(araGainFor(name, tint)) : base;
  const material = new THREE.MeshLambertMaterial({
    name,
    map: texture,
    color,
    side: entry.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    alphaTest: entry.alphaMode === 'MASK' ? entry.alphaCutoff : 0,
    transparent: entry.alphaMode === 'BLEND',
    depthWrite: entry.alphaMode !== 'BLEND',
  });
  return material;
}

/** Re-colours existing materials (shared by all instances of a template) for a new look. */
export function applyAraLook(materials: Iterable<THREE.MeshLambertMaterial>, look: AraLook): void {
  for (const m of materials) {
    const tint = araTintFor(m.name, look);
    if (tint) m.color.set(tint).multiplyScalar(araGainFor(m.name, tint));
  }
}
