import { inside } from './geom.ts';
import type { HomeDoc } from './types.ts';

/** Height of the ground where a garden piece stands: terraces are as high as the house's floor. */
export function outsideFloor(doc: Pick<HomeDoc, 'areas' | 'base'>, x: number, z: number): number {
  return doc.areas.some((a) => a.l === 0 && a.k === 'terrace' && inside(a.pts, x, z)) ? Math.max(0.03, doc.base) : 0;
}
