/**
 * Which realtime transport moves players inside a room, without touching the world engine:
 *   `cloudflare` (default since 2026-12-23): the room relay in `server/rooms/` (docs/ROOMS-SERVER.md),
 *   `supabase`: the private Realtime channel, kept as the way back (set `EXPO_PUBLIC_MOVEMENT_PROVIDER=supabase` and publish).
 * Everybody in a room must be on the same one, or they do not see each other.
 *
 * Pure: relative imports only. An unknown name never breaks the app: it falls back to the default and says so.
 */

export const MOVEMENT_PROVIDERS = ['cloudflare', 'supabase'] as const;
export type MovementProviderId = (typeof MOVEMENT_PROVIDERS)[number];

export const DEFAULT_MOVEMENT_PROVIDER: MovementProviderId = 'cloudflare';

export interface ProviderChoice {
  id: MovementProviderId;
  /** What was asked for (empty = nothing configured). */
  requested: string;
  /** True when a name was given that is not available, so the default was used. */
  fellBack: boolean;
}

export function selectMovementProvider(requested: string | null | undefined): ProviderChoice {
  const wanted = (requested ?? '').trim().toLowerCase();
  if (!wanted) return { id: DEFAULT_MOVEMENT_PROVIDER, requested: '', fellBack: false };
  const match = MOVEMENT_PROVIDERS.find((id) => id === wanted);
  if (match) return { id: match, requested: wanted, fellBack: false };
  return { id: DEFAULT_MOVEMENT_PROVIDER, requested: wanted, fellBack: true };
}
