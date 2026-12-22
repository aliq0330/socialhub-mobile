import type { ImageSourcePropType } from 'react-native';

import { demoNumber } from './ids';

export { DEMO_ID_PREFIX, isDemoId } from './ids';

/** Head renders of the demo accounts' own avatars (`tools/demo/portraits.mjs`). */
const PORTRAITS: Readonly<Record<number, ImageSourcePropType>> = {
  1: require('../../../assets/demo/01.webp'),
  2: require('../../../assets/demo/02.webp'),
  3: require('../../../assets/demo/03.webp'),
  4: require('../../../assets/demo/04.webp'),
  5: require('../../../assets/demo/05.webp'),
  6: require('../../../assets/demo/06.webp'),
  7: require('../../../assets/demo/07.webp'),
  8: require('../../../assets/demo/08.webp'),
  9: require('../../../assets/demo/09.webp'),
  10: require('../../../assets/demo/10.webp'),
  11: require('../../../assets/demo/11.webp'),
  12: require('../../../assets/demo/12.webp'),
  13: require('../../../assets/demo/13.webp'),
  14: require('../../../assets/demo/14.webp'),
  15: require('../../../assets/demo/15.webp'),
  16: require('../../../assets/demo/16.webp'),
};

/** The picture of a demo account in lists; null for real people. */
export function demoPortrait(userId: string | null | undefined): ImageSourcePropType | null {
  const n = demoNumber(userId);
  return n === null ? null : (PORTRAITS[n] ?? null);
}
