/** Asks Supabase, with the player's own token, whether they are in the room: the same rule as the private Realtime channel. */
export type Access = 'yes' | 'no' | 'expired' | 'unknown';

export interface AccessEnv {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
}

export async function roomAccess(env: AccessEnv, token: string, roomId: string, http: typeof fetch = fetch): Promise<Access> {
  try {
    const res = await http(`${env.SUPABASE_URL}/rest/v1/rpc/can_use_room_channel`, {
      method: 'POST',
      headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: `room:${roomId}` }),
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 401) return 'expired';
    if (!res.ok) return 'unknown';
    return (await res.json()) === true ? 'yes' : 'no';
  } catch {
    return 'unknown';
  }
}
