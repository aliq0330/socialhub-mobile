import type * as THREE from 'three';

/**
 * Puts one of many into its place and says whether that changed anything. Only a list that changed is sent to the graphics chip again: an old phone
 * waits for a list that the last picture still reads, so a hundred shadows that stand still must cost nothing (docs/GAME-PERFORMANCE.md).
 */
export function putMatrix(mesh: THREE.InstancedMesh, i: number, m: THREE.Matrix4): boolean {
  const list = mesh.instanceMatrix.array as Float32Array;
  const from = i * 16;
  const e = m.elements;
  let moved = false;
  for (let k = 0; k < 16; k += 1) { const v = Math.fround(e[k]!); if (list[from + k] !== v) { list[from + k] = v; moved = true; } }
  if (moved) mesh.instanceMatrix.needsUpdate = true;
  return moved;
}

/** The same for the colour of one of them. */
export function putColor(mesh: THREE.InstancedMesh, i: number, c: THREE.Color): void {
  const q = mesh.instanceColor;
  if (!q) { mesh.setColorAt(i, c); return; }
  const list = q.array as Float32Array;
  const from = i * 3;
  const [r, g, b] = [Math.fround(c.r), Math.fround(c.g), Math.fround(c.b)];
  if (list[from] === r && list[from + 1] === g && list[from + 2] === b) return;
  list[from] = r; list[from + 1] = g; list[from + 2] = b;
  q.needsUpdate = true;
}
