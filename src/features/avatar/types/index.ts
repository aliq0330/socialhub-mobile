export * from '../domain/types.ts';
export type { AnimationId } from '../domain/animation.ts';
export type { AssetManifest, AssetPack } from '../domain/assetManifest.ts';

export type ServiceSource = 'supabase' | 'mock';

/** A pack row as the registry returns it (database or bundled manifest). */
export interface AssetPackInfo {
  id: string;
  name: string;
  version: string;
  status: 'planned' | 'active' | 'retired';
  format: 'none' | 'svg' | 'glb';
  license: string;
  sourceUrl: string | null;
}
