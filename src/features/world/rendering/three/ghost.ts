import * as THREE from 'three';

const SEEN_THROUGH = 0.42;
const see = new WeakMap<THREE.Material, THREE.Material>();

/** A see-through copy of a material that others share. */
export function ghostOf(material: THREE.Material): THREE.Material {
  let m = see.get(material);
  if (!m) {
    m = material.clone();
    m.transparent = true;
    m.opacity = SEEN_THROUGH;
    see.set(material, m);
  }
  return m;
}

/** Makes an avatar of one's own see-through, or solid again. Its materials belong to it alone (every rig makes its own). */
export function setSeeThrough(root: THREE.Object3D, on: boolean): void {
  if (root.userData.seeThrough === on) return;
  root.userData.seeThrough = on;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      m.transparent = on;
      m.opacity = on ? SEEN_THROUGH : 1;
      // a hole is where the picture is fainter than this, and now all of it is fainter
      if (m.alphaTest > 0) m.alphaTest *= on ? SEEN_THROUGH : 1 / SEEN_THROUGH;
      m.needsUpdate = true;
    }
  });
}
