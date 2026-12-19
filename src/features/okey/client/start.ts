import { getSupabase, supabase } from '@/services/supabase/client';

import type { BotLevel } from '../engine/bots.ts';
import type { GameConfig } from '../engine/types.ts';
import { seededRng } from '../engine/tiles.ts';
import { okeyServerUrl } from './config.ts';
import { setSession } from './host.ts';
import { LocalSession } from './local.ts';
import { RemoteSession } from './remote.ts';

/** The Supabase access token of the signed-in account for the game server (null when signed out; the server then refuses the connection). */
async function accessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await getSupabase().auth.getSession();
  return data.session?.access_token ?? null;
}

/** Opens a connection to the Okey server for the lobby (list of tables, create, quick play, join). Replaces any session that is open. */
export function connectOnline(name: string | null): RemoteSession {
  const s = new RemoteSession({ url: okeyServerUrl(), getToken: accessToken, name });
  setSession(s);
  return s;
}

/** A game against three computer players on this phone. Works without internet; nothing is recorded. */
export function startPractice(game: GameConfig, levels: [BotLevel, BotLevel, BotLevel], playerName: string): LocalSession {
  const s = new LocalSession({ game, levels, playerName, rng: seededRng((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0) });
  setSession(s);
  return s;
}
