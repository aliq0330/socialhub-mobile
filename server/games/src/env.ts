import { TalkTeller, type TalkWord } from '../../../src/features/voice/public.ts';

import { askBank } from './bank.ts';

export interface Env {
  ARENA: DurableObjectNamespace;
  OKEY: DurableObjectNamespace;
  TABLES: DurableObjectNamespace;
  RACES: DurableObjectNamespace;
  /** Connections a minute from one address, before anything is woken up. */
  DOOR: RateLimit;
  /** The voice server (server/voice), which is told who may talk; missing on this machine's tests. */
  VOICE?: { tell(word: TalkWord): Promise<boolean> };
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  /** Shown to the Edge Function `okey-bank`, and by `game-referee` to us; without it there are no chip tables, no recorded results and no table server. */
  OKEY_BANK_SECRET?: string;
  /** Tests on this machine only (tools/okey/live-match.mjs): a name instead of a login, short clocks. */
  OKEY_ALLOW_GUESTS?: string;
  OKEY_FAST?: string;
  /** Objects the tables are spread over (docs/TABLE-SERVER.md). */
  TABLE_OBJECTS?: string;
  /** Tests on this machine only (tools/games/table-live.mjs): short clocks. */
  TABLE_FAST?: string;
  /** Tests on this machine only: the Edge Function `okey-bank` somewhere else. */
  BANK_URL?: string;
  /** Set by the deploy: the fingerprint of the code. */
  BUILD?: string;
}

const wait = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });
/** The database keeps what it was told; it is only repeated in case a word was lost. */
const DATABASE_AGAIN_MS = 3 * 60_000;

/** Tells the voice server who may talk in the matches of this object, and the database who may read whose lines (docs/MATCH-TALK.md). */
export function tellerFor(env: Env): Pick<TalkTeller, 'say'> {
  const voice = new TalkTeller(async (word) => (env.VOICE ? env.VOICE.tell(word) : false));
  const lines = new TalkTeller(async (word) => {
    if (!env.OKEY_BANK_SECRET) return false;
    await askBank(env, 'game_talk_set', { p_room: word.room, p_session: word.session, p_talk: word.talk });
    return true;
  }, Date.now, wait, DATABASE_AGAIN_MS);
  return { say: (...word) => { voice.say(...word); lines.say(...word); } };
}
