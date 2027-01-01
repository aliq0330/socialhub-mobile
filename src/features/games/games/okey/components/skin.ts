import { createContext, createElement, useContext, useMemo, type ComponentProps, type ReactNode } from 'react';

import { GameLookProvider } from '@/core/theme';
import { useWorn } from '@/features/rewards';

import { lookOf } from '../look.ts';
import { RACKS, TILE_LOOKS, type RackLook, type TileLook } from '../skins.ts';
import { DEFAULT_THEME, themeOf, type OkeyTheme } from '../themes.ts';

export interface OkeySkin {
  tile: TileLook;
  /** Colours of the tiles' backs: of the worn tiles, else of the theme. */
  back: readonly [string, string];
  rack: RackLook;
  theme: OkeyTheme;
}
const skinOf = (tile: string, rack: string, cloth: string): OkeySkin => {
  const theme = themeOf(cloth);
  const body = TILE_LOOKS[tile] ?? TILE_LOOKS.ivory!;
  return { tile: body, back: body.back ?? theme.back, rack: RACKS[rack] ?? theme.rack, theme };
};
const Context = createContext<OkeySkin>(skinOf('', '', DEFAULT_THEME));

/** What I wear on the okey table (docs/GAME-STORE.md), read once for the whole table: a hundred tiles share it. Sheets and settings inside get the look of the theme. */
export function OkeySkinProvider({ children }: { children: ReactNode }) {
  const { tile = '', rack = '', cloth = '' } = useWorn('okey');
  const value = useMemo(() => skinOf(tile, rack, cloth), [tile, rack, cloth]);
  return createElement(Context.Provider, { value }, createElement(GameLookProvider, { look: lookOf(cloth) } as ComponentProps<typeof GameLookProvider>, children));
}
export const useOkeySkin = (): OkeySkin => useContext(Context);
export const useOkeyTheme = (): OkeyTheme => useContext(Context).theme;

/** Styles made from the theme, once per theme. */
const made = new WeakMap<object, WeakMap<OkeyTheme, unknown>>();
export function useThemed<T>(create: (a: OkeyTheme) => T): T {
  const a = useOkeyTheme();
  let per = made.get(create);
  if (!per) made.set(create, per = new WeakMap());
  if (!per.has(a)) per.set(a, create(a));
  return per.get(a) as T;
}
