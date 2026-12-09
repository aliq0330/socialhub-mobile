import { translate } from '../../../core/i18n/translate.ts';
/**
 * Asset manifest types and validation. The manifest itself is plain JSON (`assets/asset-manifest.json`)
 * so models and textures are referenced by id/path and never embedded in TypeScript.
 */

export type AssetKind = 'body' | 'outfit' | 'hair' | 'animation' | 'texture';
export type PackStatus = 'planned' | 'active' | 'retired';

export interface AssetFile {
  /** Matches a body model id (`body.masculine.v1`), an outfit item id (`top.tee`) or an animation id. */
  id: string;
  kind: AssetKind;
  format: 'glb' | 'png' | 'jpg' | 'webp' | 'ktx2' | 'json';
  /** Path inside the pack's storage bucket (or bundled folder). */
  path: string;
  bytes?: number;
  sha256?: string;
}

export interface AssetPack {
  id: string;
  name: string;
  version: string;
  status: PackStatus;
  renderer: 'svg2d' | 'three';
  license: { id: string; name: string; url: string | null; verified: boolean; note?: string };
  source: string | null;
  files: readonly AssetFile[];
}

export interface AssetManifest {
  schemaVersion: number;
  description?: string;
  packs: readonly AssetPack[];
}

const ID = /^[a-z0-9][a-z0-9_./-]{1,95}$/;

/** Returns problems with the manifest. An empty list means it is safe to ship. */
export function validateAssetManifest(manifest: unknown): string[] {
  const issues: string[] = [];
  if (typeof manifest !== 'object' || manifest === null) return [translate('avatar.validateAssetManifest.manifestObject')];
  const m = manifest as Partial<AssetManifest>;
  if (m.schemaVersion !== 1) issues.push(translate('avatar.validateAssetManifest.unsupportedManifestSchemaVersion'));
  if (!Array.isArray(m.packs)) return [...issues, translate('avatar.validateAssetManifest.manifestPacks')];
  const seen = new Set<string>();
  for (const pack of m.packs) {
    if (!pack || typeof pack.id !== 'string' || !ID.test(pack.id)) {
      issues.push('A pack has an invalid id.');
      continue;
    }
    if (seen.has(pack.id)) issues.push(`Duplicate pack id ${pack.id}.`);
    seen.add(pack.id);
    if (!pack.license || typeof pack.license.id !== 'string' || !pack.license.id) {
      issues.push(`${pack.id}: no licence recorded.`);
    } else if ((pack.status === 'active' || (pack.files?.length ?? 0) > 0) && pack.license.verified !== true) {
      issues.push(`${pack.id}: ships files or is active but its licence is not verified.`);
    }
    for (const file of pack.files ?? []) {
      if (!file.path || file.path.startsWith('/') || file.path.includes('..')) issues.push(`${pack.id}: unsafe path "${file.path}".`);
      if (file.format === 'glb' && pack.renderer !== 'three') issues.push(`${pack.id}: GLB files need the three renderer.`);
    }
  }
  return issues;
}

export function findFile(manifest: AssetManifest, assetId: string): { pack: AssetPack; file: AssetFile } | null {
  for (const pack of manifest.packs) {
    if (pack.status !== 'active') continue;
    const file = pack.files.find((f) => f.id === assetId);
    if (file) return { pack, file };
  }
  return null;
}
