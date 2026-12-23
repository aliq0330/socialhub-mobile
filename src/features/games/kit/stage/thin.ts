import * as THREE from 'three';

/**
 * A lighter copy of a figure for when it is small on the screen (seen from above in "Gemideki Hain"): points that share a small cube of space, and
 * about the same place in the picture, become one of them. Only the list of triangles is new; places, bones and pictures are the figure's own.
 */
export function thinIndex(position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, uv: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined, index: ArrayLike<number>, cell: number): Uint32Array {
  const n = position.count;
  const first = new Map<string, number>();
  const to = new Int32Array(n).fill(-1);
  for (let i = 0; i < index.length; i += 1) {
    const v = index[i]!;
    if (to[v]! >= 0) continue;
    const key = `${Math.round(position.getX(v) / cell)},${Math.round(position.getY(v) / cell)},${Math.round(position.getZ(v) / cell)},${uv ? `${Math.round(uv.getX(v) * 6)},${Math.round(uv.getY(v) * 6)}` : ''}`;
    let k = first.get(key);
    if (k === undefined) { k = v; first.set(key, v); }
    to[v] = k;
  }
  const out: number[] = [];
  const seen = new Set<string>();
  for (let i = 0; i + 2 < index.length; i += 3) {
    const [a, b, c] = [to[index[i]!]!, to[index[i + 1]!]!, to[index[i + 2]!]!];
    if (a === b || b === c || a === c) continue;
    // the same triangle from several small ones is drawn once
    const low = Math.min(a, b, c);
    const key = low === a ? `${a},${b},${c}` : low === b ? `${b},${c},${a}` : `${c},${a},${b}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(a, b, c);
  }
  return Uint32Array.from(out);
}

/** Puts a thin twin next to every skinned mesh of a figure; `show(true)` draws the twins, `show(false)` the figure itself. */
export function thinFigure(root: THREE.Object3D, cell: number, fine: number): { show(thin: boolean): void; triangles: number; dispose(): void } {
  const pairs: { full: THREE.SkinnedMesh; thin: THREE.SkinnedMesh }[] = [];
  const all: THREE.SkinnedMesh[] = [];
  root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) all.push(o as THREE.SkinnedMesh); });
  let triangles = 0;
  for (const full of all) {
    const g = full.geometry;
    if (!g.index) continue;
    // the model may be in other units than metres
    const size = full.getWorldScale(new THREE.Vector3()).x || 1;
    const geo = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(g.attributes)) geo.setAttribute(name, a);
    const index = thinIndex(g.attributes.position as THREE.BufferAttribute, g.attributes.uv as THREE.BufferAttribute | undefined, g.index.array, (full.name.startsWith('Head') ? fine : cell) / size);
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    triangles += index.length / 3;
    const thin = new THREE.SkinnedMesh(geo, full.material);
    thin.name = `${full.name}:thin`;
    thin.frustumCulled = false;
    thin.renderOrder = full.renderOrder;
    thin.visible = false;
    full.parent!.add(thin);
    thin.bind(full.skeleton, full.bindMatrix);
    pairs.push({ full, thin });
  }
  return {
    triangles,
    show(on) { for (const p of pairs) { p.thin.visible = on; p.full.visible = !on; } },
    dispose() { for (const p of pairs) { p.thin.removeFromParent(); p.thin.geometry.dispose(); } },
  };
}
