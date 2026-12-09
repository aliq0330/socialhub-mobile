import { translateOr } from '../i18n/translate.ts';

import type { ModuleManifest } from './types.ts';

/** Module name in the active language. The manifest text is the English fallback for modules without a translation. */
export function moduleName(manifest: Pick<ModuleManifest, 'id' | 'name'>): string {
  return translateOr(`modules.${manifest.id}.name`, manifest.name);
}

export function moduleDescription(manifest: Pick<ModuleManifest, 'id' | 'description'>): string {
  return translateOr(`modules.${manifest.id}.description`, manifest.description);
}
