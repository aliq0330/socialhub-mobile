import type { GameManifest } from './types.ts';

/** One field of a room's settings form. Labels are translated by key (`games.settings.<key>...`). */
export type SettingField = { /** The field means something only with this value of another one; otherwise the forms leave it out. */ only?: { key: string; is: string | number } } & (
  | { key: string; kind: 'choice'; options: readonly (string | number)[]; default: string | number }
  | { key: string; kind: 'number'; min: number; max: number; step: number; default: number }
);

/**
 * Everything the platform needs to know about a game that is NOT a screen: its manifest and its room settings. Each game owns one
 * (`games/<id>/definition.ts`), the single list is `games/definitions.ts`, and `engine/catalog.ts` only derives the platform's
 * tables from it. Pure TypeScript (relative `.ts` imports) so `node --test` can load it. Adding a game = a folder with its own
 * definition and client, one line in each of the two lists; no platform file lists the games again (docs/GAME-ENGINE.md §5).
 */
export interface GameDefinition {
  manifest: GameManifest;
  /** Fields of the create-room form; the server validates the settings again (`_game_settings`). Empty when the seats are the only choice. */
  settings: readonly SettingField[];
}
