import * as THREE from 'three';

import { halvePictures } from './halve.ts';

/** Every picture a figure or a thing wears. By its class, not by `isDataTexture`: on a phone every picture that expo-gl reads from a file carries that mark. */
function picturesOf(root: THREE.Object3D): THREE.Texture[] {
  const out = new Set<THREE.Texture>();
  const look = (v: unknown) => {
    if (v instanceof THREE.Texture && !(v instanceof THREE.DataTexture) && v.image) out.add(v);
  };
  for (const m of materialsOf(root).keys()) {
    for (const v of Object.values(m)) look(v);
    // what only the material's own shader knows
    for (const v of (m.userData.pictures as unknown[] | undefined) ?? []) look(v);
  }
  return [...out];
}

function materialsOf(root: THREE.Object3D): Map<THREE.Material, THREE.Object3D> {
  const out = new Map<THREE.Material, THREE.Object3D>();
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    for (const x of Array.isArray(m) ? m : m ? [m] : []) if (!out.has(x)) out.set(x, o);
  });
  return out;
}

const nextPicture = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

export interface SendOptions {
  /** Somebody still wants it. */
  go: () => boolean;
  /** The ones marked with `large` in half size (`halve.ts`). */
  small?: () => boolean;
  /** Where it is going to be drawn, straight onto the screen: its shaders are made here too. */
  place?: { scene: THREE.Scene; camera: THREE.Camera };
  /** Until the next picture of the view has been drawn. */
  pause?: () => Promise<void>;
}

/**
 * Gets somebody new ready while the room goes on: the phone reads a picture from its file and unpacks it in the middle of the app's own work (10 to 25 ms each),
 * and a shader is as long a job. So one picture or one shader with every picture of the view; all of them at once were a stop of a fifth of a second.
 */
export async function sendPictures(renderer: THREE.WebGLRenderer, root: THREE.Object3D, { go, small, place, pause = nextPicture }: SendOptions): Promise<void> {
  for (const tex of picturesOf(root)) {
    if (!go()) return;
    if (small?.()) halvePictures(renderer, [tex]);
    renderer.initTexture(tex);
    await pause();
  }
  if (!place) return;
  for (const [material, mesh] of materialsOf(root)) {
    if (!go()) return;
    const had = renderer.info.programs?.length;
    renderer.compile(mesh, place.camera, place.scene);
    // asking for its settings is what waits for the chip to finish it
    (renderer.properties.get(material) as { currentProgram?: { getUniforms(): unknown } }).currentProgram?.getUniforms();
    if (renderer.info.programs?.length !== had) await pause();
  }
}
