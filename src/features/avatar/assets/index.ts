import { validateAssetManifest, type AssetManifest } from '../domain/assetManifest';

import rawManifest from './asset-manifest.json';

/** The bundled asset manifest. Validated at startup in development so a bad edit is caught early. */
export const assetManifest = rawManifest as unknown as AssetManifest;

if (__DEV__) {
  const issues = validateAssetManifest(assetManifest);
  if (issues.length > 0) console.warn(`[avatar] asset manifest problems:\n${issues.join('\n')}`);
}
