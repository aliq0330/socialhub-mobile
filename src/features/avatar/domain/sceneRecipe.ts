import { AVATAR_CATALOG } from '../catalog/catalog.ts';

import { ANIMATIONS, type AnimationId } from './animation.ts';
import { findFile, type AssetFile, type AssetManifest } from './assetManifest.ts';
import { findColor, getItem, paletteFor, resolveVisibleOutfit } from './avatarLogic.ts';
import type { AvatarCatalog, AvatarConfig } from './types.ts';

/**
 * A renderer-independent description of what a 3D scene for this avatar would contain: which model
 * files, which tints, which morph values, which animation clips. A Three.js renderer consumes it
 * with a glTF loader; nothing here imports Three.js. `ready` is true only when EVERY required
 * file exists in the manifest, so the app can tell "3D is possible" from "3D is not set up".
 */
export interface ScenePart {
  slot: string;
  itemId: string;
  tint: string | null;
  file: AssetFile | null;
}

export interface SceneRecipe {
  ready: boolean;
  /** Human-readable reasons the scene cannot be built from the current manifest. */
  missing: string[];
  body: { id: string; file: AssetFile | null };
  skinColor: string | null;
  /** Proportion values for morph targets / bone scaling. */
  proportions: { height: number; head: number; shoulders: number; build: string };
  hair: { style: string; color: string | null; file: AssetFile | null };
  parts: ScenePart[];
  animations: Array<{ id: AnimationId; clip: string | null; file: AssetFile | null }>;
}

export function buildSceneRecipe(config: AvatarConfig, manifest: AssetManifest, catalog: AvatarCatalog = AVATAR_CATALOG): SceneRecipe {
  const missing: string[] = [];
  const body = findFile(manifest, config.bodyModelId)?.file ?? null;
  if (!body) missing.push(`No 3D body model for "${config.bodyModelId}".`);

  const hairFile = findFile(manifest, `hair.${config.hair.style}`)?.file ?? null;
  if (!hairFile && config.hair.style !== 'bald') missing.push(`No 3D hair model for "${config.hair.style}".`);

  const parts: ScenePart[] = [];
  for (const layer of resolveVisibleOutfit(config).layers) {
    const item = getItem(layer.itemId, catalog);
    const file = findFile(manifest, layer.itemId)?.file ?? null;
    const tint = item ? (findColor(paletteFor(item, catalog), layer.colorId)?.hex ?? null) : null;
    if (!file) missing.push(`No 3D model for "${layer.itemId}".`);
    parts.push({ slot: layer.slot, itemId: layer.itemId, tint, file });
  }

  const animations = (Object.keys(ANIMATIONS) as AnimationId[]).map((id) => ({
    id,
    clip: ANIMATIONS[id].clipHint,
    file: findFile(manifest, `anim.${id}`)?.file ?? null,
  }));

  return {
    ready: missing.length === 0,
    missing,
    body: { id: config.bodyModelId, file: body },
    skinColor: findColor(catalog.skinTones, config.skin.tone)?.hex ?? null,
    proportions: { height: config.body.height, head: config.body.head, shoulders: config.body.shoulders, build: config.body.build },
    hair: { style: config.hair.style, color: findColor(catalog.hairColors, config.hair.color)?.hex ?? null, file: hairFile },
    parts,
    animations,
  };
}
