import type { Topic } from '../../../src/core/relay/topics.ts';

/** Asks Supabase, with the player's own token: the same functions that guard the private Realtime channels. */
export type Access = 'yes' | 'no' | 'expired' | 'unknown';

export interface AccessEnv {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
}

async function ask(env: AccessEnv, token: string, fn: string, args: Record<string, unknown>): Promise<Access> {
  try {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 401) return 'expired';
    if (!res.ok) return 'unknown';
    return (await res.json()) === true ? 'yes' : 'no';
  } catch {
    return 'unknown';
  }
}

export const roomAccess = (env: AccessEnv, token: string, roomId: string): Promise<Access> =>
  ask(env, token, 'can_use_room_channel', { topic: `room:${roomId}` });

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
    case 'draw':
      return ask(env, token, 'can_use_draw_topic', { topic: name, sending: topic.drawer === userId });
  }
}
