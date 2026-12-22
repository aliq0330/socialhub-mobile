// Supabase Edge Function entry (Deno). The logic is in handler.ts; see docs/GAME-REFEREE.md.
import { handle, serviceKeyFrom } from './handler.ts';

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): unknown;
};

/** The arena runs inside the NIGHTFALL server on Render (render.yaml); its address is public. */
const ARENA = 'https://nightfall-server-73fm.onrender.com/arena';

const env = { url: Deno.env.get('SUPABASE_URL') ?? '', serviceKey: serviceKeyFrom((name) => Deno.env.get(name)), arena: Deno.env.get('ARENA_URL') ?? ARENA };

Deno.serve((req) => handle(req, env));
