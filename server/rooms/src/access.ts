import type { Topic } from '../../../src/core/relay/topics.ts';

/** Asks Supabase, with the player's own token: the same functions that guard the private Realtime channels. */
export type Access = 'yes' | 'no' | 'expired' | 'unknown';

export interface AccessEnv {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
}

async function call(env: AccessEnv, token: string, fn: string, args: Record<string, unknown>): Promise<{ value: unknown } | { refused: 'expired' | 'unknown' }> {
  try {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 401) return { refused: 'expired' };
    return res.ok ? { value: await res.json() } : { refused: 'unknown' };
  } catch {
    return { refused: 'unknown' };
  }
}

async function ask(env: AccessEnv, token: string, fn: string, args: Record<string, unknown>): Promise<Access> {
  const r = await call(env, token, fn, args);
  return 'refused' in r ? r.refused : r.value === true ? 'yes' : 'no';
}

export const roomAccess = (env: AccessEnv, token: string, roomId: string): Promise<Access> =>
  ask(env, token, 'can_use_room_channel', { topic: `room:${roomId}` });

/** Into a venue with a body, or as a spectator. */
export type RoomRole = 'in' | 'watch' | Exclude<Access, 'yes'>;
export async function roomRole(env: AccessEnv, token: string, roomId: string): Promise<RoomRole> {
  const r = await call(env, token, 'room_channel_role', { topic: `room:${roomId}` });
  if ('refused' in r) return r.refused;
  return r.value === 'in' || r.value === 'watch' ? r.value : 'no';
}

/** The drawer is asked about as a sender; everybody else in a drawing only receives. */
export function topicAccess(env: AccessEnv, token: string, name: string, topic: Topic, userId: string): Promise<Access> {
  switch (topic.kind) {
    case 'ghost':
      return ask(env, token, 'can_use_subway_ghost', { topic: name });
    case 'chat':
    case 'inbox':
      return ask(env, token, 'can_use_chat_topic', { topic: name });
    case 'game':
      return ask(env, token, 'can_use_game_topic', { topic: name });
    case 'lobby':
      // whoever may hear the news of a room may stand in its lobby
      return ask(env, token, 'can_use_game_topic', { topic: `game:${topic.room}` });
    case 'venue':
      return roomAccess(env, token, topic.room);
    case 'crew':
    case 'crowd':
      return ask(env, token, 'can_use_crew_topic', { topic: `crew:${topic.crew}` });
    case 'draw':
      return ask(env, token, 'can_use_draw_topic', { topic: name, sending: topic.drawer === userId });
  }
}
