export interface Env {
  ARENA: DurableObjectNamespace;
  NIGHTFALL: DurableObjectNamespace;
  NIGHTFALL_LOBBY: DurableObjectNamespace;
  OKEY: DurableObjectNamespace;
  /** Connections a minute from one address, before anything is woken up. */
  DOOR: RateLimit;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  /** Shown to the Edge Function `okey-bank`; without it there are no chip tables and no recorded results. */
  OKEY_BANK_SECRET?: string;
  /** Tests on this machine only (tools/okey/live-match.mjs): a name instead of a login, short clocks. */
  OKEY_ALLOW_GUESTS?: string;
  OKEY_FAST?: string;
  /** Set by the deploy: the fingerprint of the code. */
  BUILD?: string;
}
