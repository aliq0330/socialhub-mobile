import type { SupabaseClient } from '@supabase/supabase-js';

import { SeenAnswers } from '../../../shared/utils/seen.ts';
import { STREET_FRIENDS, streetOf, type Street } from '../engine/street.ts';

type Rpc = Pick<SupabaseClient, 'rpc'>;

/** The street in one request, not sent again while nothing changed. A database without `home_street` gives the friends alone; their homes then look like everybody's first cottage. */
export async function fetchStreet(client: Rpc, seen: SeenAnswers): Promise<Street> {
  const { data, error } = await seen.ask({ rpc: (name, args) => client.rpc(name, args) }, 'home_street', {}, { name: 'friends_page', args: { search: null, lim: STREET_FRIENDS, off: 0 } });
  if (error) throw error instanceof Error ? error : new Error(String((error as { message?: unknown }).message ?? error));
  if (!Array.isArray(data)) return streetOf(data);
  return streetOf({ friends: data.map((f: Record<string, unknown>) => ({ id: f.user_id, username: f.username, name: f.display_name, avatar: f.avatar_url, online: f.online })) });
}
