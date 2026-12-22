import { createContext, createElement, useContext, useMemo, type ReactNode } from 'react';

import { useWorn } from '@/features/rewards';

import { CLOTHS, RACKS, TILE_LOOKS } from '../skins.ts';

export interface OkeySkin {
  tile: (typeof TILE_LOOKS)[string];
  rack: (typeof RACKS)[string];
  cloth: (typeof CLOTHS)[string];
  /** Changes when another skin is worn. */
  key: string;
}
const skinOf = (tile: string, rack: string, cloth: string): OkeySkin => ({ tile: TILE_LOOKS[tile] ?? TILE_LOOKS.ivory!, rack: RACKS[rack] ?? RACKS.oak!, cloth: CLOTHS[cloth] ?? CLOTHS.blue!, key: `${tile}|${rack}|${cloth}` });
const Context = createContext<OkeySkin>(skinOf('', '', ''));

/** What I wear on the okey table (docs/GAME-STORE.md), read once for the whole table: a hundred tiles share it. */
export function OkeySkinProvider({ children }: { children: ReactNode }) {
  const { tile = '', rack = '', cloth = '' } = useWorn('okey');
  const value = useMemo(() => skinOf(tile, rack, cloth), [tile, rack, cloth]);
  return createElement(Context.Provider, { value }, children);
}
export const useOkeySkin = (): OkeySkin => useContext(Context);
