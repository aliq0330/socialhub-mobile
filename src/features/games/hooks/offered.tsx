import { useMemo, type ComponentType } from 'react';

import { isGameOpen, useAppGateStore } from '@/core/appGate';
import { ClosedPage } from '@/core/modules';

import type { CatalogEntry } from '../engine/types';

/** No row yet; one and the same list, so memos hold. */
export const NO_ROWS: readonly CatalogEntry[] = [];

/**
 * Every game is a part of this module that an admin can close for everybody, or leave to the staff to try it (`/admin/games`,
 * docs/INFRASTRUCTURE-SEAMS.md §1). A closed game leaves every list; the server refuses its rooms.
 */
export function useOffered<T extends { id: string }>(games: readonly T[]): readonly T[] {
  const config = useAppGateStore((s) => s.config);
  return useMemo(() => games.filter((g) => isGameOpen(config, g.id)), [games, config]);
}

/** Is this one game open to me? */
export const useIsGameOpen = (gameId: string): boolean => useAppGateStore((s) => isGameOpen(s.config, gameId));

/** A screen of one game: "closed for now" while it is. The room itself is not gated, so a running match is played to its end. */
export function withGameGate<P extends { gameId: string }>(Component: ComponentType<P>): ComponentType<P> {
  function Gated(props: P) {
    return useIsGameOpen(props.gameId) ? <Component {...props} /> : <ClosedPage back note={`game:${props.gameId}`} />;
  }
  Gated.displayName = `GameGate(${Component.displayName ?? Component.name})`;
  return Gated;
}

/** The same for a page that belongs to one game and is not told which. */
export function withThisGame<P extends object>(gameId: string, Component: ComponentType<P>): ComponentType<P> {
  function Gated(props: P) {
    return useIsGameOpen(gameId) ? <Component {...props} /> : <ClosedPage back note={`game:${gameId}`} />;
  }
  Gated.displayName = `GameGate(${gameId})`;
  return Gated;
}
