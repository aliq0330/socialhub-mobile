import { RACING_LAPS, RACING_TRACK_IDS } from '../games/racing/room.ts';
import { MEMORY_DIFFICULTIES, MEMORY_SECONDS } from './rules/memory.ts';
import { TRIVIA_CATEGORIES, TRIVIA_ROUNDS, TRIVIA_SECONDS } from './rules/trivia.ts';
import { WORD_LIVES, WORD_MAX_WORDS, WORD_SECONDS } from './rules/word.ts';
import type { GameManifest } from './types.ts';

/**
 * Client manifests of the games this app version can show. They must match the server catalogue (id, version, seat range);
 * a test parses the migration and fails when they drift. Names, descriptions and rules are translated by id
 * (`games.catalog.<id>.*`), never stored as text here.
 */
export const GAME_MANIFESTS: readonly GameManifest[] = [
  {
    id: 'trivia', version: '1.0.0', category: 'trivia', icon: 'help-circle-outline', minPlayers: 2, maxPlayers: 12, estimatedMinutes: 6,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: false,
    platforms: ['ios', 'android', 'web'],
  },
  {
    id: 'word_chain', version: '1.0.0', category: 'word', icon: 'text-outline', minPlayers: 2, maxPlayers: 8, estimatedMinutes: 8,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: true,
    platforms: ['ios', 'android', 'web'],
  },
  {
    id: 'memory', version: '1.0.0', category: 'memory', icon: 'grid-outline', minPlayers: 1, maxPlayers: 4, estimatedMinutes: 5,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: true,
    platforms: ['ios', 'android', 'web'],
  },
  {
    id: 'subway', version: '1.0.0', category: 'reflex', icon: 'flash-outline', minPlayers: 2, maxPlayers: 7, estimatedMinutes: 3,
    multiplayer: true, teams: false, spectators: false, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: false,
    autoStart: true, platforms: ['ios', 'android', 'web'],
  },
  {
    id: 'racing', version: '1.0.0', category: 'reflex', icon: 'car-sport-outline', minPlayers: 2, maxPlayers: 8, estimatedMinutes: 5,
    multiplayer: true, teams: false, spectators: false, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: false,
    autoStart: true, platforms: ['ios', 'android', 'web'],
  },
];

/** One field of a room's settings form. Labels are translated by key (`games.settings.<key>...`). */
export type SettingField =
  | { key: string; kind: 'choice'; options: readonly (string | number)[]; default: string | number }
  | { key: string; kind: 'number'; min: number; max: number; step: number; default: number };

/** Settings per game; the server validates them again (`_game_settings`) and drops unknown keys. */
export const GAME_SETTINGS: Readonly<Record<string, readonly SettingField[]>> = {
  trivia: [
    { key: 'category', kind: 'choice', options: ['mixed', ...TRIVIA_CATEGORIES], default: 'mixed' },
    { key: 'rounds', kind: 'choice', options: TRIVIA_ROUNDS, default: 10 },
    { key: 'seconds', kind: 'number', min: TRIVIA_SECONDS.min, max: TRIVIA_SECONDS.max, step: 5, default: TRIVIA_SECONDS.default },
  ],
  word_chain: [
    { key: 'lang', kind: 'choice', options: ['tr', 'en'], default: 'tr' },
    { key: 'seconds', kind: 'number', min: WORD_SECONDS.min, max: WORD_SECONDS.max, step: 5, default: WORD_SECONDS.default },
    { key: 'lives', kind: 'choice', options: WORD_LIVES, default: 2 },
    { key: 'max_words', kind: 'number', min: WORD_MAX_WORDS.min, max: WORD_MAX_WORDS.max, step: 10, default: WORD_MAX_WORDS.default },
  ],
  memory: [
    { key: 'difficulty', kind: 'choice', options: MEMORY_DIFFICULTIES, default: 'medium' },
    { key: 'seconds', kind: 'number', min: MEMORY_SECONDS.min, max: MEMORY_SECONDS.max, step: 5, default: MEMORY_SECONDS.default },
  ],
  // Same course and rules for everyone: the only choice is the number of riders (the room's seats).
  subway: [],
  // SocialHub Racing: everyone drives the same circuit, laps and mode; each player picks their own car (docs/RACING-GAME.md §3).
  racing: [
    { key: 'track', kind: 'choice', options: RACING_TRACK_IDS, default: 'city_night' },
    { key: 'laps', kind: 'choice', options: RACING_LAPS, default: 3 },
    { key: 'mode', kind: 'choice', options: ['classic', 'nitro', 'drift'], default: 'classic' },
  ],
};

export function defaultSettings(gameId: string): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const f of GAME_SETTINGS[gameId] ?? []) out[f.key] = f.default;
  return out;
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
