import type { TFunction } from '@/core/i18n';

import type { Area } from './engine/layout';

const ISLANDS = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9'] as const;
/** The neighbourhoods by letter: of the main island, and of every later one. */
const MAIN = { a: 'cinar', b: 'tepe', c: 'sahil', d: 'zeytin', e: 'burun', f: 'bulut', g: 'gol', h: 'bahce' } as const;
const MORE = { a: 'ihlamur', b: 'akasya', c: 'manolya', d: 'sogut', e: 'kiyi', f: 'liman', g: 'seyir' } as const;

export function islandName(t: TFunction, n: number): string {
  const key = ISLANDS[n - 1];
  return key ? t(`map.islands.${key}`) : t('map.islands.more', { n });
}
/** The name of a neighbourhood on its island. */
export function areaName(t: TFunction, a: Pick<Area, 'island' | 'letter'>): string {
  return t(`map.areas.${a.island === 1 ? MAIN[a.letter as keyof typeof MAIN] : MORE[a.letter as keyof typeof MORE]}`);
}
/** What a building is called; one without a name that I may know is just an apartment building. */
export const buildingName = (t: TFunction, name: string): string => name || t('map.building.unnamed');
/** "Ground floor", "3rd floor". */
export const floorName = (t: TFunction, floor: number): string => (floor === 0 ? t('map.building.ground') : t('map.building.floor', { n: floor }));
