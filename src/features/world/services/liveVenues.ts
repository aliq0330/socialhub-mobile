import { supabase } from '@/services/supabase/client';

/** A friend inside one of a venue's rooms. */
export interface VenueFriend {
  userId: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  roomId: string;
}

export interface LiveVenue {
  people: number;
  friends: VenueFriend[];
}

interface Row {
  venue_id: string;
  people: number;
  friends: { user_id: string; name: string; username: string; avatar_url: string | null; room_id: string }[];
}

/**
 * Who is in each venue right now (`live_venue_summary`, migration 20261225000000). Before that migration is applied, or
 * without a connection, the answer is simply empty: the screens then show the venues without numbers.
 */
export async function fetchLiveVenues(): Promise<Record<string, LiveVenue>> {
  if (!supabase) return {};
  const { data, error } = await supabase.rpc('live_venue_summary');
  if (error || !Array.isArray(data)) return {};
  return Object.fromEntries(
    (data as Row[]).map((row) => [
      row.venue_id,
      {
        people: row.people,
        friends: (row.friends ?? []).map((f) => ({ userId: f.user_id, name: f.name, username: f.username, avatarUrl: f.avatar_url, roomId: f.room_id })),
      },
    ]),
  );
}
