import type { GameLook } from '../../../../core/theme/gameLook.ts';
import { CLOTHS, DEFAULT_THEME, themeOf } from './themes.ts';

const base = { id: 'okey', font: 'YesevaOne_400Regular', fontScale: 0.94, corners: 'soft', art: 'felt' } as const;
const looks = new Map(Object.entries(CLOTHS).map(([k, x]) => [k, { ...base, ...x.look }] as const));

/** Okey is Catpa's own table: purple cloth, lime lines, ivory tiles with a paw. */
export const okeyLook: GameLook = { ...base, ...themeOf(DEFAULT_THEME).look };
/** What lies over the table (settings, sheets, menu) in the theme I wear. */
export const lookOf = (cloth: string | undefined): GameLook => looks.get(cloth ?? '') ?? looks.get(DEFAULT_THEME)!;
