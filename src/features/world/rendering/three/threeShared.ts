import * as THREE from 'three';

/**
 * Shared geometries and materials. Every avatar and every scene piece reuses these, so adding a player allocates no
 * new GPU buffers (a big saver on low-end phones). Materials are cached per colour.
 */
export const geo = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(1, 10, 8),
  cap: new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.58),
  cylinder: new THREE.CylinderGeometry(1, 1, 1, 12),
  cone: new THREE.CylinderGeometry(0.55, 1, 1, 12, 1, true),
  disc: new THREE.CircleGeometry(1, 14),
  ring: new THREE.RingGeometry(0.88, 1, 24),
};

const lambert = new Map<string, THREE.MeshLambertMaterial>();
const basic = new Map<string, THREE.MeshBasicMaterial>();

export function lambertMaterial(hex: string, doubleSided = false): THREE.MeshLambertMaterial {
  const key = `${hex}|${doubleSided ? 2 : 1}`;
  let m = lambert.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color: hex, side: doubleSided ? THREE.DoubleSide : THREE.FrontSide });
    lambert.set(key, m);
  }
  return m;
}

export function basicMaterial(hex: string, opacity = 1): THREE.MeshBasicMaterial {
  const key = `${hex}|${opacity}`;
  let m = basic.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: hex, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
    basic.set(key, m);
  }
  return m;
}

let lambertVertex: THREE.MeshLambertMaterial | null = null;
let unlitVertex: THREE.MeshBasicMaterial | null = null;

/** Lit material that takes its colour from the geometry (merged decoration: many colours, one draw call). */
export function lambertVertexMaterial(): THREE.MeshLambertMaterial {
  lambertVertex ??= new THREE.MeshLambertMaterial({ vertexColors: true });
  return lambertVertex;
}

/** Unlit counterpart for glass, bulbs and neon. */
export function unlitVertexMaterial(): THREE.MeshBasicMaterial {
  unlitVertex ??= new THREE.MeshBasicMaterial({ vertexColors: true });
  return unlitVertex;
}

let shadeVertex: THREE.MeshBasicMaterial | null = null;
let glowVertex: THREE.MeshBasicMaterial | null = null;

/** Painted shadow: dark, soft-edged shapes lying on the floor (the colour carries an alpha per vertex). Does not write depth, so it never hides anything. */
export function shadeMaterial(): THREE.MeshBasicMaterial {
  shadeVertex ??= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return shadeVertex;
}

/** Painted light: additive, so it can only brighten (light patches on the floor, beams through the windows). */
export function glowMaterial(): THREE.MeshBasicMaterial {
  glowVertex ??= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  return glowVertex;
}

export function disposeShared(): void {
  for (const g of Object.values(geo)) g.dispose();
  for (const m of lambert.values()) m.dispose();
  for (const m of basic.values()) m.dispose();
  lambert.clear();
  basic.clear();
  lambertVertex?.dispose();
  unlitVertex?.dispose();
  shadeVertex?.dispose();
  glowVertex?.dispose();
  lambertVertex = null;
  unlitVertex = null;
  shadeVertex = null;
  glowVertex = null;
}
