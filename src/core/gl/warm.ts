import type { Object3D } from 'three';

/**
 * Draws once with everything in sight, hidden things and things behind the camera, too: their shaders are compiled and their pictures sent to the
 * graphics chip now, not in the middle of the game, where it would be a visible stop.
 */
export function showingAll(scene: Object3D, draw: () => void): void {
  const changed: { o: Object3D; visible: boolean; culled: boolean }[] = [];
  scene.traverse((o) => {
    if (o.visible && !o.frustumCulled) return;
    changed.push({ o, visible: o.visible, culled: o.frustumCulled });
    o.visible = true;
    o.frustumCulled = false;
  });
  try {
    draw();
  } finally {
    for (const { o, visible, culled } of changed) { o.visible = visible; o.frustumCulled = culled; }
  }
}
