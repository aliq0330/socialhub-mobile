import type * as THREE from 'three';

import type { GlbFile } from '../../world/public.ts';

/** Where the renderer gets its files; the app reads them from the packs, the tools from the disk (tools/homes/preview). */
export interface HomeAssets {
  /** `set`: the homes' own collection or the models shared with the venues. */
  model(set: 'homes' | 'venues', id: string): Promise<GlbFile>;
  /** A picture of a model or a surface (`models/oak_c.jpg`, `surfaces/oak_c.jpg`), or null when there is none. */
  picture(set: 'homes' | 'venues', name: string, tile: boolean, mipmaps: boolean): Promise<THREE.Texture | null>;
}
