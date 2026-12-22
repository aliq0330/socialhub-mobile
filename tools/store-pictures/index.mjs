/** Writes src/features/games/shop/pictures.ts from the files in assets/art/store/. Run after capture.mjs. */
import { readdirSync, writeFileSync } from 'node:fs';

const files = readdirSync(new URL('../../assets/art/store/', import.meta.url)).filter((f) => f.endsWith('.webp')).sort();
writeFileSync(
  new URL('../../src/features/games/shop/pictures.ts', import.meta.url),
  `import type { ImageSourcePropType } from 'react-native';

/** Photographs of the goods in the games' own 3D scenes, by item id. Written by tools/store-pictures/index.mjs: do not edit. */
export const PICTURES: Readonly<Record<string, ImageSourcePropType>> = {
${files.map((f) => `  ${f.slice(0, -5)}: require('../../../../assets/art/store/${f}') as ImageSourcePropType,`).join('\n')}
};
`,
);
console.log(`${files.length} pictures`);
