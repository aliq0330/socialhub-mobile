import { GAME_DEFINITIONS } from '../games/definitions.ts';

import { wordLanguage } from './wordLanguage.ts';

import type { GameDefinition, SettingField } from './definition.ts';
import type { GameManifest } from './types.ts';

export type { GameDefinition, SettingField } from './definition.ts';

/**
 * Client manifests of the games this app version can show. They are DERIVED from the games' own definitions (`games/<id>/definition.ts`,
 * listed in `games/definitions.ts`): this file names no game. They must match the server catalogue (id, version, seat range); a test
 * parses the migration and fails when they drift. Names, descriptions and rules are translated by id (`games.catalog.<id>.*`),
 * never stored as text here.
 */
export const GAME_MANIFESTS: readonly GameManifest[] = GAME_DEFINITIONS.map((d: GameDefinition) => d.manifest);

/** Settings per game; the server validates them again (`_game_settings`) and drops unknown keys. */
export const GAME_SETTINGS: Readonly<Record<string, readonly SettingField[]>> = Object.fromEntries(
  GAME_DEFINITIONS.map((d: GameDefinition) => [d.manifest.id, d.settings]),
);

export function defaultSettings(gameId: string): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const f of GAME_SETTINGS[gameId] ?? []) out[f.key] = f.default;
  return out;
}

/** What a form opens with: the defaults, a word game in the language of whoever opens it. */
export function openingSettings(gameId: string, language: string): Record<string, string | number> {
  const out = defaultSettings(gameId);
  return 'lang' in out ? { ...out, lang: wordLanguage(language) } : out;
}

/** Clamps / replaces values the form cannot produce (same rules as the server, so a valid form never gets `invalid_settings`). */
export function sanitizeSettings(gameId: string, input: Record<string, unknown>): Record<string, string | number> {
  const out = defaultSettings(gameId);
  for (const f of GAME_SETTINGS[gameId] ?? []) {
    const v = input[f.key];
    if (f.kind === 'choice') {
      if ((f.options as readonly unknown[]).includes(v)) out[f.key] = v as string | number;
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      out[f.key] = Math.max(f.min, Math.min(f.max, Math.round(v)));
    }
  }
  return out;
}

/** The fields that mean something with these settings, in the order of the form. */
export const shownSettings = (gameId: string, value: Record<string, unknown>): SettingField[] => (GAME_SETTINGS[gameId] ?? []).filter((f) => !f.only || value[f.only.key] === f.only.is);

/** The setting people choose before a quick match, if the game has one. */
export function quickField(gameId: string): Extract<SettingField, { kind: 'choice' }> | null {
  const by = GAME_MANIFESTS.find((m) => m.id === gameId)?.quickBy;
  const f = by ? (GAME_SETTINGS[gameId] ?? []).find((x) => x.key === by) : undefined;
  return f?.kind === 'choice' ? f : null;
}
