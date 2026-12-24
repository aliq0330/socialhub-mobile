// Supabase Edge Function entry (Deno). The logic is in handler.ts; see docs/GAME-REFEREE.md.
import { handle, serviceKeyFrom } from './handler.ts';

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): unknown;
};

/** The arena on Cloudflare (server/games, docs/GAMES-SERVER.md); its address is public. */
const ARENA = 'https://socialhub-games.aliq0330.workers.dev/arena';
/** The server before it: phones that have not taken the update yet still play there. Goes when it is closed. */
const ARENA_BEFORE = 'https://nightfall-server-73fm.onrender.com/arena';

const env = { url: Deno.env.get('SUPABASE_URL') ?? '', serviceKey: serviceKeyFrom((name) => Deno.env.get(name)), arena: Deno.env.get('ARENA_URL') ?? ARENA, arenaBefore: ARENA_BEFORE };

Deno.serve((req) => handle(req, env));
