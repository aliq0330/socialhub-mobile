import { validateManifest } from './manifest.ts';
import type { GameCategory, GameManifest } from './types.ts';

/**
 * The game registry: which games the client knows how to show. A game registers its manifest plus whatever the UI layer
 * attaches (`T`: screens, settings form). Adding a game is one `register` call; the engine and the other games are untouched.
 * The server has its own catalogue (`games` table); a game is playable only when both know it and it is enabled.
 */
export interface RegisteredGame<T> {
  manifest: GameManifest;
  enabled: boolean;
  module: T;
}

export interface GameRegistry<T> {
  register(manifest: GameManifest, module: T): void;
  unregister(id: string): boolean;
  setEnabled(id: string, enabled: boolean): void;
  get(id: string): RegisteredGame<T> | undefined;
  /** Enabled games, in registration order. */
  list(): RegisteredGame<T>[];
  byCategory(category: GameCategory): RegisteredGame<T>[];
  has(id: string): boolean;
}

export function createGameRegistry<T>(): GameRegistry<T> {
  const games = new Map<string, RegisteredGame<T>>();
  return {
    register(manifest, module) {
      const errors = validateManifest(manifest);
      if (errors.length > 0) throw new Error(`invalid_manifest:${manifest?.id ?? '?'}:${errors.join(',')}`);
      if (games.has(manifest.id)) throw new Error(`duplicate_game:${manifest.id}`);
      games.set(manifest.id, { manifest, enabled: true, module });
    },
    unregister: (id) => games.delete(id),
    setEnabled(id, enabled) {
      const g = games.get(id);
      if (!g) throw new Error(`unknown_game:${id}`);
      g.enabled = enabled;
    },
    get: (id) => {
      const g = games.get(id);
      return g && g.enabled ? g : undefined;
    },
    list: () => [...games.values()].filter((g) => g.enabled),
    byCategory: (category) => [...games.values()].filter((g) => g.enabled && g.manifest.category === category),
    has: (id) => games.get(id)?.enabled === true,
  };
}
