/**
 * Which realtime transport moves players inside a room. Today only Supabase Realtime exists. This is the one switch for adding another
 * (for example a Cloudflare Durable Objects relay, see docs/SCALING-ARCHITECTURE.md) without touching the world engine: add its id to
 * `MOVEMENT_PROVIDERS`, add a factory in `services/index.ts`, set `EXPO_PUBLIC_MOVEMENT_PROVIDER`.
 *
 * Pure: relative imports only. An unknown name never breaks the app: it falls back to Supabase and says so.
 */

export const MOVEMENT_PROVIDERS = ['supabase'] as const;
export type MovementProviderId = (typeof MOVEMENT_PROVIDERS)[number];

export const DEFAULT_MOVEMENT_PROVIDER: MovementProviderId = 'supabase';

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
