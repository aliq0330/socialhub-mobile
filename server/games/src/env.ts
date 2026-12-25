export interface Env {
  ARENA: DurableObjectNamespace;
  NIGHTFALL: DurableObjectNamespace;
  NIGHTFALL_LOBBY: DurableObjectNamespace;
  OKEY: DurableObjectNamespace;
  TABLES: DurableObjectNamespace;
  RACES: DurableObjectNamespace;
  /** Connections a minute from one address, before anything is woken up. */
  DOOR: RateLimit;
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
