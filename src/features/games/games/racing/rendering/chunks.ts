import * as T from 'three';

/** Grid of the tree / rock chunks per side (at most 9 draw calls each, most cells along a circuit hold trees). */
export const PROP_CELLS = 3;

/**
 * The same model under its own name. The graphics chip remembers how a geometry is laid out per name AND set of places; chunks that share one
 * name had to be laid out again for every chunk in every frame (a third of all calls of the city). The model's data is shared, not copied.
 */
function sameModel(geo: T.BufferGeometry): T.BufferGeometry {
  const g = new T.BufferGeometry();
  g.setIndex(geo.index);
  for (const [name, a] of Object.entries(geo.attributes)) g.setAttribute(name, a);
  for (const part of geo.groups) g.addGroup(part.start, part.count, part.materialIndex);
  g.setDrawRange(geo.drawRange.start, geo.drawRange.count);
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  g.boundingSphere = geo.boundingSphere;
  return g;
}

/**
 * Instances split into a grid of chunks (one InstancedMesh each, sharing the model's data and the material) so that the renderer's frustum
 * culling skips the chunks off screen; one mesh for the whole circuit made the phone transform every tree behind the camera too
 * (phase 7). Empty cells make no mesh.
 */
export function chunkedInstances(geo: T.BufferGeometry, mat: T.Material, matrices: readonly T.Matrix4[], box: { minx: number; maxx: number; minz: number; maxz: number }, cells: number): T.InstancedMesh[] {
  const buckets: T.Matrix4[][] = Array.from({ length: cells * cells }, () => []);
  const p = new T.Vector3();
  const sx = Math.max(1, box.maxx - box.minx);
  const sz = Math.max(1, box.maxz - box.minz);
  for (const m of matrices) {
    p.setFromMatrixPosition(m);
    const cx = Math.min(cells - 1, Math.max(0, Math.floor(((p.x - box.minx) / sx) * cells)));
    const cz = Math.min(cells - 1, Math.max(0, Math.floor(((p.z - box.minz) / sz) * cells)));
    buckets[cz * cells + cx]!.push(m);
  }
  return buckets
    .filter((b) => b.length > 0)
    .map((b) => {
      const own = sameModel(geo);
      const mesh = new T.InstancedMesh(own, mat, b.length);
      mesh.addEventListener('dispose', () => own.dispose());
      b.forEach((m, k) => mesh.setMatrixAt(k, m));
      mesh.computeBoundingSphere();
      return mesh;
    });
}
