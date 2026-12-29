import { useMemo, type ComponentType } from 'react';

import { ModuleGate, moduleRegistry, useModuleRegistryVersion } from '@/core/modules';

import { GAME_MANIFESTS } from '../engine/catalog';
import type { CatalogEntry } from '../engine/types';

/** No row yet; one and the same list, so memos hold. */
export const NO_ROWS: readonly CatalogEntry[] = [];

const MODULE_OF: ReadonlyMap<string, string> = new Map(GAME_MANIFESTS.flatMap((m) => (m.module ? [[m.id, m.module] as const] : [])));

/** Is the module this game's table lives in switched on? Most games live in this module alone and are always offered. */
export const isOffered = (gameId: string): boolean => {
  const module = MODULE_OF.get(gameId);
  return !module || moduleRegistry.isAvailable(module);
};

/** The games of a list that can be offered now; follows the module switches. */
export function useOffered<T extends { id: string }>(games: readonly T[]): readonly T[] {
  const version = useModuleRegistryVersion();
  // `version` changes whenever a module is switched on or off.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => games.filter((g) => isOffered(g.id)), [games, version]);
}

/** A screen of one game: "unavailable" while the module of its table is off. */
export function withGameGate<P extends { gameId: string }>(Component: ComponentType<P>): ComponentType<P> {
  function Gated(props: P) {
    const module = MODULE_OF.get(props.gameId);
    return module ? <ModuleGate moduleId={module}><Component {...props} /></ModuleGate> : <Component {...props} />;
  }
  Gated.displayName = `GameGate(${Component.displayName ?? Component.name})`;
  return Gated;
}
