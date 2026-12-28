import { supabase } from '@/services/supabase/client';
import { isNetworkError, newId } from '@/shared/utils';

import { readPair, readPairFriends, readPairHome, type Pair, type PairFriend, type PairHome } from '../engine/pair';

/** A refusal of the server as its stable code (`pair.errors.*`), or `network` / `unknown`. */
export class PairFailure extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

/** Null: this server knows no pairs (the demo mode, an older database); nothing about them is shown then. */
async function call(fn: string, args: Record<string, unknown> = {}): Promise<{ value: unknown } | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc(fn, args);
  if (!error) return { value: data };
  if (error.code === 'PGRST202' || error.code === '42883') return null;
  throw new PairFailure(isNetworkError(error) ? 'network' : error.message.trim());
}

/** Two avatars on one profile (supabase/migrations/20270227000000_profile_pairs.sql). */
export const pairService = {
  async home(): Promise<PairHome | null> {
    const r = await call('pair_home');
    return r && readPairHome(r.value);
  },
  async of(userId: string): Promise<Pair | null> {
    return readPair((await call('pair_of', { target: userId }))?.value);
  },
  async may(userId: string): Promise<boolean> {
    return (await call('pair_may', { target: userId }))?.value === true;
  },
  async friends(): Promise<{ need: number; friends: PairFriend[] }> {
    return readPairFriends((await call('pair_friends'))?.value);
  },
  ask: (userId: string) => call('pair_ask', { target: userId, request: newId() }),
  answer: (id: string, yes: boolean) => call('pair_answer', { ask: id, yes }),
  end: () => call('pair_end'),
};
