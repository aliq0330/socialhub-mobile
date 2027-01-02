import * as THREE from 'three';

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Every picture a figure or a thing wears. */
function picturesOf(root: THREE.Object3D): THREE.Texture[] {
  const out = new Set<THREE.Texture>();
  const look = (v: unknown) => {
    if (v instanceof THREE.Texture && !(v as THREE.DataTexture).isDataTexture && v.image) out.add(v);
  };
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    for (const x of Array.isArray(m) ? m : m ? [m] : []) for (const v of Object.values(x)) look(v);
  });
  return [...out];
}

/** Sends the pictures of `root` to the graphics chip one at a time with a pause after each, so that somebody new in the room is no stop. `go`: still wanted. */
export async function sendPictures(renderer: THREE.WebGLRenderer, root: THREE.Object3D, go: () => boolean): Promise<void> {
  for (const tex of picturesOf(root)) {
    if (!go()) return;
    renderer.initTexture(tex);
    await pause();
  }
}
