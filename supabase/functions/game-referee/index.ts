// Supabase Edge Function entry (Deno). The logic is in handler.ts; see docs/GAME-REFEREE.md.
import { handle, serviceKeyFrom } from './handler.ts';

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): unknown;
};

/** The games on Cloudflare (server/games, docs/GAMES-SERVER.md); the address is public. */
const GAMES = 'https://socialhub-games.aliq0330.workers.dev';

const env = {
  url: Deno.env.get('SUPABASE_URL') ?? '', serviceKey: serviceKeyFrom((name) => Deno.env.get(name)), arena: Deno.env.get('ARENA_URL') ?? `${GAMES}/arena`,
  table: `${GAMES}/table`, tableSecret: Deno.env.get('OKEY_BANK_SECRET') ?? '',
};

Deno.serve((req) => handle(req, env));
