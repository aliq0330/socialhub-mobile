import * as THREE from 'three';

import { loadModel, loadPicture, meshGeometry, packed, type FileRef } from '../../../kit/stage/assets';
import { large } from '@/core/gl/halve';

/** What the worlds of `tools/games/dragon/worlds/` are made of: geometry and a picture that already holds the light. */
export { OUT, RANGE, bakedMaterial, createMotes, rest, type Air } from '../../../kit/stage/baked';

export type WorldId = 'dragonkraken' | 'dragonclock' | 'dragontemple';
export interface Part { model: THREE.Object3D; picture: THREE.Texture; shape(name: string): THREE.BufferGeometry }
/** Triangles an old phone draws of a model: its pieces lie from the largest to the smallest (`tools/games/dragon/worlds/order.py`), the rivets and leaves at the end stay out. */
const FEW: Readonly<Record<WorldId, Readonly<Record<string, number>>>> = {
  dragonclock: { tower: 30284, tile: 760, start: 5478, nest: 4262 },
  dragontemple: { city: 34712, tile: 734, start: 5614 },
  dragonkraken: { nest: 10156, start: 7232, tile: 392 },
};
export async function loadPart(world: WorldId, name: 'near' | 'far' | 'guard', few = false): Promise<Part> {
  const file = (end: string): FileRef => packed(world, `${name}.${end}`);
  const [model, picture] = await Promise.all([loadModel(file('glb')), loadPicture(file('jpg'))]);
  if (name !== 'guard') large(picture);
  return { model, picture, shape: (part) => {
    const g = meshGeometry(model, part);
    g.setDrawRange(0, few && FEW[world][part] ? FEW[world][part] * 3 : Infinity);
    return g;
  } };
}
