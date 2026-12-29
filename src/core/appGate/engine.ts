/**
 * App gate: the pure rules behind the remote switchboard (`public.app_gate()`, migrations 20261216000000 and 20270306000000).
 *
 * The app asks the server for a small config at start-up and on return to the foreground. This file only decides what that
 * config means. It FAILS OPEN everywhere: a missing, unreadable or odd config never blocks the app. Only a well-formed
 * `maintenance: true` or a well-formed `min_version` above the running version can block it.
 */

export type GatePlatform = 'ios' | 'android' | 'web';

export const GATE_PLATFORMS: readonly GatePlatform[] = ['ios', 'android', 'web'];

/** A game: open to everybody, only to moderators and admins (to try it), or to nobody. */
export type GameSwitch = 'on' | 'staff' | 'off';

export interface AppGateConfig {
  /** Show the "back soon" screen to everyone. */
  maintenance: boolean;
  /** Oldest app version allowed to run, per platform ("0.0.0" = no limit). */
  minVersion: Record<GatePlatform, string>;
  /** Feature module ids switched off remotely (kill switches). */
  disabledFeatures: string[];
  /** Games that are not open to everybody. A game that is not named is open. */
  games: Readonly<Record<string, Exclude<GameSwitch, 'on'>>>;
  /** What the closed page says, by module id or `game:<game id>`. */
  notes: Readonly<Record<string, string>>;
  /** The person belongs to the staff (the server says so): games that are being tried are open to them. */
  staff: boolean;
  /** Where the "update" button goes, per platform (only https links). */
  storeUrl: Partial<Record<GatePlatform, string>>;
}

export type GateDecision =
  | { state: 'ok' }
  | { state: 'maintenance' }
  | { state: 'update_required'; storeUrl: string | null };

const OK: GateDecision = { state: 'ok' };
const NO_LIMIT = '0.0.0';
const FEATURE_ID = /^[a-z][a-z0-9-]{0,40}$/;
const GAME_ID = /^[a-z][a-z0-9_]{1,30}$/;
const NOTE_KEY = /^(game:)?[a-z][a-z0-9_-]{0,40}$/;

/** `1.2.3` style versions; a build suffix such as `-beta.1` is ignored. Returns null when nothing numeric leads the string. */
export function parseVersion(raw: unknown): number[] | null {
  if (typeof raw !== 'string') return null;
  const match = /^\s*v?(\d+(?:\.\d+){0,3})/.exec(raw);
  if (!match) return null;
  return (match[1] ?? '').split('.').map((part) => Number.parseInt(part, 10));
}

/** -1 when `a` is older than `b`, 1 when newer, 0 when equal. Missing parts count as 0 (1.2 == 1.2.0). */
export function compareVersions(a: string, b: string): -1 | 0 | 1 {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (!left || !right) return 0;
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i += 1) {
    const x = left[i] ?? 0;
    const y = right[i] ?? 0;
    if (x < y) return -1;
    if (x > y) return 1;
  }
  return 0;
}

/** Reads the server's JSON. Anything malformed falls back to "no limit", never to "blocked". Null when it is not an object. */
export function parseAppGate(raw: unknown): AppGateConfig | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;

  const minVersion: Record<GatePlatform, string> = { ios: NO_LIMIT, android: NO_LIMIT, web: NO_LIMIT };
  const minRaw = input.min_version;
  if (minRaw && typeof minRaw === 'object' && !Array.isArray(minRaw)) {
    for (const platform of GATE_PLATFORMS) {
      const value = (minRaw as Record<string, unknown>)[platform];
      if (parseVersion(value)) minVersion[platform] = value as string;
    }
  }

  const disabledFeatures = Array.isArray(input.disabled_features)
    ? input.disabled_features.filter((id): id is string => typeof id === 'string' && FEATURE_ID.test(id))
    : [];

  const storeUrl: Partial<Record<GatePlatform, string>> = {};
  const urlRaw = input.store_url;
  if (urlRaw && typeof urlRaw === 'object' && !Array.isArray(urlRaw)) {
    for (const platform of GATE_PLATFORMS) {
      const value = (urlRaw as Record<string, unknown>)[platform];
      if (typeof value === 'string' && /^https:\/\/[^\s]+$/i.test(value)) storeUrl[platform] = value;
    }
  }

  const games: Record<string, 'staff' | 'off'> = {};
  for (const [id, state] of entries(input.games)) if (GAME_ID.test(id) && (state === 'staff' || state === 'off')) games[id] = state;
  const notes: Record<string, string> = {};
  for (const [key, words] of entries(input.notes)) if (NOTE_KEY.test(key) && typeof words === 'string' && words.trim()) notes[key] = words.trim().slice(0, 200);

  return { maintenance: input.maintenance === true, minVersion, disabledFeatures, games, notes, staff: input.staff === true, storeUrl };
}

const entries = (raw: unknown): [string, unknown][] => (raw && typeof raw === 'object' && !Array.isArray(raw) ? Object.entries(raw) : []);

export const gameSwitch = (config: AppGateConfig | null, gameId: string): GameSwitch => config?.games[gameId] ?? 'on';

/** May this person open the game? The server asks the same (`_game_open`), so a phone that knows better gains nothing. */
export function isGameOpen(config: AppGateConfig | null, gameId: string): boolean {
  const state = gameSwitch(config, gameId);
  return state === 'on' || (state === 'staff' && config?.staff === true);
}

export const gateNote = (config: AppGateConfig | null, key: string): string | null => config?.notes[key] ?? null;

/** What the app must show. Maintenance wins over an old version. An unknown app version never blocks. */
export function decideGate(config: AppGateConfig | null, platform: GatePlatform, appVersion: string | null | undefined): GateDecision {
  if (!config) return OK;
  if (config.maintenance) return { state: 'maintenance' };
  if (!appVersion || !parseVersion(appVersion)) return OK;
  const minimum = config.minVersion[platform];
  if (compareVersions(appVersion, minimum) < 0) return { state: 'update_required', storeUrl: config.storeUrl[platform] ?? null };
  return OK;
}

/** Maps the React Native platform name to a gate platform; anything unknown counts as web (the loosest). */
export function gatePlatformOf(os: string): GatePlatform {
  return os === 'ios' || os === 'android' ? os : 'web';
}
