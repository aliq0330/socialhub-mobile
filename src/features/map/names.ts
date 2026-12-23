import type { TFunction } from '@/core/i18n';

import type { Area } from './engine/layout';

const ISLANDS = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9'] as const;
const FIRST = { town: 'cinar', hill: 'tepe', sea: 'sahil' } as const;

export function islandName(t: TFunction, n: number): string {
  const key = ISLANDS[n - 1];
  return key ? t(`map.islands.${key}`) : t('map.islands.more', { n });
}
/** The name of a neighbourhood on its island. */
export function areaName(t: TFunction, a: Area): string {
  if (a.island === 1) return t(`map.areas.${FIRST[a.kind]}`);
  return t(`map.areas.${a.kind === 'sea' ? 'shore' : a.id.endsWith('a') ? 'west' : 'east'}`);
}
